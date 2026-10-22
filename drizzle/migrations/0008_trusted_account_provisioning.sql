CREATE TABLE public.account_provisioning(
 email text PRIMARY KEY,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 provisioned_by uuid NOT NULL REFERENCES public.profiles(id),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '5 minutes'
);
GRANT ALL ON public.account_provisioning TO service_role;
ALTER TABLE public.account_provisioning ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid; actor uuid;
BEGIN
 SELECT tenant_id,provisioned_by INTO t,actor FROM public.account_provisioning WHERE email=lower(NEW.email) AND expires_at>now() FOR UPDATE;
 IF t IS NULL OR actor IS NULL THEN RAISE EXCEPTION 'Public registration is closed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND (public.has_role(actor,'admin') OR (p.tenant_id=t AND public.is_hr(actor)))) THEN RAISE EXCEPTION 'Unauthorized account provisioning'; END IF;
 INSERT INTO public.profiles(id,tenant_id,employee_code,full_name,job_title,hire_date,personal_email) VALUES(NEW.id,t,'EMP-'||replace(NEW.id::text,'-',''),coalesce(NEW.raw_user_meta_data->>'full_name',split_part(NEW.email,'@',1)),'موظف',CURRENT_DATE,NEW.email);
 INSERT INTO public.user_roles(user_id,role) VALUES(NEW.id,'employee');
 DELETE FROM public.account_provisioning WHERE email=lower(NEW.email);
 RETURN NEW;
END; $$;