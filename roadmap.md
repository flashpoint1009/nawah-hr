# Roadmap — نواة (Nawah HR) — merge of Nawah HR Suite + Sales Navigator Pro

## Foundation (done)
- [x] Design system (Industrial Slate: charcoal/amber, RTL, Arabic fonts) + rename to «نواة»
- [x] Core schema: tenants, sites, departments (circular-guard trigger), shifts, profiles, roles
- [x] Sign-in (email + Google), first user = admin
- [x] Pure engines merged from both projects with tests (holidays, payroll cycle, pay basis, attendance, factory attendance, shift overtime, pay plans, org structure)
- [x] Devices, pay plans, attendance, forgotten punches (2 free/month then 1 day), month locks, advances + installments, payroll runs + entries
- [x] Locked months block attendance edits; finalized payroll is frozen

## Phase 1 — Security & governance (done)
- [x] Manager cycle guard: client check + DB trigger on profiles.manager_id (6 tests)
- [x] Payslip owner-read policy: employees see only their own payroll entries
- [x] Salary PIN verified server-side (8h unlock)

## Phase 2 — Operations dashboard & monthly attendance report (done)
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

## Phase 5 — Specialized mobile portals (awaiting)
- [ ] Employee portal: leave balances, month hours progress, + request button
- [ ] Manager portal: team requests & absence cards

## Open questions
- [ ] Emergency fund 1% employee deduction — awaiting user confirmation
- [ ] HR roles not unified (hr-staff.functions.ts HR_ROLES vs user_roles enum)
