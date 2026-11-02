CREATE OR REPLACE FUNCTION public.commit_mobile_punch_internal(_tenant uuid,_user uuid,_method text,_lat double precision,_lng double precision,_photo text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.payroll_settings%ROWTYPE; c public.hr_attendance_capabilities%ROWTYPE; a public.hr_attendance%ROWTYPE; m text; d date:=(now() AT TIME ZONE 'Africa/Cairo')::date; k text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.tenants t ON t.id=p.tenant_id WHERE p.id=_user AND p.tenant_id=_tenant AND p.is_active AND NOT p.hr_hidden AND t.suspended_at IS NULL AND NOT t.is_platform) OR NOT public.tenant_has_feature(_tenant,'attendance') THEN RAISE EXCEPTION 'الحضور غير متاح'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('mobile:'||_user::text));
 SELECT * INTO s FROM public.payroll_settings WHERE tenant_id=_tenant FOR SHARE;
 SELECT * INTO c FROM public.hr_attendance_capabilities WHERE tenant_id=_tenant FOR SHARE;
 SELECT site.mobile_attendance_method INTO m FROM public.profiles p JOIN public.hr_sites site ON site.id=p.site_id AND site.tenant_id=p.tenant_id WHERE p.id=_user AND p.tenant_id=_tenant AND site.is_active FOR SHARE OF site;
 m:=coalesce(m,s.mobile_attendance_method,CASE WHEN s.gps_attendance_enabled THEN 'gps' ELSE 'disabled' END);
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