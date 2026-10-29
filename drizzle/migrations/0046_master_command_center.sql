ALTER TABLE public.payroll_settings ADD COLUMN trusted_device_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.registered_devices ALTER COLUMN status SET DEFAULT 'pending';
CREATE TABLE public.hr_emergency_overrides (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),user_id uuid NOT NULL REFERENCES public.profiles(id),day date NOT NULL DEFAULT (now() AT TIME ZONE 'Africa/Cairo')::date,kind text NOT NULL CHECK(kind IN ('location','late')),reason text NOT NULL,granted_by uuid NOT NULL REFERENCES public.profiles(id),created_at timestamptz NOT NULL DEFAULT now(),revoked_at timestamptz,UNIQUE(tenant_id,user_id,day,kind));
GRANT SELECT ON public.hr_emergency_overrides TO authenticated;
GRANT ALL ON public.hr_emergency_overrides TO service_role;
ALTER TABLE public.hr_emergency_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY emergency_read ON public.hr_emergency_overrides FOR SELECT TO authenticated USING(tenant_id=public.current_tenant_id() AND (user_id=auth.uid() OR public.is_master(auth.uid())));
CREATE INDEX master_audit_tenant_date ON public.hr_audit_log(tenant_id,created_at DESC);
CREATE POLICY device_master_update ON public.registered_devices AS RESTRICTIVE FOR UPDATE TO authenticated USING(public.is_master(auth.uid())) WITH CHECK(public.is_master(auth.uid()));
CREATE POLICY device_master_delete ON public.registered_devices AS RESTRICTIVE FOR DELETE TO authenticated USING(public.is_master(auth.uid()));
CREATE POLICY device_register_guard ON public.registered_devices AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid() AND tenant_id=public.current_tenant_id() AND status='pending' AND approved_at IS NULL);
CREATE OR REPLACE FUNCTION public.master_switch_company(_tenant uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'متاح لحساب master فقط'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=_tenant) THEN RAISE EXCEPTION 'الشركة غير موجودة'; END IF;
INSERT INTO public.hr_master_scope(user_id,tenant_id) VALUES(auth.uid(),_tenant) ON CONFLICT(user_id) DO UPDATE SET tenant_id=excluded.tenant_id;
INSERT INTO public.hr_audit_log(tenant_id,actor_id,table_name,row_id,action) VALUES(_tenant,auth.uid(),'hr_master_scope',auth.uid(),'switch_company'); END $$;
REVOKE ALL ON FUNCTION public.master_switch_company(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.master_switch_company(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.master_governance_action(_action text,_id uuid,_user uuid,_kind text,_approved boolean,_enabled boolean,_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid; result uuid; r public.payroll_runs%ROWTYPE; oldrow jsonb; day_now date := (now() AT TIME ZONE 'Africa/Cairo')::date;
BEGIN
IF NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'متاح لحساب master فقط'; END IF;
t:=public.current_tenant_id();
IF length(trim(coalesce(_reason,'')))<3 OR length(_reason)>500 THEN RAISE EXCEPTION 'سبب العملية إلزامي'; END IF;
IF _action='emergency' THEN
 IF _kind NOT IN ('location','late') OR _kind IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user AND tenant_id=t AND is_active) THEN RAISE EXCEPTION 'الموظف أو نوع التصريح غير صالح'; END IF;
 PERFORM 1 FROM public.payroll_runs WHERE tenant_id=t AND day_now BETWEEN period_start AND period_end FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.payroll_runs WHERE tenant_id=t AND status<>'draft' AND day_now BETWEEN period_start AND period_end) OR EXISTS(SELECT 1 FROM public.attendance_month_locks WHERE tenant_id=t AND month_date=date_trunc('month',day_now)::date) THEN RAISE EXCEPTION 'اليوم داخل فترة مقفلة'; END IF;
 INSERT INTO public.hr_emergency_overrides(tenant_id,user_id,day,kind,reason,granted_by) VALUES(t,_user,day_now,_kind,trim(_reason),auth.uid()) ON CONFLICT(tenant_id,user_id,day,kind) DO UPDATE SET reason=excluded.reason,granted_by=excluded.granted_by,created_at=now(),revoked_at=NULL RETURNING id INTO result;
 IF _kind='late' THEN UPDATE public.hr_attendance SET late_minutes=0,edit_reason=trim(_reason)||' [master '||result::text||']' WHERE tenant_id=t AND user_id=_user AND date=day_now AND late_minutes>0; END IF;
ELSIF _action='revoke_emergency' THEN
 SELECT to_jsonb(e) INTO oldrow FROM public.hr_emergency_overrides e WHERE id=_id AND tenant_id=t FOR UPDATE;
 IF oldrow IS NULL THEN RAISE EXCEPTION 'التصريح غير موجود'; END IF;
 IF oldrow->>'kind'='late' THEN RAISE EXCEPTION 'تبرير التأخير المسجل يصحح عبر تعديل الحضور ولا يلغى بصمت'; END IF;
 UPDATE public.hr_emergency_overrides SET revoked_at=now() WHERE id=_id AND tenant_id=t; result:=_id;
ELSIF _action='device' THEN
 SELECT to_jsonb(d) INTO oldrow FROM public.registered_devices d WHERE id=_id AND tenant_id=t FOR UPDATE;
 IF oldrow IS NULL OR _approved IS NULL THEN RAISE EXCEPTION 'الجهاز غير موجود'; END IF;
 IF _approved THEN UPDATE public.registered_devices SET status='rejected',approved_at=NULL WHERE user_id=(oldrow->>'user_id')::uuid AND tenant_id=t AND id<>_id AND status='approved'; END IF;
 UPDATE public.registered_devices SET status=CASE WHEN _approved THEN 'approved' ELSE 'rejected' END,approved_at=CASE WHEN _approved THEN now() ELSE NULL END WHERE id=_id AND tenant_id=t; result:=_id;
ELSIF _action='device_policy' THEN
 IF _enabled IS NULL THEN RAISE EXCEPTION 'حدد حالة الحماية'; END IF;
 SELECT to_jsonb(s) INTO oldrow FROM public.payroll_settings s WHERE tenant_id=t FOR UPDATE;
 INSERT INTO public.payroll_settings(tenant_id,trusted_device_required,updated_by) VALUES(t,_enabled,auth.uid()) ON CONFLICT(tenant_id) DO UPDATE SET trusted_device_required=excluded.trusted_device_required,updated_by=auth.uid(),updated_at=now(); result:=t;
ELSIF _action='reopen' THEN
 SELECT * INTO r FROM public.payroll_runs WHERE id=_id AND tenant_id=t FOR UPDATE;
 IF r.id IS NULL OR r.status<>'finalized' THEN RAISE EXCEPTION 'يسمح بإعادة المعتمد غير المدفوع فقط'; END IF;
 oldrow:=to_jsonb(r); PERFORM set_config('nawah.master_reopen','on',true);
 UPDATE public.payroll_runs SET status='draft',finalized_at=NULL WHERE id=r.id;
 UPDATE public.hr_advance_installments SET status='pending',payroll_run_id=NULL,settled_at=NULL WHERE payroll_run_id=r.id AND status='deducted';
 DELETE FROM public.attendance_month_locks l WHERE l.tenant_id=t AND l.month_date BETWEEN date_trunc('month',r.period_start)::date AND date_trunc('month',r.period_end)::date AND NOT EXISTS(SELECT 1 FROM public.payroll_runs p WHERE p.tenant_id=t AND p.status<>'draft' AND p.period_start<(l.month_date+interval '1 month')::date AND p.period_end>=l.month_date);
 PERFORM set_config('nawah.master_reopen','',true); result:=r.id;
ELSE RAISE EXCEPTION 'عملية غير صالحة'; END IF;
INSERT INTO public.hr_audit_log(tenant_id,actor_id,table_name,row_id,action,old_data,new_data) VALUES(t,auth.uid(),'master_governance',result,_action,oldrow,jsonb_build_object('reason',trim(_reason),'user_id',_user,'kind',_kind,'approved',_approved,'enabled',_enabled));
RETURN result; END $$;
REVOKE ALL ON FUNCTION public.master_governance_action(text,uuid,uuid,text,boolean,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.master_governance_action(text,uuid,uuid,text,boolean,boolean,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.master_payroll_status_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF OLD.status='paid' AND NEW.status IS DISTINCT FROM OLD.status THEN RAISE EXCEPTION 'لا يمكن إعادة مسير مدفوع'; END IF;
IF OLD.status='finalized' AND NEW.status='draft' AND (NOT public.is_master(auth.uid()) OR coalesce(current_setting('nawah.master_reopen',true),'')<>'on') THEN RAISE EXCEPTION 'إعادة المراجعة من مركز master فقط'; END IF;
RETURN NEW; END $$;
CREATE TRIGGER master_payroll_status_guard BEFORE UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION public.master_payroll_status_guard();
CREATE OR REPLACE FUNCTION public.master_late_exception() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF EXISTS(SELECT 1 FROM public.hr_emergency_overrides WHERE tenant_id=NEW.tenant_id AND user_id=NEW.user_id AND day=NEW.date AND day=(now() AT TIME ZONE 'Africa/Cairo')::date AND kind='late' AND revoked_at IS NULL) THEN NEW.late_minutes:=0; END IF;
RETURN NEW; END $$;
CREATE TRIGGER zzz_master_late_exception BEFORE INSERT OR UPDATE ON public.hr_attendance FOR EACH ROW EXECUTE FUNCTION public.master_late_exception();