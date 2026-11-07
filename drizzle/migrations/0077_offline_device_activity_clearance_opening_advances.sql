-- 1) Offline punch: real capture time, validated server-side
ALTER TABLE public.hr_attendance ADD COLUMN IF NOT EXISTS offline_punch boolean NOT NULL DEFAULT false;
ALTER TABLE public.hr_attendance DROP CONSTRAINT IF EXISTS hr_attendance_source_check;
ALTER TABLE public.hr_attendance ADD CONSTRAINT hr_attendance_source_check CHECK (source IN ('mobile','mobile_selfie','biometric_excel','manual_override','activity'));

CREATE OR REPLACE FUNCTION public.commit_mobile_punch_at_internal(_tenant uuid,_user uuid,_method text,_lat double precision,_lng double precision,_photo text,_at timestamptz,_offline boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.payroll_settings%ROWTYPE; c public.hr_attendance_capabilities%ROWTYPE; a public.hr_attendance%ROWTYPE; m text; d date; k text;
BEGIN
 IF _at IS NULL OR _at > now()+interval '2 minutes' OR _at < now()-interval '18 hours' THEN RAISE EXCEPTION 'وقت البصمة المحفوظ غير مقبول'; END IF;
 d:=(_at AT TIME ZONE 'Africa/Cairo')::date;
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
 IF k='check_out' AND _at <= a.check_in_at THEN RAISE EXCEPTION 'وقت الانصراف قبل الحضور'; END IF;
 IF a.id IS NULL THEN
  INSERT INTO public.hr_attendance(tenant_id,user_id,date,check_in_at,check_in_lat,check_in_lng,check_in_selfie,status,source,offline_punch) VALUES(_tenant,_user,d,_at,_lat,_lng,_photo,'present',CASE WHEN m='gps' THEN 'mobile' ELSE 'mobile_selfie' END,_offline);
 ELSIF k='check_in' THEN
  UPDATE public.hr_attendance SET check_in_at=_at,check_in_lat=_lat,check_in_lng=_lng,check_in_selfie=_photo,status='present',source=CASE WHEN m='gps' THEN 'mobile' ELSE 'mobile_selfie' END,offline_punch=offline_punch OR _offline WHERE id=a.id;
 ELSE
  UPDATE public.hr_attendance SET check_out_at=_at,check_out_lat=_lat,check_out_lng=_lng,check_out_selfie=_photo,source=CASE WHEN m='gps' THEN 'mobile' ELSE 'mobile_selfie' END,offline_punch=offline_punch OR _offline WHERE id=a.id;
 END IF;
 RETURN jsonb_build_object('kind',k,'date',d);
END $$;
CREATE OR REPLACE FUNCTION public.commit_mobile_punch_internal(_tenant uuid,_user uuid,_method text,_lat double precision,_lng double precision,_photo text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT public.commit_mobile_punch_at_internal(_tenant,_user,_method,_lat,_lng,_photo,now(),false) $$;
CREATE OR REPLACE FUNCTION public.commit_mobile_punch_offline(_tenant uuid,_user uuid,_method text,_at timestamptz,_lat double precision DEFAULT NULL,_lng double precision DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT public.commit_mobile_punch_at_internal(_tenant,_user,_method,_lat,_lng,NULL,_at,true) $$;
REVOKE ALL ON FUNCTION public.commit_mobile_punch_at_internal(uuid,uuid,text,double precision,double precision,text,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.commit_mobile_punch_offline(uuid,uuid,text,timestamptz,double precision,double precision) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_mobile_punch_offline(uuid,uuid,text,timestamptz,double precision,double precision) TO service_role;
GRANT EXECUTE ON FUNCTION public.commit_mobile_punch_at_internal(uuid,uuid,text,double precision,double precision,text,timestamptz,boolean) TO service_role;

-- 2) Phone status reported while the employee app is open
CREATE TABLE public.hr_device_status(
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 battery_pct integer CHECK (battery_pct BETWEEN 0 AND 100),
 charging boolean,
 app_visible boolean NOT NULL DEFAULT true,
 last_seen timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.hr_device_status TO authenticated;
GRANT ALL ON public.hr_device_status TO service_role;
ALTER TABLE public.hr_device_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY device_status_read ON public.hr_device_status FOR SELECT TO authenticated USING (
 tenant_id=public.current_tenant_id() AND (user_id=auth.uid() OR public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(),user_id)));
CREATE OR REPLACE FUNCTION public.report_device_status(_battery integer,_charging boolean,_visible boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid;
BEGIN
 SELECT tenant_id INTO t FROM public.profiles WHERE id=auth.uid() AND is_active AND NOT hr_hidden;
 IF t IS NULL THEN RETURN; END IF;
 INSERT INTO public.hr_device_status(user_id,tenant_id,battery_pct,charging,app_visible,last_seen)
 VALUES(auth.uid(),t,CASE WHEN _battery BETWEEN 0 AND 100 THEN _battery END,_charging,coalesce(_visible,true),now())
 ON CONFLICT(user_id) DO UPDATE SET tenant_id=EXCLUDED.tenant_id,battery_pct=coalesce(EXCLUDED.battery_pct,hr_device_status.battery_pct),charging=coalesce(EXCLUDED.charging,hr_device_status.charging),app_visible=EXCLUDED.app_visible,last_seen=now()
 WHERE hr_device_status.last_seen < now()-interval '30 seconds' OR hr_device_status.app_visible IS DISTINCT FROM EXCLUDED.app_visible;
END $$;
REVOKE ALL ON FUNCTION public.report_device_status(integer,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.report_device_status(integer,boolean,boolean) TO authenticated;

-- 3) Attendance from real field activity
ALTER TABLE public.payroll_settings ADD COLUMN IF NOT EXISTS activity_attendance_min integer NOT NULL DEFAULT 3 CHECK (activity_attendance_min BETWEEN 0 AND 50);
CREATE OR REPLACE FUNCTION public.hr_activity_count(_tenant uuid,_user uuid,_day date) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT (SELECT count(*) FROM public.op_visits WHERE tenant_id=_tenant AND rep_id=_user AND visit_date=_day AND status='completed')::int
  +(SELECT count(*) FROM public.op_sales_orders WHERE tenant_id=_tenant AND rep_id=_user AND order_date=_day AND status<>'cancelled')::int
  +(SELECT count(*) FROM public.op_collections WHERE tenant_id=_tenant AND rep_id=_user AND (created_at AT TIME ZONE 'Africa/Cairo')::date=_day)::int $$;
REVOKE ALL ON FUNCTION public.hr_activity_count(uuid,uuid,date) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.hr_activity_days(_from date,_to date) RETURNS TABLE(user_id uuid,day date,activity integer,required integer) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=public.current_tenant_id(); req int;
BEGIN
 IF t IS NULL OR NOT public.is_hr(auth.uid()) OR public.is_master(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 IF _to<_from OR _to-_from>62 THEN RAISE EXCEPTION 'اختر فترة حتى شهرين'; END IF;
 SELECT activity_attendance_min INTO req FROM public.payroll_settings WHERE tenant_id=t;
 IF coalesce(req,0)=0 OR NOT public.tenant_has_feature(t,'sales') THEN RETURN; END IF;
 RETURN QUERY
 WITH acts AS (
  SELECT rep_id u, visit_date dd FROM public.op_visits WHERE tenant_id=t AND status='completed' AND visit_date BETWEEN _from AND _to
  UNION ALL SELECT rep_id, order_date FROM public.op_sales_orders WHERE tenant_id=t AND status<>'cancelled' AND order_date BETWEEN _from AND _to
  UNION ALL SELECT rep_id,(created_at AT TIME ZONE 'Africa/Cairo')::date FROM public.op_collections WHERE tenant_id=t AND (created_at AT TIME ZONE 'Africa/Cairo')::date BETWEEN _from AND _to)
 SELECT a.u,a.dd,count(*)::int,req FROM acts a
 JOIN public.profiles p ON p.id=a.u AND p.tenant_id=t AND NOT p.hr_hidden
 WHERE a.dd < (now() AT TIME ZONE 'Africa/Cairo')::date
  AND NOT EXISTS(SELECT 1 FROM public.hr_attendance x WHERE x.tenant_id=t AND x.user_id=a.u AND x.date=a.dd AND (x.check_in_at IS NOT NULL OR x.status IN ('leave','mission','holiday','off')))
  AND NOT EXISTS(SELECT 1 FROM public.hr_leave_requests l WHERE l.tenant_id=t AND l.user_id=a.u AND a.dd BETWEEN l.start_date AND l.end_date AND l.status IN ('pending','approved'))
 GROUP BY a.u,a.dd ORDER BY a.dd DESC;
END $$;
CREATE OR REPLACE FUNCTION public.hr_apply_activity_day(_user uuid,_day date) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=public.current_tenant_id(); req int; n int; r text;
BEGIN
 IF t IS NULL OR NOT public.is_hr(auth.uid()) OR public.is_master(auth.uid()) OR auth.uid()=_user THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user AND tenant_id=t AND NOT hr_hidden) THEN RAISE EXCEPTION 'الموظف ليس في شركتك'; END IF;
 IF _day >= (now() AT TIME ZONE 'Africa/Cairo')::date THEN RAISE EXCEPTION 'لأيام سابقة فقط'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('activity:'||_user::text||_day::text));
 IF NOT EXISTS(SELECT 1 FROM public.hr_activity_days(_day,_day) x WHERE x.user_id=_user) THEN RAISE EXCEPTION 'اليوم غير مؤهل أو تمت معالجته'; END IF;
 SELECT activity_attendance_min INTO req FROM public.payroll_settings WHERE tenant_id=t;
 n:=public.hr_activity_count(t,_user,_day);
 IF n>=req THEN
  INSERT INTO public.hr_attendance(tenant_id,user_id,date,status,source,edit_reason,edited_by,edited_at)
  VALUES(t,_user,_day,'mission','activity','حضور بالنشاط الميداني: '||n||' عمليات',auth.uid(),now())
  ON CONFLICT (user_id,date) DO UPDATE SET status='mission',source='activity',original_status=hr_attendance.status,edit_reason=EXCLUDED.edit_reason,edited_by=auth.uid(),edited_at=now();
  r:='attendance';
 ELSE
  INSERT INTO public.hr_leave_requests(tenant_id,user_id,leave_type,start_date,end_date,reason)
  VALUES(t,_user,'mission',_day,_day,'نشاط ميداني بدون بصمة: '||n||' من '||req||' عمليات مطلوبة — بانتظار المدير');
  r:='mission_request';
 END IF;
 INSERT INTO public.hr_audit_log(tenant_id,table_name,row_id,action,actor_id,old_data,new_data) VALUES(t,'hr_attendance',_user,'activity_attendance',auth.uid(),NULL,jsonb_build_object('day',_day,'activity',n,'required',req,'result',r));
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.hr_activity_days(date,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.hr_apply_activity_day(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hr_activity_days(date,date),public.hr_apply_activity_day(uuid,date) TO authenticated;

-- 6) Clearance: sales and fleet stages when those modules are on, any stage order
ALTER TABLE public.hr_clearance_steps DROP CONSTRAINT hr_clearance_steps_step_key_check;
ALTER TABLE public.hr_clearance_steps ADD CONSTRAINT hr_clearance_steps_step_key_check CHECK (step_key IN ('manager','sales','fleet','assets','it','finance','hr'));
CREATE OR REPLACE FUNCTION public.clearance_seed_steps() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE keys text[]:=ARRAY['manager']; i int;
BEGIN
 IF public.tenant_has_feature(NEW.tenant_id,'sales') THEN keys:=keys||'sales'; END IF;
 IF public.tenant_has_feature(NEW.tenant_id,'delivery') THEN keys:=keys||'fleet'; END IF;
 keys:=keys||ARRAY['assets','it','finance','hr'];
 FOR i IN 1..array_length(keys,1) LOOP INSERT INTO public.hr_clearance_steps(request_id,step_order,step_key) VALUES(NEW.id,i,keys[i]); END LOOP;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.clearance_step_guard() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE req RECORD; pending_before INT;
BEGIN
 IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
 IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'تم البت في هذه الخطوة مسبقاً'; END IF;
 SELECT * INTO req FROM public.hr_clearance_requests WHERE id = NEW.request_id;
 IF req.status <> 'in_progress' THEN RAISE EXCEPTION 'طلب إخلاء الطرف مغلق'; END IF;
 IF auth.uid() = req.user_id THEN RAISE EXCEPTION 'لا يمكن لمقدم الطلب اعتماد أي خطوة'; END IF;
 SELECT COUNT(*) INTO pending_before FROM public.hr_clearance_steps WHERE request_id = NEW.request_id AND step_order < NEW.step_order AND status <> 'approved';
 IF pending_before > 0 THEN RAISE EXCEPTION 'يجب اعتماد الخطوات السابقة أولاً'; END IF;
 IF NEW.step_key = 'manager' THEN
  IF NOT (public.is_manager_of(auth.uid(), req.user_id) OR public.is_hr(auth.uid())) THEN RAISE EXCEPTION 'هذه الخطوة للمدير المباشر'; END IF;
 ELSIF NEW.step_key = 'sales' THEN
  IF NOT (public.has_role(auth.uid(),'manager') OR public.is_hr(auth.uid())) THEN RAISE EXCEPTION 'هذه الخطوة لإدارة المبيعات'; END IF;
 ELSIF NEW.step_key = 'fleet' THEN
  IF NOT (public.has_role(auth.uid(),'delivery_manager') OR public.is_hr(auth.uid())) THEN RAISE EXCEPTION 'هذه الخطوة لإدارة الحركة'; END IF;
 ELSIF NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح لك باعتماد هذه الخطوة';
 END IF;
 NEW.decided_by := auth.uid(); NEW.decided_at := now();
 IF NEW.status = 'rejected' THEN
  UPDATE public.hr_clearance_requests SET status = 'rejected' WHERE id = NEW.request_id;
 ELSIF NEW.status = 'approved' AND NOT EXISTS(SELECT 1 FROM public.hr_clearance_steps WHERE request_id=NEW.request_id AND id<>NEW.id AND status<>'approved') THEN
  UPDATE public.hr_clearance_requests SET status = 'completed' WHERE id = NEW.request_id;
 END IF;
 RETURN NEW;
END $$;

-- 8) Opening advance balances imported from a previous system
ALTER TABLE public.hr_advances ADD COLUMN IF NOT EXISTS reference text;
ALTER TABLE public.hr_advances ADD COLUMN IF NOT EXISTS opening_balance boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS hr_advances_tenant_reference_uq ON public.hr_advances(tenant_id,reference) WHERE reference IS NOT NULL;
CREATE OR REPLACE FUNCTION public.hr_import_opening_advances(_rows jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=public.current_tenant_id(); r jsonb; i jsonb; u uuid; adv uuid; n int:=0; k int; total numeric;
BEGIN
 IF t IS NULL OR NOT public.is_hr(auth.uid()) OR public.is_master(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 IF jsonb_typeof(_rows)<>'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'الملف فارغ أو كبير جدًا'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
  SELECT id INTO u FROM public.profiles WHERE tenant_id=t AND employee_code=r->>'employee_code' AND NOT hr_hidden LIMIT 1;
  IF u IS NULL THEN RAISE EXCEPTION 'كود موظف غير موجود: %', r->>'employee_code'; END IF;
  IF EXISTS(SELECT 1 FROM public.hr_advances WHERE tenant_id=t AND reference=r->>'reference') THEN RAISE EXCEPTION 'مرجع مستورد سابقًا: %', r->>'reference'; END IF;
  SELECT sum((x->>'amount')::numeric) INTO total FROM jsonb_array_elements(r->'installments') x;
  IF coalesce(total,0)<=0 THEN RAISE EXCEPTION 'رصيد غير صالح للمرجع %', r->>'reference'; END IF;
  INSERT INTO public.hr_advances(tenant_id,user_id,total_amount,installments_count,disbursed_at,status,reference,opening_balance)
  VALUES(t,u,total,jsonb_array_length(r->'installments'),(r->>'issued_on')::date,'disbursed',r->>'reference',true) RETURNING id INTO adv;
  k:=0;
  FOR i IN SELECT * FROM jsonb_array_elements(r->'installments') ORDER BY value->>'month' LOOP
   k:=k+1;
   INSERT INTO public.hr_advance_installments(advance_id,installment_no,due_month,amount) VALUES(adv,k,((i->>'month')||'-01')::date,(i->>'amount')::numeric);
  END LOOP;
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.hr_import_opening_advances(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.hr_import_opening_advances(jsonb) TO authenticated;