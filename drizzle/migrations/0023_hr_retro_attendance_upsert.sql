CREATE OR REPLACE FUNCTION public.hr_retro_attendance_upsert(
  _user uuid, _date date, _status text, _check_in timestamptz, _check_out timestamptz,
  _late int, _early int, _overtime int, _reason text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE tid uuid; rid uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  tid := public.current_tenant_id();
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user AND tenant_id = tid) THEN RAISE EXCEPTION 'الموظف ليس في شركتك'; END IF;
  IF _user = auth.uid() THEN RAISE EXCEPTION 'لا يمكنك تعديل حضورك'; END IF;
  IF _date > (now() AT TIME ZONE 'Africa/Cairo')::date THEN RAISE EXCEPTION 'لا يمكن تعديل يوم مستقبلي'; END IF;
  IF _reason IS NULL OR length(trim(_reason)) < 3 THEN RAISE EXCEPTION 'سبب التعديل إلزامي (3 أحرف على الأقل)'; END IF;
  INSERT INTO public.hr_attendance(tenant_id, user_id, date, status, check_in_at, check_out_at, late_minutes, early_leave_minutes, overtime_minutes, source, edit_reason)
    VALUES (tid, _user, _date, _status, _check_in, _check_out, coalesce(_late,0), coalesce(_early,0), coalesce(_overtime,0), 'manual_override', trim(_reason))
  ON CONFLICT (user_id, date) DO UPDATE SET status = EXCLUDED.status, check_in_at = EXCLUDED.check_in_at, check_out_at = EXCLUDED.check_out_at,
    late_minutes = EXCLUDED.late_minutes, early_leave_minutes = EXCLUDED.early_leave_minutes, overtime_minutes = EXCLUDED.overtime_minutes,
    edit_reason = EXCLUDED.edit_reason
  RETURNING id INTO rid;
  RETURN rid;
END; $function$;
REVOKE ALL ON FUNCTION public.hr_retro_attendance_upsert(uuid, date, text, timestamptz, timestamptz, int, int, int, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hr_retro_attendance_upsert(uuid, date, text, timestamptz, timestamptz, int, int, int, text) TO authenticated;