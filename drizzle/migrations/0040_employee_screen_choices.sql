CREATE TABLE public.hr_screen_access (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 screens text[] NOT NULL DEFAULT '{}',
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hr_screen_access TO authenticated;
GRANT ALL ON public.hr_screen_access TO service_role;
ALTER TABLE public.hr_screen_access ENABLE ROW LEVEL SECURITY;
CREATE POLICY screen_access_read ON public.hr_screen_access FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id() AND (user_id = auth.uid() OR public.is_hr(auth.uid())));
CREATE OR REPLACE FUNCTION public.my_screen_access() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT COALESCE((SELECT to_jsonb(screens) FROM public.hr_screen_access WHERE user_id=auth.uid() AND tenant_id=public.current_tenant_id()), 'null'::jsonb) $$;
REVOKE ALL ON FUNCTION public.my_screen_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_screen_access() TO authenticated;
CREATE OR REPLACE FUNCTION public.save_staff_screen_access(_user_id uuid, _screens text[]) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _tenant uuid; _old jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role::text IN ('admin','company_admin','hr_manager')) THEN RAISE EXCEPTION 'غير مصرح بإدارة الصلاحيات'; END IF;
 _tenant := public.current_tenant_id();
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=_user_id AND tenant_id=_tenant) THEN RAISE EXCEPTION 'الموظف خارج نطاق الشركة'; END IF;
 IF _user_id=auth.uid() THEN RAISE EXCEPTION 'لا يمكنك تقييد شاشات حسابك بنفسك'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role::text IN ('admin','developer')) AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'مدير النظام فقط يدير هذا الحساب'; END IF;
 IF cardinality(_screens)>100 THEN RAISE EXCEPTION 'اختيارات غير صالحة'; END IF;
 SELECT to_jsonb(screens) INTO _old FROM public.hr_screen_access WHERE user_id=_user_id;
 IF _screens IS NULL THEN
  DELETE FROM public.hr_screen_access WHERE user_id=_user_id AND tenant_id=_tenant;
 ELSE
  INSERT INTO public.hr_screen_access(user_id,tenant_id,screens,updated_by) VALUES(_user_id,_tenant,_screens,auth.uid()) ON CONFLICT(user_id) DO UPDATE SET screens=excluded.screens,updated_by=excluded.updated_by,updated_at=now() WHERE hr_screen_access.tenant_id=_tenant;
 END IF;
 INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(_tenant,'hr_screen_access',_user_id,'set_screen_access',auth.uid(),jsonb_build_object('screens',_old),jsonb_build_object('screens',_screens));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.save_staff_screen_access(uuid,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_staff_screen_access(uuid,text[]) TO authenticated;
COMMENT ON TABLE public.hr_screen_access IS 'Presentation screen restrictions only; existing role/tenant/branch/subscription RLS remains authoritative and no selection grants data privileges.';