CREATE OR REPLACE FUNCTION public.attendance_override_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.check_in_at IS DISTINCT FROM OLD.check_in_at
       OR NEW.check_out_at IS DISTINCT FROM OLD.check_out_at OR NEW.late_minutes IS DISTINCT FROM OLD.late_minutes
       OR NEW.overtime_minutes IS DISTINCT FROM OLD.overtime_minutes OR NEW.early_leave_minutes IS DISTINCT FROM OLD.early_leave_minutes) THEN
    IF NEW.edit_reason IS NULL OR length(trim(NEW.edit_reason)) < 3 OR NEW.edit_reason IS NOT DISTINCT FROM OLD.edit_reason THEN
      RAISE EXCEPTION 'سبب التعديل إلزامي';
    END IF;
    NEW.original_status := COALESCE(OLD.original_status, OLD.status);
    NEW.edited_by := auth.uid(); NEW.edited_at := now(); NEW.source := 'manual_override';
  ELSIF TG_OP = 'INSERT' AND NEW.source = 'manual_override' THEN
    IF NEW.edit_reason IS NULL OR length(trim(NEW.edit_reason)) < 3 THEN RAISE EXCEPTION 'سبب التعديل إلزامي'; END IF;
    NEW.edited_by := auth.uid(); NEW.edited_at := now();
  END IF;
  RETURN NEW;
END; $function$;

ALTER TABLE public.hr_attendance
  ADD CONSTRAINT hr_attendance_minutes_range CHECK (
    late_minutes BETWEEN 0 AND 1440 AND early_leave_minutes BETWEEN 0 AND 1440 AND overtime_minutes BETWEEN 0 AND 1440
  ) NOT VALID;

-- HR converts past days of an employee into an approved leave (balance rules apply) and marks attendance as leave.
CREATE OR REPLACE FUNCTION public.hr_retro_leave(_user uuid, _from date, _to date, _type text, _reason text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE tid uuid; req uuid; d date; st text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  tid := public.current_tenant_id();
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user AND tenant_id = tid) THEN RAISE EXCEPTION 'الموظف ليس في شركتك'; END IF;
  IF _user = auth.uid() THEN RAISE EXCEPTION 'لا يمكنك اعتماد إجازة لنفسك'; END IF;
  IF _type NOT IN ('annual','casual','sick','unpaid','mission') THEN RAISE EXCEPTION 'نوع إجازة غير معروف'; END IF;
  IF _to < _from OR _to - _from > 31 THEN RAISE EXCEPTION 'الفترة غير صحيحة'; END IF;
  IF _reason IS NULL OR length(trim(_reason)) < 3 THEN RAISE EXCEPTION 'سبب التعديل إلزامي'; END IF;
  IF EXISTS (SELECT 1 FROM public.hr_leave_requests WHERE user_id = _user AND status IN ('approved','pending')
             AND start_date <= _to AND end_date >= _from) THEN
    RAISE EXCEPTION 'يوجد طلب إجازة آخر يغطي نفس الأيام';
  END IF;

  INSERT INTO public.hr_leave_requests(tenant_id, user_id, leave_type, start_date, end_date, days, paid_days, unpaid_days, status, reason)
    VALUES (tid, _user, _type, _from, _to, 0, 0, 0, 'pending', 'تعديل بأثر رجعي: ' || trim(_reason))
    RETURNING id INTO req;
  UPDATE public.hr_leave_requests SET status = 'approved', decided_by = auth.uid(), decided_at = now()
    WHERE id = req AND status <> 'approved';

  st := CASE WHEN _type = 'mission' THEN 'mission' ELSE 'leave' END;
  FOR d IN SELECT generate_series(_from, _to, interval '1 day')::date LOOP
    INSERT INTO public.hr_attendance(tenant_id, user_id, date, status, source, edit_reason, late_minutes, early_leave_minutes, overtime_minutes)
      VALUES (tid, _user, d, st, 'manual_override', trim(_reason), 0, 0, 0)
    ON CONFLICT (user_id, date) DO UPDATE
      SET status = EXCLUDED.status, edit_reason = EXCLUDED.edit_reason, late_minutes = 0, early_leave_minutes = 0, overtime_minutes = 0;
  END LOOP;
  RETURN req;
END; $function$;

REVOKE ALL ON FUNCTION public.hr_retro_leave(uuid, date, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hr_retro_leave(uuid, date, date, text, text) TO authenticated;