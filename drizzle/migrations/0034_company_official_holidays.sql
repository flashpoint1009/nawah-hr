CREATE TABLE public.hr_official_holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id(),
  holiday_date DATE NOT NULL,
  official_date DATE,
  name TEXT NOT NULL CHECK (length(btrim(name)) > 0),
  approved_by UUID DEFAULT auth.uid(),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, holiday_date)
);
COMMENT ON TABLE public.hr_official_holidays IS 'Company-approved official holidays: always paid, never deducted from salary.';
CREATE INDEX hr_official_holidays_tenant_date_idx ON public.hr_official_holidays (tenant_id, holiday_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_official_holidays TO authenticated;
GRANT ALL ON public.hr_official_holidays TO service_role;
ALTER TABLE public.hr_official_holidays ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tenant read official holidays" ON public.hr_official_holidays FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());
CREATE POLICY "hr manage official holidays" ON public.hr_official_holidays FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- A holiday inside a finalized payroll period cannot be added, moved or removed.
CREATE OR REPLACE FUNCTION public.check_holiday_not_locked()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') AND EXISTS (
    SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = OLD.tenant_id AND pr.status <> 'draft'
      AND OLD.holiday_date BETWEEN pr.period_start AND pr.period_end) THEN
    RAISE EXCEPTION 'لا يمكن تعديل العطلة: يوم % داخل مسير رواتب معتمد.', OLD.holiday_date;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') AND EXISTS (
    SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = NEW.tenant_id AND pr.status <> 'draft'
      AND NEW.holiday_date BETWEEN pr.period_start AND pr.period_end) THEN
    RAISE EXCEPTION 'لا يمكن اعتماد العطلة: يوم % داخل مسير رواتب معتمد.', NEW.holiday_date;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  NEW.tenant_id := OLD.tenant_id;
  RETURN NEW;
EXCEPTION WHEN others THEN RAISE;
END $function$;

CREATE OR REPLACE FUNCTION public.check_holiday_not_locked_ins()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = NEW.tenant_id AND pr.status <> 'draft'
      AND NEW.holiday_date BETWEEN pr.period_start AND pr.period_end) THEN
    RAISE EXCEPTION 'لا يمكن اعتماد العطلة: يوم % داخل مسير رواتب معتمد.', NEW.holiday_date;
  END IF;
  RETURN NEW;
END $function$;

CREATE TRIGGER official_holiday_lock_ins BEFORE INSERT ON public.hr_official_holidays
  FOR EACH ROW EXECUTE FUNCTION public.check_holiday_not_locked_ins();
CREATE TRIGGER official_holiday_lock_upd BEFORE UPDATE OR DELETE ON public.hr_official_holidays
  FOR EACH ROW EXECUTE FUNCTION public.check_holiday_not_locked();
CREATE TRIGGER audit_official_holidays AFTER INSERT OR UPDATE OR DELETE ON public.hr_official_holidays
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();