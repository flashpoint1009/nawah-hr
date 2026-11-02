CREATE OR REPLACE FUNCTION public.op_import_customers(_rows jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=current_tenant_id(); u uuid:=auth.uid(); r jsonb; n bigint; nm text; ph text; rep uuid; inserted integer:=0; skipped jsonb:='[]'::jsonb;
BEGIN
 IF t IS NULL OR NOT tenant_has_feature(t,'sales') OR NOT op_screen('/sales') OR is_master(u) THEN RAISE EXCEPTION 'موديول المبيعات غير متاح'; END IF;
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'الملف يجب أن يحتوي من 1 إلى 500 عميل'; END IF;
 FOR r, n IN SELECT value, ordinality FROM jsonb_array_elements(_rows) WITH ORDINALITY LOOP
  nm:=trim(coalesce(r->>'name','')); ph:=trim(coalesce(r->>'phone',''));
  IF length(nm) NOT BETWEEN 2 AND 150 OR length(ph)>30 OR length(coalesce(r->>'address',''))>300 OR length(coalesce(r->>'route_name',''))>100 THEN
   skipped:=skipped||jsonb_build_array(jsonb_build_object('row',coalesce((r->>'row')::int,n),'name',nm,'reason','بيانات غير صالحة')); CONTINUE;
  END IF;
  SELECT id INTO rep FROM profiles WHERE tenant_id=t AND lower(employee_code)=lower(trim(coalesce(r->>'rep_code',''))) AND is_active AND NOT hr_hidden LIMIT 1;
  IF rep IS NULL THEN skipped:=skipped||jsonb_build_array(jsonb_build_object('row',coalesce((r->>'row')::int,n),'name',nm,'reason','كود المندوب غير موجود في الشركة')); CONTINUE; END IF;
  IF EXISTS(SELECT 1 FROM op_customers c WHERE c.tenant_id=t AND lower(trim(c.name))=lower(nm) AND trim(c.phone)=ph) THEN
   skipped:=skipped||jsonb_build_array(jsonb_build_object('row',coalesce((r->>'row')::int,n),'name',nm,'reason','العميل مسجل بالفعل')); CONTINUE;
  END IF;
  INSERT INTO op_customers(tenant_id,name,phone,address,route_name,rep_id) VALUES(t,nm,ph,trim(coalesce(r->>'address','')),trim(coalesce(r->>'route_name','')),rep);
  inserted:=inserted+1;
 END LOOP;
 INSERT INTO hr_audit_log(tenant_id,actor_id,table_name,action,new_data) VALUES(t,u,'op_customers','sales_customer_import',jsonb_build_object('inserted',inserted,'skipped',jsonb_array_length(skipped)));
 RETURN jsonb_build_object('inserted',inserted,'skipped',skipped);
END $$;
REVOKE ALL ON FUNCTION public.op_import_customers(jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_import_customers(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.op_form_command(_action text,_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE t uuid:=current_tenant_id(); u uuid:=auth.uid(); f op_forms; r op_form_requests; field jsonb; val jsonb; a uuid; chain uuid[]; keys text[]:='{}'; new_id uuid; BEGIN
IF t IS NULL OR NOT tenant_has_feature(t,'forms') OR NOT op_screen('/forms') OR is_master(u) THEN RAISE EXCEPTION 'موديول النماذج غير متاح'; END IF;
IF _action='create' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 IF jsonb_typeof(_data->'fields') IS DISTINCT FROM 'array' OR jsonb_array_length(_data->'fields') NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'أضف حقول النموذج'; END IF;
 FOR field IN SELECT value FROM jsonb_array_elements(_data->'fields') LOOP
 IF COALESCE(field->>'key','') !~ '^[a-z][a-z0-9_]{0,39}$' OR field->>'key'=ANY(keys) OR length(trim(COALESCE(field->>'label','')))<2 OR COALESCE(field->>'type','') NOT IN ('text','number','date','select','file') THEN RAISE EXCEPTION 'راجع حقول النموذج'; END IF;
 keys:=array_append(keys,field->>'key');
 IF field->>'type'='select' AND (jsonb_typeof(field->'options') IS DISTINCT FROM 'array' OR jsonb_array_length(field->'options') NOT BETWEEN 1 AND 30) THEN RAISE EXCEPTION 'أضف اختيارات القائمة'; END IF;
 END LOOP;
 SELECT array_agg(value::uuid) INTO chain FROM jsonb_array_elements_text(_data->'approvers');
 IF COALESCE(cardinality(chain),0) NOT BETWEEN 1 AND 5 OR cardinality(chain)<>(SELECT count(DISTINCT x) FROM unnest(chain) x) THEN RAISE EXCEPTION 'اختر من واحد إلى خمسة معتمدين مختلفين'; END IF;
 FOREACH a IN ARRAY chain LOOP
 IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=a AND tenant_id=t AND is_active AND NOT hr_hidden) OR NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=a AND role::text IN ('company_admin','hr_manager','hr_clerk','manager')) THEN RAISE EXCEPTION 'المعتمد غير مؤهل أو خارج الشركة'; END IF;
 END LOOP;
 INSERT INTO op_forms(tenant_id,title,fields,approvers,created_by) VALUES(t,_data->>'title',_data->'fields',chain,u) RETURNING id INTO new_id;
ELSIF _action='publish' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 UPDATE op_forms SET published=(_data->>'published')::boolean WHERE id=(_data->>'id')::uuid AND tenant_id=t RETURNING id INTO new_id;
 IF new_id IS NULL THEN RAISE EXCEPTION 'النموذج غير موجود'; END IF;
ELSIF _action='submit' THEN
 SELECT * INTO f FROM op_forms WHERE id=(_data->>'id')::uuid AND tenant_id=t AND published;
 IF f.id IS NULL OR u=ANY(f.approvers) THEN RAISE EXCEPTION 'النموذج غير متاح أو لا يجوز اعتماد طلبك بنفسك'; END IF;
 IF jsonb_typeof(_data->'answers') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'إجابات غير صالحة'; END IF;
 FOR field IN SELECT value FROM jsonb_array_elements(f.fields) LOOP
 val:=(_data->'answers')->(field->>'key');
 IF COALESCE((field->>'required')::boolean,false) AND (val IS NULL OR val='null'::jsonb OR trim(val#>>'{}')='') THEN RAISE EXCEPTION 'أكمل الحقول المطلوبة'; END IF;
 IF val IS NOT NULL AND val<>'null'::jsonb AND trim(val#>>'{}')<>'' THEN
 IF field->>'type'='number' AND (val#>>'{}') !~ '^-?[0-9]+(\.[0-9]+)?$' THEN RAISE EXCEPTION 'قيمة رقمية غير صالحة'; END IF;
 IF field->>'type'='date' THEN PERFORM (val#>>'{}')::date; END IF;
 IF field->>'type'='select' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(field->'options') opt WHERE opt=val#>>'{}') THEN RAISE EXCEPTION 'اختيار غير صالح'; END IF;
 IF field->>'type'='file' AND ((val#>>'{}') NOT LIKE t::text||'/'||u::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='form-files' AND name=val#>>'{}')) THEN RAISE EXCEPTION 'المرفق غير موجود؛ ارفع الملف مرة أخرى'; END IF;
 END IF;
 END LOOP;
 INSERT INTO op_form_requests(tenant_id,form_id,user_id,title,fields,answers,approvers) VALUES(t,f.id,u,f.title,f.fields,_data->'answers',f.approvers) RETURNING id INTO new_id;
ELSIF _action IN ('approve','reject') THEN
 SELECT * INTO r FROM op_form_requests WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF r.id IS NULL OR r.status<>'pending' OR r.approvers[r.step]<>u OR r.user_id=u THEN RAISE EXCEPTION 'الطلب ليس في مرحلة اعتمادك'; END IF;
 IF _action='reject' AND length(trim(COALESCE(_data->>'reason','')))<3 THEN RAISE EXCEPTION 'اكتب سبب الرفض'; END IF;
 UPDATE op_form_requests SET decisions=decisions||jsonb_build_array(jsonb_build_object('user',u,'action',_action,'reason',COALESCE(_data->>'reason',''),'at',now())), status=CASE WHEN _action='reject' THEN 'rejected' WHEN step=cardinality(approvers) THEN 'approved' ELSE 'pending' END, step=CASE WHEN _action='approve' AND step<cardinality(approvers) THEN step+1 ELSE step END WHERE id=r.id; new_id:=r.id;
ELSE RAISE EXCEPTION 'أمر غير صالح'; END IF;
INSERT INTO hr_audit_log(tenant_id,actor_id,table_name,row_id,action,new_data) VALUES(t,u,'op_forms',new_id,'form_'||_action,_data); RETURN new_id; END $$;

CREATE POLICY op_form_file_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='form-files' AND (storage.foldername(name))[1]=public.current_tenant_id()::text AND (storage.foldername(name))[2]=auth.uid()::text AND public.tenant_has_feature(public.current_tenant_id(),'forms') AND public.op_screen('/forms') AND NOT public.is_master(auth.uid()));
CREATE POLICY op_form_file_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='form-files' AND (storage.foldername(name))[1]=public.current_tenant_id()::text AND public.tenant_has_feature(public.current_tenant_id(),'forms') AND public.op_screen('/forms') AND ((storage.foldername(name))[2]=auth.uid()::text OR public.op_manager() OR public.is_master(auth.uid()) OR EXISTS(SELECT 1 FROM public.op_form_requests r, jsonb_each_text(r.answers) e WHERE r.tenant_id=public.current_tenant_id() AND auth.uid()=ANY(r.approvers) AND e.value=name)));
CREATE POLICY op_form_file_delete_unused ON storage.objects FOR DELETE TO authenticated USING(bucket_id='form-files' AND (storage.foldername(name))[1]=public.current_tenant_id()::text AND (storage.foldername(name))[2]=auth.uid()::text AND NOT EXISTS(SELECT 1 FROM public.op_form_requests r, jsonb_each_text(r.answers) e WHERE r.tenant_id=public.current_tenant_id() AND e.value=name));