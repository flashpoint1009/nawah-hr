ALTER TABLE public.demo_requests ADD COLUMN IF NOT EXISTS job_title text;

CREATE OR REPLACE FUNCTION public.store_campaign_lead(p_name text, p_job_title text, p_company text, p_phone text, p_count integer, p_challenge text, p_city text, p_source text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext(p_phone));
 IF EXISTS(SELECT 1 FROM public.demo_requests WHERE phone=p_phone AND created_at>now()-interval '15 minutes') THEN RAISE EXCEPTION 'A recent request already exists for this phone'; END IF;
 INSERT INTO public.demo_requests(contact_name,job_title,company_name,phone,employee_count,callback_at,challenge,city,source)
 VALUES(left(p_name,100),left(p_job_title,100),left(p_company,150),p_phone,p_count,now()+interval '2 hours',left(p_challenge,60),left(p_city,60),left(coalesce(p_source,'start'),40)) RETURNING id INTO result;
 RETURN result;
END; $$;

REVOKE ALL ON FUNCTION public.store_campaign_lead(text,text,text,text,integer,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_campaign_lead(text,text,text,text,integer,text,text,text) TO service_role;
COMMENT ON FUNCTION public.store_campaign_lead(text,text,text,integer,text,text,text) IS 'DEPRECATED: replaced by the campaign lead function with applicant job title.';