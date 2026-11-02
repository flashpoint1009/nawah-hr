CREATE TABLE public.op_products(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),code text NOT NULL CHECK(length(trim(code)) BETWEEN 1 AND 40),name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 150),unit text NOT NULL DEFAULT 'وحدة' CHECK(length(trim(unit)) BETWEEN 1 AND 30),unit_price numeric(14,2) NOT NULL CHECK(unit_price>0),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,code));
GRANT SELECT ON public.op_products TO authenticated; GRANT ALL ON public.op_products TO service_role;
ALTER TABLE public.op_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY products_read ON public.op_products FOR SELECT TO authenticated USING(tenant_id=public.current_tenant_id() AND public.op_screen('/sales'));
CREATE POLICY products_module ON public.op_products AS RESTRICTIVE FOR ALL TO authenticated USING(public.tenant_has_feature(tenant_id,'sales')) WITH CHECK(public.tenant_has_feature(tenant_id,'sales'));
CREATE TABLE public.op_warehouses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 150),address text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,name));
GRANT SELECT ON public.op_warehouses TO authenticated; GRANT ALL ON public.op_warehouses TO service_role;
ALTER TABLE public.op_warehouses ENABLE ROW LEVEL SECURITY;
CREATE POLICY warehouses_read ON public.op_warehouses FOR SELECT TO authenticated USING(tenant_id=public.current_tenant_id() AND public.op_screen('/sales'));
CREATE POLICY warehouses_module ON public.op_warehouses AS RESTRICTIVE FOR ALL TO authenticated USING(public.tenant_has_feature(tenant_id,'sales')) WITH CHECK(public.tenant_has_feature(tenant_id,'sales'));
CREATE TABLE public.op_stock_balances(tenant_id uuid NOT NULL REFERENCES public.tenants(id),warehouse_id uuid NOT NULL REFERENCES public.op_warehouses(id),product_id uuid NOT NULL REFERENCES public.op_products(id),quantity numeric(16,3) NOT NULL DEFAULT 0 CHECK(quantity>=0),reserved numeric(16,3) NOT NULL DEFAULT 0 CHECK(reserved>=0 AND reserved<=quantity),PRIMARY KEY(warehouse_id,product_id));
GRANT SELECT ON public.op_stock_balances TO authenticated; GRANT ALL ON public.op_stock_balances TO service_role;
ALTER TABLE public.op_stock_balances ENABLE ROW LEVEL SECURITY;
CREATE POLICY balances_read ON public.op_stock_balances FOR SELECT TO authenticated USING(tenant_id=public.current_tenant_id() AND public.op_screen('/sales'));
CREATE POLICY balances_module ON public.op_stock_balances AS RESTRICTIVE FOR ALL TO authenticated USING(public.tenant_has_feature(tenant_id,'sales')) WITH CHECK(public.tenant_has_feature(tenant_id,'sales'));
CREATE TABLE public.op_stock_movements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),warehouse_id uuid NOT NULL REFERENCES public.op_warehouses(id),product_id uuid NOT NULL REFERENCES public.op_products(id),order_id uuid REFERENCES public.op_sales_orders(id),kind text NOT NULL CHECK(kind IN ('receive','adjust','transfer_in','transfer_out','reserve','release','issue')),quantity_delta numeric(16,3) NOT NULL DEFAULT 0,reserved_delta numeric(16,3) NOT NULL DEFAULT 0,reason text NOT NULL,actor_id uuid NOT NULL REFERENCES public.profiles(id),transfer_id uuid,created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.op_stock_movements TO authenticated; GRANT ALL ON public.op_stock_movements TO service_role;
ALTER TABLE public.op_stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY movements_read ON public.op_stock_movements FOR SELECT TO authenticated USING(tenant_id=public.current_tenant_id() AND public.op_screen('/sales') AND (public.op_manager() OR public.is_master(auth.uid())));
CREATE POLICY movements_module ON public.op_stock_movements AS RESTRICTIVE FOR ALL TO authenticated USING(public.tenant_has_feature(tenant_id,'sales')) WITH CHECK(public.tenant_has_feature(tenant_id,'sales'));
CREATE OR REPLACE FUNCTION public.op_inventory_command(_action text,_data jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t uuid:=public.current_tenant_id(); u uuid:=auth.uid(); w uuid; dest uuid; p uuid; q numeric; balance numeric; held numeric; result uuid; reason text:=trim(coalesce(_data->>'reason',''));
BEGIN
 IF t IS NULL OR NOT public.tenant_has_feature(t,'sales') OR NOT public.op_screen('/sales') OR NOT public.op_manager() OR public.is_master(u) THEN RAISE EXCEPTION 'غير مصرح بإدارة المخزون'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('inventory:'||t::text));
 IF _action='product' THEN
  INSERT INTO public.op_products(tenant_id,code,name,unit,unit_price) VALUES(t,upper(trim(_data->>'code')),trim(_data->>'name'),trim(_data->>'unit'),(_data->>'unit_price')::numeric) RETURNING id INTO result;
 ELSIF _action='warehouse' THEN
  INSERT INTO public.op_warehouses(tenant_id,name,address) VALUES(t,trim(_data->>'name'),coalesce(_data->>'address','')) RETURNING id INTO result;
 ELSIF _action IN ('receive','adjust','transfer') THEN
  w:=(_data->>'warehouse_id')::uuid; p:=(_data->>'product_id')::uuid; q:=(_data->>'quantity')::numeric;
  IF NOT EXISTS(SELECT 1 FROM public.op_warehouses WHERE id=w AND tenant_id=t) OR NOT EXISTS(SELECT 1 FROM public.op_products WHERE id=p AND tenant_id=t) THEN RAISE EXCEPTION 'الصنف أو المخزن خارج الشركة'; END IF;
  IF q IS NULL OR q<=0 OR q>100000000 OR q<>round(q,3) OR length(reason)<3 OR length(reason)>1000 THEN RAISE EXCEPTION 'أدخل كمية موجبة وسبب الحركة'; END IF;
  INSERT INTO public.op_stock_balances(tenant_id,warehouse_id,product_id) VALUES(t,w,p) ON CONFLICT DO NOTHING;
  SELECT quantity,reserved INTO balance,held FROM public.op_stock_balances WHERE warehouse_id=w AND product_id=p FOR UPDATE;
  result:=gen_random_uuid();
  IF _action='receive' THEN
   UPDATE public.op_stock_balances SET quantity=quantity+q WHERE warehouse_id=w AND product_id=p;
   INSERT INTO public.op_stock_movements(id,tenant_id,warehouse_id,product_id,kind,quantity_delta,reason,actor_id) VALUES(result,t,w,p,'receive',q,reason,u);
  ELSIF _action='adjust' THEN
   IF q<held THEN RAISE EXCEPTION 'رصيد الجرد أقل من الكمية المحجوزة'; END IF;
   UPDATE public.op_stock_balances SET quantity=q WHERE warehouse_id=w AND product_id=p;
   INSERT INTO public.op_stock_movements(id,tenant_id,warehouse_id,product_id,kind,quantity_delta,reason,actor_id) VALUES(result,t,w,p,'adjust',q-balance,reason,u);
  ELSE
   dest:=(_data->>'destination_id')::uuid;
   IF dest IS NULL OR dest=w OR NOT EXISTS(SELECT 1 FROM public.op_warehouses WHERE id=dest AND tenant_id=t) THEN RAISE EXCEPTION 'اختر مخزن وجهة مختلف داخل الشركة'; END IF;
   IF balance-held<q THEN RAISE EXCEPTION 'الكمية المتاحة لا تكفي للتحويل'; END IF;
   INSERT INTO public.op_stock_balances(tenant_id,warehouse_id,product_id) VALUES(t,dest,p) ON CONFLICT DO NOTHING;
   UPDATE public.op_stock_balances SET quantity=quantity-q WHERE warehouse_id=w AND product_id=p;
   UPDATE public.op_stock_balances SET quantity=quantity+q WHERE warehouse_id=dest AND product_id=p;
   INSERT INTO public.op_stock_movements(tenant_id,warehouse_id,product_id,kind,quantity_delta,reason,actor_id,transfer_id) VALUES(t,w,p,'transfer_out',-q,reason,u,result),(t,dest,p,'transfer_in',q,reason,u,result);
  END IF;
 ELSE RAISE EXCEPTION 'حركة مخزون غير صالحة'; END IF;
 INSERT INTO public.hr_audit_log(tenant_id,actor_id,table_name,row_id,action,new_data) VALUES(t,u,'op_stock_movements',result,'inventory_'||_action,_data);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.op_inventory_command(text,jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.op_inventory_command(text,jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.op_order_inventory() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE item jsonb; line record; product public.op_products%ROWTYPE; w uuid; q numeric; balance numeric; held numeric; delta numeric; reserve_delta numeric; kind text; normalized jsonb:='[]';
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'pending' THEN RAISE EXCEPTION 'الطلب الجديد يجب أن يبدأ بالمراجعة'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
   IF item ? 'product_id' THEN
    SELECT * INTO product FROM public.op_products WHERE id=(item->>'product_id')::uuid AND tenant_id=NEW.tenant_id;
    w:=(item->>'warehouse_id')::uuid; q:=(item->>'quantity')::numeric;
    IF product.id IS NULL OR w IS NULL OR NOT EXISTS(SELECT 1 FROM public.op_warehouses WHERE id=w AND tenant_id=NEW.tenant_id) THEN RAISE EXCEPTION 'الصنف أو المخزن خارج الشركة'; END IF;
    IF q IS NULL OR q<=0 OR q>100000 OR q<>round(q,3) THEN RAISE EXCEPTION 'راجع كمية الصنف'; END IF;
    item:=item||jsonb_build_object('name',product.name,'unit',product.unit);
   END IF;
   normalized:=normalized||jsonb_build_array(item);
  END LOOP;
  NEW.items:=normalized;
  RETURN NEW;
 END IF;
 IF NEW.items IS DISTINCT FROM OLD.items OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN RAISE EXCEPTION 'بنود الطلب محفوظة ولا تعدل بعد إنشائه'; END IF;
 IF NEW.status=OLD.status THEN RETURN NEW; END IF;
 IF NEW.status='approved' AND OLD.status='pending' THEN kind:='reserve';
 ELSIF NEW.status='delivered' AND OLD.status='prepared' THEN kind:='issue';
 ELSIF NEW.status='cancelled' AND OLD.status IN ('approved','prepared') THEN kind:='release';
 ELSE RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('inventory:'||NEW.tenant_id::text));
 FOR line IN SELECT (value->>'warehouse_id')::uuid warehouse,(value->>'product_id')::uuid product,sum((value->>'quantity')::numeric) qty FROM jsonb_array_elements(NEW.items) WHERE value ? 'product_id' GROUP BY 1,2 ORDER BY 1,2 LOOP
  INSERT INTO public.op_stock_balances(tenant_id,warehouse_id,product_id) VALUES(NEW.tenant_id,line.warehouse,line.product) ON CONFLICT DO NOTHING;
  SELECT quantity,reserved INTO balance,held FROM public.op_stock_balances WHERE warehouse_id=line.warehouse AND product_id=line.product AND tenant_id=NEW.tenant_id FOR UPDATE;
  IF kind='reserve' AND balance-held<line.qty THEN RAISE EXCEPTION 'الكمية المتاحة لا تكفي لاعتماد الطلب'; END IF;
  IF kind IN ('issue','release') AND held<line.qty THEN RAISE EXCEPTION 'الكمية المحجوزة غير كافية'; END IF;
  delta:=CASE WHEN kind='issue' THEN -line.qty ELSE 0 END; reserve_delta:=CASE WHEN kind='reserve' THEN line.qty ELSE -line.qty END;
  UPDATE public.op_stock_balances SET quantity=quantity+delta,reserved=reserved+reserve_delta WHERE warehouse_id=line.warehouse AND product_id=line.product;
  INSERT INTO public.op_stock_movements(tenant_id,warehouse_id,product_id,order_id,kind,quantity_delta,reserved_delta,reason,actor_id) VALUES(NEW.tenant_id,line.warehouse,line.product,NEW.id,kind,delta,reserve_delta,'طلب '||left(NEW.id::text,8),auth.uid());
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.op_order_inventory() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER order_inventory BEFORE INSERT OR UPDATE ON public.op_sales_orders FOR EACH ROW EXECUTE FUNCTION public.op_order_inventory();