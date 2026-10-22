-- Per-company payroll cycle (start day 1 = calendar month; 25 = from the 25th of the previous month to the 24th).
CREATE TABLE public.payroll_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  cycle_start_day smallint NOT NULL DEFAULT 1 CHECK (cycle_start_day BETWEEN 1 AND 28),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
GRANT SELECT, INSERT, UPDATE ON public.payroll_settings TO authenticated;
GRANT ALL ON public.payroll_settings TO service_role;
ALTER TABLE public.payroll_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "payroll settings read" ON public.payroll_settings FOR SELECT TO authenticated
  USING (tenant_id = public.current_tenant_id());
CREATE POLICY "payroll settings hr insert" ON public.payroll_settings FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));
CREATE POLICY "payroll settings hr update" ON public.payroll_settings FOR UPDATE TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()));

-- Attendance inside a finalized payroll period is locked too (cycles cross calendar months).
CREATE OR REPLACE FUNCTION public.check_attendance_not_locked()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE m_date DATE; r record;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  m_date := date_trunc('month', r.date)::DATE;
  IF EXISTS (SELECT 1 FROM public.attendance_month_locks WHERE tenant_id = r.tenant_id AND month_date = m_date) THEN
    RAISE EXCEPTION 'Cannot modify attendance: Period % is locked by finalized payroll.', m_date;
  END IF;
  IF EXISTS (SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = r.tenant_id AND pr.status <> 'draft' AND r.date BETWEEN pr.period_start AND pr.period_end) THEN
    RAISE EXCEPTION 'لا يمكن تعديل الحضور: اليوم % داخل مسير رواتب معتمد.', r.date;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF date_trunc('month', OLD.date) <> date_trunc('month', NEW.date)
       AND EXISTS (SELECT 1 FROM public.attendance_month_locks WHERE tenant_id = OLD.tenant_id AND month_date = date_trunc('month', OLD.date)::DATE) THEN
      RAISE EXCEPTION 'Cannot modify attendance: original period is locked.';
    END IF;
    IF OLD.date <> NEW.date AND EXISTS (SELECT 1 FROM public.payroll_runs pr WHERE pr.tenant_id = OLD.tenant_id AND pr.status <> 'draft' AND OLD.date BETWEEN pr.period_start AND pr.period_end) THEN
      RAISE EXCEPTION 'لا يمكن تعديل الحضور: اليوم الأصلي داخل مسير رواتب معتمد.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $function$;

-- Employee documents (ID card, birth certificate, qualification, criminal record, other).
CREATE TABLE public.hr_employee_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('national_id','birth_certificate','qualification','criminal_record','military','contract','other')),
  file_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text,
  size_bytes integer,
  expires_on date,
  notes text,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hr_employee_documents_user_idx ON public.hr_employee_documents (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hr_employee_documents TO authenticated;
GRANT ALL ON public.hr_employee_documents TO service_role;
ALTER TABLE public.hr_employee_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "documents hr" ON public.hr_employee_documents FOR ALL TO authenticated
  USING (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid()))
  WITH CHECK (tenant_id = public.current_tenant_id() AND public.is_hr(auth.uid())
              AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_id AND p.tenant_id = public.current_tenant_id()));
CREATE POLICY "documents own read" ON public.hr_employee_documents FOR SELECT TO authenticated
  USING (user_id = auth.uid());
CREATE TRIGGER audit_employee_documents AFTER INSERT OR UPDATE OR DELETE ON public.hr_employee_documents
  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

-- Private storage: <tenant_id>/<user_id>/<file>. HR of the company manages; the employee can read their own.
CREATE POLICY "hr documents hr read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'hr-documents' AND (storage.foldername(name))[1] = public.current_tenant_id()::text AND public.is_hr(auth.uid()));
CREATE POLICY "hr documents hr insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'hr-documents' AND (storage.foldername(name))[1] = public.current_tenant_id()::text AND public.is_hr(auth.uid()));
CREATE POLICY "hr documents hr delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'hr-documents' AND (storage.foldername(name))[1] = public.current_tenant_id()::text AND public.is_hr(auth.uid()));
CREATE POLICY "hr documents own read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'hr-documents' AND (storage.foldername(name))[2] = auth.uid()::text);