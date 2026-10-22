<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# Architecture rules
- Public landing previews live in a separate browser-safe HR presentation component with clearly labelled synthetic data; public brand colors are scoped in global CSS, independent of workspace tokens. Why: marketing previews must never read or expose tenant data or silently retheme operational screens.
- Sitemap URLs derive from required staticData.sitemap route decisions; authenticated subtrees and auth/API endpoints are excluded, and lastmod is omitted without page-specific content timestamps. Why: public discovery must never advertise private HR pages or fabricate freshness.
- Subscription entitlements live on subscription_plans.features and are enforced by restrictive RLS, salary-safe profiles_access reads, profile mutation triggers, and privileged push recipient checks; UI uses useSubscription and pure subscription-rules. Why: hidden navigation alone cannot prevent direct access or service-role bypasses.
- Pure domain engines live in `src/lib/*.ts` with zero React/DOM/DB imports, tested in `src/lib/__tests__`. Why: payroll and attendance math must be fully testable.
- Engines were merged from the Nawah HR Suite and Sales Navigator Pro projects; port further logic the same way (copy pure file + its test). Why: keep the best-proven rules from both.
- HR UI lives in `src/components/hr/*`; signed-in screens in `src/routes/_authenticated/*` under a client-only gate. Why: session is in browser storage.
- Organization tables are tenant-scoped via `current_tenant_id()`; public demo leads are system-admin-only and rate-limited through a service-only database function; roles live only in `user_roles`. Why: RLS is the security boundary.
- Accounts require a short-lived service-only `account_provisioning` permit bound to server-generated account UUID and email, consumed by `handle_new_user`; never bootstrap admin or accept metadata as authority. Why: auth creation may omit app metadata and public signup must never join an existing company.
- Company creation and initial company/HR administrator accounts use `saas.functions.ts`, authorize the existing `admin` system role before loading privileged clients, and compensate failed provisioning. Why: company administrators must never gain platform authority.
- Content routes use `pageHead` for shared metadata fields while keeping route-specific titles and descriptions. Why: every page must have complete, consistent share metadata.
- Every service-role staff mutation checks actor/target company and related branch/department/shift company before writing. Why: privileged clients bypass tenant RLS.
- Role and branch-scope changes go through server functions in `src/lib/hr-staff.functions.ts` using supabaseAdmin, guarded by pure rules in `src/lib/role-rules.ts` (admin role only by admins, no self admin-revoke), and are audited to `hr_audit_log`. Why: `user_roles` RLS denies direct writes, so privilege changes must be server-verified.
- Credential imports match exact employee codes within the actor's company and use Auth admin updates only after server-side administrator and target-role checks; never persist or log plaintext passwords, and never mutate roles or create employees. Why: bulk login updates must preserve tenant isolation and existing HR data.
- Mobile home-screen support is manifest-only and launches the authenticated mobile portal; the only service worker allowed is the push-messaging worker at `public/push-sw.js`, which shows system notifications and must never cache or serve app files, and never registers inside the editor preview. Why: installation must not cache private HR data or stale preview code; native APK packaging is a separate future step.
- Web Push is implemented in `src/lib/web-push.ts` from Web Crypto and `fetch` only (RFC 8291 aes128gcm + RFC 8292 VAPID), and its payload must stay verified against an independent ECE reference before any change to the encryption or header layout. Why: the same code must run in the dev server and the published worker runtime, and a silent wire-format break would stop every phone alert with no visible error.
- Fingerprint days for unknown employee codes are kept in `hr_pending_punches` and moved into attendance only by the database (`attach_pending_punches`, run from a profiles trigger and HR "link now"), with the same plain-code-wins matching as `buildCodeMap` and source `biometric_excel`. Why: punches must never be lost, and linking must happen whichever screen or server path creates the employee.
- Report screens filter employees through `ReportFiltersBar` + pure `src/lib/report-filters.ts` (search name/code/phone/national ID, branch, department, shift, job, manager), using `employeeRowFilter` for rows of other tables. Why: one consistent, tested filter set everywhere, and no rows hidden when no filter is set.
- Payroll periods come from the per-company `payroll_settings.cycle_start_day` via pure `src/lib/payroll-cycle.ts`; attendance-based pay deducts unrecorded days through `attendancePaidDays` + `computePayrollEntry.unpaidDays`, installments match the payroll month (`YYYY-MM-01`), and finalized runs lock attendance by their date range in the database. Why: cycles cross calendar months, and money rules must be tested and enforced server-side.
- Employee documents live in the private `hr-documents` bucket under `<tenant_id>/<user_id>/`, indexed by `hr_employee_documents`; HR of the company manages them and employees read only their own, opened through short-lived signed links. Why: identity papers are sensitive and must never be public or cross companies.
