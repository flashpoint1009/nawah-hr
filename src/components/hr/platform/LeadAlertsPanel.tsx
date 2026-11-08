import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, BellOff, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { playChime } from "@/lib/alert-sound";
import {
  disableOwnerPush,
  enableOwnerPush,
  ownerPushSupported,
  readOwnerPushState,
  type OwnerPushState,
} from "@/lib/owner-push";
import { Button } from "@/components/ui/button";

/**
 * Live lead alerts for the platform owner.
 *
 * Watches new demo / ad requests as they are stored, so the owner hears them
 * without refreshing, and offers the phone-alert switch for the same event.
 */
export function LeadAlertsPanel() {
  const qc = useQueryClient();
  const [pushState, setPushState] = useState<OwnerPushState>("off");
  const [busy, setBusy] = useState(false);
  const [newSinceOpen, setNewSinceOpen] = useState(0);

  useEffect(() => {
    void readOwnerPushState().then(setPushState);
  }, []);

  useEffect(() => {
    let active = true;
    const channel = supabase
      .channel(`demo-leads-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "demo_requests" },
        (payload) => {
          if (!active) return;
          const row = payload.new as { company_name?: string; contact_name?: string };
          setNewSinceOpen((n) => n + 1);
          playChime();
          toast("طلب جديد وصل", {
            description: [row.company_name, row.contact_name].filter(Boolean).join(" · ") || "راجع طلبات الديمو",
          });
          void qc.invalidateQueries({ queryKey: ["companies-demos"] });
        },
      )
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [qc]);

  const toggle = async () => {
    setBusy(true);
    try {
      if (pushState === "on") {
        await disableOwnerPush();
        setPushState("off");
        toast("تم إيقاف تنبيه الموبايل");
        return;
      }
      const result = await enableOwnerPush();
      if (result === "on") {
        setPushState("on");
        toast("التنبيه يوصلك حتى والموبايل مقفول");
      } else if (result === "denied") {
        setPushState("blocked");
        toast("السماح بالإشعارات مرفوض من إعدادات المتصفح");
      } else {
        toast("افتح نواة في تبويب مستقل (nawah.storhup.com) لتفعيل تنبيه الموبايل");
      }
    } catch {
      toast.error("تعذّر تغيير حالة تنبيه الموبايل");
    } finally {
      setBusy(false);
    }
  };

  const supported = ownerPushSupported();

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary">
          <BellRing className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-semibold">تنبيهات الطلبات الجديدة</p>
          <p className="text-xs text-muted-foreground">
            {newSinceOpen > 0
              ? `${newSinceOpen.toLocaleString("ar-EG")} طلب وصل وأنت هنا`
              : "الطلبات تظهر هنا لحظة وصولها، بدون تحديث الصفحة"}
          </p>
        </div>
      </div>
      <Button variant={pushState === "on" ? "default" : "outline"} size="sm" disabled={busy} onClick={toggle}>
        {pushState === "on" ? <BellRing className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
        {pushState === "on" ? "تنبيه الموبايل مفعّل" : "فعّل تنبيه الموبايل"}
        {!supported && pushState !== "on" && <Smartphone className="h-4 w-4 opacity-60" />}
      </Button>
    </div>
  );
}
