CREATE TABLE public.ai_assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT public.current_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 20000),
  parts jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_assistant_messages_user_idx ON public.ai_assistant_messages (user_id, created_at);

GRANT SELECT, INSERT, DELETE ON public.ai_assistant_messages TO authenticated;
GRANT ALL ON public.ai_assistant_messages TO service_role;

ALTER TABLE public.ai_assistant_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "assistant own read" ON public.ai_assistant_messages
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND tenant_id = public.current_tenant_id());
CREATE POLICY "assistant own write" ON public.ai_assistant_messages
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND tenant_id = public.current_tenant_id() AND NOT public.is_master(auth.uid()));
CREATE POLICY "assistant own clear" ON public.ai_assistant_messages
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());