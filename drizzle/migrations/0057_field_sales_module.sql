CREATE TABLE public.op_customers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 150), phone text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '', route_name text NOT NULL DEFAULT '', rep_id uuid NOT NULL REFERENCES public.profiles(id), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_customers TO authenticated; GRANT ALL ON public.op_customers TO service_role; ALTER TABLE public.op_customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_customers_read ON public.op_customers FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/sales') AND (is_master(auth.uid()) OR op_manager() OR rep_id=auth.uid()));
CREATE POLICY op_customers_module ON public.op_customers AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'sales')) WITH CHECK(tenant_has_feature(tenant_id,'sales'));
CREATE TABLE public.op_visits(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), customer_id uuid NOT NULL REFERENCES public.op_customers(id), rep_id uuid NOT NULL REFERENCES public.profiles(id), visit_date date NOT NULL, status text NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','completed','cancelled')), notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_visits TO authenticated; GRANT ALL ON public.op_visits TO service_role; ALTER TABLE public.op_visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_visits_read ON public.op_visits FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/sales') AND (is_master(auth.uid()) OR op_manager() OR rep_id=auth.uid()));
CREATE POLICY op_visits_module ON public.op_visits AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'sales')) WITH CHECK(tenant_has_feature(tenant_id,'sales'));
CREATE TABLE public.op_sales_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), customer_id uuid NOT NULL REFERENCES public.op_customers(id), rep_id uuid NOT NULL REFERENCES public.profiles(id), order_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Africa/Cairo')::date, items jsonb NOT NULL, total numeric(14,2) NOT NULL CHECK(total>0), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','prepared','delivered','cancelled')), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_sales_orders TO authenticated; GRANT ALL ON public.op_sales_orders TO service_role; ALTER TABLE public.op_sales_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_sales_orders_read ON public.op_sales_orders FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/sales') AND (is_master(auth.uid()) OR op_manager() OR rep_id=auth.uid()));
CREATE POLICY op_sales_orders_module ON public.op_sales_orders AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'sales')) WITH CHECK(tenant_has_feature(tenant_id,'sales'));
CREATE TABLE public.op_collections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id), order_id uuid NOT NULL REFERENCES public.op_sales_orders(id), rep_id uuid NOT NULL REFERENCES public.profiles(id), amount numeric(14,2) NOT NULL CHECK(amount>0), receipt text NOT NULL CHECK(length(trim(receipt)) BETWEEN 2 AND 100), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(tenant_id,receipt));
GRANT SELECT ON public.op_collections TO authenticated; GRANT ALL ON public.op_collections TO service_role; ALTER TABLE public.op_collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY op_collections_read ON public.op_collections FOR SELECT TO authenticated USING(tenant_id=current_tenant_id() AND op_screen('/sales') AND (is_master(auth.uid()) OR op_manager() OR rep_id=auth.uid()));
CREATE POLICY op_collections_module ON public.op_collections AS RESTRICTIVE FOR ALL TO authenticated USING(tenant_has_feature(tenant_id,'sales')) WITH CHECK(tenant_has_feature(tenant_id,'sales'));
CREATE FUNCTION public.op_sales_command(_action text,_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE t uuid:=current_tenant_id(); u uuid:=auth.uid(); c op_customers; v op_visits; o op_sales_orders; new_id uuid; rep uuid; item jsonb; total_value numeric:=0; paid numeric; next_status text; BEGIN
IF t IS NULL OR NOT tenant_has_feature(t,'sales') OR NOT op_screen('/sales') OR is_master(u) THEN RAISE EXCEPTION 'موديول المبيعات غير متاح'; END IF;
IF _action='customer' THEN
 IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
 rep:=(_data->>'rep_id')::uuid;
 IF NOT EXISTS(SELECT 1 FROM profiles WHERE id=rep AND tenant_id=t AND is_active AND NOT hr_hidden) THEN RAISE EXCEPTION 'المندوب خارج الشركة'; END IF;
 INSERT INTO op_customers(tenant_id,name,phone,address,route_name,rep_id) VALUES(t,_data->>'name',COALESCE(_data->>'phone',''),COALESCE(_data->>'address',''),COALESCE(_data->>'route_name',''),rep) RETURNING id INTO new_id;
ELSIF _action IN ('visit','order') THEN
 SELECT * INTO c FROM op_customers WHERE id=(_data->>'customer_id')::uuid AND tenant_id=t;
 IF c.id IS NULL OR (NOT op_manager() AND c.rep_id<>u) THEN RAISE EXCEPTION 'العميل غير متاح'; END IF;
 IF _action='visit' THEN
 INSERT INTO op_visits(tenant_id,customer_id,rep_id,visit_date) VALUES(t,c.id,c.rep_id,(_data->>'visit_date')::date) RETURNING id INTO new_id;
 ELSE
 IF jsonb_typeof(_data->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(_data->'items') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'راجع بنود الطلب'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_data->'items') LOOP
 IF length(trim(COALESCE(item->>'name',''))) NOT BETWEEN 2 AND 150 OR COALESCE((item->>'quantity')::numeric,0)<=0 OR COALESCE((item->>'unit_price')::numeric,0)<=0 THEN RAISE EXCEPTION 'راجع الكميات والأسعار'; END IF;
 total_value:=total_value+round((item->>'quantity')::numeric*(item->>'unit_price')::numeric,2);
 END LOOP;
 INSERT INTO op_sales_orders(tenant_id,customer_id,rep_id,items,total) VALUES(t,c.id,c.rep_id,_data->'items',total_value) RETURNING id INTO new_id;
 END IF;
ELSIF _action='visit_complete' THEN
 SELECT * INTO v FROM op_visits WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF v.id IS NULL OR v.rep_id<>u OR v.status<>'planned' THEN RAISE EXCEPTION 'الزيارة غير متاحة'; END IF;
 IF length(trim(COALESCE(_data->>'notes','')))<3 THEN RAISE EXCEPTION 'اكتب نتيجة الزيارة'; END IF;
 UPDATE op_visits SET status='completed',notes=_data->>'notes' WHERE id=v.id; new_id:=v.id;
ELSE
 SELECT * INTO o FROM op_sales_orders WHERE id=(_data->>'id')::uuid AND tenant_id=t FOR UPDATE;
 IF o.id IS NULL OR (NOT op_manager() AND o.rep_id<>u) THEN RAISE EXCEPTION 'الطلب غير متاح'; END IF;
 SELECT COALESCE(sum(amount),0) INTO paid FROM op_collections WHERE order_id=o.id;
 IF _action='collect' THEN
  IF o.status NOT IN ('approved','prepared','delivered') OR COALESCE((_data->>'amount')::numeric,0)<=0 OR round((_data->>'amount')::numeric,2)>o.total-paid THEN RAISE EXCEPTION 'التحصيل يتجاوز المتبقي أو الطلب غير معتمد'; END IF;
  INSERT INTO op_collections(tenant_id,order_id,rep_id,amount,receipt) VALUES(t,o.id,u,round((_data->>'amount')::numeric,2),_data->>'receipt') RETURNING id INTO new_id;
 ELSE
  IF NOT op_manager() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  IF _action='approve' AND o.status='pending' THEN next_status:='approved';
  ELSIF _action='prepare' AND o.status='approved' THEN next_status:='prepared';
  ELSIF _action='deliver' AND o.status='prepared' THEN next_status:='delivered';
  ELSIF _action='cancel' AND o.status IN ('pending','approved','prepared') AND paid=0 AND length(trim(COALESCE(_data->>'notes','')))>=3 THEN next_status:='cancelled';
  ELSE RAISE EXCEPTION 'انتقال غير صالح؛ الطلب المحصل لا يلغى'; END IF;
  UPDATE op_sales_orders SET status=next_status WHERE id=o.id; new_id:=o.id;
 END IF;
END IF;
INSERT INTO hr_audit_log(tenant_id,actor_id,table_name,row_id,action,new_data) VALUES(t,u,'op_sales_orders',new_id,'sales_'||_action,_data); RETURN new_id; END $$;
REVOKE ALL ON FUNCTION public.op_sales_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_sales_command(text,jsonb) TO authenticated;