CREATE OR REPLACE FUNCTION public.master_device_policy_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF auth.uid() IS NOT NULL AND ((TG_OP='UPDATE' AND NEW.trusted_device_required IS DISTINCT FROM OLD.trusted_device_required) OR (TG_OP='INSERT' AND NEW.trusted_device_required)) AND NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'حماية الهواتف متاحة لحساب master فقط'; END IF; RETURN NEW; END $$;
CREATE TRIGGER master_device_policy_guard BEFORE INSERT OR UPDATE ON public.payroll_settings FOR EACH ROW EXECUTE FUNCTION public.master_device_policy_guard();
CREATE OR REPLACE FUNCTION public.master_device_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NEW.status IS DISTINCT FROM OLD.status THEN
 IF NEW.status='approved' THEN
  PERFORM 1 FROM public.profiles WHERE id=NEW.user_id FOR UPDATE;
  UPDATE public.registered_devices SET status='rejected',approved_at=NULL WHERE user_id=NEW.user_id AND tenant_id=NEW.tenant_id AND id<>NEW.id AND status='approved';
 END IF;
 INSERT INTO public.hr_audit_log(tenant_id,actor_id,table_name,row_id,action,old_data,new_data) VALUES(NEW.tenant_id,auth.uid(),'registered_devices',NEW.id,'device_status',to_jsonb(OLD),to_jsonb(NEW));
END IF; RETURN NEW; END $$;
CREATE TRIGGER master_device_audit BEFORE UPDATE ON public.registered_devices FOR EACH ROW EXECUTE FUNCTION public.master_device_audit();
REVOKE INSERT,UPDATE ON public.hr_master_scope FROM authenticated;