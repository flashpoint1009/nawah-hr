CREATE POLICY "clr stage managers read" ON public.hr_clearance_requests FOR SELECT TO authenticated USING (
 tenant_id = public.current_tenant_id() AND user_id <> auth.uid() AND (public.has_role(auth.uid(),'manager') OR public.has_role(auth.uid(),'delivery_manager')));
CREATE POLICY "clr stage managers steps read" ON public.hr_clearance_steps FOR SELECT TO authenticated USING (
 EXISTS (SELECT 1 FROM public.hr_clearance_requests r WHERE r.id = request_id AND r.tenant_id = public.current_tenant_id() AND r.user_id <> auth.uid()
  AND (public.has_role(auth.uid(),'manager') OR public.has_role(auth.uid(),'delivery_manager'))));
CREATE POLICY "clr stage managers decide" ON public.hr_clearance_steps FOR UPDATE TO authenticated USING (
 EXISTS (SELECT 1 FROM public.hr_clearance_requests r WHERE r.id = request_id AND r.tenant_id = public.current_tenant_id() AND r.user_id <> auth.uid())
 AND ((step_key='sales' AND public.has_role(auth.uid(),'manager')) OR (step_key='fleet' AND public.has_role(auth.uid(),'delivery_manager'))));