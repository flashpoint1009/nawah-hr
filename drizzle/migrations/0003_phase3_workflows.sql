
-- ===== helpers =====
CREATE OR REPLACE FUNCTION public.is_manager_of(_manager UUID, _employee UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _employee AND manager_id = _manager)
$$;

-- Nobody decides their own request
CREATE OR REPLACE FUNCTION public.prevent_self_decision() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND auth.uid() IS NOT NULL AND auth.uid() = NEW.user_id THEN
    RAISE EXCEPTION 'لا يمكنك اعتماد أو رفض طلبك بنفسك';
  END IF;
  RETURN NEW;
END; $$;

-- ===== Leave =====
CREATE TABLE public.hr_leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual','casual','sick','unpaid','mission')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL CHECK (end_date >= start_date),
  days NUMERIC(5,2) NOT NULL DEFAULT 0,
  paid_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  unpaid_days NUMERIC(5,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  reason TEXT,
  decided_by UUID REFERENCES public.profiles(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.leave_before_insert() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hire DATE; ent NUMERIC; used NUMERIC; bal NUMERIC; casual_used NUMERIC;
BEGIN
  NEW.days := (NEW.end_date - NEW.start_date) + 1;
  NEW.decided_by := NULL; NEW.decided_at := NULL;
  IF NEW.leave_type = 'casual' THEN
    IF NEW.days > 2 THEN RAISE EXCEPTION 'الإجازة العارضة يومان متتاليان كحد أقصى'; END IF;
    SELECT COALESCE(SUM(days),0) INTO casual_used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'casual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
    IF casual_used + NEW.days > 6 THEN RAISE EXCEPTION 'تم تجاوز الحد السنوي للإجازة العارضة (6 أيام)'; END IF;
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0;
    NEW.status := 'approved'; NEW.decided_at := now();
  ELSIF NEW.leave_type = 'annual' THEN
    SELECT hire_date INTO hire FROM public.profiles WHERE id = NEW.user_id;
    IF hire IS NULL OR NEW.start_date < (hire + INTERVAL '6 months')::DATE THEN
      ent := 0;
    ELSIF NEW.start_date >= (hire + INTERVAL '10 years')::DATE THEN
      ent := 30;
    ELSE
      ent := 21;
    END IF;
    SELECT COALESCE(SUM(paid_days),0) INTO used FROM public.hr_leave_requests
      WHERE user_id = NEW.user_id AND leave_type = 'annual' AND status IN ('approved','pending')
        AND date_part('year', start_date) = date_part('year', NEW.start_date);
    bal := GREATEST(ent - used, 0);
    NEW.paid_days := LEAST(NEW.days, bal);
    NEW.unpaid_days := NEW.days - NEW.paid_days;
    NEW.status := 'pending';
  ELSIF NEW.leave_type = 'unpaid' THEN
    NEW.paid_days := 0; NEW.unpaid_days := NEW.days; NEW.status := 'pending';
  ELSE
    NEW.paid_days := NEW.days; NEW.unpaid_days := 0; NEW.status := 'pending';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_leave_before_insert BEFORE INSERT ON public.hr_leave_requests
FOR EACH ROW EXECUTE FUNCTION public.leave_before_insert();
CREATE TRIGGER trg_leave_no_self BEFORE UPDATE ON public.hr_leave_requests
FOR EACH ROW EXECUTE FUNCTION public.prevent_self_decision();

-- ===== Overtime / permission requests =====
CREATE TABLE public.hr_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  kind TEXT NOT NULL CHECK (kind IN ('overtime','permission')),
  request_date DATE NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes > 0),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by UUID REFERENCES public.profiles(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_requests_no_self BEFORE UPDATE ON public.hr_requests
FOR EACH ROW EXECUTE FUNCTION public.prevent_self_decision();
CREATE TRIGGER trg_advances_no_self BEFORE UPDATE ON public.hr_advances
FOR EACH ROW EXECUTE FUNCTION public.prevent_self_decision();

-- ===== Clearance =====
CREATE TABLE public.hr_clearance_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  last_working_day DATE NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE public.hr_clearance_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.hr_clearance_requests(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  step_key TEXT NOT NULL CHECK (step_key IN ('manager','assets','it','hr','finance')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by UUID REFERENCES public.profiles(id),
  decided_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE (request_id, step_order)
);

CREATE OR REPLACE FUNCTION public.clearance_create_steps() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.status := 'in_progress';
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_clearance_force_status BEFORE INSERT ON public.hr_clearance_requests
FOR EACH ROW EXECUTE FUNCTION public.clearance_create_steps();

CREATE OR REPLACE FUNCTION public.clearance_seed_steps() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.hr_clearance_steps (request_id, step_order, step_key) VALUES
    (NEW.id,1,'manager'),(NEW.id,2,'assets'),(NEW.id,3,'it'),(NEW.id,4,'hr'),(NEW.id,5,'finance');
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_clearance_seed AFTER INSERT ON public.hr_clearance_requests
FOR EACH ROW EXECUTE FUNCTION public.clearance_seed_steps();

CREATE OR REPLACE FUNCTION public.clearance_step_guard() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE req RECORD; pending_before INT;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF OLD.status <> 'pending' THEN RAISE EXCEPTION 'تم البت في هذه الخطوة مسبقاً'; END IF;
  SELECT * INTO req FROM public.hr_clearance_requests WHERE id = NEW.request_id;
  IF req.status <> 'in_progress' THEN RAISE EXCEPTION 'طلب إخلاء الطرف مغلق'; END IF;
  IF auth.uid() = req.user_id THEN RAISE EXCEPTION 'لا يمكن لمقدم الطلب اعتماد أي خطوة'; END IF;
  SELECT COUNT(*) INTO pending_before FROM public.hr_clearance_steps
    WHERE request_id = NEW.request_id AND step_order < NEW.step_order AND status <> 'approved';
  IF pending_before > 0 THEN RAISE EXCEPTION 'يجب اعتماد الخطوات السابقة أولاً'; END IF;
  IF NEW.step_key = 'manager' THEN
    IF NOT (public.is_manager_of(auth.uid(), req.user_id) OR public.is_hr(auth.uid())) THEN
      RAISE EXCEPTION 'هذه الخطوة للمدير المباشر';
    END IF;
  ELSIF NOT public.is_hr(auth.uid()) THEN
    RAISE EXCEPTION 'غير مصرح لك باعتماد هذه الخطوة';
  END IF;
  NEW.decided_by := auth.uid(); NEW.decided_at := now();
  IF NEW.status = 'rejected' THEN
    UPDATE public.hr_clearance_requests SET status = 'rejected' WHERE id = NEW.request_id;
  ELSIF NEW.step_order = 5 AND NEW.status = 'approved' THEN
    UPDATE public.hr_clearance_requests SET status = 'completed' WHERE id = NEW.request_id;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_clearance_step_guard BEFORE UPDATE ON public.hr_clearance_steps
FOR EACH ROW EXECUTE FUNCTION public.clearance_step_guard();

-- ===== Notifications (HR inbox alerts) =====
CREATE TABLE public.hr_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id),
  recipient_id UUID REFERENCES public.profiles(id),
  audience TEXT NOT NULL DEFAULT 'user' CHECK (audience IN ('user','hr')),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  ref_user_id UUID REFERENCES public.profiles(id),
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===== Attendance override audit columns =====
ALTER TABLE public.hr_attendance
  ADD COLUMN original_status TEXT,
  ADD COLUMN edit_reason TEXT,
  ADD COLUMN edited_by UUID REFERENCES public.profiles(id),
  ADD COLUMN edited_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.attendance_override_guard() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.check_in_at IS DISTINCT FROM OLD.check_in_at
       OR NEW.check_out_at IS DISTINCT FROM OLD.check_out_at OR NEW.late_minutes IS DISTINCT FROM OLD.late_minutes
       OR NEW.overtime_minutes IS DISTINCT FROM OLD.overtime_minutes) THEN
    IF NEW.edit_reason IS NULL OR length(trim(NEW.edit_reason)) < 3 OR NEW.edit_reason IS NOT DISTINCT FROM OLD.edit_reason THEN
      RAISE EXCEPTION 'سبب التعديل إلزامي';
    END IF;
    NEW.original_status := COALESCE(OLD.original_status, OLD.status);
    NEW.edited_by := auth.uid(); NEW.edited_at := now(); NEW.source := 'manual_override';
  ELSIF TG_OP = 'INSERT' AND NEW.source = 'manual_override' THEN
    IF NEW.edit_reason IS NULL OR length(trim(NEW.edit_reason)) < 3 THEN RAISE EXCEPTION 'سبب التعديل إلزامي'; END IF;
    NEW.edited_by := auth.uid(); NEW.edited_at := now();
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_attendance_override_guard BEFORE INSERT OR UPDATE ON public.hr_attendance
FOR EACH ROW EXECUTE FUNCTION public.attendance_override_guard();

-- ===== Audit log =====
CREATE TABLE public.hr_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID,
  table_name TEXT NOT NULL,
  row_id UUID,
  action TEXT NOT NULL,
  actor_id UUID,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION public.write_audit() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
        n JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
        t UUID;
BEGIN
  t := COALESCE((n->>'tenant_id')::UUID, (o->>'tenant_id')::UUID, public.current_tenant_id());
  INSERT INTO public.hr_audit_log (tenant_id, table_name, row_id, action, actor_id, old_data, new_data)
  VALUES (t, TG_TABLE_NAME, COALESCE((n->>'id')::UUID, (o->>'id')::UUID), TG_OP, auth.uid(), o, n);
  RETURN COALESCE(NEW, OLD);
END; $$;
CREATE TRIGGER audit_leave AFTER INSERT OR UPDATE OR DELETE ON public.hr_leave_requests FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_requests AFTER INSERT OR UPDATE OR DELETE ON public.hr_requests FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_advances AFTER INSERT OR UPDATE OR DELETE ON public.hr_advances FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_clearance_steps AFTER UPDATE ON public.hr_clearance_steps FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_attendance AFTER INSERT OR UPDATE OR DELETE ON public.hr_attendance FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_profiles AFTER UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER audit_payroll_runs AFTER INSERT OR UPDATE ON public.payroll_runs FOR EACH ROW EXECUTE FUNCTION public.write_audit();

-- ===== Grants =====
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_leave_requests, public.hr_requests, public.hr_clearance_requests,
  public.hr_clearance_steps, public.hr_notifications TO authenticated;
GRANT SELECT ON public.hr_audit_log TO authenticated;
GRANT ALL ON public.hr_leave_requests, public.hr_requests, public.hr_clearance_requests, public.hr_clearance_steps,
  public.hr_notifications, public.hr_audit_log TO service_role;

ALTER TABLE public.hr_leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_clearance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_clearance_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hr_audit_log ENABLE ROW LEVEL SECURITY;

-- Leave
CREATE POLICY "leave read" ON public.hr_leave_requests FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id))));
CREATE POLICY "leave own insert" ON public.hr_leave_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND tenant_id = public.current_tenant_id());
CREATE POLICY "leave hr insert" ON public.hr_leave_requests FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "leave decide" ON public.hr_leave_requests FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id)))
  WITH CHECK (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id)));

-- Overtime/permission
CREATE POLICY "req read" ON public.hr_requests FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id))));
CREATE POLICY "req own insert" ON public.hr_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending' AND decided_by IS NULL AND tenant_id = public.current_tenant_id());
CREATE POLICY "req decide" ON public.hr_requests FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id)))
  WITH CHECK (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id)));

-- Clearance
CREATE POLICY "clr read" ON public.hr_clearance_requests FOR SELECT TO authenticated USING (
  user_id = auth.uid() OR (tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), user_id))));
CREATE POLICY "clr own insert" ON public.hr_clearance_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND tenant_id = public.current_tenant_id());
CREATE POLICY "clr steps read" ON public.hr_clearance_steps FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.hr_clearance_requests r WHERE r.id = request_id AND (r.user_id = auth.uid()
    OR (r.tenant_id = public.current_tenant_id() AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), r.user_id))))));
CREATE POLICY "clr steps decide" ON public.hr_clearance_steps FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.hr_clearance_requests r WHERE r.id = request_id AND r.tenant_id = public.current_tenant_id()
    AND (public.is_hr(auth.uid()) OR public.is_manager_of(auth.uid(), r.user_id))));

-- Notifications
CREATE POLICY "notif read" ON public.hr_notifications FOR SELECT TO authenticated USING (
  recipient_id = auth.uid() OR (audience = 'hr' AND tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())));
CREATE POLICY "notif mark read" ON public.hr_notifications FOR UPDATE TO authenticated USING (
  recipient_id = auth.uid() OR (audience = 'hr' AND tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())));

-- Audit
CREATE POLICY "audit hr read" ON public.hr_audit_log FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Managers can read their reports' attendance already; HR inserts own leave on behalf handled by policy above.
CREATE INDEX ON public.hr_leave_requests (user_id, start_date);
CREATE INDEX ON public.hr_notifications (tenant_id, created_at DESC);
