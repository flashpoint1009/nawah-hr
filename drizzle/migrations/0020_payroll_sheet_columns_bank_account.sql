-- Bank account per employee (shown in the payroll sheet and bank export).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_account text;
GRANT SELECT (bank_account), UPDATE (bank_account) ON public.profiles TO authenticated;

CREATE OR REPLACE VIEW public.profiles_access WITH (security_barrier = true) AS
 SELECT id, tenant_id, employee_code, full_name, job_title, department_id, department_name, shift_id, site_id, manager_id, pay_plan_id,
    hire_date, national_id, phone, personal_email, military_status, social_status, religion, education,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN base_salary ELSE 0::numeric END AS base_salary,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN non_taxable_salary ELSE 0::numeric END AS non_taxable_salary,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN insurance_wage ELSE 0::numeric END AS insurance_wage,
    insurance_number, pay_basis, hr_file_pending, hr_hidden, is_active, created_at,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN bank_account ELSE NULL::text END AS bank_account
   FROM profiles p
  WHERE id = auth.uid() OR tenant_id = current_tenant_id() AND (is_hr(auth.uid()) AND (NOT hr_hidden OR has_role(auth.uid(), 'admin'::app_role)) OR manager_id = auth.uid());

-- Payroll sheet detail per employee (same items as the Sales Navigator sheet).
ALTER TABLE public.payroll_entries
  ADD COLUMN IF NOT EXISTS worked_days numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS paid_days numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unpaid_days numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS absent_days numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS leave_days numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS late_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS early_leave_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS overtime_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_deductions numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonuses numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS purchases_deduction numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS medical_insurance numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS other_deductions numeric NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.payroll_entries.martyrs_fund IS 'DEPRECATED: martyrs fund removed from payroll by the company; always 0.';
COMMENT ON COLUMN public.payroll_entries.emergency_fund IS 'DEPRECATED: emergency fund removed from payroll by the company; always 0.';

-- Employees must only see their payslip once the run is finalized/paid (the other read policy already enforces it).
DROP POLICY IF EXISTS "Employees read own payslip entries" ON public.payroll_entries;