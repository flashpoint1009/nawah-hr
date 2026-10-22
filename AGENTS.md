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
- Pure domain engines live in `src/lib/*.ts` with zero React/DOM/DB imports, tested in `src/lib/__tests__`. Why: payroll and attendance math must be fully testable.
- Engines were merged from the Nawah HR Suite and Sales Navigator Pro projects; port further logic the same way (copy pure file + its test). Why: keep the best-proven rules from both.
- HR UI lives in `src/components/hr/*`; signed-in screens in `src/routes/_authenticated/*` under a client-only gate. Why: session is in browser storage.
- Every public table is tenant-scoped via `current_tenant_id()`; writes to org data require `is_hr()`; roles live only in `user_roles`. Why: RLS is the security boundary.
- New signups get a profile via `handle_new_user` trigger; the first user becomes admin. Why: bootstrap without a separate setup flow.
- Role and branch-scope changes go through server functions in `src/lib/hr-staff.functions.ts` using supabaseAdmin, guarded by pure rules in `src/lib/role-rules.ts` (admin role only by admins, no self admin-revoke), and are audited to `hr_audit_log`. Why: `user_roles` RLS denies direct writes, so privilege changes must be server-verified.
