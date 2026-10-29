CREATE TABLE public.hr_punch_rules (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'company' CHECK (mode IN ('company','site','zone','anywhere','exempt')),
  site_id uuid REFERENCES public.hr_sites(id) ON DELETE SET NULL,
  zone_lat double precision,
  zone_lng double precision,
  zone_radius_m integer CHECK (zone_radius_m IS NULL OR zone_radius_m BETWEEN 50 AND 50000),
  updated_by uuid REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mode <> 'site' OR site_id IS NOT NULL),
  CHECK (mode <> 'zone' OR (zone_lat IS NOT NULL AND zone_lng IS NOT NULL AND zone_radius_m IS NOT NULL))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_punch_rules TO authenticated;
GRANT ALL ON public.hr_punch_rules TO service_role;
ALTER TABLE public.hr_punch_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant wall" ON public.hr_punch_rules AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());
CREATE POLICY "self read" ON public.hr_punch_rules FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "hr manage" ON public.hr_punch_rules FOR ALL TO authenticated
  USING (public.is_hr(auth.uid())) WITH CHECK (public.is_hr(auth.uid()));
CREATE OR REPLACE FUNCTION public.punch_rule_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = NEW.user_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'employee not in company';
  END IF;
  IF NEW.site_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM hr_sites WHERE id = NEW.site_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'site not in company';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER punch_rule_guard BEFORE INSERT OR UPDATE ON public.hr_punch_rules
  FOR EACH ROW EXECUTE FUNCTION public.punch_rule_guard();
CREATE TRIGGER punch_rule_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_punch_rules
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();