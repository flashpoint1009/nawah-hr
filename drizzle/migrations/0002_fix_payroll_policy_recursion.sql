
CREATE OR REPLACE FUNCTION public.payroll_run_tenant(_run UUID) RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT tenant_id FROM public.payroll_runs WHERE id = _run $$;
CREATE OR REPLACE FUNCTION public.payroll_run_published(_run UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.payroll_runs WHERE id = _run AND status IN ('finalized','paid')) $$;
CREATE OR REPLACE FUNCTION public.user_in_payroll_run(_run UUID, _user UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.payroll_entries WHERE payroll_run_id = _run AND user_id = _user) $$;

DROP POLICY "runs employee read published" ON public.payroll_runs;
DROP POLICY "entries hr" ON public.payroll_entries;
DROP POLICY "entries own read" ON public.payroll_entries;

CREATE POLICY "runs employee read published" ON public.payroll_runs FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND status IN ('finalized','paid') AND public.user_in_payroll_run(id, auth.uid()));
CREATE POLICY "entries hr" ON public.payroll_entries FOR ALL TO authenticated
  USING (public.is_hr(auth.uid()) AND public.payroll_run_tenant(payroll_run_id) = public.current_tenant_id())
  WITH CHECK (public.is_hr(auth.uid()) AND public.payroll_run_tenant(payroll_run_id) = public.current_tenant_id());
CREATE POLICY "entries own read" ON public.payroll_entries FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.payroll_run_published(payroll_run_id));
