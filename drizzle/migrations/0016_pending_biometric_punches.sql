CREATE OR REPLACE FUNCTION public.normalize_employee_code(_c text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(trim(coalesce(_c, '')), '\.0+$', ''), '^emp-?', '', 'i'), '^0+(?=\d)', '')
$$;

CREATE TABLE public.hr_pending_punches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  employee_code text NOT NULL,
  date date NOT NULL,
  check_in time NOT NULL,
  check_out time,
  punches integer NOT NULL DEFAULT 1,
  source_file text,
  imported_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, employee_code, date)
);
COMMENT ON TABLE public.hr_pending_punches IS 'Fingerprint days whose employee code had no matching employee at import; attached automatically when that employee is added.';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_pending_punches TO authenticated;
GRANT ALL ON public.hr_pending_punches TO service_role;
ALTER TABLE public.hr_pending_punches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pending punches hr" ON public.hr_pending_punches FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Store unmatched days from an import; repeated uploads merge first/last punch.
CREATE OR REPLACE FUNCTION public.store_pending_punches(_rows jsonb, _file text)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE t uuid := public.current_tenant_id(); n integer;
BEGIN
  IF t IS NULL OR NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مسموح'; END IF;
  INSERT INTO public.hr_pending_punches AS p (tenant_id, employee_code, date, check_in, check_out, punches, source_file, imported_by)
  SELECT t, public.normalize_employee_code(r->>'code'), (r->>'date')::date, (r->>'check_in')::time,
         NULLIF(r->>'check_out', '')::time, greatest(coalesce((r->>'punches')::int, 1), 1), left(_file, 200), auth.uid()
  FROM jsonb_array_elements(_rows) r
  WHERE public.normalize_employee_code(r->>'code') <> ''
  ON CONFLICT (tenant_id, employee_code, date) DO UPDATE SET
    check_in = least(p.check_in, EXCLUDED.check_in),
    check_out = NULLIF(greatest(coalesce(p.check_out, p.check_in), coalesce(EXCLUDED.check_out, EXCLUDED.check_in)), least(p.check_in, EXCLUDED.check_in)),
    punches = greatest(p.punches, EXCLUDED.punches),
    source_file = EXCLUDED.source_file,
    updated_at = now();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.store_pending_punches(jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.store_pending_punches(jsonb, text) TO authenticated;

-- Move a profile's pending days into attendance (skips recorded days and locked months).
CREATE OR REPLACE FUNCTION public.attach_pending_punches(_profile uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pr record; code text; plain boolean; n integer := 0;
BEGIN
  SELECT id, tenant_id, employee_code, is_active INTO pr FROM public.profiles WHERE id = _profile;
  IF pr.id IS NULL OR NOT pr.is_active THEN RETURN 0; END IF;
  code := public.normalize_employee_code(pr.employee_code);
  IF code = '' THEN RETURN 0; END IF;
  plain := regexp_replace(trim(pr.employee_code), '^0+(?=\d)', '') = code;
  -- Same rule as the import screen: a unique match, or the only plain-number code wins.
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
         'biometric_import'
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

CREATE OR REPLACE FUNCTION public.profiles_attach_pending_punches()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_active THEN
    BEGIN
      PERFORM public.attach_pending_punches(NEW.id);
    EXCEPTION WHEN others THEN
      RAISE WARNING 'attach_pending_punches failed for %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.profiles_attach_pending_punches() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_attach_pending_punches
AFTER INSERT OR UPDATE OF employee_code, is_active ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.profiles_attach_pending_punches();

-- HR "link now": re-run matching for every active employee in the caller's company.
CREATE OR REPLACE FUNCTION public.relink_pending_punches()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uuid := public.current_tenant_id(); r record; n integer := 0;
BEGIN
  IF t IS NULL OR NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مسموح'; END IF;
  FOR r IN
    SELECT p.id FROM public.profiles p
    WHERE p.tenant_id = t AND p.is_active
      AND EXISTS (SELECT 1 FROM public.hr_pending_punches pp WHERE pp.tenant_id = t AND pp.employee_code = public.normalize_employee_code(p.employee_code))
  LOOP
    n := n + public.attach_pending_punches(r.id);
  END LOOP;
  RETURN n;
END; $$;
REVOKE ALL ON FUNCTION public.relink_pending_punches() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.relink_pending_punches() TO authenticated;