
CREATE TYPE public.app_role AS ENUM ('admin','hr_manager','hr_clerk','manager','employee');

CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.tenants (id, name) VALUES ('00000000-0000-0000-0000-000000000001', 'نيلكو');

CREATE TABLE public.hr_sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  radius_meters INTEGER NOT NULL DEFAULT 250,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.hr_departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  name TEXT NOT NULL,
  code TEXT,
  parent_id UUID REFERENCES public.hr_departments(id),
  head_user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT no_self_parent CHECK (id <> parent_id)
);

CREATE OR REPLACE FUNCTION public.check_dept_circular() RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE current_pid UUID := NEW.parent_id;
BEGIN
  WHILE current_pid IS NOT NULL LOOP
    IF current_pid = NEW.id THEN
      RAISE EXCEPTION 'Circular department hierarchy detected';
    END IF;
    SELECT parent_id INTO current_pid FROM public.hr_departments WHERE id = current_pid;
  END LOOP;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_check_dept_circular BEFORE INSERT OR UPDATE OF parent_id ON public.hr_departments
FOR EACH ROW EXECUTE FUNCTION public.check_dept_circular();

CREATE TABLE public.hr_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  name TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  grace_minutes INTEGER NOT NULL DEFAULT 15,
  is_overnight BOOLEAN NOT NULL DEFAULT false,
  overtime_cap_time TIME DEFAULT '21:00:00',
  ramadan_start_time TIME,
  ramadan_end_time TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  job_title TEXT NOT NULL,
  department_id UUID REFERENCES public.hr_departments(id),
  department_name TEXT,
  shift_id UUID REFERENCES public.hr_shifts(id),
  site_id UUID REFERENCES public.hr_sites(id),
  manager_id UUID REFERENCES public.profiles(id),
  pay_plan_id UUID,
  hire_date DATE NOT NULL,
  national_id TEXT,
  phone TEXT,
  personal_email TEXT,
  military_status TEXT,
  social_status TEXT,
  religion TEXT,
  education TEXT,
  base_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  non_taxable_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  insurance_wage NUMERIC(12,2) NOT NULL DEFAULT 0,
  insurance_number TEXT,
  pay_basis TEXT NOT NULL DEFAULT 'attendance' CHECK (pay_basis IN ('attendance','monthly','hourly')),
  hr_file_pending BOOLEAN NOT NULL DEFAULT false,
  hr_hidden BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);

GRANT SELECT ON public.tenants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_sites, public.hr_departments, public.hr_shifts, public.profiles TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.tenants, public.hr_sites, public.hr_departments, public.hr_shifts, public.profiles, public.user_roles TO service_role;

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_hr(_user_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','hr_manager','hr_clerk'))
$$;
CREATE OR REPLACE FUNCTION public.current_tenant_id() RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT tenant_id FROM public.profiles WHERE id = auth.uid()
$$;

CREATE POLICY "tenant read" ON public.tenants FOR SELECT TO authenticated USING (id = public.current_tenant_id());
CREATE POLICY "own roles read" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

-- Org tables: tenant members read; HR write
CREATE POLICY "sites read" ON public.hr_sites FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id());
CREATE POLICY "sites write" ON public.hr_sites FOR ALL TO authenticated USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())) WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "depts read" ON public.hr_departments FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id());
CREATE POLICY "depts write" ON public.hr_departments FOR ALL TO authenticated USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())) WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "shifts read" ON public.hr_shifts FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id());
CREATE POLICY "shifts write" ON public.hr_shifts FOR ALL TO authenticated USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())) WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Profiles: self, direct reports, HR (hidden rows only visible to admin)
CREATE POLICY "profiles read" ON public.profiles FOR SELECT TO authenticated USING (
  id = auth.uid()
  OR (tenant_id = public.current_tenant_id() AND (
       (public.is_hr(auth.uid()) AND (NOT hr_hidden OR public.has_role(auth.uid(),'admin')))
       OR manager_id = auth.uid()))
);
CREATE POLICY "profiles hr write" ON public.profiles FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Signup: create profile, first user becomes admin
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE is_first BOOLEAN;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles) INTO is_first;
  INSERT INTO public.profiles (id, tenant_id, employee_code, full_name, job_title, hire_date, personal_email)
  VALUES (NEW.id, '00000000-0000-0000-0000-000000000001',
          'EMP-' || upper(substr(replace(NEW.id::text,'-',''),1,6)),
          COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email,'@',1)),
          CASE WHEN is_first THEN 'مدير النظام' ELSE 'موظف' END,
          CURRENT_DATE, NEW.email);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'employee');
  IF is_first THEN INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin'); END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
