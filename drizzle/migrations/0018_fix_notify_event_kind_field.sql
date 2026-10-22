CREATE OR REPLACE FUNCTION public.hr_notify_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_name text; v_mgr uuid; v_title text; v_label text; v_row jsonb := to_jsonb(NEW);
BEGIN
  SELECT full_name, manager_id INTO v_name, v_mgr FROM profiles WHERE id = NEW.user_id;
  v_name := coalesce(v_name, 'موظف');

  IF TG_TABLE_NAME = 'hr_attendance' THEN
    IF coalesce((v_row->>'late_minutes')::int,0) > 0 AND (TG_OP = 'INSERT' OR coalesce((to_jsonb(OLD)->>'late_minutes')::int,0) = 0) THEN
      v_title := 'تأخير: ' || v_name || ' (' || (v_row->>'late_minutes') || ' دقيقة)';
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_late', v_title, NEW.user_id);
    END IF;
    IF coalesce((v_row->>'early_leave_minutes')::int,0) > 0 AND (TG_OP = 'INSERT' OR coalesce((to_jsonb(OLD)->>'early_leave_minutes')::int,0) = 0) THEN
      v_title := 'انصراف مبكر: ' || v_name || ' (' || (v_row->>'early_leave_minutes') || ' دقيقة)';
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, CASE WHEN v_mgr IS NULL THEN 'hr' ELSE 'user' END, 'attendance_early', v_title, NEW.user_id);
    END IF;
    RETURN NEW;
  END IF;

  -- Read columns through jsonb: each table has different columns (only hr_requests has "kind").
  v_label := CASE TG_TABLE_NAME
    WHEN 'hr_leave_requests' THEN CASE WHEN v_row->>'leave_type' = 'mission' THEN 'طلب مأمورية' ELSE 'طلب إجازة' END
    WHEN 'hr_advances' THEN 'طلب سلفة'
    ELSE CASE v_row->>'kind' WHEN 'permission' THEN 'طلب إذن' WHEN 'overtime' THEN 'طلب عمل إضافي' ELSE 'طلب ' || coalesce(v_row->>'kind','') END
  END;
  IF TG_OP = 'INSERT' THEN
    v_title := v_label || ' جديد من ' || v_name;
    INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
    VALUES (NEW.tenant_id, NULL, 'hr', 'request_new', v_title, NEW.user_id);
    IF v_mgr IS NOT NULL THEN
      INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
      VALUES (NEW.tenant_id, v_mgr, 'user', 'request_new', v_title, NEW.user_id);
    END IF;
  ELSIF (v_row->>'status') IS DISTINCT FROM (to_jsonb(OLD)->>'status') AND (v_row->>'status') IN ('approved','rejected') THEN
    v_title := v_label || CASE WHEN v_row->>'status' = 'approved' THEN ' — تمت الموافقة' ELSE ' — مرفوض' END;
    INSERT INTO hr_notifications(tenant_id, recipient_id, audience, kind, title, ref_user_id)
    VALUES (NEW.tenant_id, NEW.user_id, 'user', 'request_decided', v_title, NEW.user_id);
  END IF;
  RETURN NEW;
END $function$;