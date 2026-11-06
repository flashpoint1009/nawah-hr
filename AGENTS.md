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
- Company onboarding stays in settings, persists versioned drafts, and applies through an authenticated atomic tenant command; site defaults link existing pay-plan engines and mobile methods with capability checks. Imports stage structured workbooks for review and reuse employee provisioning; clearing drafts never deletes history. Why: setup must be resumable without a second policy engine or partial cross-tenant writes.
- Mobile readiness checks request fresh GPS only on user action and return tenant-scoped advisory results; punches always revalidate. NotificationBell follows identity-scoped realtime with reconnect refresh; finalized payroll emits one private notification per employee/run. Why: no background tracking, stale authorization, duplicate alerts or cross-company salary exposure.
- Mobile attendance uses capability entitlements separate from company operating method; authenticated server checks device/screens/geofence and commits through service-only atomic commit_mobile_punch; JPEG evidence is private. Why: master grants features without changing company policy, and selfie must not require GPS or bypass locks.
- App emails use the managed server-only send helper and React Email registry; delivery, suppression and unsubscribe remain managed, with no local queues or generic send endpoint. Why: keep sending secure and avoid duplicate infrastructure.
- Landing previews use a browser-safe component with labelled synthetic data; public brand colors are scoped in global CSS. Why: marketing must never expose tenant data or retheme app screens.
- Sitemap URLs come from required `staticData.sitemap`; private, auth and API routes excluded, no fabricated lastmod. Why: never advertise private pages.
- Subscription entitlements live on subscription_plans.features and are enforced by restrictive RLS, salary-safe profiles_access reads, profile mutation triggers, and privileged push recipient checks; UI uses useSubscription and pure subscription-rules. Why: hidden navigation alone cannot prevent direct access or service-role bypasses.
- HR UI uses `src/components/hr/*`, client-only signed-in routes, `WorkspaceNav` and pure `hr-workspace.ts` for five pillars and read-only summaries; saved master menus stay untouched. Self attendance uses `portalMonthReport` + `MyAttendanceReport`, respecting GPS. Why: organization cannot bypass permissions or duplicate calculations.
- Screens: `screen-access.ts` + audited `hr_screen_access`; master sets per-company ceiling (`hr_company_screens`), company HR distributes within it, never master-only screens; menus via master-only `hr_menu_layouts`. Why: delegation cannot escalate access.
- Payslips render through the shared `PayslipCard`; payroll reports (sheet, insurance) are on-screen views of the same filtered rows, not pop-ups. Why: one slip design and reports that read like the payroll sheet.
- Every company setting lives in the single `/settings` center as a tab (sections in `src/components/hr/settings/*`); old setting URLs only redirect there, and new settings become a tab, never a new menu item or screen. Company-wide lateness/leave rules live on `payroll_settings`, and group-specific rules live inside the pay plan (no separate policy objects), with lateness computed by the database (`attendance_lateness`) and charged by `src/lib/lateness-policy.ts`. Why: settings scattered across screens broke the product's organization.
- Organization tables are tenant-scoped via `current_tenant_id()`; public demo leads are system-admin-only and rate-limited through a service-only database function; roles live only in `user_roles`. Why: RLS is the security boundary.
- Accounts require a short-lived service-only `account_provisioning` permit bound to server-generated account UUID and email, consumed by `handle_new_user`; never bootstrap admin or accept metadata as authority. Why: auth creation may omit app metadata and public signup must never join an existing company.
- Company creation and initial company/HR administrator accounts use `saas.functions.ts`, authorize the existing `admin` system role before loading privileged clients, and compensate failed provisioning. Why: company administrators must never gain platform authority.
- Login-only profiles use hr_hidden; HR directories/payroll exclude them even for admins; access management retains them. Why: separate access from employment without deleting history.
- Provisioned company administrators start login-only; onboarding applies actor-bound self-employment choices atomically and never changes user_roles. Why: choosing a job title must not grant authority or edit another administrator.
- Content routes use `pageHead`. Privileged staff writes verify actor/target and branch/department/shift tenants (RLS bypassed).
- Role and branch-scope changes go through server functions in `src/lib/hr-staff.functions.ts` using supabaseAdmin, guarded by pure rules in `src/lib/role-rules.ts` (admin role only by admins, no self admin-revoke), and are audited to `hr_audit_log`. Why: `user_roles` RLS denies direct writes, so privilege changes must be server-verified.
- Home-screen install is manifest-only; the only service worker is `public/push-sw.js` (notifications only, never caches app files, never registers in the editor preview). Why: no cached private HR data or stale preview code.
- Fingerprint days for unknown employee codes are kept in `hr_pending_punches` and moved into attendance only by the database (`attach_pending_punches`, run from a profiles trigger and HR "link now"), with the same plain-code-wins matching as `buildCodeMap` and source `biometric_excel`. Why: punches must never be lost, and linking must happen whichever screen or server path creates the employee.
- Employee documents: private `hr-documents` bucket `<tenant_id>/<user_id>/`, indexed by `hr_employee_documents`; company HR manages, employees read own, via signed links. Why: sensitive papers never public or cross-company.

- Optional modules (first: delivery) are switched per company in `tenant_subscriptions.modules` by the system admin only (`setCompanyModules`), merged by `tenant_has_feature`/`current_subscription`; every module table has a restrictive `tenant_has_feature` RLS wall plus tenant policies. Why: add-ons must stay unreachable without the module, even by URL or API.
- Read nested `AGENTS.md` before editing subdirectories.
- Operating modules use typed authenticated RPCs, tenant/module/screen RLS and atomic audited commands; master activates modules but cannot perform operating writes. Tasks use private evidence, sales calculate amounts in the database, and form submissions snapshot their fields and approval chain; imports resolve rep codes in the DB; form files stay private per `<tenant>/<user>/`. Why: company isolation and immutable approval/money history must hold outside the UI.
- `/reports` builds all reports from `src/lib/report-center.ts` (pay columns hidden until pay unlock); saved layouts in HR-only tenant `hr_saved_reports`. Why: consistent, salary-safe reports.
- Master is the platform owner: profile lives in hidden `is_platform` tenant, company data is read-only for master via restrictive RLS (`master_read_only_*`), and companies are built only through `buildCompany` + `masterImportEmployees`. Why: master monitors and builds but never edits company policies.
- Master company lists and radar share the presentation-only `visibleMasterCompany` rule; exclusions never suspend accounts or delete tenant data. Why: fresh provisioning trials must not destroy retained demo history.
- Master data center: allowlisted tables in `src/lib/data-center.ts`; fixes/deletes only via `data-center.functions.ts` (master check, reason ≥10 chars, tenant-bound, audited `master_fix`/`master_delete`); master sidebar is the platform console, company screens only while monitoring. Why: owner repairs must be traceable and never touch roles/salaries.

- MarketingVideos shares public clips/timed FAQs on landing/pricing using CDN pointers, manual playback and synthetic data. Why: consistency, privacy and light initial loads.
- Public pages translate via `site-lang.tsx` `t(ar,en)`; SSR Arabic, `dir` on page wrapper only. Why: no hydration mismatch or app retheme.
