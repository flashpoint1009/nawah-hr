CREATE OR REPLACE FUNCTION public.governance_master_required() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.hr_master_account) $$;
REVOKE ALL ON FUNCTION public.governance_master_required() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.governance_master_required() TO authenticated,service_role;
ALTER POLICY master_punch_insert ON public.hr_punch_rules WITH CHECK(NOT public.governance_master_required() OR public.is_master(auth.uid()));
ALTER POLICY master_punch_update ON public.hr_punch_rules USING(NOT public.governance_master_required() OR public.is_master(auth.uid())) WITH CHECK(NOT public.governance_master_required() OR public.is_master(auth.uid()));
ALTER POLICY master_punch_delete ON public.hr_punch_rules USING(NOT public.governance_master_required() OR public.is_master(auth.uid()));
ALTER POLICY master_notification_insert ON public.hr_notification_rules WITH CHECK(NOT public.governance_master_required() OR public.is_master(auth.uid()));
ALTER POLICY master_notification_update ON public.hr_notification_rules USING(NOT public.governance_master_required() OR public.is_master(auth.uid())) WITH CHECK(NOT public.governance_master_required() OR public.is_master(auth.uid()));
ALTER POLICY master_notification_delete ON public.hr_notification_rules USING(NOT public.governance_master_required() OR public.is_master(auth.uid()));
CREATE OR REPLACE FUNCTION public.save_staff_screen_access(_user_id uuid,_screens text[]) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE t uuid; old_value jsonb; BEGIN
IF public.governance_master_required() THEN IF NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'متاح لحساب master فقط'; END IF;
ELSIF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role::text IN ('admin','company_admin','hr_manager')) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
t:=public.current_tenant_id(); IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user_id AND tenant_id=t) THEN RAISE EXCEPTION 'الموظف خارج نطاق الشركة'; END IF;
IF _user_id=auth.uid() THEN RAISE EXCEPTION 'لا يمكنك تقييد حسابك'; END IF;
IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role::text IN ('admin','developer')) AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'مدير النظام فقط يدير هذا الحساب'; END IF;
IF cardinality(_screens)>100 THEN RAISE EXCEPTION 'اختيارات غير صالحة'; END IF;
SELECT to_jsonb(screens) INTO old_value FROM public.hr_screen_access WHERE user_id=_user_id;
IF _screens IS NULL THEN DELETE FROM public.hr_screen_access WHERE user_id=_user_id AND tenant_id=t; ELSE INSERT INTO public.hr_screen_access(user_id,tenant_id,screens,updated_by) VALUES(_user_id,t,_screens,auth.uid()) ON CONFLICT(user_id) DO UPDATE SET screens=excluded.screens,updated_by=excluded.updated_by,updated_at=now() WHERE hr_screen_access.tenant_id=t; END IF;
INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(t,'hr_screen_access',_user_id,'set_screen_access',auth.uid(),jsonb_build_object('screens',old_value),jsonb_build_object('screens',_screens)); RETURN true; END $$;