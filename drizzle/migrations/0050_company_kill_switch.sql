ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS suspended_at timestamptz, ADD COLUMN IF NOT EXISTS suspend_reason text;

CREATE OR REPLACE FUNCTION public.current_tenant_id()
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT COALESCE(
  (SELECT s.tenant_id FROM public.hr_master_scope s WHERE s.user_id=auth.uid() AND public.is_master(auth.uid())),
  (SELECT p.tenant_id FROM public.profiles p JOIN public.tenants t ON t.id=p.tenant_id WHERE p.id=auth.uid() AND (t.suspended_at IS NULL OR public.is_master(auth.uid())))) $f$;

CREATE OR REPLACE FUNCTION public.my_company_suspension()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$ SELECT jsonb_build_object('name',t.name,'reason',t.suspend_reason,'at',t.suspended_at)
 FROM public.profiles p JOIN public.tenants t ON t.id=p.tenant_id
 WHERE p.id=auth.uid() AND t.suspended_at IS NOT NULL AND NOT public.is_master(auth.uid()) $f$;

CREATE OR REPLACE FUNCTION public.master_set_company_suspended(_tenant uuid, _suspended boolean, _reason text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$ BEGIN
  IF NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'master only'; END IF;
  IF _suspended AND coalesce(length(trim(_reason)),0) < 3 THEN RAISE EXCEPTION 'reason required'; END IF;
  UPDATE public.tenants SET suspended_at = CASE WHEN _suspended THEN now() ELSE NULL END,
    suspend_reason = CASE WHEN _suspended THEN trim(_reason) ELSE NULL END WHERE id=_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'company not found'; END IF;
  INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,new_data)
  VALUES (_tenant,'tenants',_tenant,CASE WHEN _suspended THEN 'suspend_company' ELSE 'resume_company' END,auth.uid(),jsonb_build_object('reason',_reason));
END $f$;
REVOKE ALL ON FUNCTION public.master_set_company_suspended(uuid,boolean,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.master_set_company_suspended(uuid,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_company_suspension() TO authenticated;