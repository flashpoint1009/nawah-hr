CREATE TABLE public.op_forms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), title text NOT NULL CHECK(length(trim(title)) BETWEEN 2 AND 150), fields jsonb NOT NULL DEFAULT '[]', approvers uuid[] NOT NULL DEFAULT '{}', published boolean NOT NULL DEFAULT false, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_forms TO authenticated; GRANT ALL ON public.op_forms TO service_role; ALTER TABLE public.op_forms ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_forms_read ON public.op_forms FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/forms') AND (published OR op_manager() OR is_master(auth.uid())));
CREATE POLICY op_forms_module ON public.op_forms AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'forms')) WITH CHECK(tenant_has_feature(tenant_id,'forms'));
CREATE TABLE public.op_form_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), form_id uuid NOT NULL REFERENCES public.op_forms(id), user_id uuid NOT NULL REFERENCES public.profiles(id), title text NOT NULL, fields jsonb NOT NULL, answers jsonb NOT NULL, approvers uuid[] NOT NULL, step integer NOT NULL DEFAULT 1, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), decisions jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_form_requests TO authenticated; GRANT ALL ON public.op_form_requests TO service_role; ALTER TABLE public.op_form_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_form_requests_read ON public.op_form_requests FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/forms') AND (user_id=auth.uid() OR auth.uid()=ANY(approvers) OR op_manager() OR is_master(auth.uid())));
CREATE POLICY op_form_requests_module ON public.op_form_requests AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'forms')) WITH CHECK(tenant_has_feature(tenant_id,'forms'));
CREATE FUNCTION public.op_form_command(_action text,_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE t uuid:=current_tenant_id(); u uuid:=auth.uid(); f op_forms; r op_form_requests; field jsonb; val jsonb; a uuid; chain uuid[]; keys text[]:='{}'; new_id uuid; BEGIN
IF t IS NULL OR NOT tenant_has_feature(t,'forms') OR NOT op_screen('/forms') OR is_master(u) THEN RAISE EXCEPTION 'موديول النماذج غير متاح'; END IF;
IF _action='create' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 IF jsonb_typeof(_data->'fields') IS DISTINCT FROM 'array' OR jsonb_array_length(_data->'fields') NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'أضف حقول النموذج'; END IF;
 FOR field IN SELECT value FROM jsonb_array_elements(_data->'fields') LOOP
 IF COALESCE(field->>'key','') !~ '^[a-z][a-z0-9_]{0,39}$' OR field->>'key'=ANY(keys) OR length(trim(COALESCE(field->>'label','')))<2 OR COALESCE(field->>'type','') NOT IN ('text','number','date','select') THEN RAISE EXCEPTION 'راجع حقول النموذج'; END IF;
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
REVOKE ALL ON FUNCTION public.op_form_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_form_command(text,jsonb) TO authenticated;