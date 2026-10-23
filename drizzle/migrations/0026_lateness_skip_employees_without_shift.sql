-- Without a shift (own or company default) lateness is unknown: return NULL so recalculation keeps the stored values.
CREATE OR REPLACE FUNCTION public.attendance_lateness(_tenant uuid, _user uuid, _in timestamptz, _out timestamptz,
  OUT late integer, OUT early integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.hr_shifts%ROWTYPE; s public.payroll_settings%ROWTYPE; cin time; cout time; raw int; grace int;
BEGIN
  late := NULL; early := NULL;
  IF _in IS NULL THEN RETURN; END IF;
  SELECT * INTO s FROM public.payroll_settings WHERE tenant_id = _tenant;
  SELECT h.* INTO sh FROM public.hr_shifts h JOIN public.profiles p ON p.id = _user
    WHERE h.id = COALESCE(p.shift_id, s.default_shift_id) AND h.tenant_id = _tenant;
  IF sh.id IS NULL THEN RETURN; END IF;
  cin := (_in AT TIME ZONE 'Africa/Cairo')::time;
  raw := GREATEST(0, (extract(hour FROM cin) * 60 + extract(minute FROM cin))::int
                   - (extract(hour FROM sh.start_time) * 60 + extract(minute FROM sh.start_time))::int);
  grace := CASE WHEN COALESCE(s.late_grace_mode, 'daily_monthly') IN ('daily','daily_monthly') THEN COALESCE(sh.grace_minutes, 0) ELSE 0 END;
  late := CASE WHEN raw > grace THEN raw ELSE 0 END;
  early := 0;
  IF _out IS NOT NULL AND NOT sh.is_overnight THEN
    cout := (_out AT TIME ZONE 'Africa/Cairo')::time;
    early := GREATEST(0, (extract(hour FROM sh.end_time) * 60 + extract(minute FROM sh.end_time))::int
                      - (extract(hour FROM cout) * 60 + extract(minute FROM cout))::int);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.attendance_lateness(uuid, uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.attendance_compute_lateness()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  IF NEW.source <> 'manual_override' AND NEW.status = 'present' AND NEW.check_in_at IS NOT NULL
     AND COALESCE(NEW.late_minutes, 0) = 0 AND COALESCE(NEW.early_leave_minutes, 0) = 0 THEN
    SELECT * INTO r FROM public.attendance_lateness(NEW.tenant_id, NEW.user_id, NEW.check_in_at, NEW.check_out_at);
    IF r.late IS NOT NULL THEN
      NEW.late_minutes := r.late;
      NEW.early_leave_minutes := r.early;
    END IF;
  END IF;
  RETURN NEW;
END $$;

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
  WHERE a.id = c.id AND c.late IS NOT NULL
    AND (a.late_minutes IS DISTINCT FROM c.late OR a.early_leave_minutes IS DISTINCT FROM c.early);
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('nawah.system_calc', '', true);
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.hr_recompute_lateness(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hr_recompute_lateness(date, date) TO authenticated;