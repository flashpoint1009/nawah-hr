CREATE OR REPLACE FUNCTION public.hr_finalize_payroll(_run uuid, _due_month date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.payroll_runs%ROWTYPE;
  n integer := 0;
BEGIN
  IF NOT public.is_hr(auth.uid()) THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  SELECT * INTO r FROM public.payroll_runs WHERE id = _run FOR UPDATE;
  IF NOT FOUND OR r.tenant_id <> public.current_tenant_id() THEN RAISE EXCEPTION 'المسير غير موجود'; END IF;
  IF r.status <> 'draft' THEN RAISE EXCEPTION 'المسير معتمد بالفعل'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payroll_entries WHERE payroll_run_id = _run) THEN
    RAISE EXCEPTION 'لا يوجد موظفون في المسير';
  END IF;

  UPDATE public.hr_advance_installments i
     SET status = 'deducted', payroll_run_id = _run, settled_at = now()
    FROM public.hr_advances a
   WHERE a.id = i.advance_id
     AND a.tenant_id = r.tenant_id
     AND a.status IN ('approved','disbursed')
     AND i.due_month = _due_month
     AND i.status = 'pending'
     AND EXISTS (SELECT 1 FROM public.payroll_entries e WHERE e.payroll_run_id = _run AND e.user_id = a.user_id);
  GET DIAGNOSTICS n = ROW_COUNT;

  UPDATE public.payroll_runs SET status = 'finalized', finalized_at = now() WHERE id = _run;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.hr_finalize_payroll(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hr_finalize_payroll(uuid, date) TO authenticated;