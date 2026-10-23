-- Named work policies (weekend, lateness, penalties, leave) linked to departments, branches or employees.
CREATE TABLE public.hr_work_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  weekend_days smallint[] NOT NULL DEFAULT '{5}',
  unrecorded_day_unpaid boolean NOT NULL DEFAULT true,
  late_grace_mode text NOT NULL DEFAULT 'daily_monthly',
  late_monthly_grace_minutes smallint NOT NULL DEFAULT 60,
  early_leave_mode text NOT NULL DEFAULT 'with_late',
  late_deduction_method text NOT NULL DEFAULT 'minutes',
  late_tiers jsonb NOT NULL DEFAULT '[{"up_to":30,"days":0.25},{"up_to":60,"days":0.5},{"up_to":null,"days":1}]'::jsonb,
  default_shift_id uuid REFERENCES public.hr_shifts(id) ON DELETE SET NULL,
  free_forgotten_punches smallint NOT NULL DEFAULT 2,
  forgotten_punch_penalty_days numeric NOT NULL DEFAULT 1,
  annual_eligibility_months smallint NOT NULL DEFAULT 6,
  annual_monthly_accrual numeric NOT NULL DEFAULT 1.75,
  annual_monthly_limit numeric NOT NULL DEFAULT 2,
  annual_borrow_limit numeric NOT NULL DEFAULT 2,
  annual_min_days_per_request smallint NOT NULL DEFAULT 1,
  annual_max_days_per_request smallint NOT NULL DEFAULT 0,
  annual_notice_days smallint NOT NULL DEFAULT 0,
  casual_max_consecutive smallint NOT NULL DEFAULT 2,
  casual_max_per_year smallint NOT NULL DEFAULT 6,
  casual_auto_approve boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name),
  CONSTRAINT hr_work_policies_name_check CHECK (length(trim(name)) BETWEEN 2 AND 60),
  CONSTRAINT hr_work_policies_ranges CHECK (
    weekend_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[] AND cardinality(weekend_days) <= 3
    AND late_grace_mode IN ('none','daily','monthly','daily_monthly')
    AND early_leave_mode IN ('with_late','separate','ignore')
    AND late_deduction_method IN ('minutes','tiers')
    AND late_monthly_grace_minutes BETWEEN 0 AND 600
    AND jsonb_typeof(late_tiers) = 'array' AND jsonb_array_length(late_tiers) BETWEEN 1 AND 6
    AND free_forgotten_punches BETWEEN 0 AND 31 AND forgotten_punch_penalty_days BETWEEN 0 AND 3
    AND annual_eligibility_months BETWEEN 0 AND 24 AND annual_monthly_accrual BETWEEN 0 AND 5
    AND annual_monthly_limit BETWEEN 0 AND 31 AND annual_borrow_limit BETWEEN 0 AND 30
    AND annual_min_days_per_request BETWEEN 1 AND 30 AND annual_max_days_per_request BETWEEN 0 AND 60
    AND (annual_max_days_per_request = 0 OR annual_max_days_per_request >= annual_min_days_per_request)
    AND annual_notice_days BETWEEN 0 AND 60
    AND casual_max_consecutive BETWEEN 0 AND 7 AND casual_max_per_year BETWEEN 0 AND 30
    AND casual_max_consecutive <= casual_max_per_year
  )
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_work_policies TO authenticated;
GRANT ALL ON public.hr_work_policies TO service_role;
ALTER TABLE public.hr_work_policies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "work policies read" ON public.hr_work_policies FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());
CREATE POLICY "work policies hr insert" ON public.hr_work_policies FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "work policies hr update" ON public.hr_work_policies FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "work policies hr delete" ON public.hr_work_policies FOR DELETE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Same tier and default-shift checks as the company settings.
CREATE OR REPLACE FUNCTION public.guard_work_policy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t jsonb;
BEGIN
  IF NEW.default_shift_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.hr_shifts WHERE id = NEW.default_shift_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'الوردية الافتراضية ليست من ورديات شركتك';
  END IF;
  FOR t IN SELECT * FROM jsonb_array_elements(NEW.late_tiers) LOOP
    IF jsonb_typeof(t->'days') <> 'number' OR (t->>'days')::numeric < 0 OR (t->>'days')::numeric > 3
       OR NOT (t ? 'up_to') OR (jsonb_typeof(t->'up_to') NOT IN ('number','null'))
       OR (jsonb_typeof(t->'up_to') = 'number' AND ((t->>'up_to')::numeric < 1 OR (t->>'up_to')::numeric > 600)) THEN
      RAISE EXCEPTION 'شرائح التأخير غير صحيحة';
    END IF;
  END LOOP;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_work_policy BEFORE INSERT OR UPDATE ON public.hr_work_policies
  FOR EACH ROW EXECUTE FUNCTION public.guard_work_policy();
CREATE TRIGGER audit_work_policies AFTER INSERT OR UPDATE OR DELETE ON public.hr_work_policies
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

-- Links (all optional). Priority: employee > department (nearest up the tree) > branch > company settings.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS work_policy_id uuid REFERENCES public.hr_work_policies(id) ON DELETE SET NULL;
ALTER TABLE public.hr_departments ADD COLUMN IF NOT EXISTS work_policy_id uuid REFERENCES public.hr_work_policies(id) ON DELETE SET NULL;
ALTER TABLE public.hr_sites ADD COLUMN IF NOT EXISTS work_policy_id uuid REFERENCES public.hr_work_policies(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.guard_work_policy_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.work_policy_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.hr_work_policies WHERE id = NEW.work_policy_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'سياسة العمل ليست من سياسات شركتك';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_work_policy_link BEFORE INSERT OR UPDATE OF work_policy_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_work_policy_link();
CREATE TRIGGER trg_guard_work_policy_link BEFORE INSERT OR UPDATE OF work_policy_id ON public.hr_departments
  FOR EACH ROW EXECUTE FUNCTION public.guard_work_policy_link();
CREATE TRIGGER trg_guard_work_policy_link BEFORE INSERT OR UPDATE OF work_policy_id ON public.hr_sites
  FOR EACH ROW EXECUTE FUNCTION public.guard_work_policy_link();

-- The employee list view exposes the employee's own policy link.
CREATE OR REPLACE VIEW public.profiles_access WITH (security_barrier = true) AS
 SELECT id, tenant_id, employee_code, full_name, job_title, department_id, department_name, shift_id, site_id, manager_id, pay_plan_id,
    hire_date, national_id, phone, personal_email, military_status, social_status, religion, education,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN base_salary ELSE 0::numeric END AS base_salary,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN non_taxable_salary ELSE 0::numeric END AS non_taxable_salary,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN insurance_wage ELSE 0::numeric END AS insurance_wage,
    insurance_number, pay_basis, hr_file_pending, hr_hidden, is_active, created_at,
    CASE WHEN tenant_has_feature(tenant_id, 'payroll'::text) THEN bank_account ELSE NULL::text END AS bank_account,
    work_policy_id
   FROM profiles p
  WHERE id = auth.uid() OR tenant_id = current_tenant_id() AND (is_hr(auth.uid()) AND (NOT hr_hidden OR has_role(auth.uid(), 'admin'::app_role)) OR manager_id = auth.uid());

-- Which policy applies to an employee.
CREATE OR REPLACE FUNCTION public.employee_work_policy_id(_user uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE up AS (
    SELECT d.id, d.parent_id, d.work_policy_id, 0 AS depth
      FROM public.hr_departments d JOIN public.profiles p ON p.department_id = d.id WHERE p.id = _user
    UNION ALL
    SELECT d.id, d.parent_id, d.work_policy_id, up.depth + 1
      FROM public.hr_departments d JOIN up ON d.id = up.parent_id WHERE up.depth < 20
  )
  SELECT COALESCE(
    (SELECT work_policy_id FROM public.profiles WHERE id = _user),
    (SELECT work_policy_id FROM up WHERE work_policy_id IS NOT NULL ORDER BY depth LIMIT 1),
    (SELECT s.work_policy_id FROM public.hr_sites s JOIN public.profiles p ON p.site_id = s.id WHERE p.id = _user)
  )
$$;

-- Company settings with the employee's policy applied on top (cycle, day divisor and hours stay company-wide).
CREATE OR REPLACE FUNCTION public.effective_settings(_tenant uuid, _user uuid)
RETURNS public.payroll_settings LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.payroll_settings%ROWTYPE; w public.hr_work_policies%ROWTYPE;
BEGIN
  SELECT * INTO s FROM public.payroll_settings WHERE tenant_id = _tenant;
  s.tenant_id := _tenant;
  SELECT * INTO w FROM public.hr_work_policies WHERE id = public.employee_work_policy_id(_user) AND tenant_id = _tenant;
  IF w.id IS NOT NULL THEN
    s.weekend_days := w.weekend_days; s.unrecorded_day_unpaid := w.unrecorded_day_unpaid;
    s.late_grace_mode := w.late_grace_mode; s.late_monthly_grace_minutes := w.late_monthly_grace_minutes;
    s.early_leave_mode := w.early_leave_mode; s.late_deduction_method := w.late_deduction_method; s.late_tiers := w.late_tiers;
    s.default_shift_id := COALESCE(w.default_shift_id, s.default_shift_id);
    s.free_forgotten_punches := w.free_forgotten_punches; s.forgotten_punch_penalty_days := w.forgotten_punch_penalty_days;
    s.annual_eligibility_months := w.annual_eligibility_months; s.annual_monthly_accrual := w.annual_monthly_accrual;
    s.annual_monthly_limit := w.annual_monthly_limit; s.annual_borrow_limit := w.annual_borrow_limit;
    s.annual_min_days_per_request := w.annual_min_days_per_request; s.annual_max_days_per_request := w.annual_max_days_per_request;
    s.annual_notice_days := w.annual_notice_days;
    s.casual_max_consecutive := w.casual_max_consecutive; s.casual_max_per_year := w.casual_max_per_year;
    s.casual_auto_approve := w.casual_auto_approve;
  END IF;
  RETURN s;
END $$;
REVOKE ALL ON FUNCTION public.employee_work_policy_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.effective_settings(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Database rules now read the employee's effective policy.
CREATE OR REPLACE FUNCTION public.set_forgotten_punch_sequence()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s public.payroll_settings%ROWTYPE; free_n INT; pen NUMERIC;
BEGIN
  s := public.effective_settings(NEW.tenant_id, NEW.user_id);
  free_n := COALESCE(s.free_forgotten_punches, 2); pen := COALESCE(s.forgotten_punch_penalty_days, 1.0);
  SELECT COUNT(*) + 1 INTO NEW.monthly_sequence FROM public.hr_forgotten_punches
   WHERE user_id = NEW.user_id AND date_trunc('month', date) = date_trunc('month', NEW.date);
  NEW.penalty_days := CASE WHEN NEW.monthly_sequence <= free_n THEN 0 ELSE pen END;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.attendance_lateness(_tenant uuid, _user uuid, _in timestamptz, _out timestamptz,
  OUT late integer, OUT early integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE sh public.hr_shifts%ROWTYPE; s public.payroll_settings%ROWTYPE; cin time; cout time; raw int; grace int;
BEGIN
  late := NULL; early := NULL;
  IF _in IS NULL THEN RETURN; END IF;
  s := public.effective_settings(_tenant, _user);
  SELECT h.* INTO sh FROM public.hr_shifts h JOIN public.profiles p ON p.id = _user
    WHERE h.id = COALESCE(p.shift_id, s.default_shift_id) AND h.tenant_id = _tenant;
  IF sh.id IS NULL THEN RETURN; END IF;
  cin := (_in AT TIME ZONE 'Africa/Cairo')::time;
  raw := GREATEST(0, (extract(hour FROM cin) * 60 + extract(minute FROM cin))::int
                   - (extract(hour FROM sh.start_time) * 60 + extract(minute FROM sh.start_time))::int);
  grace := CASE WHEN COALESCE(s.late_grace_mode, 'daily_monthly') IN ('daily','daily_monthly') THEN COALESCE(sh.grace_minutes, 0) ELSE 0 END;
  late := CASE WHEN raw > grace THEN raw ELSE 0 END;
  early := 0;
  IF _out IS NOT NULL AND NOT sh.is_overnight THEN
    cout := (_out AT TIME ZONE 'Africa/Cairo')::time;
    early := GREATEST(0, (extract(hour FROM sh.end_time) * 60 + extract(minute FROM sh.end_time))::int
                      - (extract(hour FROM cout) * 60 + extract(minute FROM cout))::int);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.attendance_lateness(uuid, uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.leave_before_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE hire DATE; eligible DATE; accrued NUMERIC; used NUMERIC; bal NUMERIC; casual_used NUMERIC; month_reserved NUMERIC;
  s public.payroll_settings%ROWTYPE;
  c_consec INT; c_year INT; a_months INT; a_accrual NUMERIC; a_limit NUMERIC; a_borrow NUMERIC;
  a_min INT; a_max INT; a_notice INT; c_auto BOOLEAN; retro BOOLEAN;
BEGIN
  s := public.effective_settings(NEW.tenant_id, NEW.user_id);
  c_consec := COALESCE(s.casual_max_consecutive, 2);
  c_year := COALESCE(s.casual_max_per_year, 6);
  a_months := COALESCE(s.annual_eligibility_months, 6);
  a_accrual := COALESCE(s.annual_monthly_accrual, 1.75);
  a_limit := COALESCE(s.annual_monthly_limit, 2);
  a_borrow := COALESCE(s.annual_borrow_limit, 2);
  a_min := COALESCE(s.annual_min_days_per_request, 1);
  a_max := COALESCE(s.annual_max_days_per_request, 0);
  a_notice := COALESCE(s.annual_notice_days, 0);
  c_auto := COALESCE(s.casual_auto_approve, true);
  retro := COALESCE(current_setting('nawah.retro', true), '') = 'on';

  NEW.days := (NEW.end_date - NEW.start_date) + 1;
  NEW.decided_by := NULL; NEW.decided_at := NULL;
  IF NEW.leave_type = 'casual' THEN
    IF NEW.days > c_consec THEN RAISE EXCEPTION 'الإجازة العارضة % أيام متتالية كحد أقصى', c_consec; END IF;
    SELECT COALESCE(SUM(days),0) INTO casual_used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'casual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
    IF casual_used + NEW.days > c_year THEN RAISE EXCEPTION 'تم تجاوز الحد السنوي للإجازة العارضة (% أيام)', c_year; END IF;
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0;
    IF c_auto THEN NEW.status := 'approved'; NEW.decided_at := now(); ELSE NEW.status := 'pending'; END IF;
  ELSIF NEW.leave_type = 'annual' THEN
    IF NOT retro THEN
      IF NEW.days < a_min THEN RAISE EXCEPTION 'الإجازة الاعتيادية لا تقل عن % يوم في الطلب الواحد', a_min; END IF;
      IF a_max > 0 AND NEW.days > a_max THEN RAISE EXCEPTION 'الإجازة الاعتيادية لا تزيد عن % يوم في الطلب الواحد', a_max; END IF;
      IF a_notice > 0 AND NEW.start_date - (now() AT TIME ZONE 'Africa/Cairo')::date < a_notice THEN
        RAISE EXCEPTION 'الإجازة الاعتيادية تُطلب قبل موعدها بـ % يوم على الأقل', a_notice;
      END IF;
    END IF;
    SELECT COALESCE(SUM(days),0) INTO month_reserved FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending')
        AND date_trunc('month', start_date) = date_trunc('month', NEW.start_date);
    IF month_reserved + NEW.days > a_limit THEN
      RAISE EXCEPTION 'الحد الشهري للإجازة الاعتيادية % يوم', a_limit;
    END IF;
    SELECT hire_date INTO hire FROM public.profiles WHERE id = NEW.user_id;
    IF hire IS NULL THEN
      accrued := 0;
    ELSE
      eligible := (hire + make_interval(months => a_months))::DATE;
      IF NEW.start_date < eligible THEN
        accrued := 0;
      ELSE
        accrued := ((date_part('year', NEW.start_date) - date_part('year', eligible)) * 12
                  + (date_part('month', NEW.start_date) - date_part('month', eligible)) + 1) * a_accrual;
      END IF;
    END IF;
    SELECT COALESCE(SUM(paid_days),0) INTO used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending');
    bal := accrued - used;
    NEW.paid_days := GREATEST(0, LEAST(NEW.days, bal + a_borrow));
    NEW.unpaid_days := NEW.days - NEW.paid_days;
    NEW.status := 'pending';
  ELSIF NEW.leave_type = 'unpaid' THEN
    NEW.paid_days := 0; NEW.unpaid_days := NEW.days; NEW.status := 'pending';
  ELSE
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0; NEW.status := 'pending';
  END IF;
  RETURN NEW;
END; $function$;