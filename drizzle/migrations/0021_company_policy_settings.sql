ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS weekend_days smallint[] NOT NULL DEFAULT '{5}',
  ADD COLUMN IF NOT EXISTS unrecorded_day_unpaid boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS free_forgotten_punches smallint NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS forgotten_punch_penalty_days numeric(4,2) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS annual_eligibility_months smallint NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS annual_monthly_accrual numeric(4,2) NOT NULL DEFAULT 1.75,
  ADD COLUMN IF NOT EXISTS annual_monthly_limit numeric(4,1) NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS annual_borrow_limit numeric(4,1) NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS casual_max_consecutive smallint NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS casual_max_per_year smallint NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS salary_day_divisor smallint NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS work_hours_per_day numeric(4,1) NOT NULL DEFAULT 8;

ALTER TABLE public.payroll_settings
  ADD CONSTRAINT payroll_settings_policy_ranges CHECK (
    weekend_days <@ ARRAY[0,1,2,3,4,5,6]::smallint[] AND cardinality(weekend_days) <= 3
    AND free_forgotten_punches BETWEEN 0 AND 31
    AND forgotten_punch_penalty_days BETWEEN 0 AND 3
    AND annual_eligibility_months BETWEEN 0 AND 24
    AND annual_monthly_accrual BETWEEN 0 AND 5
    AND annual_monthly_limit BETWEEN 0 AND 31
    AND annual_borrow_limit BETWEEN 0 AND 30
    AND casual_max_consecutive BETWEEN 0 AND 7
    AND casual_max_per_year BETWEEN 0 AND 30
    AND salary_day_divisor BETWEEN 20 AND 31
    AND work_hours_per_day BETWEEN 1 AND 12
  );

CREATE OR REPLACE FUNCTION public.leave_before_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE hire DATE; eligible DATE; accrued NUMERIC; used NUMERIC; bal NUMERIC; casual_used NUMERIC; month_reserved NUMERIC;
  s public.payroll_settings%ROWTYPE;
  c_consec INT; c_year INT; a_months INT; a_accrual NUMERIC; a_limit NUMERIC; a_borrow NUMERIC;
BEGIN
  SELECT * INTO s FROM public.payroll_settings WHERE tenant_id = NEW.tenant_id;
  c_consec := COALESCE(s.casual_max_consecutive, 2);
  c_year := COALESCE(s.casual_max_per_year, 6);
  a_months := COALESCE(s.annual_eligibility_months, 6);
  a_accrual := COALESCE(s.annual_monthly_accrual, 1.75);
  a_limit := COALESCE(s.annual_monthly_limit, 2);
  a_borrow := COALESCE(s.annual_borrow_limit, 2);

  NEW.days := (NEW.end_date - NEW.start_date) + 1;
  NEW.decided_by := NULL; NEW.decided_at := NULL;
  IF NEW.leave_type = 'casual' THEN
    IF NEW.days > c_consec THEN RAISE EXCEPTION 'الإجازة العارضة % أيام متتالية كحد أقصى', c_consec; END IF;
    SELECT COALESCE(SUM(days),0) INTO casual_used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'casual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
    IF casual_used + NEW.days > c_year THEN RAISE EXCEPTION 'تم تجاوز الحد السنوي للإجازة العارضة (% أيام)', c_year; END IF;
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0;
    NEW.status := 'approved'; NEW.decided_at := now();
  ELSIF NEW.leave_type = 'annual' THEN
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

CREATE OR REPLACE FUNCTION public.set_forgotten_punch_sequence()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE free_n INT; pen NUMERIC;
BEGIN
  SELECT free_forgotten_punches, forgotten_punch_penalty_days INTO free_n, pen
    FROM public.payroll_settings WHERE tenant_id = NEW.tenant_id;
  free_n := COALESCE(free_n, 2); pen := COALESCE(pen, 1.0);
  SELECT COUNT(*) + 1 INTO NEW.monthly_sequence FROM public.hr_forgotten_punches
   WHERE user_id = NEW.user_id AND date_trunc('month', date) = date_trunc('month', NEW.date);
  NEW.penalty_days := CASE WHEN NEW.monthly_sequence <= free_n THEN 0 ELSE pen END;
  RETURN NEW;
END; $function$;