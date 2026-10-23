# Roadmap — نواة (Nawah HR)

## Launch-readiness sprint (done)
- [x] Law 14/2025: compliance decisions documented in docs/law-14-2025.md (OT 135%/170% confirmed, ÷30 company decision, Form 6 abolished)
- [x] GPS mobile attendance: payroll_settings.gps_attendance_enabled, recordGpsPunch server fn (tenant + geofence vs active sites), pure rules src/lib/gps-attendance.ts (7 tests), punch button in /m portal, toggle in settings attendance tab
- [x] Official insurance forms 1 (wages) and 2 (monthly contributions) as printable views in payroll insurance tab; Form 6 abolition noted
- [x] Trust section on landing: 4 trust stats + 3 testimonial cards (SAMPLE quotes — replace with real client quotes)

## Pending from before
- [ ] Verify subscription restrictions end-to-end (25/100/250) — needs signed-in preview session
- [ ] Verify Excel credential update + sign-in end-to-end — needs signed-in admin session
- [ ] HR roles not unified (hr-staff.functions.ts HR_ROLES vs user_roles enum)
- [ ] Disable provider-level signup in hosted Auth settings
- [ ] Email demo requests to fpoint1009@gmail.com — blocked on verified sender domain
- [ ] Sales & distribution module — blocked: needs customer/route sheet sample from user
