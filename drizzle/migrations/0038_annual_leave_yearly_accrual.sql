CREATE OR REPLACE FUNCTION public.leave_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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
          IF date_part('year', eligible) < date_part('year', NEW.start_date) THEN
            eligible := make_date(date_part('year', NEW.start_date)::INT, 1, 1);
          END IF;
        accrued := ((date_part('year', NEW.start_date) - date_part('year', eligible)) * 12
                  + (date_part('month', NEW.start_date) - date_part('month', eligible)) + 1) * a_accrual;
      END IF;
    END IF;
    SELECT COALESCE(SUM(paid_days),0) INTO used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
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
END; $function$
