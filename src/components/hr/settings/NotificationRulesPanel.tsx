import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-me";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  NOTIFICATION_KIND_DEFAULT_TARGETS,
  NOTIFICATION_KIND_LABELS,
  mergeNotificationRules,
  type NotificationKind,
} from "@/lib/notification-rules";

type RuleRow = { kind: NotificationKind; enabled: boolean; extra_recipient_id: string | null };
type Emp = { id: string; full_name: string; job_title: string };

/** HR chooses, per notification kind, whether it fires and who else receives it. */
export function NotificationRulesPanel() {
  const { data: me } = useMe();
  const tenantId = me?.profile?.tenant_id;
  const qc = useQueryClient();
  const [savingKind, setSavingKind] = useState<string | null>(null);

  const data = useQuery({
    queryKey: ["notification_rules", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const [rules, emps] = await Promise.all([
        supabase.from("hr_notification_rules").select("kind, enabled, extra_recipient_id").eq("tenant_id", tenantId!),
        supabase.from("profiles").select("id, full_name, job_title").eq("tenant_id", tenantId!).eq("is_active", true).order("full_name"),
      ]);
      if (rules.error) throw rules.error;
      return { rules: (rules.data ?? []) as RuleRow[], emps: (emps.data ?? []) as Emp[] };
    },
  });

  const merged = useMemo(() => mergeNotificationRules(data.data?.rules ?? []), [data.data]);

  const save = useMutation({
    mutationFn: async (rule: { kind: NotificationKind; enabled: boolean; extraRecipientId: string | null }) => {
      const { error } = await supabase.from("hr_notification_rules").upsert(
        { tenant_id: tenantId!, kind: rule.kind, enabled: rule.enabled, extra_recipient_id: rule.extraRecipientId },
        { onConflict: "tenant_id,kind" },
      );
      if (error) throw error;
    },
    onSuccess: () => { toast.success("اتحفظت قاعدة الإشعار"); qc.invalidateQueries({ queryKey: ["notification_rules"] }); },
    onError: (e) => toast.error(e.message),
    onSettled: () => setSavingKind(null),
  });

  const update = (kind: NotificationKind, patch: Partial<{ enabled: boolean; extraRecipientId: string | null }>) => {
    const current = merged.find((r) => r.kind === kind);
    if (!current) return;
    setSavingKind(kind);
    save.mutate({ ...current, ...patch });
  };

  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-4">
        <h3 className="flex items-center gap-2 text-base font-bold"><BellRing className="h-5 w-5 text-primary" /> توجيه الإشعارات</h3>
        <p className="text-sm text-muted-foreground">
          لكل نوع إشعار: شغّله أو أوقفه، وحدد شخصًا إضافيًا يوصله نفس الإشعار. من غير قاعدة، الإشعار بيروح للجهة الافتراضية.
        </p>
      </div>
      <div className="divide-y rounded-xl border">
        {merged.map((rule) => (
          <div key={rule.kind} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="font-medium">{NOTIFICATION_KIND_LABELS[rule.kind]}</div>
              <div className="text-xs text-muted-foreground">افتراضيًا: {NOTIFICATION_KIND_DEFAULT_TARGETS[rule.kind]}</div>
            </div>
            <div className="flex items-center gap-3">
              <Select
                value={rule.extraRecipientId ?? "none"}
                onValueChange={(v) => update(rule.kind, { extraRecipientId: v === "none" ? null : v })}
                disabled={!rule.enabled || savingKind === rule.kind}
              >
                <SelectTrigger className="w-52"><SelectValue placeholder="بدون مستلم إضافي" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون مستلم إضافي</SelectItem>
                  {(data.data?.emps ?? []).map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.full_name} — {e.job_title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Switch
                  checked={rule.enabled}
                  disabled={savingKind === rule.kind}
                  onCheckedChange={(checked) => update(rule.kind, { enabled: checked })}
                />
                <Badge variant={rule.enabled ? "default" : "outline"}>{rule.enabled ? "شغال" : "متوقف"}</Badge>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
