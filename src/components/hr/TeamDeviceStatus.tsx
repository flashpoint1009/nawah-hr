import { useQuery } from "@tanstack/react-query";
import { BatteryCharging, BatteryLow, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { DEVICE_STATE_LABELS, describeDevice, type DeviceState } from "@/lib/device-status";

const TONE: Record<DeviceState, string> = {
  working: "bg-secondary text-success", background: "bg-gold-soft text-accent-foreground",
  battery_dead: "bg-destructive/10 text-destructive", off: "bg-destructive/10 text-destructive", unknown: "bg-muted text-muted-foreground",
};

/** Phone status of the given employees (supervisor's team or HR's list), from what their open app last reported. */
export function TeamDeviceStatus({ ids, nameOf, title = "حالة موبايلات الفريق" }: { ids: string[]; nameOf: (id: string) => string; title?: string }) {
  const q = useQuery({
    queryKey: ["device-status", ids.join(",")],
    enabled: ids.length > 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_device_status").select("user_id,battery_pct,charging,app_visible,last_seen").in("user_id", ids);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!ids.length) return null;
  const now = Date.now();
  return (
    <section aria-label={title} className="rounded-2xl border bg-card p-4 shadow-card">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Smartphone className="h-4 w-4 text-primary" /> {title}</h2>
      {q.isError && <p role="alert" className="text-xs text-destructive">تعذر تحميل حالة الموبايلات.</p>}
      <ul className="divide-y">
        {ids.map(id => {
          const row = q.data?.find(r => r.user_id === id);
          const s = describeDevice(row, now);
          return (
            <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="font-medium">{nameOf(id)}</span>
              <span className="flex items-center gap-2">
                {row?.battery_pct != null && <span className="num inline-flex items-center gap-1 text-xs text-muted-foreground">{row.charging ? <BatteryCharging className="h-3.5 w-3.5" /> : <BatteryLow className="h-3.5 w-3.5" />}{row.battery_pct}%</span>}
                <span className={`rounded-full px-2.5 py-0.5 text-xs ${TONE[s.state]}`}>{DEVICE_STATE_LABELS[s.state]}{s.minutesAgo != null && s.state !== "working" ? ` · منذ ${s.minutesAgo} د` : ""}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">تُحدّث فقط أثناء فتح الموظف للتطبيق؛ لا يوجد تتبع في الخلفية.</p>
    </section>
  );
}
