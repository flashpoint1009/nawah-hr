ALTER TABLE public.hr_notifications ADD COLUMN payroll_run_id uuid REFERENCES public.payroll_runs(id);
CREATE UNIQUE INDEX hr_notifications_payroll_recipient_once ON public.hr_notifications(payroll_run_id, recipient_id) WHERE payroll_run_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.notify_payroll_finalized() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'finalized' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.hr_notifications(tenant_id,recipient_id,audience,kind,title,body,ref_user_id,payroll_run_id)
    SELECT NEW.tenant_id,e.user_id,'user','payroll_finalized','قسيمة راتبك جاهزة','تم اعتماد راتب الفترة ' || NEW.period_start::text || ' — ' || NEW.period_end::text,e.user_id,NEW.id
    FROM public.payroll_entries e JOIN public.profiles p ON p.id=e.user_id AND p.tenant_id=NEW.tenant_id
    WHERE e.payroll_run_id=NEW.id AND e.tenant_id=NEW.tenant_id AND p.is_active IS DISTINCT FROM false AND NOT coalesce(p.hr_hidden,false)
      AND public.tenant_has_feature(NEW.tenant_id,'payroll') AND public.plan_notification_allowed(NEW.tenant_id,e.user_id)
    ON CONFLICT (payroll_run_id,recipient_id) WHERE payroll_run_id IS NOT NULL DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_payroll_finalized() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.notify_payroll_finalized() TO service_role;
CREATE TRIGGER notify_payroll_finalized AFTER UPDATE OF status ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION public.notify_payroll_finalized();