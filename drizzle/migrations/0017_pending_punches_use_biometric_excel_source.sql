CREATE OR REPLACE FUNCTION public.attach_pending_punches(_profile uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pr record; code text; plain boolean; n integer := 0;
BEGIN
  SELECT id, tenant_id, employee_code, is_active INTO pr FROM public.profiles WHERE id = _profile;
  IF pr.id IS NULL OR NOT pr.is_active THEN RETURN 0; END IF;
  code := public.normalize_employee_code(pr.employee_code);
  IF code = '' THEN RETURN 0; END IF;
  plain := regexp_replace(trim(pr.employee_code), '^0+(?=\d)', '') = code;
  IF EXISTS (
    SELECT 1 FROM public.profiles o
    WHERE o.tenant_id = pr.tenant_id AND o.id <> pr.id AND o.is_active
      AND public.normalize_employee_code(o.employee_code) = code
      AND (NOT plain OR regexp_replace(trim(o.employee_code), '^0+(?=\d)', '') = code)
  ) THEN RETURN 0; END IF;

  INSERT INTO public.hr_attendance (tenant_id, user_id, date, status, check_in_at, check_out_at, source)
  SELECT pr.tenant_id, pr.id, pp.date, 'present',
         (pp.date + pp.check_in) AT TIME ZONE 'Africa/Cairo',
         CASE WHEN pp.check_out IS NULL THEN NULL ELSE (pp.date + pp.check_out) AT TIME ZONE 'Africa/Cairo' END,
         'biometric_excel'
  FROM public.hr_pending_punches pp
  WHERE pp.tenant_id = pr.tenant_id AND pp.employee_code = code
    AND NOT EXISTS (SELECT 1 FROM public.hr_attendance a WHERE a.user_id = pr.id AND a.date = pp.date)
    AND NOT EXISTS (SELECT 1 FROM public.attendance_month_locks l WHERE l.tenant_id = pr.tenant_id AND l.month_date = date_trunc('month', pp.date)::date);
  GET DIAGNOSTICS n = ROW_COUNT;

  DELETE FROM public.hr_pending_punches pp
  WHERE pp.tenant_id = pr.tenant_id AND pp.employee_code = code
    AND EXISTS (SELECT 1 FROM public.hr_attendance a WHERE a.user_id = pr.id AND a.date = pp.date);
  RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.attach_pending_punches(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_pending_punches(uuid) TO service_role;