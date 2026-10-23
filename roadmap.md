# Roadmap — نواة (Nawah HR)

## Launch-readiness sprint (current)
- [ ] Law 14/2025: document compliance decisions (OT 35%/70%, day divisor, EOS) in docs/law-14-2025.md + adjust payroll engine if needed + tests
- [ ] GPS mobile attendance: hr_mobile_punches table (GRANTs+RLS), recordMobilePunch server fn (tenant check), per-company geofence settings, check-in/out UI in /m portal
- [ ] Official insurance forms (1, 2, 6) as printable views in payroll/statutory
- [ ] Trust materials on landing: testimonials + stats section

## Pending from before
- [ ] Verify subscription restrictions end-to-end (25/100/250) — needs signed-in preview session
- [ ] Verify Excel credential update + sign-in end-to-end — needs signed-in admin session
- [ ] HR roles not unified (hr-staff.functions.ts HR_ROLES vs user_roles enum)
- [ ] Disable provider-level signup in hosted Auth settings
- [ ] Email demo requests to fpoint1009@gmail.com — blocked on verified sender domain
- [ ] Sales & distribution module — blocked: needs customer/route sheet sample from user
