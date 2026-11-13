import { lazy, Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClientOnly } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import type { AssistantAudience } from "@/lib/assistant-rules";
import { AssistantOrb } from "./AssistantOrb";

const AssistantPanel = lazy(() => import("./AssistantPanel"));

/** Floating orb for HR leaders and direct managers; the server decides who really gets access. */
export function AssistantLauncher({ eligible, userId }: { eligible: boolean; userId: string }) {
  const [open, setOpen] = useState(false);
  const access = useQuery({
    queryKey: ["assistant-access", userId],
    enabled: eligible,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/assistant", { headers: { Authorization: `Bearer ${data.session?.access_token ?? ""}` } });
      if (!res.ok) return null;
      return (await res.json()) as { audience: AssistantAudience; tools: string[]; links?: string[] };
    },
  });
  if (!eligible || !access.data) return null;
  return (
    <ClientOnly>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="افتح مساعد نواة"
        className="fixed bottom-24 left-4 z-40 grid h-14 w-14 place-items-center rounded-full outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring md:bottom-6 md:left-6 print:hidden"
      >
        <AssistantOrb className="h-14 w-14" />
      </button>
      {open && (
        <Suspense fallback={null}>
          <AssistantPanel open={open} onOpenChange={setOpen} audience={access.data.audience} links={access.data.links ?? []} userId={userId} />
        </Suspense>
      )}
    </ClientOnly>
  );
}
