-- Medical insurance amount per pay plan: fixed monthly amount or % of the basic salary.
ALTER TABLE public.hr_pay_plans
  ADD COLUMN IF NOT EXISTS medical_insurance_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS medical_insurance_is_percent boolean NOT NULL DEFAULT false;
ALTER TABLE public.hr_pay_plans ADD CONSTRAINT hr_pay_plans_medical_amount_check
  CHECK (medical_insurance_amount >= 0 AND (NOT medical_insurance_is_percent OR medical_insurance_amount <= 100));

-- An employee can only be linked to a pay plan of their own company.
CREATE OR REPLACE FUNCTION public.guard_profile_pay_plan_tenant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.pay_plan_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.hr_pay_plans WHERE id = NEW.pay_plan_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'خطة الأجور ليست من خطط شركتك';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_profile_pay_plan_tenant ON public.profiles;
CREATE TRIGGER trg_guard_profile_pay_plan_tenant BEFORE INSERT OR UPDATE OF pay_plan_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_pay_plan_tenant();