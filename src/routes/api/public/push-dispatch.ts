import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { VAPID_PUBLIC_KEY } from "@/lib/push-keys";
import { pushPayload, sendPush, type PushTarget, type VapidKeys } from "@/lib/web-push";

const HR_ROLES = new Set(["admin", "developer", "company_admin", "hr", "hr_manager", "hr_clerk"]);
const BATCH = 30;
const MAX_AGE_HOURS = 6;

type Pending = {
  id: string;
  tenant_id: string;
  recipient_id: string | null;
  title: string;
  body: string | null;
  kind: string;
};

export const Route = createFileRoute("/api/public/push-dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const privateKey = process.env["VAPID_PRIVATE_KEY"];
        if (!privateKey) return Response.json({ error: "push keys are not configured" }, { status: 500 });
        const keys: VapidKeys = {
          publicKey: VAPID_PUBLIC_KEY,
          privateKey,
          subject: process.env["VAPID_SUBJECT"] ?? "mailto:owner@nawah.app",
        };

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const cutoff = new Date(Date.now() - MAX_AGE_HOURS * 3600_000).toISOString();
        const { data: rows, error } = await supabaseAdmin
          .from("hr_notifications")
          .select("id,tenant_id,recipient_id,title,body,kind")
          .is("pushed_at", null)
          .gte("created_at", cutoff)
          .order("created_at", { ascending: true })
          .limit(BATCH);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        if (!rows || rows.length === 0) return Response.json({ delivered: 0, dropped: 0 });

        const pending = rows as Pending[];
        const { data: allRoles } = await supabaseAdmin.from("user_roles").select("user_id,role");
        const staffIds = [...new Set((allRoles ?? []).filter((r) => HR_ROLES.has(String(r.role))).map((r) => r.user_id))];
        const { data: staffProfiles } = staffIds.length
          ? await supabaseAdmin.from("profiles").select("id,tenant_id").in("id", staffIds)
          : { data: [] as { id: string; tenant_id: string }[] };
        const hrByTenant = new Map<string, string[]>();
        for (const profile of staffProfiles ?? []) {
          const list = hrByTenant.get(profile.tenant_id) ?? [];
          list.push(profile.id);
          hrByTenant.set(profile.tenant_id, list);
        }

        const delivered: string[] = [];
        const expiredEndpoints: string[] = [];
        for (const row of pending) {
          const recipients = row.recipient_id ? [row.recipient_id] : (hrByTenant.get(row.tenant_id) ?? []);
          if (recipients.length === 0) {
            delivered.push(row.id);
            continue;
          }
          const { data: subscriptions } = await supabaseAdmin
            .from("push_subscriptions")
            .select("endpoint,p256dh,auth")
            .in("user_id", recipients);
          for (const subscription of subscriptions ?? []) {
            const target: PushTarget = {
              endpoint: subscription.endpoint,
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            };
            const result = await sendPush(
              target,
              pushPayload({ title: row.title, body: row.body, tag: row.kind, url: "/m" }),
              keys,
              3600,
            );
            if (result.expired) expiredEndpoints.push(subscription.endpoint);
          }
          delivered.push(row.id);
        }

        if (delivered.length) {
          await supabaseAdmin
            .from("hr_notifications")
            .update({ pushed_at: new Date().toISOString() })
            .in("id", delivered);
        }
        if (expiredEndpoints.length) {
          await supabaseAdmin.from("push_subscriptions").delete().in("endpoint", expiredEndpoints);
        }
        return Response.json({ delivered: delivered.length, dropped: expiredEndpoints.length });
      },
    },
  },
});
