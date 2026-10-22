CREATE OR REPLACE FUNCTION public.hr_notify_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_name text; v_mgr uuid; v_title text; v_kind text; v_label text;
BEGIN
  SELECT full_name, manager_id INTO v_name, v_mgr FROM profiles WHERE id = NEW.user_id;
  v_name := coalesce(v_name, 'موظف');

  IF TG_TABLE_NAME = 'hr_attendance' THEN
    IF coalesce(NEW.late_minutes,0) > 0 AND (TG_OP = 'INSERT' OR coalesce(OLD.late_minutes,0) = 0) THEN
      v_title := 'تأخير: ' || v_name || ' (' || NEW.late_minutes || ' دقيقة)';
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_late', v_title, NEW.user_id);
    END IF;
    IF coalesce(NEW.early_leave_minutes,0) > 0 AND (TG_OP = 'INSERT' OR coalesce(OLD.early_leave_minutes,0) = 0) THEN
      v_title := 'انصراف مبكر: ' || v_name || ' (' || NEW.early_leave_minutes || ' دقيقة)';
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_early', v_title, NEW.user_id);
    END IF;
    RETURN NEW;
  END IF;

  v_label := CASE TG_TABLE_NAME WHEN 'hr_leave_requests' THEN 'طلب إجازة'
                                WHEN 'hr_advances' THEN 'طلب سلفة'
                                ELSE 'طلب ' || coalesce(NEW.kind::text,'') END;
  IF TG_OP = 'INSERT' THEN
    v_title := v_label || ' جديد من ' || v_name;
    INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
    VALUES (NEW.tenant_id, NULL, 'hr', 'request_new', v_title, NEW.user_id);
    IF v_mgr IS NOT NULL THEN
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, 'user', 'request_new', v_title, NEW.user_id);
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::text IN ('approved','rejected') THEN
    v_title := v_label || CASE WHEN NEW.status::text = 'approved' THEN ' — تمت الموافقة' ELSE ' — مرفوض' END;
    INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
    VALUES (NEW.tenant_id, NEW.user_id, 'user', 'request_decided', v_title, NEW.user_id);
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION public.hr_notify_event() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_leave ON public.hr_leave_requests;
CREATE TRIGGER trg_notify_leave AFTER INSERT OR UPDATE OF status ON public.hr_leave_requests FOR EACH ROW EXECUTE FUNCTION public.hr_notify_event();
DROP TRIGGER IF EXISTS trg_notify_req ON public.hr_requests;
CREATE TRIGGER trg_notify_req AFTER INSERT OR UPDATE OF status ON public.hr_requests FOR EACH ROW EXECUTE FUNCTION public.hr_notify_event();
DROP TRIGGER IF EXISTS trg_notify_adv ON public.hr_advances;
CREATE TRIGGER trg_notify_adv AFTER INSERT OR UPDATE OF status ON public.hr_advances FOR EACH ROW EXECUTE FUNCTION public.hr_notify_event();
DROP TRIGGER IF EXISTS trg_notify_att ON public.hr_attendance;
CREATE TRIGGER trg_notify_att AFTER INSERT OR UPDATE OF late_minutes, early_leave_minutes ON public.hr_attendance FOR EACH ROW EXECUTE FUNCTION public.hr_notify_event();

ALTER PUBLICATION supabase_realtime ADD TABLE public.hr_notifications;