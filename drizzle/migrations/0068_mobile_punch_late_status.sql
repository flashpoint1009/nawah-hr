CREATE OR REPLACE FUNCTION public.mobile_late_status()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  -- Phone clock-ins are written as 'present'; label them 'late' when the lateness rules charged minutes, so reports and the employee screen agree with the minutes.
  IF NEW.source IN ('mobile','mobile_selfie') THEN
    IF NEW.status='present' AND coalesce(NEW.late_minutes,0)>0 THEN NEW.status:='late';
    ELSIF NEW.status='late' AND coalesce(NEW.late_minutes,0)=0 THEN NEW.status:='present';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS zzzz_mobile_late_status ON public.hr_attendance;
CREATE TRIGGER zzzz_mobile_late_status BEFORE INSERT OR UPDATE ON public.hr_attendance FOR EACH ROW EXECUTE FUNCTION public.mobile_late_status();
UPDATE public.hr_attendance SET status='late' WHERE status='present' AND late_minutes>0 AND source IN ('mobile','mobile_selfie') AND date>=DATE '2026-11-01';