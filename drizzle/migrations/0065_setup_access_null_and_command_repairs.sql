CREATE OR REPLACE FUNCTION public.company_setup_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND NOT public.is_master(auth.uid()) AND (public.has_role(auth.uid(),'company_admin') OR public.has_role(auth.uid(),'hr_manager'))
 AND NOT (coalesce(public.my_company_blocked_screens(),'[]'::jsonb) ? '/settings')
 AND (public.my_screen_access() IS NULL OR public.my_screen_access()='null'::jsonb OR public.my_screen_access() ? '/settings')
 AND EXISTS(SELECT 1 FROM public.profiles p JOIN public.tenants t ON t.id=p.tenant_id WHERE p.id=auth.uid() AND p.is_active AND t.suspended_at IS NULL AND NOT t.is_platform AND p.tenant_id=public.current_tenant_id())
$$;
DO $$ DECLARE body text; BEGIN
 SELECT pg_get_functiondef('public.company_setup_command(jsonb,integer,text)'::regprocedure) INTO body;
 body:=replace(body,'access:=public.my_screen_access();','access:=nullif(public.my_screen_access(),''null''::jsonb);');
 body:=replace(body,'DELETE FROM public.hr_pay_plan_items WHERE plan_id=company_setup_command.plan_id','DELETE FROM public.hr_pay_plan_items AS pi WHERE pi.plan_id=company_setup_command.plan_id');
 EXECUTE body;
END $$;