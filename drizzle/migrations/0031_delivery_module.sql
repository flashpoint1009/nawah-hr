-- Per-company add-on modules on top of the package
ALTER TABLE public.tenant_subscriptions ADD COLUMN IF NOT EXISTS modules text[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.tenant_has_feature(_tenant uuid, _feature text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS(SELECT 1 FROM public.tenant_subscriptions s JOIN public.subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=_tenant AND s.status='active' AND (_feature=ANY(p.features) OR _feature=ANY(s.modules))); $$;

CREATE OR REPLACE FUNCTION public.current_subscription()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT jsonb_build_object('name',p.name,'limit',p.max_employees,'features',p.features || s.modules,'modules',s.modules) FROM public.tenant_subscriptions s JOIN public.subscription_plans p ON p.id=s.plan_id WHERE s.tenant_id=public.current_tenant_id() AND s.status='active'; $$;

-- Delivery roles
CREATE OR REPLACE FUNCTION public.is_dispatcher(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user AND role::text IN ('admin','company_admin','delivery_manager')) $$;

CREATE OR REPLACE FUNCTION public.is_courier(_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user AND role::text = 'courier') $$;

CREATE OR REPLACE FUNCTION public.dl_valid_courier(_tenant uuid, _user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user AND tenant_id=_tenant AND is_active) AND public.is_courier(_user) $$;

CREATE OR REPLACE FUNCTION public.dl_transition_ok(_from text, _to text, _dispatcher boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE
AS $$
  SELECT _from = _to OR CASE WHEN _dispatcher THEN (_from, _to) IN (VALUES
    ('new','assigned'),('new','cancelled'),
    ('assigned','new'),('assigned','out_for_delivery'),('assigned','cancelled'),
    ('out_for_delivery','delivered'),('out_for_delivery','postponed'),('out_for_delivery','failed'),
    ('postponed','assigned'),('postponed','new'),('postponed','out_for_delivery'),('postponed','cancelled'),
    ('failed','assigned'),('failed','out_for_delivery'),('failed','returned'),
    ('returned','new'),('returned','cancelled'))
  ELSE (_from, _to) IN (VALUES
    ('assigned','out_for_delivery'),
    ('out_for_delivery','delivered'),('out_for_delivery','postponed'),('out_for_delivery','failed'),
    ('postponed','out_for_delivery'),('failed','out_for_delivery'))
  END
$$;

-- Tables
CREATE TABLE public.dl_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  courier_id uuid NOT NULL REFERENCES public.profiles(id),
  settled_by uuid NOT NULL REFERENCES public.profiles(id),
  orders_count integer NOT NULL DEFAULT 0,
  returned_count integer NOT NULL DEFAULT 0,
  expected_amount numeric(12,2) NOT NULL DEFAULT 0,
  received_amount numeric(12,2) NOT NULL DEFAULT 0,
  difference numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dl_settlements_tenant_courier ON public.dl_settlements(tenant_id, courier_id, created_at DESC);

CREATE TABLE public.dl_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  seq integer NOT NULL DEFAULT 0,
  ref text,
  customer_name text NOT NULL,
  phone text NOT NULL,
  alt_phone text,
  address text NOT NULL,
  area text,
  latitude double precision,
  longitude double precision,
  cod_amount numeric(12,2) NOT NULL DEFAULT 0,
  collected_amount numeric(12,2),
  notes text,
  scheduled_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Africa/Cairo')::date,
  status text NOT NULL DEFAULT 'new',
  courier_id uuid REFERENCES public.profiles(id),
  assigned_at timestamptz,
  picked_at timestamptz,
  delivered_at timestamptz,
  fail_reason text,
  postponed_to date,
  courier_note text,
  last_lat double precision,
  last_lng double precision,
  proof_path text,
  settlement_id uuid REFERENCES public.dl_settlements(id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dl_orders_status_check CHECK (status IN ('new','assigned','out_for_delivery','delivered','postponed','failed','returned','cancelled')),
  CONSTRAINT dl_orders_amount_check CHECK (cod_amount >= 0 AND (collected_amount IS NULL OR collected_amount >= 0)),
  CONSTRAINT dl_orders_lat_check CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  CONSTRAINT dl_orders_lng_check CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
  CONSTRAINT dl_orders_text_check CHECK (length(customer_name) BETWEEN 1 AND 150 AND length(phone) BETWEEN 6 AND 20 AND length(address) BETWEEN 1 AND 500)
);
CREATE UNIQUE INDEX dl_orders_tenant_seq ON public.dl_orders(tenant_id, seq);
CREATE UNIQUE INDEX dl_orders_tenant_ref ON public.dl_orders(tenant_id, ref) WHERE ref IS NOT NULL;
CREATE INDEX dl_orders_tenant_date ON public.dl_orders(tenant_id, scheduled_date);
CREATE INDEX dl_orders_courier_status ON public.dl_orders(courier_id, status);

CREATE TABLE public.dl_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.dl_orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  courier_id uuid,
  actor_id uuid,
  note text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dl_order_events_order ON public.dl_order_events(order_id, created_at);

CREATE TABLE public.dl_location_pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  accuracy double precision,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dl_pings_coords_check CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
);
CREATE INDEX dl_pings_user_time ON public.dl_location_pings(tenant_id, user_id, recorded_at DESC);

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dl_orders TO authenticated;
GRANT SELECT ON public.dl_order_events TO authenticated;
GRANT SELECT ON public.dl_settlements TO authenticated;
GRANT SELECT, INSERT ON public.dl_location_pings TO authenticated;
GRANT ALL ON public.dl_orders, public.dl_order_events, public.dl_settlements, public.dl_location_pings TO service_role;

ALTER TABLE public.dl_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dl_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dl_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dl_location_pings ENABLE ROW LEVEL SECURITY;

-- Module entitlement wall (restrictive: applies on top of every other policy)
CREATE POLICY dl_orders_module_guard ON public.dl_orders AS RESTRICTIVE FOR ALL TO authenticated USING (public.tenant_has_feature(tenant_id,'courier')) WITH CHECK (public.tenant_has_feature(tenant_id,'courier'));
CREATE POLICY dl_events_module_guard ON public.dl_order_events AS RESTRICTIVE FOR ALL TO authenticated USING (public.tenant_has_feature(tenant_id,'courier'));
CREATE POLICY dl_settlements_module_guard ON public.dl_settlements AS RESTRICTIVE FOR ALL TO authenticated USING (public.tenant_has_feature(tenant_id,'courier'));
CREATE POLICY dl_pings_module_guard ON public.dl_location_pings AS RESTRICTIVE FOR ALL TO authenticated USING (public.tenant_has_feature(tenant_id,'courier')) WITH CHECK (public.tenant_has_feature(tenant_id,'courier'));

CREATE POLICY "dl orders read" ON public.dl_orders FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_dispatcher(auth.uid()) OR courier_id = auth.uid()));
CREATE POLICY "dl orders create" ON public.dl_orders FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_dispatcher(auth.uid()));
CREATE POLICY "dl orders update" ON public.dl_orders FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_dispatcher(auth.uid()) OR courier_id = auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND (public.is_dispatcher(auth.uid()) OR courier_id = auth.uid()));
CREATE POLICY "dl orders delete" ON public.dl_orders FOR DELETE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_dispatcher(auth.uid()) AND status IN ('new','cancelled') AND settlement_id IS NULL);

CREATE POLICY "dl events read" ON public.dl_order_events FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_dispatcher(auth.uid()) OR EXISTS (SELECT 1 FROM public.dl_orders o WHERE o.id = order_id AND o.courier_id = auth.uid())));
CREATE POLICY "dl settlements read" ON public.dl_settlements FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_dispatcher(auth.uid()) OR courier_id = auth.uid()));
CREATE POLICY "dl pings read" ON public.dl_location_pings FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_dispatcher(auth.uid()) OR user_id = auth.uid()));
CREATE POLICY "dl pings own insert" ON public.dl_location_pings FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() AND user_id = auth.uid() AND public.is_courier(auth.uid()));

-- Order guards
CREATE OR REPLACE FUNCTION public.dl_orders_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.tenant_id := public.current_tenant_id();
    NEW.created_by := auth.uid();
  END IF;
  IF NEW.tenant_id IS NULL THEN RAISE EXCEPTION 'الشركة غير محددة'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('dl_orders:' || NEW.tenant_id::text));
  SELECT coalesce(max(seq), 0) + 1 INTO NEW.seq FROM public.dl_orders WHERE tenant_id = NEW.tenant_id;
  NEW.ref := nullif(btrim(NEW.ref), '');
  NEW.collected_amount := NULL; NEW.settlement_id := NULL; NEW.picked_at := NULL; NEW.delivered_at := NULL;
  NEW.fail_reason := NULL; NEW.postponed_to := NULL; NEW.courier_note := NULL; NEW.proof_path := NULL;
  NEW.last_lat := NULL; NEW.last_lng := NULL;
  IF NEW.courier_id IS NOT NULL THEN
    IF NOT public.dl_valid_courier(NEW.tenant_id, NEW.courier_id) THEN RAISE EXCEPTION 'المندوب غير موجود في شركتك أو ليس مندوب توصيل'; END IF;
    NEW.status := 'assigned'; NEW.assigned_at := now();
  ELSE
    NEW.status := 'new'; NEW.assigned_at := NULL;
  END IF;
  NEW.created_at := now(); NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.dl_orders_before_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_disp boolean;
  v_courier_cols text[] := ARRAY['status','collected_amount','fail_reason','postponed_to','courier_note','last_lat','last_lng','proof_path'];
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.seq IS DISTINCT FROM OLD.seq OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'لا يمكن تعديل هوية الطلب';
  END IF;
  -- Trusted settlement path (dl_settle) only links orders to a settlement
  IF current_setting('nawah.dl_settling', true) = 'on' THEN
    NEW.updated_at := now();
    RETURN NEW;
  END IF;
  IF NEW.settlement_id IS DISTINCT FROM OLD.settlement_id THEN RAISE EXCEPTION 'التسوية تتم من شاشة التسويات فقط'; END IF;
  IF OLD.settlement_id IS NOT NULL THEN RAISE EXCEPTION 'الطلب تمت تسويته ولا يمكن تعديله'; END IF;
  IF OLD.status IN ('delivered','cancelled') THEN RAISE EXCEPTION 'الطلب مغلق ولا يمكن تعديله'; END IF;

  v_disp := v_uid IS NULL OR public.is_dispatcher(v_uid);
  IF NOT v_disp THEN
    IF OLD.courier_id IS DISTINCT FROM v_uid THEN RAISE EXCEPTION 'الطلب ليس مسندًا إليك'; END IF;
    IF (to_jsonb(NEW) - v_courier_cols - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - v_courier_cols - 'updated_at') THEN
      RAISE EXCEPTION 'المندوب يحدّث حالة الطلب فقط';
    END IF;
  END IF;

  -- Courier (re)assignment by dispatcher
  IF NEW.courier_id IS DISTINCT FROM OLD.courier_id THEN
    IF OLD.status NOT IN ('new','assigned','postponed','failed','returned') THEN
      RAISE EXCEPTION 'لا يمكن تغيير المندوب أثناء خروج الطلب للتوصيل';
    END IF;
    IF NEW.courier_id IS NULL THEN
      NEW.status := 'new'; NEW.assigned_at := NULL;
    ELSE
      IF NOT public.dl_valid_courier(NEW.tenant_id, NEW.courier_id) THEN RAISE EXCEPTION 'المندوب غير موجود في شركتك أو ليس مندوب توصيل'; END IF;
      IF NEW.status = OLD.status THEN NEW.status := 'assigned'; END IF;
      NEW.assigned_at := now();
    END IF;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT public.dl_transition_ok(OLD.status, NEW.status, v_disp) THEN
      RAISE EXCEPTION 'لا يمكن تحويل الطلب من % إلى %', OLD.status, NEW.status;
    END IF;
    IF NEW.status = 'out_for_delivery' THEN NEW.picked_at := coalesce(OLD.picked_at, now()); END IF;
    IF NEW.status = 'delivered' THEN
      IF NEW.collected_amount IS NULL THEN RAISE EXCEPTION 'سجّل المبلغ المحصّل'; END IF;
      IF NEW.collected_amount <> NEW.cod_amount AND coalesce(btrim(NEW.courier_note), '') = '' THEN
        RAISE EXCEPTION 'اكتب سبب اختلاف المبلغ المحصّل عن المطلوب';
      END IF;
      NEW.delivered_at := now(); NEW.fail_reason := NULL; NEW.postponed_to := NULL;
    ELSE
      NEW.collected_amount := NULL; NEW.delivered_at := NULL;
    END IF;
    IF NEW.status = 'failed' AND coalesce(btrim(NEW.fail_reason), '') = '' THEN RAISE EXCEPTION 'اختر سبب تعذّر التسليم'; END IF;
    IF NEW.status = 'postponed' THEN
      IF NEW.postponed_to IS NULL OR NEW.postponed_to < (now() AT TIME ZONE 'Africa/Cairo')::date THEN RAISE EXCEPTION 'حدد موعد التأجيل (اليوم أو بعده)'; END IF;
      NEW.scheduled_date := NEW.postponed_to;
    END IF;
    IF NEW.status IN ('new') THEN NEW.courier_id := NULL; NEW.assigned_at := NULL; END IF;
  ELSIF NOT v_disp THEN
    -- courier may only attach location/proof/note without a status change
    IF NEW.collected_amount IS DISTINCT FROM OLD.collected_amount OR NEW.fail_reason IS DISTINCT FROM OLD.fail_reason OR NEW.postponed_to IS DISTINCT FROM OLD.postponed_to THEN
      RAISE EXCEPTION 'غيّر حالة الطلب لتسجيل التحصيل أو التأجيل أو التعذر';
    END IF;
  END IF;

  IF NEW.status NOT IN ('new','cancelled','returned') AND NEW.courier_id IS NULL THEN RAISE EXCEPTION 'اختر مندوب التوصيل أولًا'; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.dl_orders_after()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status OR NEW.courier_id IS DISTINCT FROM OLD.courier_id THEN
    INSERT INTO public.dl_order_events(tenant_id, order_id, status, courier_id, actor_id, note, latitude, longitude)
    VALUES (NEW.tenant_id, NEW.id, NEW.status, NEW.courier_id, auth.uid(),
      CASE NEW.status
        WHEN 'failed' THEN NEW.fail_reason || coalesce(' — ' || NEW.courier_note, '')
        WHEN 'postponed' THEN 'إلى ' || NEW.postponed_to::text || coalesce(' — ' || NEW.courier_note, '')
        WHEN 'delivered' THEN 'تحصيل ' || NEW.collected_amount::text || coalesce(' — ' || NEW.courier_note, '')
        ELSE NULL END,
      NEW.last_lat, NEW.last_lng);
  END IF;
  IF NEW.courier_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.courier_id IS DISTINCT FROM OLD.courier_id) THEN
    INSERT INTO public.hr_notifications(tenant_id, recipient_id, audience, kind, title, body, ref_user_id)
    VALUES (NEW.tenant_id, NEW.courier_id, 'user', 'delivery_assigned', 'طلب توصيل جديد #' || NEW.seq,
      NEW.customer_name || ' — ' || coalesce(NEW.area, NEW.address), NEW.courier_id);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER dl_orders_before_insert BEFORE INSERT ON public.dl_orders FOR EACH ROW EXECUTE FUNCTION public.dl_orders_before_insert();
CREATE TRIGGER dl_orders_before_update BEFORE UPDATE ON public.dl_orders FOR EACH ROW EXECUTE FUNCTION public.dl_orders_before_update();
CREATE TRIGGER dl_orders_after AFTER INSERT OR UPDATE ON public.dl_orders FOR EACH ROW EXECUTE FUNCTION public.dl_orders_after();

-- Location pings: identity from the session, throttled
CREATE OR REPLACE FUNCTION public.dl_pings_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.user_id := auth.uid();
    NEW.tenant_id := public.current_tenant_id();
  END IF;
  NEW.recorded_at := now();
  IF EXISTS (SELECT 1 FROM public.dl_location_pings WHERE user_id = NEW.user_id AND recorded_at > now() - interval '15 seconds') THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER dl_pings_before_insert BEFORE INSERT ON public.dl_location_pings FOR EACH ROW EXECUTE FUNCTION public.dl_pings_before_insert();

-- End-of-day cash settlement
CREATE OR REPLACE FUNCTION public.dl_settle(_courier uuid, _received numeric, _notes text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_tenant uuid := public.current_tenant_id();
  v_expected numeric; v_delivered int; v_failed int; v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_dispatcher(auth.uid()) THEN RAISE EXCEPTION 'متاح لمسؤولي التوصيل فقط'; END IF;
  IF v_tenant IS NULL OR NOT public.tenant_has_feature(v_tenant, 'courier') THEN RAISE EXCEPTION 'موديول التوصيل غير مفعّل لشركتك'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _courier AND tenant_id = v_tenant) THEN RAISE EXCEPTION 'المندوب ليس من شركتك'; END IF;
  IF _received IS NULL OR _received < 0 THEN RAISE EXCEPTION 'المبلغ المستلم غير صحيح'; END IF;
  PERFORM 1 FROM public.dl_orders WHERE tenant_id = v_tenant AND courier_id = _courier AND settlement_id IS NULL AND status IN ('delivered','failed') FOR UPDATE;
  SELECT coalesce(sum(collected_amount) FILTER (WHERE status = 'delivered'), 0),
         count(*) FILTER (WHERE status = 'delivered'), count(*) FILTER (WHERE status = 'failed')
    INTO v_expected, v_delivered, v_failed
    FROM public.dl_orders WHERE tenant_id = v_tenant AND courier_id = _courier AND settlement_id IS NULL AND status IN ('delivered','failed');
  IF v_delivered + v_failed = 0 THEN RAISE EXCEPTION 'لا توجد طلبات بانتظار التسوية لهذا المندوب'; END IF;
  INSERT INTO public.dl_settlements(tenant_id, courier_id, settled_by, orders_count, returned_count, expected_amount, received_amount, difference, notes)
  VALUES (v_tenant, _courier, auth.uid(), v_delivered, v_failed, v_expected, round(_received, 2), round(v_expected - _received, 2), nullif(btrim(coalesce(_notes, '')), ''))
  RETURNING id INTO v_id;
  PERFORM set_config('nawah.dl_settling', 'on', true);
  UPDATE public.dl_orders SET settlement_id = v_id, status = CASE WHEN status = 'failed' THEN 'returned' ELSE status END
   WHERE tenant_id = v_tenant AND courier_id = _courier AND settlement_id IS NULL AND status IN ('delivered','failed');
  PERFORM set_config('nawah.dl_settling', 'off', true);
  INSERT INTO public.hr_audit_log(tenant_id, table_name, row_id, action, actor_id, new_data)
  VALUES (v_tenant, 'dl_settlements', v_id, 'settle', auth.uid(), jsonb_build_object('courier_id', _courier, 'expected', v_expected, 'received', _received));
  RETURN v_id;
END $$;

-- Couriers with live position, open work, cash in hand and running balance
CREATE OR REPLACE FUNCTION public.dl_couriers()
RETURNS TABLE(id uuid, full_name text, employee_code text, phone text, last_lat double precision, last_lng double precision, last_seen timestamptz, open_orders integer, cash_in_hand numeric, balance numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT p.id, p.full_name, p.employee_code, p.phone, lp.latitude, lp.longitude, lp.recorded_at,
    (SELECT count(*)::int FROM public.dl_orders o WHERE o.tenant_id = p.tenant_id AND o.courier_id = p.id AND o.status IN ('assigned','out_for_delivery','postponed','failed') AND o.settlement_id IS NULL),
    (SELECT coalesce(sum(o.collected_amount), 0) FROM public.dl_orders o WHERE o.tenant_id = p.tenant_id AND o.courier_id = p.id AND o.status = 'delivered' AND o.settlement_id IS NULL),
    (SELECT coalesce(sum(s.difference), 0) FROM public.dl_settlements s WHERE s.tenant_id = p.tenant_id AND s.courier_id = p.id)
  FROM public.profiles p
  LEFT JOIN LATERAL (SELECT l.latitude, l.longitude, l.recorded_at FROM public.dl_location_pings l WHERE l.tenant_id = p.tenant_id AND l.user_id = p.id ORDER BY l.recorded_at DESC LIMIT 1) lp ON true
  WHERE p.tenant_id = public.current_tenant_id() AND p.is_active AND public.is_courier(p.id)
    AND (public.is_dispatcher(auth.uid()) OR p.id = auth.uid())
    AND public.tenant_has_feature(p.tenant_id, 'courier')
  ORDER BY p.full_name
$$;

REVOKE EXECUTE ON FUNCTION public.dl_settle(uuid, numeric, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.dl_couriers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dl_settle(uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dl_couriers() TO authenticated;

-- Proof-of-delivery photos: private bucket, <tenant_id>/<order_id>/<file>
CREATE OR REPLACE FUNCTION public.dl_can_access_order_path(_order text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.dl_orders o WHERE o.id::text = _order AND o.tenant_id = public.current_tenant_id() AND public.tenant_has_feature(o.tenant_id, 'courier') AND (public.is_dispatcher(auth.uid()) OR o.courier_id = auth.uid())) $$;

CREATE POLICY "delivery proofs read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'delivery-proofs' AND (storage.foldername(name))[1] = public.current_tenant_id()::text AND public.dl_can_access_order_path((storage.foldername(name))[2]));
CREATE POLICY "delivery proofs upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'delivery-proofs' AND (storage.foldername(name))[1] = public.current_tenant_id()::text AND public.dl_can_access_order_path((storage.foldername(name))[2]));