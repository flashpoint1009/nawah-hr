ALTER TABLE public.op_customers ADD COLUMN visit_days smallint[] NOT NULL DEFAULT '{}', ADD COLUMN lat double precision, ADD COLUMN lng double precision;
ALTER TABLE public.op_visits ADD COLUMN started_at timestamptz, ADD COLUMN ended_at timestamptz, ADD COLUMN start_lat double precision, ADD COLUMN start_lng double precision, ADD COLUMN outcome text NOT NULL DEFAULT '';
ALTER TABLE public.op_sales_orders ADD COLUMN delivered_at timestamptz, ADD COLUMN receiver_name text NOT NULL DEFAULT '', ADD COLUMN signature_path text;

CREATE FUNCTION public.op_field_command(_action text,_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=current_tenant_id(); u uuid:=auth.uid(); c op_customers; v op_visits; o op_sales_orders; d smallint; today date:=(now() AT TIME ZONE 'Africa/Cairo')::date; p text;
BEGIN
IF t IS NULL OR NOT tenant_has_feature(t,'sales') OR NOT op_screen('/sales') OR is_master(u) THEN RAISE EXCEPTION 'موديول المبيعات غير متاح'; END IF;
IF _action='route_days' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 SELECT * INTO c FROM op_customers WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF c.id IS NULL THEN RAISE EXCEPTION 'العميل غير متاح'; END IF;
 IF jsonb_typeof(_data->'days') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'راجع أيام الزيارة'; END IF;
 FOR d IN SELECT (value#>>'{}')::smallint FROM jsonb_array_elements(_data->'days') LOOP IF d NOT BETWEEN 0 AND 6 THEN RAISE EXCEPTION 'يوم غير صالح'; END IF; END LOOP;
 IF (_data->>'lat') IS NOT NULL AND (abs((_data->>'lat')::float8)>90 OR abs((_data->>'lng')::float8)>180) THEN RAISE EXCEPTION 'إحداثيات غير صالحة'; END IF;
 UPDATE op_customers SET visit_days=ARRAY(SELECT DISTINCT (value#>>'{}')::smallint FROM jsonb_array_elements(_data->'days') ORDER BY 1), lat=(_data->>'lat')::float8, lng=(_data->>'lng')::float8 WHERE id=c.id;
 RETURN c.id;
ELSIF _action='checkin' THEN
 SELECT * INTO c FROM op_customers WHERE id=(_data->>'customer_id')::uuid AND tenant_id=t;
 IF c.id IS NULL OR c.rep_id<>u THEN RAISE EXCEPTION 'العميل ليس على خط سيرك'; END IF;
 IF EXISTS(SELECT 1 FROM op_visits WHERE tenant_id=t AND rep_id=u AND started_at IS NOT NULL AND ended_at IS NULL) THEN RAISE EXCEPTION 'أنهِ الزيارة الجارية أولًا'; END IF;
 IF (_data->>'lat') IS NULL OR abs((_data->>'lat')::float8)>90 OR abs((_data->>'lng')::float8)>180 THEN RAISE EXCEPTION 'الموقع مطلوب لبدء الزيارة'; END IF;
 SELECT * INTO v FROM op_visits WHERE tenant_id=t AND customer_id=c.id AND rep_id=u AND visit_date=today AND status='planned' AND started_at IS NULL LIMIT 1 FOR UPDATE;
 IF v.id IS NULL THEN INSERT INTO op_visits(tenant_id,customer_id,rep_id,visit_date) VALUES(t,c.id,u,today) RETURNING * INTO v; END IF;
 UPDATE op_visits SET started_at=now(), start_lat=(_data->>'lat')::float8, start_lng=(_data->>'lng')::float8 WHERE id=v.id;
 RETURN v.id;
ELSIF _action='checkout' THEN
 SELECT * INTO v FROM op_visits WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF v.id IS NULL OR v.rep_id<>u OR v.started_at IS NULL OR v.ended_at IS NOT NULL THEN RAISE EXCEPTION 'الزيارة غير جارية'; END IF;
 IF COALESCE(_data->>'outcome','') NOT IN ('order','collection','no_order','closed') THEN RAISE EXCEPTION 'اختر نتيجة الزيارة'; END IF;
 UPDATE op_visits SET ended_at=now(), status='completed', outcome=_data->>'outcome', notes=left(COALESCE(_data->>'notes',''),2000) WHERE id=v.id;
 RETURN v.id;
ELSIF _action='deliver_signed' THEN
 SELECT * INTO o FROM op_sales_orders WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF o.id IS NULL OR (NOT op_manager() AND o.rep_id<>u) THEN RAISE EXCEPTION 'الطلب غير متاح'; END IF;
 IF o.status<>'prepared' THEN RAISE EXCEPTION 'الطلب ليس جاهزًا للتسليم'; END IF;
 IF length(trim(COALESCE(_data->>'receiver_name',''))) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'اكتب اسم المستلم'; END IF;
 p:=_data->>'signature_path';
 IF p IS NULL OR p NOT LIKE t::text||'/'||o.id::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='sales-proofs' AND name=p) THEN RAISE EXCEPTION 'التوقيع غير موجود؛ وقّع مرة أخرى'; END IF;
 UPDATE op_sales_orders SET status='delivered', delivered_at=now(), receiver_name=trim(_data->>'receiver_name'), signature_path=p WHERE id=o.id;
 RETURN o.id;
END IF;
RAISE EXCEPTION 'أمر غير معروف';
END $$;
REVOKE ALL ON FUNCTION public.op_field_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_field_command(text,jsonb) TO authenticated;

CREATE POLICY op_sales_proof_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='sales-proofs' AND (storage.foldername(name))[1]=public.current_tenant_id()::text AND public.tenant_has_feature(public.current_tenant_id(),'sales') AND public.op_screen('/sales') AND NOT public.is_master(auth.uid()) AND EXISTS(SELECT 1 FROM public.op_sales_orders o WHERE o.tenant_id=public.current_tenant_id() AND o.id::text=(storage.foldername(name))[2] AND o.status='prepared' AND (public.op_manager() OR o.rep_id=auth.uid())));
CREATE POLICY op_sales_proof_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='sales-proofs' AND (storage.foldername(name))[1]=public.current_tenant_id()::text AND public.tenant_has_feature(public.current_tenant_id(),'sales') AND public.op_screen('/sales') AND EXISTS(SELECT 1 FROM public.op_sales_orders o WHERE o.tenant_id=public.current_tenant_id() AND o.id::text=(storage.foldername(name))[2] AND (public.op_manager() OR public.is_master(auth.uid()) OR o.rep_id=auth.uid())));