CREATE FUNCTION public.op_screen(_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT auth.uid() IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hr_company_screens WHERE tenant_id=current_tenant_id() AND _key=ANY(blocked)) AND NOT EXISTS(SELECT 1 FROM hr_screen_access WHERE user_id=auth.uid() AND NOT (_key=ANY(screens))); $$;
CREATE FUNCTION public.op_manager() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT NOT is_master(auth.uid()) AND EXISTS(SELECT 1 FROM user_roles WHERE user_id=auth.uid() AND role::text IN ('company_admin','hr_manager','hr_clerk')); $$;
REVOKE ALL ON FUNCTION public.op_screen(text), public.op_manager() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_screen(text), public.op_manager() TO authenticated,service_role;
CREATE TABLE public.op_task_limits(tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id), daily_min integer NOT NULL DEFAULT 0 CHECK(daily_min>=0), daily_max integer NOT NULL DEFAULT 0 CHECK(daily_max>=0 AND (daily_max=0 OR daily_max>=daily_min)), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_task_limits TO authenticated; GRANT ALL ON public.op_task_limits TO service_role; ALTER TABLE public.op_task_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_limits_read ON public.op_task_limits FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/tasks'));
CREATE POLICY op_limits_module ON public.op_task_limits AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'tasks')) WITH CHECK(tenant_has_feature(tenant_id,'tasks'));
CREATE TABLE public.op_tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), title text NOT NULL CHECK(length(trim(title)) BETWEEN 2 AND 150), description text NOT NULL DEFAULT '', assignee_id uuid NOT NULL REFERENCES public.profiles(id), created_by uuid NOT NULL, due_date date NOT NULL, priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','high')), proof_required boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned','in_progress','submitted','completed','cancelled')), proof_url text, notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX op_tasks_day ON public.op_tasks(tenant_id,assignee_id,due_date);
GRANT SELECT ON public.op_tasks TO authenticated; GRANT ALL ON public.op_tasks TO service_role; ALTER TABLE public.op_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_tasks_read ON public.op_tasks FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/tasks') AND (is_master(auth.uid()) OR op_manager() OR assignee_id=auth.uid()));
CREATE POLICY op_tasks_module ON public.op_tasks AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'tasks')) WITH CHECK(tenant_has_feature(tenant_id,'tasks'));
CREATE FUNCTION public.op_task_command(_action text,_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE t uuid:=current_tenant_id(); u uuid:=auth.uid(); row_old op_tasks; new_id uuid; assignee uuid; due date; lim integer; ct integer; next_status text; BEGIN
IF t IS NULL OR NOT tenant_has_feature(t,'tasks') OR NOT op_screen('/tasks') OR is_master(u) THEN RAISE EXCEPTION 'موديول المهام غير متاح'; END IF;
IF _action='limits' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 INSERT INTO op_task_limits(tenant_id,daily_min,daily_max) VALUES(t,(_data->>'daily_min')::int,(_data->>'daily_max')::int) ON CONFLICT(tenant_id) DO UPDATE SET daily_min=excluded.daily_min,daily_max=excluded.daily_max,updated_at=now();
 INSERT INTO hr_audit_log(tenant_id,actor_id,table_name,row_id,action,new_data) VALUES(t,u,'op_task_limits',t,'set_task_limits',_data); RETURN t;
ELSIF _action='create' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 assignee:=(_data->>'assignee_id')::uuid; due:=(_data->>'due_date')::date;
 IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=assignee AND tenant_id=t AND is_active AND NOT hr_hidden) THEN RAISE EXCEPTION 'اختر موظفًا نشطًا من الشركة'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(t::text||assignee::text||due::text,0));
 SELECT daily_max INTO lim FROM op_task_limits WHERE tenant_id=t;
 SELECT count(*) INTO ct FROM op_tasks WHERE tenant_id=t AND assignee_id=assignee AND due_date=due AND status<>'cancelled';
 IF COALESCE(lim,0)>0 AND ct>=lim THEN RAISE EXCEPTION 'تم الوصول للحد اليومي للمهام'; END IF;
 INSERT INTO op_tasks(tenant_id,title,description,assignee_id,created_by,due_date,priority,proof_required) VALUES(t,_data->>'title',COALESCE(_data->>'description',''),assignee,u,due,COALESCE(_data->>'priority','normal'),COALESCE((_data->>'proof_required')::boolean,false)) RETURNING id INTO new_id;
ELSE
 SELECT * INTO row_old FROM op_tasks WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF row_old.id IS NULL THEN RAISE EXCEPTION 'المهمة غير موجودة'; END IF;
 IF _action IN ('start','submit') THEN
  IF row_old.assignee_id<>u THEN RAISE EXCEPTION 'المهمة تخص موظفًا آخر'; END IF;
  IF _action='start' AND row_old.status='assigned' THEN next_status:='in_progress';
  ELSIF _action='submit' AND row_old.status IN ('assigned','in_progress') THEN
   IF row_old.proof_required AND NULLIF(_data->>'proof_url','') IS NULL THEN RAISE EXCEPTION 'صورة الإثبات مطلوبة'; END IF;
   IF NULLIF(_data->>'proof_url','') IS NOT NULL AND (_data->>'proof_url') NOT LIKE t::text||'/'||u::text||'/%' THEN RAISE EXCEPTION 'إثبات غير صالح'; END IF;
   IF NULLIF(_data->>'proof_url','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='task-proofs' AND name=_data->>'proof_url' AND owner_id=u::text) THEN RAISE EXCEPTION 'صورة الإثبات غير موجودة'; END IF;
   next_status:='submitted';
  ELSE RAISE EXCEPTION 'انتقال حالة غير صالح'; END IF;
 ELSIF op_manager() THEN
  IF _action='approve' AND row_old.status='submitted' THEN next_status:='completed';
  ELSIF _action='return' AND row_old.status='submitted' AND length(trim(COALESCE(_data->>'notes','')))>=3 THEN next_status:='in_progress';
  ELSIF _action='cancel' AND row_old.status IN ('assigned','in_progress','submitted') AND length(trim(COALESCE(_data->>'notes','')))>=3 THEN next_status:='cancelled';
  ELSE RAISE EXCEPTION 'اكتب السبب أو راجع حالة المهمة'; END IF;
 ELSE RAISE EXCEPTION 'غير مصرح'; END IF;
 UPDATE op_tasks SET status=next_status, notes=COALESCE(_data->>'notes',notes),proof_url=COALESCE(NULLIF(_data->>'proof_url',''),proof_url),updated_at=now() WHERE id=row_old.id; new_id:=row_old.id;
END IF;
INSERT INTO hr_audit_log(tenant_id,actor_id,table_name,row_id,action,old_data,new_data) VALUES(t,u,'op_tasks',new_id,'task_'||_action,CASE WHEN row_old.id IS NOT NULL THEN to_jsonb(row_old) END,_data); RETURN new_id; END $$;
REVOKE ALL ON FUNCTION public.op_task_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_task_command(text,jsonb) TO authenticated;
CREATE POLICY op_task_proof_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='task-proofs' AND (storage.foldername(name))[1]=current_tenant_id()::text AND (storage.foldername(name))[2]=auth.uid()::text AND tenant_has_feature(current_tenant_id(),'tasks') AND op_screen('/tasks') AND NOT is_master(auth.uid()));
CREATE POLICY op_task_proof_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='task-proofs' AND (storage.foldername(name))[1]=current_tenant_id()::text AND tenant_has_feature(current_tenant_id(),'tasks') AND op_screen('/tasks') AND (op_manager() OR is_master(auth.uid()) OR (storage.foldername(name))[2]=auth.uid()::text));