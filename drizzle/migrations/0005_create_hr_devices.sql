CREATE TABLE public.hr_devices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  site_id uuid references public.hr_sites(id),
  name text not null,
  serial text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_devices TO authenticated;
GRANT ALL ON public.hr_devices TO service_role;
ALTER TABLE public.hr_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant read hr_devices" ON public.hr_devices FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id());
CREATE POLICY "hr write hr_devices" ON public.hr_devices FOR ALL TO authenticated USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())) WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));