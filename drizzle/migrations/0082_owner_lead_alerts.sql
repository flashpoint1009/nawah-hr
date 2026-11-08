CREATE TABLE public.owner_push_subscriptions(
  endpoint text PRIMARY KEY,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.owner_push_subscriptions TO authenticated;
GRANT ALL ON public.owner_push_subscriptions TO service_role;
ALTER TABLE public.owner_push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "master owns owner push" ON public.owner_push_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_master(auth.uid()))
  WITH CHECK (user_id = auth.uid() AND public.is_master(auth.uid()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.demo_requests;