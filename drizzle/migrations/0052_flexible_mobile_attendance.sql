CREATE TABLE public.hr_attendance_capabilities (
 tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id),
 gps_enabled boolean NOT NULL DEFAULT true,
 selfie_enabled boolean NOT NULL DEFAULT false,
 updated_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hr_attendance_capabilities TO authenticated;
GRANT ALL ON public.hr_attendance_capabilities TO service_role;
ALTER TABLE public.hr_attendance_capabilities ENABLE ROW LEVEL SECURITY;
CREATE POLICY attendance_capabilities_read ON public.hr_attendance_capabilities FOR SELECT TO authenticated USING (tenant_id = public.current_tenant_id() OR public.is_master(auth.uid()));
ALTER TABLE public.payroll_settings ADD COLUMN mobile_attendance_method text DEFAULT NULL;
ALTER TABLE public.payroll_settings ADD CONSTRAINT mobile_attendance_method_valid CHECK (mobile_attendance_method IN ('disabled','gps','selfie','gps_selfie'));
ALTER TABLE public.hr_attendance ADD COLUMN check_in_selfie text;
ALTER TABLE public.hr_attendance ADD COLUMN check_out_selfie text;
CREATE OR REPLACE FUNCTION public.mobile_attendance_config(_tenant uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.payroll_settings%ROWTYPE; c public.hr_attendance_capabilities%ROWTYPE; m text;
BEGIN
 IF auth.uid() IS NULL OR (_tenant IS DISTINCT FROM public.current_tenant_id() AND NOT public.is_master(auth.uid())) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 SELECT * INTO s FROM public.payroll_settings WHERE tenant_id=_tenant;
 SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=_tenant;
 m := coalesce(s.mobile_attendance_method, CASE WHEN s.gps_attendance_enabled THEN 'gps' ELSE 'disabled' END);
 RETURN jsonb_build_object('method',m,'gps',coalesce(c.gps_enabled,true),'selfie',coalesce(c.selfie_enabled,false));
END $$;
REVOKE ALL ON FUNCTION public.mobile_attendance_config(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mobile_attendance_config(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.master_attendance_capabilities(_tenant uuid,_gps boolean,_selfie boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old_row jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_master(auth.uid()) THEN RAISE EXCEPTION 'متاح لمالك المنصة فقط'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tenants WHERE id=_tenant AND NOT is_platform) THEN RAISE EXCEPTION 'الشركة غير موجودة'; END IF;
 SELECT to_jsonb(c) INTO old_row FROM public.hr_attendance_capabilities c WHERE tenant_id=_tenant;
 INSERT INTO public.hr_attendance_capabilities(tenant_id,gps_enabled,selfie_enabled,updated_by) VALUES(_tenant,_gps,_selfie,auth.uid()) ON CONFLICT(tenant_id) DO UPDATE SET gps_enabled=_gps,selfie_enabled=_selfie,updated_by=auth.uid(),updated_at=now();
 INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(_tenant,'hr_attendance_capabilities',_tenant,'attendance_capabilities',auth.uid(),old_row,jsonb_build_object('gps',_gps,'selfie',_selfie));
END $$;
REVOKE ALL ON FUNCTION public.master_attendance_capabilities(uuid,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.master_attendance_capabilities(uuid,boolean,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.company_attendance_method(_method text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=public.current_tenant_id(); c public.hr_attendance_capabilities%ROWTYPE; old_method text;
BEGIN
 IF auth.uid() IS NULL OR public.is_master(auth.uid()) OR NOT (public.has_role(auth.uid(),'company_admin') OR public.has_role(auth.uid(),'hr_manager')) THEN RAISE EXCEPTION 'متاح لمسؤول الشركة فقط'; END IF;
 IF t IS NULL OR NOT public.tenant_has_feature(t,'attendance') OR _method NOT IN ('disabled','gps','selfie','gps_selfie') OR _method IS NULL THEN RAISE EXCEPTION 'طريقة غير متاحة'; END IF;
 SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=t;
 IF (_method IN ('gps','gps_selfie') AND NOT coalesce(c.gps_enabled,true)) OR (_method IN ('selfie','gps_selfie') AND NOT coalesce(c.selfie_enabled,false)) THEN RAISE EXCEPTION 'الطريقة غير مشمولة في اشتراك الشركة'; END IF;
 SELECT mobile_attendance_method INTO old_method FROM public.payroll_settings WHERE tenant_id=t;
 INSERT INTO public.payroll_settings(tenant_id,mobile_attendance_method,gps_attendance_enabled) VALUES(t,_method,_method IN ('gps','gps_selfie')) ON CONFLICT(tenant_id) DO UPDATE SET mobile_attendance_method=_method,gps_attendance_enabled=_method IN ('gps','gps_selfie');
 INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(t,'payroll_settings',t,'attendance_method',auth.uid(),jsonb_build_object('method',old_method),jsonb_build_object('method',_method));
END $$;
REVOKE ALL ON FUNCTION public.company_attendance_method(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.company_attendance_method(text) TO authenticated;
CREATE OR REPLACE FUNCTION public.guard_mobile_attendance_method() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE c public.hr_attendance_capabilities%ROWTYPE;
BEGIN
 IF NEW.mobile_attendance_method IS DISTINCT FROM OLD.mobile_attendance_method AND auth.uid() IS NOT NULL THEN
  IF public.is_master(auth.uid()) OR NOT (public.has_role(auth.uid(),'company_admin') OR public.has_role(auth.uid(),'hr_manager')) OR NEW.tenant_id IS DISTINCT FROM public.current_tenant_id() THEN RAISE EXCEPTION 'غير مصرح بتغيير طريقة الحضور'; END IF;
  SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=NEW.tenant_id;
  IF (NEW.mobile_attendance_method IN ('gps','gps_selfie') AND NOT coalesce(c.gps_enabled,true)) OR (NEW.mobile_attendance_method IN ('selfie','gps_selfie') AND NOT coalesce(c.selfie_enabled,false)) THEN RAISE EXCEPTION 'طريقة غير مشمولة في الاشتراك'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_mobile_method BEFORE UPDATE ON public.payroll_settings FOR EACH ROW EXECUTE FUNCTION public.guard_mobile_attendance_method();
CREATE OR REPLACE FUNCTION public.commit_mobile_punch(_tenant uuid,_user uuid,_method text,_lat double precision,_lng double precision,_photo text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.payroll_settings%ROWTYPE; c public.hr_attendance_capabilities%ROWTYPE; a public.hr_attendance%ROWTYPE; m text; d date:=(now() AT TIME ZONE 'Africa/Cairo')::date; k text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.tenants t ON t.id=p.tenant_id WHERE p.id=_user AND p.tenant_id=_tenant AND p.is_active AND NOT p.hr_hidden AND t.suspended_at IS NULL AND NOT t.is_platform) OR NOT public.tenant_has_feature(_tenant,'attendance') THEN RAISE EXCEPTION 'الحضور غير متاح'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('mobile:'||_user::text));
 SELECT * INTO s FROM public.payroll_settings WHERE tenant_id=_tenant FOR SHARE;
 SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=_tenant FOR SHARE;
 m:=coalesce(s.mobile_attendance_method,CASE WHEN s.gps_attendance_enabled THEN 'gps' ELSE 'disabled' END);
 IF m='disabled' OR m IS DISTINCT FROM _method OR (m IN ('gps','gps_selfie') AND NOT coalesce(c.gps_enabled,true)) OR (m IN ('selfie','gps_selfie') AND NOT coalesce(c.selfie_enabled,false)) THEN RAISE EXCEPTION 'طريقة الحضور تغيرت أو غير متاحة'; END IF;
 IF m IN ('gps','gps_selfie') AND (_lat IS NULL OR _lng IS NULL) THEN RAISE EXCEPTION 'الموقع مطلوب'; END IF;
 IF m IN ('selfie','gps_selfie') AND (_photo IS NULL OR _photo NOT LIKE _tenant::text||'/'||_user::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='attendance-selfies' AND name=_photo)) THEN RAISE EXCEPTION 'صورة السيلفي مطلوبة'; END IF;
 SELECT * INTO a FROM public.hr_attendance WHERE tenant_id=_tenant AND user_id=_user AND date=d FOR UPDATE;
 IF a.check_in_at IS NOT NULL AND a.check_out_at IS NOT NULL THEN RAISE EXCEPTION 'سجلت حضورك وانصرافك بالفعل'; END IF;
 k:=CASE WHEN a.check_in_at IS NULL THEN 'check_in' ELSE 'check_out' END;
 IF a.id IS NULL THEN
  INSERT INTO public.hr_attendance(tenant_id,user_id,date,check_in_at,check_in_lat,check_in_lng,check_in_selfie,status,source) VALUES(_tenant,_user,d,now(),_lat,_lng,_photo,'present',CASE WHEN m='gps' THEN 'mobile' ELSE 'mobile_selfie' END);
 ELSIF k='check_in' THEN
  UPDATE public.hr_attendance SET check_in_at=now(),check_in_lat=_lat,check_in_lng=_lng,check_in_selfie=_photo,status='present',source=CASE WHEN m='gps' THEN 'mobile' ELSE 'mobile_selfie' END WHERE id=a.id;
 ELSE
  UPDATE public.hr_attendance SET check_out_at=now(),check_out_lat=_lat,check_out_lng=_lng,check_out_selfie=_photo,source=CASE WHEN m='gps' THEN 'mobile' ELSE 'mobile_selfie' END WHERE id=a.id;
 END IF;
 RETURN jsonb_build_object('kind',k,'date',d);
END $$;
REVOKE ALL ON FUNCTION public.commit_mobile_punch(uuid,uuid,text,double precision,double precision,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_mobile_punch(uuid,uuid,text,double precision,double precision,text) TO service_role;
CREATE POLICY attendance_selfie_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='attendance-selfies' AND EXISTS(SELECT 1 FROM public.hr_attendance a WHERE a.tenant_id=public.current_tenant_id() AND (a.user_id=auth.uid() OR public.is_hr(auth.uid()) OR public.is_master(auth.uid())) AND (a.check_in_selfie=name OR a.check_out_selfie=name)));
