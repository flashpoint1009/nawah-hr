CREATE TABLE public.op_commission_plans(tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id),model text NOT NULL CHECK(model IN ('tiers','kpi','collection','split')),config jsonb NOT NULL CHECK(jsonb_typeof(config)='object'),updated_by uuid NOT NULL REFERENCES public.profiles(id),updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_commission_plans TO authenticated; GRANT ALL ON public.op_commission_plans TO service_role;
ALTER TABLE public.op_commission_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY commission_plans_read ON public.op_commission_plans FOR SELECT TO authenticated USING(tenant_id=public.current_tenant_id() AND public.op_screen('/sales') AND (public.op_manager() OR public.is_master(auth.uid())));
CREATE POLICY commission_plans_module ON public.op_commission_plans AS RESTRICTIVE FOR ALL TO authenticated USING(public.tenant_has_feature(tenant_id,'sales')) WITH CHECK(public.tenant_has_feature(tenant_id,'sales'));
CREATE OR REPLACE FUNCTION public.op_save_commission_plan(_model text,_config jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid := public.current_tenant_id();
BEGIN
 IF t IS NULL OR NOT public.op_manager() OR public.is_master(auth.uid()) THEN RAISE EXCEPTION 'غير مسموح بتعديل خطة العمولات'; END IF;
 IF NOT public.tenant_has_feature(t,'sales') THEN RAISE EXCEPTION 'موديول المبيعات غير مفعل'; END IF;
 IF _model NOT IN ('tiers','kpi','collection','split') OR jsonb_typeof(_config)<>'object' THEN RAISE EXCEPTION 'خطة غير صالحة'; END IF;
 INSERT INTO public.op_commission_plans(tenant_id,model,config,updated_by) VALUES(t,_model,_config,auth.uid())
 ON CONFLICT(tenant_id) DO UPDATE SET model=EXCLUDED.model,config=EXCLUDED.config,updated_by=EXCLUDED.updated_by,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.op_save_commission_plan(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.op_save_commission_plan(text,jsonb) TO authenticated;