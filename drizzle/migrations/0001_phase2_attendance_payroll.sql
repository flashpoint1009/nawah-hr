
-- Extra roles from the spec (kept on the existing protected roles table)
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'developer';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'company_admin';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'hr';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'factory_clerk';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'supervisor';
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.is_hr(_user_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id
    AND role::text IN ('admin','developer','company_admin','hr','hr_manager','hr_clerk'))
$$;

-- Devices
CREATE TABLE public.registered_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  device_fingerprint TEXT NOT NULL,
  device_model TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected')),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_fingerprint)
);

-- Pay plans
CREATE TABLE public.hr_pay_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  plan_no INTEGER NOT NULL,
  name TEXT NOT NULL,
  pay_basis TEXT NOT NULL DEFAULT 'attendance' CHECK (pay_basis IN ('attendance','monthly','hourly')),
  overtime_early BOOLEAN NOT NULL DEFAULT false,
  overtime_after BOOLEAN NOT NULL DEFAULT true,
  overtime_rate NUMERIC(4,2) NOT NULL DEFAULT 1.35,
  overtime_night_rate NUMERIC(4,2) NOT NULL DEFAULT 1.70,
  monthly_late_grace_minutes INTEGER NOT NULL DEFAULT 60,
  late_permissions_per_month INTEGER DEFAULT 2,
  late_deduction_enabled BOOLEAN NOT NULL DEFAULT true,
  late_deduction_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.0,
  absence_deduction_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.0,
  heavy_late_enabled BOOLEAN NOT NULL DEFAULT true,
  heavy_late_threshold_minutes INTEGER NOT NULL DEFAULT 120,
  heavy_late_unapproved_penalty NUMERIC(4,2) NOT NULL DEFAULT 0.5,
  attendance_exempt BOOLEAN NOT NULL DEFAULT false,
  social_insurance_enabled BOOLEAN NOT NULL DEFAULT true,
  medical_insurance_enabled BOOLEAN NOT NULL DEFAULT true,
  income_tax_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, plan_no)
);
CREATE TABLE public.hr_pay_plan_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.hr_pay_plans(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('earning','deduction')),
  label TEXT NOT NULL,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_percent BOOLEAN NOT NULL DEFAULT false
);
ALTER TABLE public.profiles ADD CONSTRAINT profiles_pay_plan_id_fkey FOREIGN KEY (pay_plan_id) REFERENCES public.hr_pay_plans(id);

-- Attendance
CREATE TABLE public.hr_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  date DATE NOT NULL,
  check_in_at TIMESTAMPTZ,
  check_out_at TIMESTAMPTZ,
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  check_out_lat DOUBLE PRECISION,
  check_out_lng DOUBLE PRECISION,
  late_minutes INTEGER NOT NULL DEFAULT 0,
  overtime_minutes INTEGER NOT NULL DEFAULT 0,
  early_leave_minutes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present','late','absent','leave','mission','holiday','off')),
  source TEXT NOT NULL DEFAULT 'mobile' CHECK (source IN ('mobile','biometric_excel','manual_override')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, date)
);
CREATE TABLE public.hr_forgotten_punches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  date DATE NOT NULL,
  punch_type TEXT NOT NULL CHECK (punch_type IN ('in','out','both')),
  adjusted_time TIME NOT NULL,
  monthly_sequence INTEGER NOT NULL,
  penalty_days NUMERIC(4,2) NOT NULL DEFAULT 0,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2 free forgotten punches per month, then 1 day penalty each (non-bypassable)
CREATE OR REPLACE FUNCTION public.set_forgotten_punch_sequence() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  SELECT COUNT(*) + 1 INTO NEW.monthly_sequence FROM public.hr_forgotten_punches
   WHERE user_id = NEW.user_id AND date_trunc('month', date) = date_trunc('month', NEW.date);
  NEW.penalty_days := CASE WHEN NEW.monthly_sequence <= 2 THEN 0 ELSE 1.0 END;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_forgotten_punch_sequence BEFORE INSERT ON public.hr_forgotten_punches
FOR EACH ROW EXECUTE FUNCTION public.set_forgotten_punch_sequence();

CREATE TABLE public.attendance_month_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  month_date DATE NOT NULL,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_by UUID NOT NULL REFERENCES public.profiles(id),
  UNIQUE (tenant_id, month_date)
);

CREATE OR REPLACE FUNCTION public.check_attendance_not_locked() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE m_date DATE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    m_date := date_trunc('month', OLD.date)::DATE;
    IF EXISTS (SELECT 1 FROM public.attendance_month_locks WHERE tenant_id = OLD.tenant_id AND month_date = m_date) THEN
      RAISE EXCEPTION 'Cannot modify attendance: Period % is locked by finalized payroll.', m_date;
    END IF;
    RETURN OLD;
  END IF;
  m_date := date_trunc('month', NEW.date)::DATE;
  IF EXISTS (SELECT 1 FROM public.attendance_month_locks WHERE tenant_id = NEW.tenant_id AND month_date = m_date) THEN
    RAISE EXCEPTION 'Cannot modify attendance: Period % is locked by finalized payroll.', m_date;
  END IF;
  IF TG_OP = 'UPDATE' AND date_trunc('month', OLD.date) <> date_trunc('month', NEW.date)
     AND EXISTS (SELECT 1 FROM public.attendance_month_locks WHERE tenant_id = OLD.tenant_id AND month_date = date_trunc('month', OLD.date)::DATE) THEN
    RAISE EXCEPTION 'Cannot modify attendance: original period is locked.';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_guard_attendance_lock BEFORE INSERT OR UPDATE OR DELETE ON public.hr_attendance
FOR EACH ROW EXECUTE FUNCTION public.check_attendance_not_locked();
CREATE TRIGGER trg_guard_forgotten_lock BEFORE INSERT OR UPDATE OR DELETE ON public.hr_forgotten_punches
FOR EACH ROW EXECUTE FUNCTION public.check_attendance_not_locked();

-- Advances & payroll
CREATE TABLE public.hr_advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount > 0),
  installments_count INTEGER NOT NULL CHECK (installments_count > 0),
  disbursed_at DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','disbursed','settled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE public.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL CHECK (period_end >= period_start),
  total_gross NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_net NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','finalized','paid')),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  finalized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE public.hr_advance_installments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advance_id UUID NOT NULL REFERENCES public.hr_advances(id) ON DELETE CASCADE,
  installment_no INTEGER NOT NULL,
  due_month DATE NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','deducted','waived')),
  payroll_run_id UUID REFERENCES public.payroll_runs(id),
  settled_at TIMESTAMPTZ,
  UNIQUE (advance_id, installment_no)
);
CREATE TABLE public.payroll_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  base_salary NUMERIC(10,2) NOT NULL,
  non_taxable_salary NUMERIC(10,2) NOT NULL,
  gross_salary NUMERIC(10,2) NOT NULL,
  overtime_earnings NUMERIC(10,2) NOT NULL DEFAULT 0,
  absence_deductions NUMERIC(10,2) NOT NULL DEFAULT 0,
  late_deductions NUMERIC(10,2) NOT NULL DEFAULT 0,
  advance_deduction NUMERIC(10,2) NOT NULL DEFAULT 0,
  social_insurance_emp NUMERIC(10,2) NOT NULL DEFAULT 0,
  social_insurance_comp NUMERIC(10,2) NOT NULL DEFAULT 0,
  income_tax NUMERIC(10,2) NOT NULL DEFAULT 0,
  martyrs_fund NUMERIC(10,2) NOT NULL DEFAULT 0,
  emergency_fund NUMERIC(10,2) NOT NULL DEFAULT 0,
  net_salary NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (payroll_run_id, user_id)
);

-- Finalized/paid runs are frozen: no entry changes
CREATE OR REPLACE FUNCTION public.guard_finalized_payroll() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE st TEXT;
BEGIN
  SELECT status INTO st FROM public.payroll_runs WHERE id = COALESCE(NEW.payroll_run_id, OLD.payroll_run_id);
  IF st IN ('finalized','paid') THEN
    RAISE EXCEPTION 'Payroll run is finalized and cannot be changed.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;
CREATE TRIGGER trg_guard_finalized_payroll BEFORE INSERT OR UPDATE OR DELETE ON public.payroll_entries
FOR EACH ROW EXECUTE FUNCTION public.guard_finalized_payroll();

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.registered_devices, public.hr_pay_plans, public.hr_pay_plan_items,
  public.hr_attendance, public.hr_forgotten_punches, public.attendance_month_locks, public.hr_advances,
  public.hr_advance_installments, public.payroll_runs, public.payroll_entries TO authenticated;
GRANT ALL ON public.registered_devices, public.hr_pay_plans, public.hr_pay_plan_items,
  public.hr_attendance, public.hr_forgotten_punches, public.attendance_month_locks, public.hr_advances,
  public.hr_advance_installments, public.payroll_runs, public.payroll_entries TO service_role;

ALTER TABLE public.registered_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_pay_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_pay_plan_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_forgotten_punches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_month_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_advance_installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_entries ENABLE ROW LEVEL SECURITY;

-- Devices: own read/register (pending), HR manage
CREATE POLICY "devices own read" ON public.registered_devices FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "devices own register" ON public.registered_devices FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending' AND tenant_id = public.current_tenant_id());
CREATE POLICY "devices hr" ON public.registered_devices FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Pay plans: tenant read, HR write
CREATE POLICY "plans read" ON public.hr_pay_plans FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id());
CREATE POLICY "plans hr" ON public.hr_pay_plans FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "plan items read" ON public.hr_pay_plan_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.hr_pay_plans p WHERE p.id = plan_id AND p.tenant_id = public.current_tenant_id()));
CREATE POLICY "plan items hr" ON public.hr_pay_plan_items FOR ALL TO authenticated
  USING (public.is_hr(auth.uid()) AND EXISTS (SELECT 1 FROM public.hr_pay_plans p WHERE p.id = plan_id AND p.tenant_id = public.current_tenant_id()))
  WITH CHECK (public.is_hr(auth.uid()) AND EXISTS (SELECT 1 FROM public.hr_pay_plans p WHERE p.id = plan_id AND p.tenant_id = public.current_tenant_id()));

-- Attendance: own + direct reports read, HR manage
CREATE POLICY "attendance read" ON public.hr_attendance FOR SELECT TO authenticated USING (
  user_id = auth.uid()
  OR (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid())
      OR EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = user_id AND pr.manager_id = auth.uid()))));
CREATE POLICY "attendance hr" ON public.hr_attendance FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

CREATE POLICY "forgotten read" ON public.hr_forgotten_punches FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())));
CREATE POLICY "forgotten hr" ON public.hr_forgotten_punches FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()) AND recorded_by = auth.uid());

CREATE POLICY "locks read" ON public.attendance_month_locks FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id());
CREATE POLICY "locks hr" ON public.attendance_month_locks FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()) AND locked_by = auth.uid());

-- Advances: employee requests own (pending), HR manage
CREATE POLICY "advances own read" ON public.hr_advances FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "advances own request" ON public.hr_advances FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending' AND disbursed_at IS NULL AND tenant_id = public.current_tenant_id());
CREATE POLICY "advances hr" ON public.hr_advances FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "installments read" ON public.hr_advance_installments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.hr_advances a WHERE a.id = advance_id
    AND (a.user_id = auth.uid() OR (a.tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())))));
CREATE POLICY "installments hr" ON public.hr_advance_installments FOR ALL TO authenticated
  USING (public.is_hr(auth.uid()) AND EXISTS (SELECT 1 FROM public.hr_advances a WHERE a.id = advance_id AND a.tenant_id = public.current_tenant_id()))
  WITH CHECK (public.is_hr(auth.uid()) AND EXISTS (SELECT 1 FROM public.hr_advances a WHERE a.id = advance_id AND a.tenant_id = public.current_tenant_id()));

-- Payroll: HR manage; employees see own entries only once finalized/paid
CREATE POLICY "runs hr" ON public.payroll_runs FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "runs employee read published" ON public.payroll_runs FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND status IN ('finalized','paid')
    AND EXISTS (SELECT 1 FROM public.payroll_entries e WHERE e.payroll_run_id = id AND e.user_id = auth.uid()));
CREATE POLICY "entries hr" ON public.payroll_entries FOR ALL TO authenticated
  USING (public.is_hr(auth.uid()) AND EXISTS (SELECT 1 FROM public.payroll_runs r WHERE r.id = payroll_run_id AND r.tenant_id = public.current_tenant_id()))
  WITH CHECK (public.is_hr(auth.uid()) AND EXISTS (SELECT 1 FROM public.payroll_runs r WHERE r.id = payroll_run_id AND r.tenant_id = public.current_tenant_id()));
CREATE POLICY "entries own read" ON public.payroll_entries FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.payroll_runs r WHERE r.id = payroll_run_id AND r.status IN ('finalized','paid')));

CREATE INDEX ON public.hr_attendance (tenant_id, date);
CREATE INDEX ON public.hr_forgotten_punches (user_id, date);
CREATE INDEX ON public.payroll_entries (user_id);
