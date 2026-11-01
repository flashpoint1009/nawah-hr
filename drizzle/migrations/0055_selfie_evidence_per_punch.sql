CREATE OR REPLACE FUNCTION public.guard_mobile_evidence() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.source='mobile_selfie' THEN
  IF TG_OP='INSERT' THEN
   IF NEW.check_in_at IS NOT NULL AND NEW.check_in_selfie IS NULL THEN RAISE EXCEPTION 'سيلفي الحضور مطلوب'; END IF;
   IF NEW.check_out_at IS NOT NULL AND NEW.check_out_selfie IS NULL THEN RAISE EXCEPTION 'سيلفي الانصراف مطلوب'; END IF;
  ELSE
   IF NEW.check_in_at IS DISTINCT FROM OLD.check_in_at AND NEW.check_in_at IS NOT NULL AND NEW.check_in_selfie IS NULL THEN RAISE EXCEPTION 'سيلفي الحضور مطلوب'; END IF;
   IF NEW.check_out_at IS DISTINCT FROM OLD.check_out_at AND NEW.check_out_at IS NOT NULL AND NEW.check_out_selfie IS NULL THEN RAISE EXCEPTION 'سيلفي الانصراف مطلوب'; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;