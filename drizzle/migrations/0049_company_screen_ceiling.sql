CREATE TABLE public.hr_company_screens (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  blocked text[] NOT NULL DEFAULT '{}',
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hr_company_screens TO authenticated;
GRANT ALL ON public.hr_company_screens TO service_role;
ALTER TABLE public.hr_company_screens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant reads own ceiling" ON public.hr_company_screens FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() OR public.is_master(auth.uid()));

CREATE OR REPLACE FUNCTION public.my_company_blocked_screens()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT COALESCE((SELECT to_jsonb(blocked) FROM public.hr_company_screens WHERE tenant_id=public.current_tenant_id()), '[]'::jsonb) $$;

CREATE OR REPLACE FUNCTION public.save_company_screens(_tenant uuid, _blocked text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE old_value jsonb; BEGIN
IF NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'متاح لحساب master فقط'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=_tenant) THEN RAISE EXCEPTION 'شركة غير موجودة'; END IF;
IF cardinality(_blocked)>150 THEN RAISE EXCEPTION 'اختيارات غير صالحة'; END IF;
SELECT to_jsonb(blocked) INTO old_value FROM public.hr_company_screens WHERE tenant_id=_tenant;
INSERT INTO public.hr_company_screens(tenant_id,blocked,updated_by) VALUES(_tenant,COALESCE(_blocked,'{}'),auth.uid())
ON CONFLICT(tenant_id) DO UPDATE SET blocked=excluded.blocked,updated_by=excluded.updated_by,updated_at=now();
UPDATE public.hr_screen_access SET screens=ARRAY(SELECT s FROM unnest(screens) s WHERE s <> ALL(COALESCE(_blocked,'{}'))) WHERE tenant_id=_tenant;
INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(_tenant,'hr_company_screens',_tenant,'set_company_screens',auth.uid(),jsonb_build_object('blocked',old_value),jsonb_build_object('blocked',_blocked));
RETURN true; END $$;

CREATE OR REPLACE FUNCTION public.save_staff_screen_access(_user_id uuid, _screens text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE t uuid; old_value jsonb; is_m boolean; blk text[]; BEGIN
is_m := public.is_master(auth.uid());
IF NOT is_m AND NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role::text IN ('company_admin','hr_manager')) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
t:=public.current_tenant_id(); IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user_id AND tenant_id=t) THEN RAISE EXCEPTION 'الموظف خارج نطاق الشركة'; END IF;
IF _user_id=auth.uid() THEN RAISE EXCEPTION 'لا يمكنك تقييد حسابك'; END IF;
IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role::text IN ('admin','developer')) AND NOT is_m THEN RAISE EXCEPTION 'مدير النظام فقط يدير هذا الحساب'; END IF;
IF cardinality(_screens)>100 THEN RAISE EXCEPTION 'اختيارات غير صالحة'; END IF;
IF NOT is_m THEN
  IF _screens && ARRAY['settings:access','/companies'] THEN RAISE EXCEPTION 'هذه الشاشات حصرية لحساب master'; END IF;
  SELECT blocked INTO blk FROM public.hr_company_screens WHERE tenant_id=t;
  IF _screens && COALESCE(blk,'{}') THEN RAISE EXCEPTION 'شاشة مقفولة على مستوى الشركة'; END IF;
END IF;
SELECT to_jsonb(screens) INTO old_value FROM public.hr_screen_access WHERE user_id=_user_id;
IF _screens IS NULL THEN DELETE FROM public.hr_screen_access WHERE user_id=_user_id AND tenant_id=t; ELSE INSERT INTO public.hr_screen_access(user_id,tenant_id,screens,updated_by) VALUES(_user_id,t,_screens,auth.uid()) ON CONFLICT(user_id) DO UPDATE SET screens=excluded.screens,updated_by=excluded.updated_by,updated_at=now() WHERE hr_screen_access.tenant_id=t; END IF;
INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(t,'hr_screen_access',_user_id,'set_screen_access',auth.uid(),jsonb_build_object('screens',old_value),jsonb_build_object('screens',_screens)); RETURN true; END $function$;