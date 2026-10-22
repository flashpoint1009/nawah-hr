ALTER TABLE public.hr_notifications ADD COLUMN IF NOT EXISTS pushed_at timestamptz;
CREATE INDEX IF NOT EXISTS hr_notifications_unpushed_idx ON public.hr_notifications (created_at) WHERE pushed_at IS NULL;

CREATE TABLE public.push_subscriptions(
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_endpoint_key ON public.push_subscriptions (endpoint);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);

GRANT SELECT, INSERT, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
GRANT ALL ON public.hr_notifications TO service_role;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "push subscriptions owner read" ON public.push_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "push subscriptions owner insert" ON public.push_subscriptions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND tenant_id = public.current_tenant_id());
CREATE POLICY "push subscriptions owner delete" ON public.push_subscriptions FOR DELETE TO authenticated USING (user_id = auth.uid());