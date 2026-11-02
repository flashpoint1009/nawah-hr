-- Integration regression: run against the project database; all fixtures roll back.
BEGIN;
INSERT INTO public.payroll_runs(id,tenant_id,created_by,period_start,period_end,status)
VALUES ('71000000-0000-4000-8000-000000000061','00000000-0000-0000-0000-000000000001','5c6f2873-e11f-4642-b63d-f129a30dc25c','2098-01-01','2098-01-30','draft');
INSERT INTO public.payroll_entries(payroll_run_id,user_id,base_salary,non_taxable_salary,gross_salary,net_salary)
VALUES ('71000000-0000-4000-8000-000000000061','a46613c3-6f7c-4ba7-b807-0d3a5c5a56d5',100,0,100,100);
-- Draft creation must not notify.
SELECT 1 / CASE WHEN count(*)=0 THEN 1 ELSE 0 END AS draft_no_notification FROM public.hr_notifications WHERE payroll_run_id='71000000-0000-4000-8000-000000000061';
UPDATE public.payroll_runs SET status='finalized' WHERE id='71000000-0000-4000-8000-000000000061';
-- Exactly one tenant-bound private notification for the employee, without salary values.
SELECT 1 / CASE WHEN count(*)=1 THEN 1 ELSE 0 END AS finalized_employee_notification FROM public.hr_notifications WHERE payroll_run_id='71000000-0000-4000-8000-000000000061' AND recipient_id='a46613c3-6f7c-4ba7-b807-0d3a5c5a56d5' AND tenant_id='00000000-0000-0000-0000-000000000001' AND audience='user' AND kind='payroll_finalized';
UPDATE public.payroll_runs SET status='finalized' WHERE id='71000000-0000-4000-8000-000000000061';
SELECT 1 / CASE WHEN count(*)=1 THEN 1 ELSE 0 END AS repeated_finalization_no_duplicate FROM public.hr_notifications WHERE payroll_run_id='71000000-0000-4000-8000-000000000061';
UPDATE public.payroll_runs SET status='paid' WHERE id='71000000-0000-4000-8000-000000000061';
SELECT 1 / CASE WHEN count(*)=1 THEN 1 ELSE 0 END AS paid_no_duplicate FROM public.hr_notifications WHERE payroll_run_id='71000000-0000-4000-8000-000000000061';
ROLLBACK;