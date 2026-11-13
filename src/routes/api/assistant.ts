import { createFileRoute } from "@tanstack/react-router";

// Signed-in only: the handler verifies the caller's bearer token and reads with their own permissions.
export const Route = createFileRoute("/api/assistant")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { assistantAccess } = await import("@/lib/assistant.server");
        return assistantAccess(request);
      },
      POST: async ({ request }) => {
        const { handleAssistantRequest } = await import("@/lib/assistant.server");
        return handleAssistantRequest(request);
      },
    },
  },
});
