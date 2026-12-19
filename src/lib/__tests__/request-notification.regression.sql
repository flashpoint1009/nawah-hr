-- Integration regression: execute against a test database with a fully enabled
-- company and an employee. All requests, notifications and audit rows roll back.
BEGIN;

WITH employee AS (
  SELECT p.id, p.tenant_id FROM public.profiles p
  JOIN public.tenants t ON t.id = p.tenant_id
  JOIN public.tenant_subscriptions s ON s.tenant_id = t.id
  JOIN public.subscription_plans b ON b.id = s.plan_id
  WHERE NOT COALESCE(p.hr_hidden, false) AND NOT COALESCE(t.is_platform, false)
    AND b.features @> ARRAY['missions','leaves','permissions','overtime','notifications']::text[]
  LIMIT 1
)
INSERT INTO public.hr_leave_requests (id, tenant_id, user_id, leave_type, start_date, end_date, reason)
SELECT v.id::uuid, p.tenant_id, p.id, v.kind, DATE '2026-12-21', DATE '2026-12-21', 'notification regression'
FROM employee p CROSS JOIN (VALUES
  ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b701', 'mission'),
  ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b702', 'sick')
) v(id, kind);

INSERT INTO public.hr_requests (id, tenant_id, user_id, kind, request_date, minutes, reason)
SELECT v.id::uuid, p.tenant_id, p.user_id, v.kind, DATE '2026-12-21', 30, 'notification regression'
FROM public.hr_leave_requests p CROSS JOIN (VALUES
  ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b703', 'permission'),
  ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b704', 'overtime')
) v(id, kind)
WHERE p.id = 'da25a21a-3ac7-4ab1-bfe0-dd0d3223b701';

INSERT INTO public.hr_advances (id, tenant_id, user_id, total_amount, installments_count)
SELECT 'da25a21a-3ac7-4ab1-bfe0-dd0d3223b705', tenant_id, user_id, 100, 1
FROM public.hr_leave_requests WHERE id = 'da25a21a-3ac7-4ab1-bfe0-dd0d3223b701';

UPDATE public.hr_leave_requests SET status = 'rejected'
WHERE id IN ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b701','da25a21a-3ac7-4ab1-bfe0-dd0d3223b702');
UPDATE public.hr_requests SET status = 'rejected'
WHERE id IN ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b703','da25a21a-3ac7-4ab1-bfe0-dd0d3223b704');
UPDATE public.hr_advances SET status = 'approved'
WHERE id = 'da25a21a-3ac7-4ab1-bfe0-dd0d3223b705';

-- Division by zero makes the regression fail if a fixture or request is missing.
SELECT 1 / CASE WHEN
  (SELECT count(*) FROM public.hr_leave_requests WHERE id IN
    ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b701','da25a21a-3ac7-4ab1-bfe0-dd0d3223b702') AND status = 'rejected') = 2
  AND (SELECT count(*) FROM public.hr_requests WHERE id IN
    ('da25a21a-3ac7-4ab1-bfe0-dd0d3223b703','da25a21a-3ac7-4ab1-bfe0-dd0d3223b704') AND status = 'rejected') = 2
  AND (SELECT count(*) FROM public.hr_advances WHERE id =
    'da25a21a-3ac7-4ab1-bfe0-dd0d3223b705' AND status = 'approved') = 1
THEN 1 ELSE 0 END AS requests_passed;

ROLLBACK;