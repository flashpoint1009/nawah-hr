# Roadmap — نواة (Nawah HR) — merge of Nawah HR Suite + Sales Navigator Pro

## Foundation (done)
- [x] Design system (Industrial Slate: charcoal/amber, RTL, Arabic fonts) + rename to «نواة»
- [x] Inside app re-themed to brand direction 2 (navy/teal/coral, light sidebar)
- [x] Fingerprint device export (.xls, No. + Date/Time ص/م) imports directly; plain codes win over EMP- duplicates; Cairo winter/summer offset
- [x] Unmatched fingerprints are saved and auto-linked when the employee is added
- [x] Reviewed daily sheet (code, name, in, out, note) imports; mission/leave notes correct recorded days as audited edits
- [x] From–to range picker on attendance, attendance report and leave forms; report pages past 1000 rows; Cairo "today" follows winter time
- [x] Shared report filters (name/code/phone, branch, department, shift, job, manager + per-screen status/type) on attendance, attendance report, payroll, advances, inbox
- [x] Payroll cycle per company (Nilco 25→24) + attendance-based pay (unrecorded day = unpaid, ÷30); finalized run locks its date range
- [x] Employee documents tab (ID, birth certificate, qualification, criminal record, military, contract, other) in private storage
- [x] Core schema: tenants, sites, departments (circular-guard trigger), shifts, profiles, roles
- [x] Sign-in (email + Google); administrator-controlled provisioning, no automatic admin assignment
- [x] Pure engines merged from both projects with tests (holidays, payroll cycle, pay basis, attendance, factory attendance, shift overtime, pay plans, org structure)
- [x] Devices, pay plans, attendance, forgotten punches (2 free/month then 1 day), month locks, advances + installments, payroll runs + entries
- [x] Locked months block attendance edits; finalized payroll is frozen

## Phase 1 — Security & governance (done)
- [x] Manager cycle guard: client check + DB trigger on profiles.manager_id (6 tests)
- [x] Payslip owner-read policy: employees see only their own payroll entries
- [x] Salary PIN verified server-side (8h unlock)

## Phase 2 — Operations dashboard & monthly attendance report (done)
- [x] Refresh operations dashboard presentation with Nawah identity; signed-in search, employee navigation and salary PIN dialog verified; desktop/mobile checked, no horizontal overflow or runtime errors; 9 targeted tests passed.
- [x] Live board on dashboard: 7 counters (on-time, late, absent, not-yet-recorded, leave/mission, holiday) refreshing every minute
- [x] Missing-schedule alert + multi-field employee search (name/code/phone/email)
- [x] Monthly report page /attendance-report: month + site + search filters, per-employee aggregation, daily chart, CSV export (Arabic, Excel-safe)
- [x] Pure engine src/lib/attendance-report.ts with 8 tests

## Phase 3 — Salary plan wizard (done)
- [x] 5-step wizard (pay basis / allowances / deductions / calculations / overtime) matching the Mawared reference flow
- [x] Live preview calculator: runs the real payroll engine (computePayrollEntry) with draft rules + item lines, instant net
- [x] Per-step validation blocks advancing on errors; statutory toggles (SI 148/2019, income tax 2026 brackets, medical)
- [x] Pure engine src/lib/pay-plan-wizard.ts with 7 tests (81 total passing)
- [x] Plans table rewritten: basis, OT day/night rates, grace, statutory summary

## Phase 4 — Biometric import & branch devices (done)
- [x] Excel fingerprint import (/attendance-import, HR-only): code normalization (EMP-/zeros), duplicate punch detection, first=check-in last=check-out pairing, unknown-code and bad-row reports, skips already-recorded days
- [x] Pure engine src/lib/biometric-import.ts with 6 tests (87 total passing); xlsx loaded via dynamic import
- [x] hr_devices table (tenant-scoped RLS, is_hr writes) + devices page tabs: employee phones approval / biometric machines per branch with activate/deactivate

## Phase 4.5 — Brand identity & visual overhaul (done)
- [x] Nawah logo (amber fingerprint-nucleus + Arabic wordmark) → src/assets/nawah-logo.png, used in landing, auth, sidebar, favicon (public/favicon.png, old .ico removed)
- [x] 3 cinematic hero photos (fingerprint queue, close-up scan, HR office at dusk) → src/assets/hero-*.jpg
- [x] Landing rebuilt: rotating photographic hero (7s crossfade + indicators), stats band, 8 feature cards, CTA section, footer
- [x] Auth screen: split layout with hero-scan visual panel + brand points, rounded inputs
- [x] Interior polish: radius 0.75rem, Card → rounded-2xl, softer shadows, sidebar logo + active-item amber edge

## Phase 5 — Specialized mobile portals (done)
- [x] Employee portal /m: today card, month-hours progress bar, leave balance cards (annual/casual/sick), FAB + quick request dialog
- [x] Manager portal: team pending requests with approve/reject + not-recorded-today cards
- [x] Pure engine src/lib/portal-rules.ts with 8 tests; mobile bottom tab bar in AppShell

## Phase 6 — Legacy data import from Sales Navigator Pro (done)
- [x] Imported via admin script: 171 employees (auth accounts emp{code}@staff.company.invalid), 21 departments (parent chains), 4 sites, 343 attendance records, 54 permissions, 6 leaves, 3 advances, roles mapped to app_role enum, 153 manager links
- [x] Skipped: 2 historical leaves violating current monthly-limit trigger, 1 mission request (no matching kind)

## Phase 7 — Permissions & logout (done)
- [x] /hr-permissions screen (HR-only): grant/revoke roles (admin, hr_manager, hr_clerk, manager, employee) + branch scoping per staff member; every change written to hr_audit_log
- [x] Server functions listStaffRoles / setUserRole / assignSiteScope in hr-staff.functions.ts (supabaseAdmin writes, guarded by pure src/lib/role-rules.ts — admin role only by admins, no self admin-revoke; 6 tests, 105 total)
- [x] Mobile top bar with logo + visible logout button on all non-portal screens

## Phase 8 — Closed SaaS access & demos
- [x] Reject unapproved public signup using UUID-bound provisioning permits; remove automatic admin bootstrap / fixed tenant assignment.
- [x] Landing demo form with stored submissions and administrator inbox.
- [x] System-admin-only company creation and company/HR administrator provisioning; verified creation, sign-in and tenant isolation; temporary test data removed; 109 tests passed.
- [ ] Disable provider-level signup in hosted Auth settings (current HIBP setting unavailable; database already rejects unapproved signup).

## Phase 9 — Floating demo request & owner email
- [x] Open the demo form in a branded floating dialog from all demo links; verified desktop and mobile opening/closing.
- [x] In-app alerts with sound, pop-up and vibration: new leave/advance/permission/overtime requests reach HR and the direct manager, decisions reach the employee, late arrival and early leave reach the manager; amber bell with unread count on desktop and mobile.
- [x] Lock-screen phone notifications: push_subscriptions table + RLS, Web Push engine (RFC 8291/8292) written from Web Crypto only, messaging-only worker at /push-sw.js, dispatch route guarded by the schedule credential, managed schedule every minute.
- [x] Push payload verified against an independent ECE reference implementation (the reference decrypts what the engine writes) + 6 engine tests; 124 tests pass, build OK.
- [ ] Email each submitted demo request to fpoint1009@gmail.com — blocked on configuring a verified sender domain; no emails are sent yet. Stored requests remain in the system administrator's Companies & demo requests page.

## Phase 10 — One settings center & flexible company policies
- [x] All company settings in one screen with tabs (attendance & lateness, shifts & sites, penalties, leave & holidays, payroll & plans & legal brackets, devices, permissions); old screens redirect; side menu cleaned
- [x] Lateness grace per company: from the first minute / daily shift grace / monthly pool (e.g. 120 then every minute) / both; early leave with lateness, separate or ignored; per-minute or tiered deduction; default shift
- [x] Fingerprint days get lateness automatically; recompute button for a period (manual edits and locked periods kept); old imports no longer flood alerts
- [x] Annual leave request rules per company: min/max days per request (e.g. one day only), advance notice; casual auto-approve on/off
- [x] Verified signed in: saving settings, reload, recompute
- [x] Pay plans: edit a saved plan any number of times (lines saved too); link employees one by one, by department (with sub-departments) or by branch from inside the plan; remove from plan
- [x] Pay plans carry their own attendance/rest days, penalties and leave rules (or follow the company); payroll, retro edits, phone portal and database rules use each employee's plan (separate work policies removed at user request)
- [x] Medical insurance per plan (fixed or % of basic) and plan allowances/deductions now reach the payroll sheet and payslip

## Phase 11 — Navigation & payroll presentation
- [x] Side menu replaced by a top header: group dropdowns (open on click, close on outside click) + ☰ drawer at top right with collapsible groups; alerts and account menu in the header
- [x] Insurance & tax report shown on screen as a sheet view next to the payroll sheet (cards, totals, missing insurance numbers, print)
- [x] Redesigned payslip (branded header, employee info, attendance figures, earnings/deductions, net) shared by the payslip page, payroll and printed slips

## Open questions
- [x] Compare three brand directions: user chose direction 2 (connected N, navy/teal/coral), with prominent Arabic name.
- [x] Refine the selected logo with «نواة» in Arabic; inspected on light/dark surfaces, approved by user, applied to landing, auth, navigation, demo dialog and app icons.
- [x] Verify the redesigned landing: payroll tab, mobile menu and plans navigation, FAQ expansion, five-field demo dialog, desktop/mobile screenshots; no broken images, horizontal overflow or runtime errors; eight subscription/sitemap tests passed.
- [x] Approved SEO review: router-derived sitemap includes only the public landing page; robots reference added, two exclusion/domain tests pass, and /sitemap.xml returns HTTP 200 XML in preview. Live availability requires publishing.
- [x] Subscription feature cards and access controls: 25 attendance/mission/permission, company-admin notifications only; 100 adds requests/payroll; 250 all features; six pure-rule tests passed, preview compilation successful.
- [ ] Verify subscription restrictions end-to-end on signed-in company accounts for 25/100/250 — waiting on a signed-in preview session; do not downgrade Nilco -int below its existing active employee count to test.
- [x] Excel login import in HR permissions: exact employee-code matching, administrator-only tenant-scoped Auth updates, masked review, row results, secret-free auditing; 15 targeted tests passed and build OK.
- [ ] Verify Excel credential update and subsequent sign-in end-to-end — blocked on a signed-in administrator preview session (automatic self-session mint found no matching account); no real employee credentials were changed.
- [x] Martyrs and emergency funds removed from payroll (user decision)
- [ ] HR roles not unified (hr-staff.functions.ts HR_ROLES vs user_roles enum)
- [x] Payroll screen rebuilt on the Sales Navigator sheet layout (same items, expandable earnings/deductions, review, bank export, insurance report, slips, daily attendance)

## Business modules — order delivery (done)
- [x] Per-company add-on modules switched by the system admin on the companies page (delivery on for Nilco -int); sales & distribution shown as coming soon
- [x] Roles «مسؤول التوصيل» and «مندوب توصيل» in the permissions tab (only when the company has the module)
- [x] Dispatcher board /delivery: orders (create, edit, bulk assign/cancel, search, status chips, KPIs, from–to dates), Excel import with template and row errors, order sheet with history and proof photo
- [x] Live map of couriers (online/offline, 12h trail, open stops) and end-of-day cash settlement with courier shortage/surplus balance
- [x] Courier screen /courier: run sheet (now / later / done), call, WhatsApp, maps, nearest-first order, pick up → delivered (amount, note, photo) / postponed / failed (reason), offline-safe updates, on-duty location sharing
- [x] Database guards: company isolation, module wall, status flow, courier-only fields, settled orders locked; assignment alert to the courier

## Next — sales & distribution module (waiting for the user)
- [ ] Customers and routes import — blocked: needs a real customer sheet / route sheet sample from the user
- [ ] Rep, supervisor, manager, storekeeper and driver screens
- [x] Report center: employees, attendance, payroll, leaves, advances, requests — chosen columns, filters, totals, company-branded print/PDF and Excel, saved layouts
