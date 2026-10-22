CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uuid; actor uuid;
BEGIN
 t := (NEW.raw_app_meta_data->>'tenant_id')::uuid;
 actor := (NEW.raw_app_meta_data->>'provisioned_by')::uuid;
 IF t IS NULL OR actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=t) THEN RAISE EXCEPTION 'Public registration is closed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND (public.has_role(actor,'admin') OR (p.tenant_id=t AND public.is_hr(actor)))) THEN RAISE EXCEPTION 'Unauthorized account provisioning'; END IF;
 INSERT INTO public.profiles(id,tenant_id,employee_code,full_name,job_title,hire_date,personal_email) VALUES(NEW.id,t,'EMP-'||replace(NEW.id::text,'-',''),coalesce(NEW.raw_user_meta_data->>'full_name',split_part(NEW.email,'@',1)),'موظف',CURRENT_DATE,NEW.email);
 INSERT INTO public.user_roles(user_id,role) VALUES(NEW.id,'employee');
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.guard_profile_tenant() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id AND current_user IN ('anon','authenticated') THEN RAISE EXCEPTION 'Company membership is server managed'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER guard_profile_tenant BEFORE UPDATE OF tenant_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_tenant();
CREATE TABLE public.demo_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 contact_name text NOT NULL CHECK(char_length(contact_name) BETWEEN 2 AND 100),
 company_name text NOT NULL CHECK(char_length(company_name) BETWEEN 2 AND 150),
 phone text NOT NULL CHECK(phone ~ '^\+?[0-9]{8,15}$'),
 employee_count integer NOT NULL CHECK(employee_count BETWEEN 1 AND 1000000),
 callback_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','contacted')),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,UPDATE ON public.demo_requests TO authenticated;
GRANT ALL ON public.demo_requests TO service_role;
ALTER TABLE public.demo_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "system admins read demos" ON public.demo_requests FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE POLICY "system admins update demos" ON public.demo_requests FOR UPDATE TO authenticated USING(public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_role(auth.uid(),'admin'));
CREATE INDEX demo_requests_created_idx ON public.demo_requests(created_at DESC);
CREATE OR REPLACE FUNCTION public.store_demo_request(p_name text,p_company text,p_phone text,p_count integer,p_callback timestamptz) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result uuid;
BEGIN
 IF p_callback < now() OR p_callback > now()+interval '24 hours' THEN RAISE EXCEPTION 'Choose a callback within 24 hours'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(p_phone));
 IF EXISTS(SELECT 1 FROM public.demo_requests WHERE phone=p_phone AND created_at>now()-interval '15 minutes') THEN RAISE EXCEPTION 'A recent request already exists for this phone'; END IF;
 INSERT INTO public.demo_requests(contact_name,company_name,phone,employee_count,callback_at) VALUES(p_name,p_company,p_phone,p_count,p_callback) RETURNING id INTO result;
 RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.store_demo_request(text,text,text,integer,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.store_demo_request(text,text,text,integer,timestamptz) TO service_role;