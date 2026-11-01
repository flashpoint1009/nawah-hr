ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS is_platform boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS commercial_register text,
  ADD COLUMN IF NOT EXISTS tax_id text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS activity text;

DO $do$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables x ON x.table_schema=c.table_schema AND x.table_name=c.table_name AND x.table_type='BASE TABLE'
    WHERE c.table_schema='public' AND c.column_name='tenant_id'
      AND c.table_name NOT IN ('tenants','tenant_subscriptions','hr_company_screens','hr_master_scope','hr_audit_log','account_provisioning')
    UNION SELECT unnest(ARRAY['hr_pay_plan_items','payroll_entries','hr_advance_installments','hr_clearance_steps'])
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS master_read_only_ins ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS master_read_only_upd ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS master_read_only_del ON public.%I', t);
    EXECUTE format('CREATE POLICY master_read_only_ins ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT public.is_master(auth.uid()))', t);
    EXECUTE format('CREATE POLICY master_read_only_upd ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (NOT public.is_master(auth.uid()))', t);
    EXECUTE format('CREATE POLICY master_read_only_del ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (NOT public.is_master(auth.uid()))', t);
  END LOOP;
END $do$;

REVOKE EXECUTE ON FUNCTION public.master_governance_action(text,uuid,uuid,text,boolean,boolean,text) FROM authenticated, public;
REVOKE EXECUTE ON FUNCTION public.save_menu_layout(uuid,jsonb) FROM authenticated, public;