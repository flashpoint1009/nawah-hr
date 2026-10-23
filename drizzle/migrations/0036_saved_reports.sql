CREATE TABLE public.hr_saved_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  report_type text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_saved_reports TO authenticated;
GRANT ALL ON public.hr_saved_reports TO service_role;
ALTER TABLE public.hr_saved_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hr reads company saved reports" ON public.hr_saved_reports FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "hr creates company saved reports" ON public.hr_saved_reports FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()) AND created_by = auth.uid());
CREATE POLICY "hr deletes company saved reports" ON public.hr_saved_reports FOR DELETE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));