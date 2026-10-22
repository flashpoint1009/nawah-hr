CREATE OR REPLACE FUNCTION public.leave_before_insert() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hire DATE; eligible DATE; accrued NUMERIC; used NUMERIC; bal NUMERIC; casual_used NUMERIC; month_reserved NUMERIC;
BEGIN
  NEW.days := (NEW.end_date - NEW.start_date) + 1;
  NEW.decided_by := NULL; NEW.decided_at := NULL;
  IF NEW.leave_type = 'casual' THEN
    IF NEW.days > 2 THEN RAISE EXCEPTION 'الإجازة العارضة يومان متتاليان كحد أقصى'; END IF;
    SELECT COALESCE(SUM(days),0) INTO casual_used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'casual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
    IF casual_used + NEW.days > 6 THEN RAISE EXCEPTION 'تم تجاوز الحد السنوي للإجازة العارضة (6 أيام)'; END IF;
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0;
    NEW.status := 'approved'; NEW.decided_at := now();
  ELSIF NEW.leave_type = 'annual' THEN
    -- monthly limit: at most 2 annual-leave days reserved per calendar month
    SELECT COALESCE(SUM(days),0) INTO month_reserved FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending')
        AND date_trunc('month', start_date) = date_trunc('month', NEW.start_date);
    IF month_reserved + NEW.days > 2 THEN
      RAISE EXCEPTION 'الحد الشهري للإجازة الاعتيادية يومان';
    END IF;
    -- accrual: 1.75 days per month after 6 months of service, cumulative
    SELECT hire_date INTO hire FROM public.profiles WHERE id = NEW.user_id;
    IF hire IS NULL THEN
      accrued := 0;
    ELSE
      eligible := (hire + INTERVAL '6 months')::DATE;
      IF NEW.start_date < eligible THEN
        accrued := 0;
      ELSE
        accrued := ((date_part('year', NEW.start_date) - date_part('year', eligible)) * 12
                  + (date_part('month', NEW.start_date) - date_part('month', eligible)) + 1) * 1.75;
      END IF;
    END IF;
    SELECT COALESCE(SUM(paid_days),0) INTO used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending');
    bal := accrued - used;
    -- borrow up to 2 days negative; beyond the break-even point days are unpaid
    NEW.paid_days := GREATEST(0, LEAST(NEW.days, bal + 2));
    NEW.unpaid_days := NEW.days - NEW.paid_days;
    NEW.status := 'pending';
  ELSIF NEW.leave_type = 'unpaid' THEN
    NEW.paid_days := 0; NEW.unpaid_days := NEW.days; NEW.status := 'pending';
  ELSE
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0; NEW.status := 'pending';
  END IF;
  RETURN NEW;
END; $$;