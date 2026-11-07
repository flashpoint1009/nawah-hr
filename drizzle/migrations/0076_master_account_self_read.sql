DROP POLICY IF EXISTS master_identity_read ON public.hr_master_account;
CREATE POLICY master_identity_read ON public.hr_master_account FOR SELECT TO authenticated USING (user_id = auth.uid());