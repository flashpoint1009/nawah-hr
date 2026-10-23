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
- HR UI lives in `src/components/hr/*`; signed-in screens in `src/routes/_authenticated/*` under a client-only gate. Why: session is in browser storage.
- App navigation is one `SECTIONS` list in `AppShell`, rendered as a top header (group dropdowns on wide screens) plus a ☰ drawer with collapsible groups; there is no side menu. Why: the user wants a header menu that opens on click and closes on outside click.
- Payslips render through the shared `PayslipCard`; payroll reports (sheet, insurance) are on-screen views of the same filtered rows, not pop-ups. Why: one slip design and reports that read like the payroll sheet.
- Every company setting lives in the single `/settings` center as a tab (sections in `src/components/hr/settings/*`); old setting URLs only redirect there, and new settings become a tab, never a new menu item or screen. Company-wide lateness/leave rules live on `payroll_settings`, and group-specific rules live inside the pay plan (no separate policy objects), with lateness computed by the database (`attendance_lateness`) and charged by `src/lib/lateness-policy.ts`. Why: settings scattered across screens broke the product's organization.
- Organization tables are tenant-scoped via `current_tenant_id()`; public demo leads are system-admin-only and rate-limited through a service-only database function; roles live only in `user_roles`. Why: RLS is the security boundary.
- Accounts require a short-lived service-only `account_provisioning` permit bound to server-generated account UUID and email, consumed by `handle_new_user`; never bootstrap admin or accept metadata as authority. Why: auth creation may omit app metadata and public signup must never join an existing company.
- Company creation and initial company/HR administrator accounts use `saas.functions.ts`, authorize the existing `admin` system role before loading privileged clients, and compensate failed provisioning. Why: company administrators must never gain platform authority.
- Content routes use `pageHead` for shared metadata fields while keeping route-specific titles and descriptions. Why: every page must have complete, consistent share metadata.
- Every service-role staff mutation checks actor/target company and related branch/department/shift company before writing. Why: privileged clients bypass tenant RLS.
- Role and branch-scope changes go through server functions in `src/lib/hr-staff.functions.ts` using supabaseAdmin, guarded by pure rules in `src/lib/role-rules.ts` (admin role only by admins, no self admin-revoke), and are audited to `hr_audit_log`. Why: `user_roles` RLS denies direct writes, so privilege changes must be server-verified.
- Credential imports match exact employee codes in the actor's company, update Auth only after server-side admin and target-role checks, never store/log plaintext passwords, and never change roles or create employees. Why: bulk login updates must keep tenant isolation and HR data.
- Mobile home-screen support is manifest-only and launches the authenticated mobile portal; the only service worker allowed is the push-messaging worker at `public/push-sw.js`, which shows system notifications and must never cache or serve app files, and never registers inside the editor preview. Why: installation must not cache private HR data or stale preview code; native APK packaging is a separate future step.
- Fingerprint days for unknown employee codes are kept in `hr_pending_punches` and moved into attendance only by the database (`attach_pending_punches`, run from a profiles trigger and HR "link now"), with the same plain-code-wins matching as `buildCodeMap` and source `biometric_excel`. Why: punches must never be lost, and linking must happen whichever screen or server path creates the employee.
- Employee documents live in the private `hr-documents` bucket under `<tenant_id>/<user_id>/`, indexed by `hr_employee_documents`; HR of the company manages them and employees read only their own, opened through short-lived signed links. Why: identity papers are sensitive and must never be public or cross companies.

- Optional modules (first: delivery) are switched per company in `tenant_subscriptions.modules` by the system admin only (`setCompanyModules`), merged by `tenant_has_feature`/`current_subscription`; every module table has a restrictive `tenant_has_feature` RLS wall plus tenant policies. Why: add-ons must stay unreachable without the module, even by URL or API.
- Delivery (`dl_*`): the database owns numbering, status flow, courier field whitelist, events, alerts and `dl_settle`, mirrored by `src/lib/delivery-rules.ts`; screens `/delivery` (dispatchers) and `/courier`; roles `delivery_manager`/`courier`. Proof photos sit in private `delivery-proofs` under `<tenant_id>/<order_id>/`, signed links. Why: cash and parcel custody must stay auditable whatever path changes an order.
- Subdirectories have their own `AGENTS.md` (e.g. `src/lib/AGENTS.md` for payroll, attendance, policy and push engines); read it before changing files there.
- The report center (`/reports`) builds every report from the column catalog in `src/lib/report-center.ts` (salary columns flagged `pay`, hidden until the pay lock opens); saved layouts live in tenant-scoped, HR-only `hr_saved_reports`. Why: one place for columns, totals and exports keeps reports consistent and salary-safe.
