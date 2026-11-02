ALTER TABLE public.hr_pay_plans ADD COLUMN IF NOT EXISTS overtime_rest_rate numeric NOT NULL DEFAULT 2;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS contract_type text,
  ADD COLUMN IF NOT EXISTS contract_start date,
  ADD COLUMN IF NOT EXISTS contract_end date,
  ADD COLUMN IF NOT EXISTS probation_end date;

CREATE TABLE public.hr_hiring_checklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_key text NOT NULL,
  received boolean NOT NULL DEFAULT true,
  received_at date NOT NULL DEFAULT current_date,
  notes text,
  updated_by uuid,
  UNIQUE (user_id, item_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_hiring_checklist TO authenticated;
GRANT ALL ON public.hr_hiring_checklist TO service_role;
ALTER TABLE public.hr_hiring_checklist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "checklist hr" ON public.hr_hiring_checklist FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_id AND p.tenant_id = public.current_tenant_id()));
CREATE POLICY "checklist own read" ON public.hr_hiring_checklist FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY master_read_only_ins ON public.hr_hiring_checklist AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT public.is_master(auth.uid()));
CREATE POLICY master_read_only_upd ON public.hr_hiring_checklist AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT public.is_master(auth.uid()));
CREATE POLICY master_read_only_del ON public.hr_hiring_checklist AS RESTRICTIVE FOR DELETE TO authenticated USING (NOT public.is_master(auth.uid()));

CREATE TABLE public.hr_custody (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item text NOT NULL CHECK (length(btrim(item)) > 0),
  serial text,
  value numeric NOT NULL DEFAULT 0 CHECK (value >= 0),
  handed_at date NOT NULL DEFAULT current_date,
  returned_at date,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_custody TO authenticated;
GRANT ALL ON public.hr_custody TO service_role;
ALTER TABLE public.hr_custody ENABLE ROW LEVEL SECURITY;
CREATE POLICY "custody hr" ON public.hr_custody FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_id AND p.tenant_id = public.current_tenant_id()));
CREATE POLICY "custody own read" ON public.hr_custody FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY master_read_only_ins ON public.hr_custody AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT public.is_master(auth.uid()));
CREATE POLICY master_read_only_upd ON public.hr_custody AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT public.is_master(auth.uid()));
CREATE POLICY master_read_only_del ON public.hr_custody AS RESTRICTIVE FOR DELETE TO authenticated USING (NOT public.is_master(auth.uid()));
CREATE INDEX ON public.hr_custody (user_id);