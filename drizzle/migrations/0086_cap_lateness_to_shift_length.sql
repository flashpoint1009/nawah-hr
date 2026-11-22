CREATE OR REPLACE FUNCTION public.attendance_lateness(_tenant uuid, _user uuid, _in timestamptz, _out timestamptz,
  OUT late integer, OUT early integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.hr_shifts%ROWTYPE; s public.payroll_settings%ROWTYPE; cin time; cout time; raw int; grace int; dur int; smin int; emin int;
BEGIN
  late := NULL; early := NULL;
  IF _in IS NULL THEN RETURN; END IF;
  s := public.effective_settings(_tenant, _user);
  SELECT h.* INTO sh FROM public.hr_shifts h JOIN public.profiles p ON p.id = _user
    WHERE h.id = COALESCE(p.shift_id, s.default_shift_id) AND h.tenant_id = _tenant;
  IF sh.id IS NULL THEN RETURN; END IF;
  smin := (extract(hour FROM sh.start_time) * 60 + extract(minute FROM sh.start_time))::int;
  emin := (extract(hour FROM sh.end_time) * 60 + extract(minute FROM sh.end_time))::int;
  -- Shift length; overnight shifts wrap past midnight. Mirrors shiftDurationMinutes.
  dur := CASE WHEN emin - smin > 0 THEN emin - smin ELSE emin - smin + 1440 END;
  cin := (_in AT TIME ZONE 'Africa/Cairo')::time;
  raw := LEAST(GREATEST(0, (extract(hour FROM cin) * 60 + extract(minute FROM cin))::int - smin), dur);
  grace := CASE WHEN COALESCE(s.late_grace_mode, 'daily_monthly') IN ('daily','daily_monthly') THEN COALESCE(sh.grace_minutes, 0) ELSE 0 END;
  late := LEAST(GREATEST(0, raw - grace), dur);
  early := 0;
  IF _out IS NOT NULL AND NOT sh.is_overnight THEN
    cout := (_out AT TIME ZONE 'Africa/Cairo')::time;
    early := LEAST(GREATEST(0, emin - (extract(hour FROM cout) * 60 + extract(minute FROM cout))::int), dur);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.attendance_lateness(uuid, uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;