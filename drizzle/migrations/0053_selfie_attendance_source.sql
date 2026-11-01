ALTER TABLE public.hr_attendance DROP CONSTRAINT hr_attendance_source_check;
ALTER TABLE public.hr_attendance ADD CONSTRAINT hr_attendance_source_check CHECK (source IN ('mobile','mobile_selfie','biometric_excel','manual_override'));
CREATE OR REPLACE FUNCTION public.guard_mobile_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.source='mobile_selfie' THEN
  IF NEW.check_in_at IS NOT NULL AND NEW.check_in_selfie IS NULL THEN RAISE EXCEPTION 'سيلفي الحضور مطلوب'; END IF;
  IF NEW.check_out_at IS NOT NULL AND NEW.check_out_selfie IS NULL THEN RAISE EXCEPTION 'سيلفي الانصراف مطلوب'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_mobile_evidence BEFORE INSERT OR UPDATE ON public.hr_attendance FOR EACH ROW EXECUTE FUNCTION public.guard_mobile_evidence();