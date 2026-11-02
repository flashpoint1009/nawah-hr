ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS contact_name text, ADD COLUMN IF NOT EXISTS contact_email text;
ALTER TABLE public.hr_sites ADD COLUMN IF NOT EXISTS address text, ADD COLUMN IF NOT EXISTS default_pay_plan_id uuid REFERENCES public.hr_pay_plans(id), ADD COLUMN IF NOT EXISTS mobile_attendance_method text CHECK (mobile_attendance_method IN ('disabled','gps','selfie','gps_selfie'));
CREATE TABLE public.hr_company_setup (
 tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id), draft jsonb NOT NULL DEFAULT '{}'::jsonb,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','skipped','completed')), revision integer NOT NULL DEFAULT 0,
 updated_by uuid REFERENCES public.profiles(id), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.hr_company_setup TO authenticated;
GRANT ALL ON public.hr_company_setup TO service_role;
ALTER TABLE public.hr_company_setup ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.company_setup_owner() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND NOT public.is_master(auth.uid()) AND (public.has_role(auth.uid(),'company_admin') OR public.has_role(auth.uid(),'hr_manager'))
 AND NOT coalesce(public.my_company_blocked_screens(),'[]'::jsonb) ? '/settings'
 AND (public.my_screen_access() IS NULL OR public.my_screen_access() ? '/settings')
 AND EXISTS(SELECT 1 FROM public.profiles p JOIN public.tenants t ON t.id=p.tenant_id WHERE p.id=auth.uid() AND p.is_active AND t.suspended_at IS NULL AND NOT t.is_platform AND p.tenant_id=public.current_tenant_id())
$$;
REVOKE ALL ON FUNCTION public.company_setup_owner() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.company_setup_owner() TO authenticated,service_role;
CREATE POLICY setup_owner ON public.hr_company_setup FOR ALL TO authenticated USING(tenant_id=public.current_tenant_id() AND public.company_setup_owner()) WITH CHECK(tenant_id=public.current_tenant_id() AND public.company_setup_owner());
CREATE OR REPLACE FUNCTION public.guard_site_setup_links() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.hr_attendance_capabilities%ROWTYPE;
BEGIN
 IF NEW.default_pay_plan_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_pay_plans WHERE id=NEW.default_pay_plan_id AND tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'خطة الموقع خارج الشركة'; END IF;
 SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=NEW.tenant_id;
 IF (NEW.mobile_attendance_method IN ('gps','gps_selfie') AND NOT coalesce(c.gps_enabled,true)) OR (NEW.mobile_attendance_method IN ('selfie','gps_selfie') AND NOT coalesce(c.selfie_enabled,false)) THEN RAISE EXCEPTION 'طريقة الموقع غير مشمولة في الاشتراك'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_site_setup_links BEFORE INSERT OR UPDATE ON public.hr_sites FOR EACH ROW EXECUTE FUNCTION public.guard_site_setup_links();
CREATE OR REPLACE FUNCTION public.assign_site_pay_plan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.hr_sites%ROWTYPE;
BEGIN
 IF NEW.site_id IS NOT NULL THEN
  SELECT * INTO s FROM public.hr_sites WHERE id=NEW.site_id AND tenant_id=NEW.tenant_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'الموقع خارج الشركة'; END IF;
  IF TG_OP='INSERT' OR NEW.site_id IS DISTINCT FROM OLD.site_id THEN
   IF s.default_pay_plan_id IS NOT NULL THEN NEW.pay_plan_id:=s.default_pay_plan_id;
   ELSIF TG_OP='UPDATE' AND OLD.site_id IS NOT NULL AND OLD.pay_plan_id=(SELECT default_pay_plan_id FROM public.hr_sites WHERE id=OLD.site_id AND tenant_id=OLD.tenant_id) THEN NEW.pay_plan_id:=NULL; END IF;
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER a_assign_site_pay_plan BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.assign_site_pay_plan();
CREATE OR REPLACE FUNCTION public.propagate_site_pay_plan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.default_pay_plan_id IS DISTINCT FROM OLD.default_pay_plan_id THEN
  UPDATE public.profiles SET pay_plan_id=NEW.default_pay_plan_id WHERE tenant_id=NEW.tenant_id AND site_id=NEW.id AND NOT hr_hidden AND (pay_plan_id IS NOT DISTINCT FROM OLD.default_pay_plan_id OR pay_plan_id IS NULL);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER propagate_site_pay_plan AFTER UPDATE OF default_pay_plan_id ON public.hr_sites FOR EACH ROW EXECUTE FUNCTION public.propagate_site_pay_plan();
CREATE OR REPLACE FUNCTION public.mobile_attendance_config(_tenant uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.payroll_settings%ROWTYPE; c public.hr_attendance_capabilities%ROWTYPE; m text;
BEGIN
 IF auth.uid() IS NULL OR (_tenant IS DISTINCT FROM public.current_tenant_id() AND NOT public.is_master(auth.uid())) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 SELECT * INTO s FROM public.payroll_settings WHERE tenant_id=_tenant;
 SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=_tenant;
 SELECT site.mobile_attendance_method INTO m FROM public.profiles p JOIN public.hr_sites site ON site.id=p.site_id AND site.tenant_id=p.tenant_id WHERE p.id=auth.uid() AND p.tenant_id=_tenant AND site.is_active;
 m:=coalesce(m,s.mobile_attendance_method,CASE WHEN s.gps_attendance_enabled THEN 'gps' ELSE 'disabled' END);
 RETURN jsonb_build_object('method',m,'gps',coalesce(c.gps_enabled,true),'selfie',coalesce(c.selfie_enabled,false));
END $$;
CREATE OR REPLACE FUNCTION public.company_setup_command(_draft jsonb, _revision integer, _action text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=public.current_tenant_id(); current_revision integer; sh uuid; site_id uuid; plan_id uuid; site jsonb; rules jsonb; policy jsonb; ps public.payroll_settings%ROWTYPE; pp public.hr_pay_plans%ROWTYPE; next_no integer; k text; access jsonb; blocked jsonb; method text;
BEGIN
 IF NOT public.company_setup_owner() THEN RAISE EXCEPTION 'غير مصرح بتهيئة الشركة'; END IF;
 IF _action NOT IN ('draft','skipped','completed') OR octet_length(_draft::text)>2000000 THEN RAISE EXCEPTION 'مسودة غير صالحة'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('setup:'||t::text));
 SELECT revision INTO current_revision FROM public.hr_company_setup WHERE tenant_id=t FOR UPDATE;
 IF coalesce(current_revision,0)<>_revision THEN RAISE EXCEPTION 'تم تعديل التهيئة في جلسة أخرى؛ أعد تحميل الصفحة'; END IF;
 IF _action='completed' THEN
  access:=public.my_screen_access(); blocked:=coalesce(public.my_company_blocked_screens(),'[]'::jsonb);
  FOREACH k IN ARRAY ARRAY['settings:attendance','settings:shifts','settings:leave','settings:penalties'] LOOP
   IF blocked ? k OR (access IS NOT NULL AND NOT access ? k) THEN RAISE EXCEPTION 'إعدادات التهيئة غير متاحة لحسابك'; END IF;
  END LOOP;
  IF public.tenant_has_feature(t,'payroll') AND (blocked ? 'settings:salary' OR (access IS NOT NULL AND NOT access ? 'settings:salary')) THEN RAISE EXCEPTION 'إعدادات الراتب غير متاحة'; END IF;
  IF length(trim(_draft#>>'{company,name}'))=0 OR length(trim(_draft#>>'{company,activity}'))=0 OR length(trim(_draft#>>'{company,phone}'))=0 OR jsonb_array_length(_draft->'sites')<1 OR jsonb_array_length(_draft->'sites')>100 THEN RAISE EXCEPTION 'أكمل بيانات الشركة والمواقع'; END IF;
  UPDATE public.tenants SET name=_draft#>>'{company,name}',activity=_draft#>>'{company,activity}',tax_id=nullif(_draft#>>'{company,tax_id}',''),commercial_register=nullif(_draft#>>'{company,commercial_register}',''),address=_draft#>>'{company,address}',phone=_draft#>>'{company,phone}',contact_name=_draft#>>'{company,contact_name}',contact_email=nullif(_draft#>>'{company,contact_email}','') WHERE id=t;
  IF (_draft#>>'{shift,enabled}')::boolean THEN
   sh:=nullif(_draft#>>'{shift,id}','')::uuid;
   IF sh IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_shifts WHERE id=sh AND tenant_id=t) THEN RAISE EXCEPTION 'الوردية خارج الشركة'; END IF;
   sh:=coalesce(sh,gen_random_uuid());
   INSERT INTO public.hr_shifts(id,tenant_id,name,start_time,end_time,grace_minutes,is_overnight) VALUES(sh,t,_draft#>>'{shift,name}',(_draft#>>'{shift,start_time}')::time,(_draft#>>'{shift,end_time}')::time,(_draft#>>'{shift,grace_minutes}')::integer,(_draft#>>'{shift,end_time}')::time<(_draft#>>'{shift,start_time}')::time) ON CONFLICT(id) DO UPDATE SET name=excluded.name,start_time=excluded.start_time,end_time=excluded.end_time,grace_minutes=excluded.grace_minutes,is_overnight=excluded.is_overnight;
   _draft:=jsonb_set(_draft,'{shift,id}',to_jsonb(sh));
  END IF;
  policy:=_draft->'policy';
  IF sh IS NOT NULL THEN policy:=jsonb_set(policy,'{default_shift_id}',to_jsonb(sh)); END IF;
  IF policy->>'default_shift_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_shifts WHERE id=(policy->>'default_shift_id')::uuid AND tenant_id=t) THEN RAISE EXCEPTION 'الوردية خارج الشركة'; END IF;
  SELECT * INTO ps FROM jsonb_populate_record(NULL::public.payroll_settings,policy);
  method:=_draft->>'method';
  IF method NOT IN ('disabled','gps','selfie','gps_selfie') THEN RAISE EXCEPTION 'طريقة غير صالحة'; END IF;
  IF NOT public.tenant_has_feature(t,'attendance') AND method<>'disabled' THEN RAISE EXCEPTION 'الحضور غير مشمول'; END IF;
  IF (method IN ('gps','gps_selfie') AND NOT coalesce((SELECT gps_enabled FROM public.hr_attendance_capabilities WHERE tenant_id=t),true)) OR (method IN ('selfie','gps_selfie') AND NOT coalesce((SELECT selfie_enabled FROM public.hr_attendance_capabilities WHERE tenant_id=t),false)) THEN RAISE EXCEPTION 'طريقة غير مشمولة'; END IF;
  INSERT INTO public.payroll_settings(tenant_id) VALUES(t) ON CONFLICT(tenant_id) DO NOTHING;
  UPDATE public.payroll_settings SET cycle_start_day=ps.cycle_start_day,weekend_days=ps.weekend_days,unrecorded_day_unpaid=ps.unrecorded_day_unpaid,late_grace_mode=ps.late_grace_mode,late_monthly_grace_minutes=ps.late_monthly_grace_minutes,early_leave_mode=ps.early_leave_mode,late_deduction_method=ps.late_deduction_method,late_tiers=ps.late_tiers,default_shift_id=ps.default_shift_id,free_forgotten_punches=ps.free_forgotten_punches,forgotten_punch_penalty_days=ps.forgotten_punch_penalty_days,annual_eligibility_months=ps.annual_eligibility_months,annual_monthly_accrual=ps.annual_monthly_accrual,annual_monthly_limit=ps.annual_monthly_limit,annual_borrow_limit=ps.annual_borrow_limit,annual_min_days_per_request=ps.annual_min_days_per_request,annual_max_days_per_request=ps.annual_max_days_per_request,annual_notice_days=ps.annual_notice_days,casual_max_consecutive=ps.casual_max_consecutive,casual_max_per_year=ps.casual_max_per_year,casual_auto_approve=ps.casual_auto_approve,salary_day_divisor=ps.salary_day_divisor,work_hours_per_day=ps.work_hours_per_day,mobile_attendance_method=method,gps_attendance_enabled=(method IN ('gps','gps_selfie')),updated_by=auth.uid(),updated_at=now() WHERE tenant_id=t;
  _draft:=jsonb_set(_draft,'{policy}',policy);
  FOR site IN SELECT value FROM jsonb_array_elements(_draft->'sites') LOOP
   site_id:=nullif(site->>'id','')::uuid;
   IF site_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.hr_sites WHERE id=site_id AND tenant_id=t) THEN RAISE EXCEPTION 'الموقع خارج الشركة'; END IF;
   IF site_id IS NULL THEN SELECT id INTO site_id FROM public.hr_sites WHERE tenant_id=t AND code=site->>'code'; END IF;
   site_id:=coalesce(site_id,gen_random_uuid());
   IF length(trim(site->>'address'))=0 THEN RAISE EXCEPTION 'عنوان الموقع مطلوب'; END IF;
   IF coalesce(site->>'method',method) IN ('gps','gps_selfie') AND (site->>'latitude' IS NULL OR site->>'longitude' IS NULL) THEN RAISE EXCEPTION 'إحداثيات الموقع مطلوبة'; END IF;
   plan_id:=NULL;
   IF (site->>'special')::boolean THEN
    IF NOT public.tenant_has_feature(t,'pay_plans') THEN RAISE EXCEPTION 'القواعد الخاصة تحتاج إتاحة خطط الأجور'; END IF;
    SELECT default_pay_plan_id INTO plan_id FROM public.hr_sites WHERE id=site_id AND tenant_id=t;
    SELECT coalesce(max(plan_no),0)+1 INTO next_no FROM public.hr_pay_plans WHERE tenant_id=t;
    rules:=site->'rules'; IF sh IS NOT NULL THEN rules:=jsonb_set(rules,'{default_shift_id}',to_jsonb(sh)); END IF;
    SELECT * INTO pp FROM jsonb_populate_record(NULL::public.hr_pay_plans,rules);
    plan_id:=coalesce(plan_id,gen_random_uuid());
    INSERT INTO public.hr_pay_plans(id,tenant_id,plan_no,name,medical_insurance_enabled,heavy_late_enabled) VALUES(plan_id,t,next_no,'قواعد موقع · '||(site->>'name'),false,false) ON CONFLICT(id) DO NOTHING;
    UPDATE public.hr_pay_plans SET weekend_days=pp.weekend_days,unrecorded_day_unpaid=pp.unrecorded_day_unpaid,late_grace_mode=pp.late_grace_mode,late_monthly_grace_minutes=pp.late_monthly_grace_minutes,early_leave_mode=pp.early_leave_mode,late_deduction_method=pp.late_deduction_method,late_tiers=pp.late_tiers,default_shift_id=pp.default_shift_id,free_forgotten_punches=pp.free_forgotten_punches,forgotten_punch_penalty_days=pp.forgotten_punch_penalty_days,annual_eligibility_months=pp.annual_eligibility_months,annual_monthly_accrual=pp.annual_monthly_accrual,annual_monthly_limit=pp.annual_monthly_limit,annual_borrow_limit=pp.annual_borrow_limit,annual_min_days_per_request=pp.annual_min_days_per_request,annual_max_days_per_request=pp.annual_max_days_per_request,annual_notice_days=pp.annual_notice_days,casual_max_consecutive=pp.casual_max_consecutive,casual_max_per_year=pp.casual_max_per_year,casual_auto_approve=pp.casual_auto_approve WHERE id=plan_id AND tenant_id=t;
    DELETE FROM public.hr_pay_plan_items WHERE plan_id=company_setup_command.plan_id AND label='بدل الموقع';
    IF (site->>'allowance')::numeric>0 THEN INSERT INTO public.hr_pay_plan_items(plan_id,kind,label,amount,is_percent) VALUES(plan_id,'earning','بدل الموقع',(site->>'allowance')::numeric,false); END IF;
   END IF;
   INSERT INTO public.hr_sites(id,tenant_id,name,code,address,latitude,longitude,radius_meters,default_pay_plan_id,mobile_attendance_method) VALUES(site_id,t,site->>'name',site->>'code',site->>'address',(site->>'latitude')::double precision,(site->>'longitude')::double precision,(site->>'radius_meters')::integer,plan_id,CASE WHEN (site->>'special')::boolean THEN site->>'method' ELSE NULL END) ON CONFLICT(id) DO UPDATE SET name=excluded.name,code=excluded.code,address=excluded.address,latitude=excluded.latitude,longitude=excluded.longitude,radius_meters=excluded.radius_meters,default_pay_plan_id=excluded.default_pay_plan_id,mobile_attendance_method=excluded.mobile_attendance_method;
  END LOOP;
  INSERT INTO public.hr_audit_log(tenant_id,actor_id,table_name,action,new_data) VALUES(t,auth.uid(),'hr_company_setup','company_setup_complete',jsonb_build_object('sites',jsonb_array_length(_draft->'sites')));
 END IF;
 INSERT INTO public.hr_company_setup(tenant_id,draft,status,revision,updated_by) VALUES(t,_draft,_action,coalesce(current_revision,0)+1,auth.uid()) ON CONFLICT(tenant_id) DO UPDATE SET draft=excluded.draft,status=excluded.status,revision=excluded.revision,updated_by=excluded.updated_by,updated_at=now();
 RETURN coalesce(current_revision,0)+1;
END $$;
REVOKE ALL ON FUNCTION public.company_setup_command(jsonb,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.company_setup_command(jsonb,integer,text) TO authenticated;
