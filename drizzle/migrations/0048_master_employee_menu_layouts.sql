CREATE TABLE public.hr_menu_layouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), user_id uuid REFERENCES public.profiles(id), sections jsonb NOT NULL, updated_by uuid NOT NULL REFERENCES public.profiles(id), updated_at timestamptz NOT NULL DEFAULT now(), CHECK (jsonb_typeof(sections) = 'array')
);
GRANT SELECT ON public.hr_menu_layouts TO authenticated;
GRANT ALL ON public.hr_menu_layouts TO service_role;
ALTER TABLE public.hr_menu_layouts ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX hr_menu_company_default ON public.hr_menu_layouts(tenant_id) WHERE user_id IS NULL;
CREATE UNIQUE INDEX hr_menu_employee_unique ON public.hr_menu_layouts(tenant_id,user_id) WHERE user_id IS NOT NULL;
CREATE POLICY menu_layout_read ON public.hr_menu_layouts FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id() AND (public.is_master(auth.uid()) OR user_id IS NULL OR user_id = auth.uid()));
CREATE FUNCTION public.save_menu_layout(_user uuid, _sections jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uuid := public.current_tenant_id(); old_row public.hr_menu_layouts; sec jsonb; item text; seen text[] := ARRAY[]::text[];
BEGIN
 IF NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'Master only'; END IF;
 IF t IS NULL THEN RAISE EXCEPTION 'Select company'; END IF;
 IF _user IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user AND tenant_id = t) THEN RAISE EXCEPTION 'Employee outside company'; END IF;
 SELECT * INTO old_row FROM public.hr_menu_layouts WHERE tenant_id = t AND user_id IS NOT DISTINCT FROM _user FOR UPDATE;
 IF _sections IS NOT NULL THEN
  IF jsonb_typeof(_sections) IS DISTINCT FROM 'array' OR jsonb_array_length(_sections) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Invalid sections'; END IF;
  FOR sec IN SELECT value FROM jsonb_array_elements(_sections) LOOP
   IF length(trim(sec->>'title')) NOT BETWEEN 1 AND 60 OR sec->>'title' IS NULL OR jsonb_typeof(sec->'items') IS DISTINCT FROM 'array' OR jsonb_typeof(sec->'id') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid section'; END IF;
   FOR item IN SELECT jsonb_array_elements_text(sec->'items') LOOP
    IF item <> ALL(ARRAY['/dashboard','/m','/inbox','/employees','/departments','/org-chart','/reporting-lines','/attendance','/attendance-report','/attendance-edit','/attendance-import','/payroll','/advances','/end-of-service','/reports','/delivery','/courier','/settings','/companies','self:attendance','self:report','self:requests','self:team','self:pay']) OR item = ANY(seen) THEN RAISE EXCEPTION 'Invalid or duplicate menu item'; END IF;
    seen := array_append(seen,item);
   END LOOP;
  END LOOP;
 END IF;
 IF _sections IS NULL THEN
  DELETE FROM public.hr_menu_layouts WHERE tenant_id = t AND user_id IS NOT DISTINCT FROM _user;
 ELSIF old_row.id IS NOT NULL THEN
  UPDATE public.hr_menu_layouts SET sections = _sections, updated_by = auth.uid(), updated_at = now() WHERE id = old_row.id;
 ELSE
  INSERT INTO public.hr_menu_layouts(tenant_id,user_id,sections,updated_by) VALUES(t,_user,_sections,auth.uid());
 END IF;
 INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(t,'hr_menu_layouts',coalesce(old_row.id,_user),'menu_layout',auth.uid(),to_jsonb(old_row),jsonb_build_object('user_id',_user,'sections',_sections));
END $$;
REVOKE ALL ON FUNCTION public.save_menu_layout(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_menu_layout(uuid,jsonb) TO authenticated;