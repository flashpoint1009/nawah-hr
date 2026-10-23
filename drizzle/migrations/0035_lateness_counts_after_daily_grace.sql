CREATE OR REPLACE FUNCTION public.attendance_lateness(_tenant uuid, _user uuid, _in timestamptz, _out timestamptz,
  OUT late integer, OUT early integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.hr_shifts%ROWTYPE; s public.payroll_settings%ROWTYPE; cin time; cout time; raw int; grace int;
BEGIN
  late := NULL; early := NULL;
  IF _in IS NULL THEN RETURN; END IF;
  s := public.effective_settings(_tenant, _user);
  SELECT h.* INTO sh FROM public.hr_shifts h JOIN public.profiles p ON p.id = _user
    WHERE h.id = COALESCE(p.shift_id, s.default_shift_id) AND h.tenant_id = _tenant;
  IF sh.id IS NULL THEN RETURN; END IF;
  cin := (_in AT TIME ZONE 'Africa/Cairo')::time;
  raw := GREATEST(0, (extract(hour FROM cin) * 60 + extract(minute FROM cin))::int
                   - (extract(hour FROM sh.start_time) * 60 + extract(minute FROM sh.start_time))::int);
  grace := CASE WHEN COALESCE(s.late_grace_mode, 'daily_monthly') IN ('daily','daily_monthly') THEN COALESCE(sh.grace_minutes, 0) ELSE 0 END;
  -- Lateness is counted from the end of the daily grace (09:00 + 15 → 09:17 = 2 minutes).
  late := GREATEST(0, raw - grace);
  early := 0;
  IF _out IS NOT NULL AND NOT sh.is_overnight THEN
    cout := (_out AT TIME ZONE 'Africa/Cairo')::time;
    early := GREATEST(0, (extract(hour FROM sh.end_time) * 60 + extract(minute FROM sh.end_time))::int
                      - (extract(hour FROM cout) * 60 + extract(minute FROM cout))::int);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.attendance_lateness(uuid, uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

-- Recompute stored lateness for open days (not manual edits, not locked months, not finalized payroll).
SELECT set_config('nawah.system_calc', 'on', true);
WITH calc AS (
  SELECT a.id, l.late, l.early
  FROM public.hr_attendance a
  CROSS JOIN LATERAL public.attendance_lateness(a.tenant_id, a.user_id, a.check_in_at, a.check_out_at) l
  WHERE a.source <> 'manual_override' AND a.status = 'present' AND a.check_in_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.attendance_month_locks ml WHERE ml.tenant_id = a.tenant_id AND ml.month_date = date_trunc('month', a.date)::date)
    AND NOT EXISTS (SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = a.tenant_id AND pr.status <> 'draft' AND a.date BETWEEN pr.period_start AND pr.period_end)
)
UPDATE public.hr_attendance a SET late_minutes = c.late, early_leave_minutes = c.early
FROM calc c
WHERE a.id = c.id AND c.late IS NOT NULL
  AND (a.late_minutes IS DISTINCT FROM c.late OR a.early_leave_minutes IS DISTINCT FROM c.early);
SELECT set_config('nawah.system_calc', '', true);