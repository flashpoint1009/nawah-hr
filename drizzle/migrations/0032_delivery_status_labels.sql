CREATE OR REPLACE FUNCTION public.dl_transition_ok(_from text, _to text, _dispatcher boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE
AS $$
  SELECT _from = _to OR CASE WHEN _dispatcher THEN (_from, _to) IN (VALUES
    ('new','assigned'),('new','cancelled'),
    ('assigned','new'),('assigned','out_for_delivery'),('assigned','cancelled'),
    ('out_for_delivery','delivered'),('out_for_delivery','postponed'),('out_for_delivery','failed'),
    ('postponed','assigned'),('postponed','new'),('postponed','out_for_delivery'),('postponed','cancelled'),
    ('failed','assigned'),('failed','out_for_delivery'),('failed','returned'),
    ('returned','new'),('returned','assigned'),('returned','cancelled'))
  ELSE (_from, _to) IN (VALUES
    ('assigned','out_for_delivery'),
    ('out_for_delivery','delivered'),('out_for_delivery','postponed'),('out_for_delivery','failed'),
    ('postponed','out_for_delivery'),('failed','out_for_delivery'))
  END
$$;

CREATE OR REPLACE FUNCTION public.dl_status_label(_s text)
RETURNS text LANGUAGE sql IMMUTABLE
AS $$ SELECT CASE _s WHEN 'new' THEN 'جديد' WHEN 'assigned' THEN 'مُسند للمندوب' WHEN 'out_for_delivery' THEN 'خرج للتوصيل' WHEN 'delivered' THEN 'تم التسليم' WHEN 'postponed' THEN 'مؤجل' WHEN 'failed' THEN 'تعذّر التسليم' WHEN 'returned' THEN 'مرتجع' WHEN 'cancelled' THEN 'ملغي' ELSE _s END $$;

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
      RAISE EXCEPTION 'لا يمكن تحويل الطلب من «%» إلى «%»', public.dl_status_label(OLD.status), public.dl_status_label(NEW.status);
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