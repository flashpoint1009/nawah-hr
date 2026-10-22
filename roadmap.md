# Roadmap — نواة (Nawah HR) — merge of Nawah HR Suite + Sales Navigator Pro

## Phase 1 — Security & governance (done)
- [x] Industrial Slate theme (charcoal/amber) + rename to «نواة» everywhere
- [x] Manager cycle guard: client check + DB trigger on profiles.manager_id (6 tests)
- [x] Payslip owner-read policy: employees see only their own payroll entries
- [x] Salary PIN verified server-side (8h unlock) — was already in place, confirmed

## Phase 2 — Operations dashboard & monthly attendance report (done)
- [x] Live board on dashboard: 7 counters (on-time, late, absent, not-yet-recorded, leave/mission, holiday) refreshing every minute
- [x] Missing-schedule alert (employees without a shift) + multi-field employee search (name/code/phone/email)
- [x] Monthly report page /attendance-report: month + site + search filters, per-employee aggregation, daily chart, CSV export (Arabic, Excel-safe)
- [x] Pure engine src/lib/attendance-report.ts with 8 tests (Friday weekend, unrecorded workdays, series, CSV)

## Phase 1 — Foundation (done)
- [x] Design system (navy/gold, RTL, Arabic fonts)
- [x] Core schema: tenants, sites, departments (circular-guard trigger), shifts, profiles, roles
- [x] Sign-in (email + Google), first user = admin
- [x] Pure engines merged from both projects with tests (holidays, payroll cycle, pay basis, attendance, factory attendance, shift overtime, pay plans, org structure)
- [x] Screens: dashboard, employees, departments, shifts, sites

## Phase 2 — Attendance & payroll data (done: storage + rules)
- [x] Devices, pay plans + items, attendance, forgotten punches (2 free/month then 1 day), month locks, advances + installments, payroll runs + entries
- [x] Locked months block attendance edits; finalized payroll is frozen; employees see own payslips only after finalize

## Phase 3 — Workflows & screens (done)
- [x] Salary masking with PIN (8h), factory clerk pay-free hiring + HR alert
- [x] Annual (6-month accrual, paid/unpaid split), casual (2/6 auto-approved), clearance 5-step chain, no self-approval
- [x] Command center, unified inbox, daily attendance + overrides, directory, dossier, org chart, reporting lines
- [x] Payroll generator + finalize, pay plans, advances schedule, end of service, printable payslip, statutory, devices, holidays

## Next phases (awaiting user prompts)
- [ ] Biometric Excel import wizard
- [ ] Live GPS map view and employee mobile punch
- [ ] Employee documents upload
- [ ] Attendance logs, geofenced punch, month locks
- [ ] Leave / permissions / requests
- [ ] Payroll runs, social insurance 148/2019, income tax, payslips
- [ ] Employee file editing, import, reports, audit

## Mawared reference study
- [x] Compare the ten uploaded screenshots with the current project and deliver a preliminary report and phased development proposal (no application changes).
- [ ] Review the forthcoming video and refine the report and plan — awaiting the user's upload.
