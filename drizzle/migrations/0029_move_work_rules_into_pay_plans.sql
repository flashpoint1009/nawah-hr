-- Pay plans now carry their own attendance / penalty / leave rules. NULL = same as the company settings.
ALTER TABLE public.hr_pay_plans
  ADD COLUMN IF NOT EXISTS weekend_days smallint[],
  ADD COLUMN IF NOT EXISTS unrecorded_day_unpaid boolean,
  ADD COLUMN IF NOT EXISTS late_grace_mode text,
  ADD COLUMN IF NOT EXISTS late_monthly_grace_minutes smallint,
  ADD COLUMN IF NOT EXISTS early_leave_mode text,
  ADD COLUMN IF NOT EXISTS late_deduction_method text,
  ADD COLUMN IF NOT EXISTS late_tiers jsonb,
  ADD COLUMN IF NOT EXISTS default_shift_id uuid REFERENCES public.hr_shifts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS free_forgotten_punches smallint,
  ADD COLUMN IF NOT EXISTS forgotten_punch_penalty_days numeric,
  ADD COLUMN IF NOT EXISTS annual_eligibility_months smallint,
  ADD COLUMN IF NOT EXISTS annual_monthly_accrual numeric,
  ADD COLUMN IF NOT EXISTS annual_monthly_limit numeric,
  ADD COLUMN IF NOT EXISTS annual_borrow_limit numeric,
  ADD COLUMN IF NOT EXISTS annual_min_days_per_request smallint,
  ADD COLUMN IF NOT EXISTS annual_max_days_per_request smallint,
  ADD COLUMN IF NOT EXISTS annual_notice_days smallint,
  ADD COLUMN IF NOT EXISTS casual_max_consecutive smallint,
  ADD COLUMN IF NOT EXISTS casual_max_per_year smallint,
  ADD COLUMN IF NOT EXISTS casual_auto_approve boolean;

ALTER TABLE public.hr_pay_plans ADD CONSTRAINT hr_pay_plans_rule_ranges CHECK (
  (weekend_days IS NULL OR (weekend_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[] AND cardinality(weekend_days) <= 3))
  AND (late_grace_mode IS NULL OR late_grace_mode IN ('none','daily','monthly','daily_monthly'))
  AND (early_leave_mode IS NULL OR early_leave_mode IN ('with_late','separate','ignore'))
  AND (late_deduction_method IS NULL OR late_deduction_method IN ('minutes','tiers'))
  AND (late_monthly_grace_minutes IS NULL OR late_monthly_grace_minutes BETWEEN 0 AND 600)
  AND (late_tiers IS NULL OR (jsonb_typeof(late_tiers) = 'array' AND jsonb_array_length(late_tiers) BETWEEN 1 AND 6))
  AND (free_forgotten_punches IS NULL OR free_forgotten_punches BETWEEN 0 AND 31)
  AND (forgotten_punch_penalty_days IS NULL OR forgotten_punch_penalty_days BETWEEN 0 AND 3)
  AND (annual_eligibility_months IS NULL OR annual_eligibility_months BETWEEN 0 AND 24)
  AND (annual_monthly_accrual IS NULL OR annual_monthly_accrual BETWEEN 0 AND 5)
  AND (annual_monthly_limit IS NULL OR annual_monthly_limit BETWEEN 0 AND 31)
  AND (annual_borrow_limit IS NULL OR annual_borrow_limit BETWEEN 0 AND 30)
  AND (annual_min_days_per_request IS NULL OR annual_min_days_per_request BETWEEN 1 AND 30)
  AND (annual_max_days_per_request IS NULL OR annual_max_days_per_request BETWEEN 0 AND 60)
  AND (annual_notice_days IS NULL OR annual_notice_days BETWEEN 0 AND 60)
  AND (casual_max_consecutive IS NULL OR casual_max_consecutive BETWEEN 0 AND 7)
  AND (casual_max_per_year IS NULL OR casual_max_per_year BETWEEN 0 AND 30)
);

-- Same default-shift and tier checks as the company settings.
CREATE OR REPLACE FUNCTION public.guard_pay_plan_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t jsonb;
BEGIN
  IF NEW.default_shift_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.hr_shifts WHERE id = NEW.default_shift_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'الوردية الافتراضية ليست من ورديات شركتك';
  END IF;
  IF NEW.late_tiers IS NOT NULL THEN
    FOR t IN SELECT * FROM jsonb_array_elements(NEW.late_tiers) LOOP
      IF jsonb_typeof(t->'days') <> 'number' OR (t->>'days')::numeric < 0 OR (t->>'days')::numeric > 3
         OR NOT (t ? 'up_to') OR (jsonb_typeof(t->'up_to') NOT IN ('number','null'))
         OR (jsonb_typeof(t->'up_to') = 'number' AND ((t->>'up_to')::numeric < 1 OR (t->>'up_to')::numeric > 600)) THEN
        RAISE EXCEPTION 'شرائح التأخير غير صحيحة';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_pay_plan_rules ON public.hr_pay_plans;
CREATE TRIGGER trg_guard_pay_plan_rules BEFORE INSERT OR UPDATE ON public.hr_pay_plans
  FOR EACH ROW EXECUTE FUNCTION public.guard_pay_plan_rules();

-- Effective rules = company settings with the employee's pay plan rules on top.
CREATE OR REPLACE FUNCTION public.effective_settings(_tenant uuid, _user uuid)
RETURNS public.payroll_settings LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.payroll_settings%ROWTYPE; w public.hr_pay_plans%ROWTYPE;
BEGIN
  SELECT * INTO s FROM public.payroll_settings WHERE tenant_id = _tenant;
  s.tenant_id := _tenant;
  SELECT pl.* INTO w FROM public.hr_pay_plans pl JOIN public.profiles p ON p.pay_plan_id = pl.id
    WHERE p.id = _user AND pl.tenant_id = _tenant;
  IF w.id IS NOT NULL THEN
    s.weekend_days := COALESCE(w.weekend_days, s.weekend_days);
    s.unrecorded_day_unpaid := COALESCE(w.unrecorded_day_unpaid, s.unrecorded_day_unpaid);
    s.late_grace_mode := COALESCE(w.late_grace_mode, s.late_grace_mode);
    s.late_monthly_grace_minutes := COALESCE(w.late_monthly_grace_minutes, s.late_monthly_grace_minutes);
    s.early_leave_mode := COALESCE(w.early_leave_mode, s.early_leave_mode);
    s.late_deduction_method := COALESCE(w.late_deduction_method, s.late_deduction_method);
    s.late_tiers := COALESCE(w.late_tiers, s.late_tiers);
    s.default_shift_id := COALESCE(w.default_shift_id, s.default_shift_id);
    s.free_forgotten_punches := COALESCE(w.free_forgotten_punches, s.free_forgotten_punches);
    s.forgotten_punch_penalty_days := COALESCE(w.forgotten_punch_penalty_days, s.forgotten_punch_penalty_days);
    s.annual_eligibility_months := COALESCE(w.annual_eligibility_months, s.annual_eligibility_months);
    s.annual_monthly_accrual := COALESCE(w.annual_monthly_accrual, s.annual_monthly_accrual);
    s.annual_monthly_limit := COALESCE(w.annual_monthly_limit, s.annual_monthly_limit);
    s.annual_borrow_limit := COALESCE(w.annual_borrow_limit, s.annual_borrow_limit);
    s.annual_min_days_per_request := COALESCE(w.annual_min_days_per_request, s.annual_min_days_per_request);
    s.annual_max_days_per_request := COALESCE(w.annual_max_days_per_request, s.annual_max_days_per_request);
    s.annual_notice_days := COALESCE(w.annual_notice_days, s.annual_notice_days);
    s.casual_max_consecutive := COALESCE(w.casual_max_consecutive, s.casual_max_consecutive);
    s.casual_max_per_year := COALESCE(w.casual_max_per_year, s.casual_max_per_year);
    s.casual_auto_approve := COALESCE(w.casual_auto_approve, s.casual_auto_approve);
  END IF;
  RETURN s;
END $$;
REVOKE ALL ON FUNCTION public.effective_settings(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Separate work policies are retired (rules live in pay plans).
COMMENT ON TABLE public.hr_work_policies IS 'DEPRECATED: rules moved into hr_pay_plans';
COMMENT ON COLUMN public.profiles.work_policy_id IS 'DEPRECATED: rules come from the pay plan (pay_plan_id)';
COMMENT ON COLUMN public.hr_departments.work_policy_id IS 'DEPRECATED: rules come from the pay plan';
COMMENT ON COLUMN public.hr_sites.work_policy_id IS 'DEPRECATED: rules come from the pay plan';
COMMENT ON FUNCTION public.employee_work_policy_id(uuid) IS 'DEPRECATED: unused, rules come from the pay plan';