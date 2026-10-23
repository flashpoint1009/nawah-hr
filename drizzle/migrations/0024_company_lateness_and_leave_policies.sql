-- Company-level lateness and leave-request policies (each company chooses its own rules).
ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS late_grace_mode text NOT NULL DEFAULT 'daily_monthly',
  ADD COLUMN IF NOT EXISTS late_monthly_grace_minutes smallint NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS early_leave_mode text NOT NULL DEFAULT 'with_late',
  ADD COLUMN IF NOT EXISTS late_deduction_method text NOT NULL DEFAULT 'minutes',
  ADD COLUMN IF NOT EXISTS late_tiers jsonb NOT NULL DEFAULT '[{"up_to":30,"days":0.25},{"up_to":60,"days":0.5},{"up_to":null,"days":1}]'::jsonb,
  ADD COLUMN IF NOT EXISTS default_shift_id uuid REFERENCES public.hr_shifts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS annual_min_days_per_request smallint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS annual_max_days_per_request smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS annual_notice_days smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS casual_auto_approve boolean NOT NULL DEFAULT true;

ALTER TABLE public.payroll_settings ADD CONSTRAINT payroll_settings_lateness_ranges CHECK (
  late_grace_mode IN ('none','daily','monthly','daily_monthly')
  AND early_leave_mode IN ('with_late','separate','ignore')
  AND late_deduction_method IN ('minutes','tiers')
  AND late_monthly_grace_minutes BETWEEN 0 AND 600
  AND jsonb_typeof(late_tiers) = 'array' AND jsonb_array_length(late_tiers) BETWEEN 1 AND 6
  AND annual_min_days_per_request BETWEEN 1 AND 30
  AND annual_max_days_per_request BETWEEN 0 AND 60
  AND (annual_max_days_per_request = 0 OR annual_max_days_per_request >= annual_min_days_per_request)
  AND annual_notice_days BETWEEN 0 AND 60
);

COMMENT ON COLUMN public.payroll_settings.annual_max_days_per_request IS '0 = no limit per request';
COMMENT ON COLUMN public.hr_pay_plans.monthly_late_grace_minutes IS 'DEPRECATED: replaced by payroll_settings.late_monthly_grace_minutes (company lateness policy)';

-- The default shift must belong to the same company; tiers must be well formed.
CREATE OR REPLACE FUNCTION public.guard_payroll_settings()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t jsonb;
BEGIN
  IF NEW.default_shift_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.hr_shifts WHERE id = NEW.default_shift_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'الوردية الافتراضية ليست من ورديات شركتك';
  END IF;
  FOR t IN SELECT * FROM jsonb_array_elements(NEW.late_tiers) LOOP
    IF jsonb_typeof(t->'days') <> 'number' OR (t->>'days')::numeric < 0 OR (t->>'days')::numeric > 3
       OR NOT (t ? 'up_to') OR (jsonb_typeof(t->'up_to') NOT IN ('number','null'))
       OR (jsonb_typeof(t->'up_to') = 'number' AND ((t->>'up_to')::numeric < 1 OR (t->>'up_to')::numeric > 600)) THEN
      RAISE EXCEPTION 'شرائح التأخير غير صحيحة';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_payroll_settings ON public.payroll_settings;
CREATE TRIGGER trg_guard_payroll_settings BEFORE INSERT OR UPDATE ON public.payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.guard_payroll_settings();

-- Late / early minutes for one day from the employee shift (or the company default shift).
-- Late counts from shift start; with a daily grace mode, lateness within the shift grace is 0.
CREATE OR REPLACE FUNCTION public.attendance_lateness(_tenant uuid, _user uuid, _in timestamptz, _out timestamptz,
  OUT late integer, OUT early integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.hr_shifts%ROWTYPE; s public.payroll_settings%ROWTYPE; cin time; cout time; raw int; grace int;
BEGIN
  late := 0; early := 0;
  IF _in IS NULL THEN RETURN; END IF;
  SELECT * INTO s FROM public.payroll_settings WHERE tenant_id = _tenant;
  SELECT h.* INTO sh FROM public.hr_shifts h JOIN public.profiles p ON p.id = _user
    WHERE h.id = COALESCE(p.shift_id, s.default_shift_id) AND h.tenant_id = _tenant;
  IF sh.id IS NULL THEN RETURN; END IF;
  cin := (_in AT TIME ZONE 'Africa/Cairo')::time;
  raw := GREATEST(0, floor(extract(epoch FROM (date_trunc('minute', cin) - sh.start_time)) / 60))::int;
  grace := CASE WHEN COALESCE(s.late_grace_mode, 'daily_monthly') IN ('daily','daily_monthly') THEN COALESCE(sh.grace_minutes, 0) ELSE 0 END;
  late := CASE WHEN raw > grace THEN raw ELSE 0 END;
  IF _out IS NOT NULL AND NOT sh.is_overnight THEN
    cout := (_out AT TIME ZONE 'Africa/Cairo')::time;
    early := GREATEST(0, ceil(extract(epoch FROM (sh.end_time - date_trunc('minute', cout))) / 60))::int;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.attendance_lateness(uuid, uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

-- New device / sheet days get their lateness automatically.
CREATE OR REPLACE FUNCTION public.attendance_compute_lateness()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF NEW.source <> 'manual_override' AND NEW.status = 'present' AND NEW.check_in_at IS NOT NULL
     AND COALESCE(NEW.late_minutes, 0) = 0 AND COALESCE(NEW.early_leave_minutes, 0) = 0 THEN
    SELECT * INTO r FROM public.attendance_lateness(NEW.tenant_id, NEW.user_id, NEW.check_in_at, NEW.check_out_at);
    NEW.late_minutes := COALESCE(r.late, 0);
    NEW.early_leave_minutes := COALESCE(r.early, 0);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_attendance_compute_lateness ON public.hr_attendance;
CREATE TRIGGER trg_attendance_compute_lateness BEFORE INSERT ON public.hr_attendance
  FOR EACH ROW EXECUTE FUNCTION public.attendance_compute_lateness();

-- System recalculation is not a manual override.
CREATE OR REPLACE FUNCTION public.attendance_override_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(current_setting('nawah.system_calc', true), '') = 'on' THEN RETURN NEW; END IF;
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

-- HR recalculates lateness for a period after changing the policy or shifts. Manual edits and locked periods are kept.
CREATE OR REPLACE FUNCTION public.hr_recompute_lateness(_from date, _to date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid; n int;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  IF _from IS NULL OR _to IS NULL OR _to < _from OR _to - _from > 62 THEN RAISE EXCEPTION 'الفترة غير صحيحة (شهران كحد أقصى)'; END IF;
  tid := public.current_tenant_id();
  PERFORM set_config('nawah.system_calc', 'on', true);
  WITH calc AS (
    SELECT a.id, l.late, l.early
    FROM public.hr_attendance a
    CROSS JOIN LATERAL public.attendance_lateness(a.tenant_id, a.user_id, a.check_in_at, a.check_out_at) l
    WHERE a.tenant_id = tid AND a.date BETWEEN _from AND _to
      AND a.source <> 'manual_override' AND a.status = 'present' AND a.check_in_at IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.attendance_month_locks ml WHERE ml.tenant_id = tid AND ml.month_date = date_trunc('month', a.date)::date)
      AND NOT EXISTS (SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = tid AND pr.status <> 'draft' AND a.date BETWEEN pr.period_start AND pr.period_end)
  )
  UPDATE public.hr_attendance a SET late_minutes = c.late, early_leave_minutes = c.early
  FROM calc c
  WHERE a.id = c.id AND (a.late_minutes IS DISTINCT FROM c.late OR a.early_leave_minutes IS DISTINCT FROM c.early);
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('nawah.system_calc', '', true);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.hr_recompute_lateness(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hr_recompute_lateness(date, date) TO authenticated;

-- Live lateness alerts only for today/yesterday, so importing old sheets does not flood managers.
CREATE OR REPLACE FUNCTION public.hr_notify_event()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_name text; v_mgr uuid; v_title text; v_label text; v_row jsonb := to_jsonb(NEW);
BEGIN
  SELECT full_name, manager_id INTO v_name, v_mgr FROM profiles WHERE id = NEW.user_id;
  v_name := coalesce(v_name, 'موظف');

  IF TG_TABLE_NAME = 'hr_attendance' THEN
    IF (v_row->>'date')::date < (now() AT TIME ZONE 'Africa/Cairo')::date - 1 THEN RETURN NEW; END IF;
    IF coalesce((v_row->>'late_minutes')::int,0) > 0 AND (TG_OP = 'INSERT' OR coalesce((to_jsonb(OLD)->>'late_minutes')::int,0) = 0) THEN
      v_title := 'تأخير: ' || v_name || ' (' || (v_row->>'late_minutes') || ' دقيقة)';
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_late', v_title, NEW.user_id);
    END IF;
    IF coalesce((v_row->>'early_leave_minutes')::int,0) > 0 AND (TG_OP = 'INSERT' OR coalesce((to_jsonb(OLD)->>'early_leave_minutes')::int,0) = 0) THEN
      v_title := 'انصراف مبكر: ' || v_name || ' (' || (v_row->>'early_leave_minutes') || ' دقيقة)';
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_early', v_title, NEW.user_id);
    END IF;
    RETURN NEW;
  END IF;

  -- Read columns through jsonb: each table has different columns (only hr_requests has "kind").
  v_label := CASE TG_TABLE_NAME
    WHEN 'hr_leave_requests' THEN CASE WHEN v_row->>'leave_type' = 'mission' THEN 'طلب مأمورية' ELSE 'طلب إجازة' END
    WHEN 'hr_advances' THEN 'طلب سلفة'
    ELSE CASE v_row->>'kind' WHEN 'permission' THEN 'طلب إذن' WHEN 'overtime' THEN 'طلب عمل إضافي' ELSE 'طلب ' || coalesce(v_row->>'kind','') END
  END;
  IF TG_OP = 'INSERT' THEN
    v_title := v_label || ' جديد من ' || v_name;
    INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
    VALUES (NEW.tenant_id, NULL, 'hr', 'request_new', v_title, NEW.user_id);
    IF v_mgr IS NOT NULL THEN
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, 'user', 'request_new', v_title, NEW.user_id);
    END IF;
  ELSIF (v_row->>'status') IS DISTINCT FROM (to_jsonb(OLD)->>'status') AND (v_row->>'status') IN ('approved','rejected') THEN
    v_title := v_label || CASE WHEN v_row->>'status' = 'approved' THEN ' — تمت الموافقة' ELSE ' — مرفوض' END;
    INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
    VALUES (NEW.tenant_id, NEW.user_id, 'user', 'request_decided', v_title, NEW.user_id);
  END IF;
  RETURN NEW;
END $function$;

-- Leave requests follow each company's request rules (HR back-dated corrections skip notice/size rules).
CREATE OR REPLACE FUNCTION public.leave_before_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE hire DATE; eligible DATE; accrued NUMERIC; used NUMERIC; bal NUMERIC; casual_used NUMERIC; month_reserved NUMERIC;
  s public.payroll_settings%ROWTYPE;
  c_consec INT; c_year INT; a_months INT; a_accrual NUMERIC; a_limit NUMERIC; a_borrow NUMERIC;
  a_min INT; a_max INT; a_notice INT; c_auto BOOLEAN; retro BOOLEAN;
BEGIN
  SELECT * INTO s FROM public.payroll_settings WHERE tenant_id = NEW.tenant_id;
  c_consec := COALESCE(s.casual_max_consecutive, 2);
  c_year := COALESCE(s.casual_max_per_year, 6);
  a_months := COALESCE(s.annual_eligibility_months, 6);
  a_accrual := COALESCE(s.annual_monthly_accrual, 1.75);
  a_limit := COALESCE(s.annual_monthly_limit, 2);
  a_borrow := COALESCE(s.annual_borrow_limit, 2);
  a_min := COALESCE(s.annual_min_days_per_request, 1);
  a_max := COALESCE(s.annual_max_days_per_request, 0);
  a_notice := COALESCE(s.annual_notice_days, 0);
  c_auto := COALESCE(s.casual_auto_approve, true);
  retro := COALESCE(current_setting('nawah.retro', true), '') = 'on';

  NEW.days := (NEW.end_date - NEW.start_date) + 1;
  NEW.decided_by := NULL; NEW.decided_at := NULL;
  IF NEW.leave_type = 'casual' THEN
    IF NEW.days > c_consec THEN RAISE EXCEPTION 'الإجازة العارضة % أيام متتالية كحد أقصى', c_consec; END IF;
    SELECT COALESCE(SUM(days),0) INTO casual_used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'casual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
    IF casual_used + NEW.days > c_year THEN RAISE EXCEPTION 'تم تجاوز الحد السنوي للإجازة العارضة (% أيام)', c_year; END IF;
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0;
    IF c_auto THEN NEW.status := 'approved'; NEW.decided_at := now(); ELSE NEW.status := 'pending'; END IF;
  ELSIF NEW.leave_type = 'annual' THEN
    IF NOT retro THEN
      IF NEW.days < a_min THEN RAISE EXCEPTION 'الإجازة الاعتيادية لا تقل عن % يوم في الطلب الواحد', a_min; END IF;
      IF a_max > 0 AND NEW.days > a_max THEN RAISE EXCEPTION 'الإجازة الاعتيادية لا تزيد عن % يوم في الطلب الواحد', a_max; END IF;
      IF a_notice > 0 AND NEW.start_date - (now() AT TIME ZONE 'Africa/Cairo')::date < a_notice THEN
        RAISE EXCEPTION 'الإجازة الاعتيادية تُطلب قبل موعدها بـ % يوم على الأقل', a_notice;
      END IF;
    END IF;
    SELECT COALESCE(SUM(days),0) INTO month_reserved FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending')
        AND date_trunc('month', start_date) = date_trunc('month', NEW.start_date);
    IF month_reserved + NEW.days > a_limit THEN
      RAISE EXCEPTION 'الحد الشهري للإجازة الاعتيادية % يوم', a_limit;
    END IF;
    SELECT hire_date INTO hire FROM public.profiles WHERE id = NEW.user_id;
    IF hire IS NULL THEN
      accrued := 0;
    ELSE
      eligible := (hire + make_interval(months => a_months))::DATE;
      IF NEW.start_date < eligible THEN
        accrued := 0;
      ELSE
        accrued := ((date_part('year', NEW.start_date) - date_part('year', eligible)) * 12
                  + (date_part('month', NEW.start_date) - date_part('month', eligible)) + 1) * a_accrual;
      END IF;
    END IF;
    SELECT COALESCE(SUM(paid_days),0) INTO used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending');
    bal := accrued - used;
    NEW.paid_days := GREATEST(0, LEAST(NEW.days, bal + a_borrow));
    NEW.unpaid_days := NEW.days - NEW.paid_days;
    NEW.status := 'pending';
  ELSIF NEW.leave_type = 'unpaid' THEN
    NEW.paid_days := 0; NEW.unpaid_days := NEW.days; NEW.status := 'pending';
  ELSE
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0; NEW.status := 'pending';
  END IF;
  RETURN NEW;
END; $function$;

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

  PERFORM set_config('nawah.retro', 'on', true);
  INSERT INTO public.hr_leave_requests(tenant_id, user_id, leave_type, start_date, end_date, days, paid_days, unpaid_days, status, reason)
    VALUES (tid, _user, _type, _from, _to, 0, 0, 0, 'pending', 'تعديل بأثر رجعي: ' || trim(_reason))
    RETURNING id INTO req;
  PERFORM set_config('nawah.retro', '', true);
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