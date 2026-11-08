ALTER TABLE public.demo_requests ADD COLUMN IF NOT EXISTS contact_only boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.demo_requests.contact_only IS 'Name/phone-only campaign request. Legacy required company/count/callback fields are storage placeholders, not supplied company size or scheduled callback; omit them in presentation.';
CREATE OR REPLACE FUNCTION public.store_quick_campaign_lead(p_name text, p_phone text, p_source text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE result uuid;
BEGIN
 IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 2 AND 100 OR p_phone IS NULL OR p_phone !~ '^\+?[0-9]{8,15}$' OR p_source IS NULL OR p_source !~ '^[a-z0-9_-]{1,40}$' THEN RAISE EXCEPTION 'Invalid contact data'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(p_phone));
 IF EXISTS(SELECT 1 FROM public.demo_requests WHERE phone=p_phone AND created_at>now()-interval '15 minutes') THEN RAISE EXCEPTION 'A recent request already exists for this phone'; END IF;
 INSERT INTO public.demo_requests(contact_name,company_name,phone,employee_count,callback_at,source,contact_only)
 VALUES(btrim(p_name),'',p_phone,1,now(),p_source,true) RETURNING id INTO result;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.store_quick_campaign_lead(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.store_quick_campaign_lead(text,text,text) TO service_role;