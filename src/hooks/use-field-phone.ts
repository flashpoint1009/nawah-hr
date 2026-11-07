import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { recordOfflinePunch } from "@/lib/gps-attendance.functions";
import { punchDeviceId } from "@/lib/punch-device";
import { addToQueue, liveQueue, parseQueue, type OfflinePunch } from "@/lib/offline-punch";

type BatteryLike = { level: number; charging: boolean };

/** Reports battery and app visibility while the employee app is open. No background tracking. */
export function useDeviceHeartbeat(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const send = async (visible: boolean) => {
      if (!navigator.onLine) return;
      let battery: BatteryLike | null = null;
      try { battery = await (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }).getBattery?.() ?? null; } catch { battery = null; }
      await supabase.rpc("report_device_status", { _battery: battery ? Math.round(battery.level * 100) : null as unknown as number, _charging: battery?.charging ?? null as unknown as boolean, _visible: visible });
    };
    void send(true);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void send(true); }, 120_000);
    const onVis = () => void send(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [enabled]);
}

/** Keeps GPS punches on the phone while offline and sends them in order once the internet returns. */
export function useOfflinePunches(uid: string | undefined, online: boolean | null, onSynced: (msg: string) => void, onFailed: (msg: string) => void) {
  const key = uid ? `nawah-offline-punches:${uid}` : null;
  const [queue, setQueue] = useState<OfflinePunch[]>([]);
  const send = useServerFn(recordOfflinePunch);
  useEffect(() => { if (key) setQueue(liveQueue(parseQueue(localStorage.getItem(key)), Date.now())); }, [key]);
  const write = useCallback((q: OfflinePunch[]) => { if (key) localStorage.setItem(key, JSON.stringify(q)); setQueue(q); }, [key]);

  const save = useCallback((pos: GeolocationPosition) => {
    if (!key) return false;
    const item = { id: crypto.randomUUID(), at: new Date().toISOString(), lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy_m: pos.coords.accuracy };
    const r = addToQueue(parseQueue(localStorage.getItem(key)), item, Date.now());
    write(r.queue);
    return r.added;
  }, [key, write]);

  useEffect(() => {
    if (!key || online !== true || queue.length === 0) return;
    let cancelled = false;
    (async () => {
      let rest = liveQueue(parseQueue(localStorage.getItem(key)), Date.now());
      while (rest.length && !cancelled) {
        const [first, ...others] = rest;
        if (!first) break;
        try {
          const r = await send({ data: { at: first.at, lat: first.lat, lng: first.lng, accuracy_m: first.accuracy_m, device_id: punchDeviceId() } });
          onSynced(`أُرسلت البصمة المحفوظة: ${r.kind === "check_in" ? "حضور" : "انصراف"} ${new Date(first.at).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" })}`);
        } catch (e) {
          if (!navigator.onLine) return;
          onFailed(e instanceof Error ? e.message : "رُفضت البصمة المحفوظة");
        }
        rest = others;
        write(rest);
      }
    })();
    return () => { cancelled = true; };
  }, [key, online, queue.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return { pending: queue, save };
}
