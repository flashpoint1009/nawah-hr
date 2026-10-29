CREATE TABLE public.hr_notification_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('attendance_late','attendance_early','request_new','request_decided')),
  enabled boolean NOT NULL DEFAULT true,
  extra_recipient_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  updated_by uuid REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, kind)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_notification_rules TO authenticated;
GRANT ALL ON public.hr_notification_rules TO service_role;
ALTER TABLE public.hr_notification_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant wall" ON public.hr_notification_rules AS RESTRICTIVE FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id()) WITH CHECK (tenant_id = public.current_tenant_id());
CREATE POLICY "hr manage" ON public.hr_notification_rules FOR ALL TO authenticated
  USING (public.is_hr(auth.uid())) WITH CHECK (public.is_hr(auth.uid()));
CREATE OR REPLACE FUNCTION public.notification_rule_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.extra_recipient_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM profiles WHERE id = NEW.extra_recipient_id AND tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'recipient not in company';
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER notification_rule_guard BEFORE INSERT OR UPDATE ON public.hr_notification_rules
  FOR EACH ROW EXECUTE FUNCTION public.notification_rule_guard();
CREATE TRIGGER notification_rule_audit AFTER INSERT OR UPDATE OR DELETE ON public.hr_notification_rules
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

CREATE OR REPLACE FUNCTION public.hr_notify_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_name text; v_mgr uuid; v_title text; v_kind text; v_label text;
  v_enabled boolean; v_extra uuid;
BEGIN
  SELECT full_name, manager_id INTO v_name, v_mgr FROM profiles WHERE id = NEW.user_id;
  v_name := coalesce(v_name, 'موظف');

  IF TG_TABLE_NAME = 'hr_attendance' THEN
    IF coalesce(NEW.late_minutes,0) > 0 AND (TG_OP = 'INSERT' OR coalesce(OLD.late_minutes,0) = 0) THEN
      SELECT enabled, extra_recipient_id INTO v_enabled, v_extra FROM hr_notification_rules WHERE tenant_id = NEW.tenant_id AND kind = 'attendance_late';
      v_enabled := coalesce(v_enabled, true);
      IF v_enabled THEN
        v_title := 'تأخير: ' || v_name || ' (' || NEW.late_minutes || ' دقيقة)';
        INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
        VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_late', v_title, NEW.user_id);
        IF v_extra IS NOT NULL AND v_extra IS DISTINCT FROM v_mgr THEN
          INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
          VALUES (NEW.tenant_id, v_extra, 'user', 'attendance_late', v_title, NEW.user_id);
        END IF;
      END IF;
    END IF;
    IF coalesce(NEW.early_leave_minutes,0) > 0 AND (TG_OP = 'INSERT' OR coalesce(OLD.early_leave_minutes,0) = 0) THEN
      SELECT enabled, extra_recipient_id INTO v_enabled, v_extra FROM hr_notification_rules WHERE tenant_id = NEW.tenant_id AND kind = 'attendance_early';
      v_enabled := coalesce(v_enabled, true);
      IF v_enabled THEN
        v_title := 'انصراف مبكر: ' || v_name || ' (' || NEW.early_leave_minutes || ' دقيقة)';
        INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
        VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_early', v_title, NEW.user_id);
        IF v_extra IS NOT NULL AND v_extra IS DISTINCT FROM v_mgr THEN
          INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
          VALUES (NEW.tenant_id, v_extra, 'user', 'attendance_early', v_title, NEW.user_id);
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  v_label := CASE TG_TABLE_NAME WHEN 'hr_leave_requests' THEN 'طلب إجازة'
                                WHEN 'hr_advances' THEN 'طلب سلفة'
                                ELSE 'طلب ' || coalesce(NEW.kind::text,'') END;
  IF TG_OP = 'INSERT' THEN
    SELECT enabled, extra_recipient_id INTO v_enabled, v_extra FROM hr_notification_rules WHERE tenant_id = NEW.tenant_id AND kind = 'request_new';
    v_enabled := coalesce(v_enabled, true);
    IF v_enabled THEN
      v_title := v_label || ' جديد من ' || v_name;
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, NULL, 'hr', 'request_new', v_title, NEW.user_id);
      IF v_mgr IS NOT NULL THEN
        INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
        VALUES (NEW.tenant_id, v_mgr, 'user', 'request_new', v_title, NEW.user_id);
      END IF;
      IF v_extra IS NOT NULL AND v_extra IS DISTINCT FROM v_mgr THEN
        INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
        VALUES (NEW.tenant_id, v_extra, 'user', 'request_new', v_title, NEW.user_id);
      END IF;
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::text IN ('approved','rejected') THEN
    SELECT enabled, extra_recipient_id INTO v_enabled, v_extra FROM hr_notification_rules WHERE tenant_id = NEW.tenant_id AND kind = 'request_decided';
    v_enabled := coalesce(v_enabled, true);
    IF v_enabled THEN
      v_title := v_label || CASE WHEN NEW.status::text = 'approved' THEN ' — تمت الموافقة' ELSE ' — مرفوض' END;
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, NEW.user_id, 'user', 'request_decided', v_title, NEW.user_id);
      IF v_extra IS NOT NULL AND v_extra IS DISTINCT FROM NEW.user_id THEN
        INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
        VALUES (NEW.tenant_id, v_extra, 'user', 'request_decided', v_title, NEW.user_id);
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.hr_notify_event() FROM PUBLIC, anon, authenticated;