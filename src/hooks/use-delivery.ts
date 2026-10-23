import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { shouldSendPing, type LatLng } from "@/lib/delivery-rules";

export type DeliveryOrder = Database["public"]["Tables"]["dl_orders"]["Row"];
export type DeliveryEvent = Database["public"]["Tables"]["dl_order_events"]["Row"];
export type Settlement = Database["public"]["Tables"]["dl_settlements"]["Row"];
export type CourierRow = Database["public"]["Functions"]["dl_couriers"]["Returns"][number];

export const DELIVERY_KEY = ["delivery"] as const;

/** Couriers of my company with live position, open work, cash in hand and running balance. */
export function useCouriers(enabled = true) {
  return useQuery({
    queryKey: [...DELIVERY_KEY, "couriers"],
    enabled,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dl_couriers");
      if (error) throw error;
      return (data ?? []) as CourierRow[];
    },
  });
}

export function useOrdersInRange(from: string, to: string) {
  return useQuery({
    queryKey: [...DELIVERY_KEY, "orders", from, to],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("dl_orders").select("*")
        .gte("scheduled_date", from).lte("scheduled_date", to)
        .order("seq", { ascending: false }).limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Everything still waiting for cash settlement or parcel return, any date. */
export function useUnsettled() {
  return useQuery({
    queryKey: [...DELIVERY_KEY, "unsettled"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("dl_orders").select("*")
        .is("settlement_id", null).in("status", ["assigned", "out_for_delivery", "postponed", "failed", "delivered"]).limit(5000);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useSettlements() {
  return useQuery({
    queryKey: [...DELIVERY_KEY, "settlements"],
    queryFn: async () => {
      const { data, error } = await supabase.from("dl_settlements").select("*").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useOrderEvents(orderId: string | null) {
  return useQuery({
    queryKey: [...DELIVERY_KEY, "events", orderId],
    enabled: !!orderId,
    queryFn: async () => {
      const { data, error } = await supabase.from("dl_order_events").select("*").eq("order_id", orderId!).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Courier: my orders that are open or not yet settled. */
export function useMyDeliveries(uid: string | undefined) {
  return useQuery({
    queryKey: [...DELIVERY_KEY, "mine", uid],
    enabled: !!uid,
    refetchInterval: 45_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("dl_orders").select("*").eq("courier_id", uid!)
        .is("settlement_id", null).neq("status", "cancelled").order("seq").limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export async function proofUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from("delivery-proofs").createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}

/** Shrinks a camera photo to a light JPEG before upload. */
async function compress(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.72));
  } catch {
    return file;
  }
}
export async function uploadProof(order: Pick<DeliveryOrder, "id" | "tenant_id">, file: File): Promise<string> {
  const path = `${order.tenant_id}/${order.id}/${Date.now()}.jpg`;
  const blob = await compress(file);
  const { error } = await supabase.storage.from("delivery-proofs").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error("تعذّر رفع صورة الإثبات");
  return path;
}

// ---------- Offline-safe courier updates ----------

export type CourierPatch = Partial<Pick<DeliveryOrder, "status" | "collected_amount" | "courier_note" | "fail_reason" | "postponed_to" | "last_lat" | "last_lng" | "proof_path">>;
type OutboxItem = { id: string; orderId: string; patch: CourierPatch; at: number };

const isNetworkError = (message: string) => /fetch|network|load failed|timeout/i.test(message);

/**
 * Sends a courier status change; when the phone is offline the change is kept
 * on the device in order and replayed automatically once the connection returns.
 */
export function useCourierOutbox(uid: string | undefined) {
  const key = uid ? `nawah.delivery.outbox.${uid}` : null;
  const qc = useQueryClient();
  const [queue, setQueue] = useState<OutboxItem[]>([]);
  const [online, setOnline] = useState(true);
  const flushing = useRef(false);

  useEffect(() => {
    if (!key) return;
    try { setQueue(JSON.parse(localStorage.getItem(key) ?? "[]") as OutboxItem[]); } catch { setQueue([]); }
    setOnline(navigator.onLine);
  }, [key]);

  const persist = useCallback((next: OutboxItem[]) => {
    setQueue(next);
    if (key) localStorage.setItem(key, JSON.stringify(next));
  }, [key]);

  const flush = useCallback(async () => {
    if (!key || flushing.current) return;
    flushing.current = true;
    try {
      let pending: OutboxItem[] = JSON.parse(localStorage.getItem(key) ?? "[]");
      while (pending.length) {
        const item = pending[0]!;
        const { error } = await supabase.from("dl_orders").update(item.patch).eq("id", item.orderId);
        if (error && isNetworkError(error.message)) break; // still offline — try later
        pending = pending.slice(1); // applied, or rejected by the rules (dropped)
        persist(pending);
      }
      qc.invalidateQueries({ queryKey: DELIVERY_KEY });
    } finally {
      flushing.current = false;
    }
  }, [key, persist, qc]);

  useEffect(() => {
    const up = () => { setOnline(true); void flush(); };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const timer = window.setInterval(() => { if (navigator.onLine) void flush(); }, 30_000);
    void flush();
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); window.clearInterval(timer); };
  }, [flush]);

  /** Returns "sent" or "queued"; throws with the rule message when the change is refused. */
  const send = useCallback(async (orderId: string, patch: CourierPatch): Promise<"sent" | "queued"> => {
    const enqueue = () => {
      const next = [...queue, { id: crypto.randomUUID(), orderId, patch, at: Date.now() }];
      persist(next);
      return "queued" as const;
    };
    if (!navigator.onLine) return enqueue();
    const { error } = await supabase.from("dl_orders").update(patch).eq("id", orderId);
    if (error) {
      if (isNetworkError(error.message)) return enqueue();
      throw new Error(error.message);
    }
    qc.invalidateQueries({ queryKey: DELIVERY_KEY });
    return "sent";
  }, [queue, persist, qc]);

  return { queue, online, send, flush };
}

// ---------- Live location while on duty ----------

export type TrackingState = "off" | "starting" | "on" | "denied" | "unsupported";

/** Shares the courier's position while on duty and the screen is open. */
export function useCourierTracking(uid: string | undefined) {
  const key = uid ? `nawah.delivery.duty.${uid}` : null;
  const [onDuty, setOnDuty] = useState(false);
  const [state, setState] = useState<TrackingState>("off");
  const [position, setPosition] = useState<LatLng | null>(null);
  const last = useRef<{ lat: number; lng: number; at: number } | null>(null);

  useEffect(() => { if (key) setOnDuty(localStorage.getItem(key) === "1"); }, [key]);

  useEffect(() => {
    if (!onDuty) { setState("off"); return; }
    if (!("geolocation" in navigator)) { setState("unsupported"); return; }
    setState("starting");
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPosition(here);
        setState("on");
        const now = Date.now();
        if (shouldSendPing(last.current, here, now) && navigator.onLine) {
          last.current = { ...here, at: now };
          // Query builders are lazy: .then() is what actually sends the request.
          supabase.from("dl_location_pings").insert({ latitude: here.lat, longitude: here.lng, accuracy: Math.round(p.coords.accuracy) }).then(({ error }) => { if (error) last.current = null; });
        }
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "starting"),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [onDuty]);

  const toggle = useCallback((v: boolean) => {
    setOnDuty(v);
    if (key) localStorage.setItem(key, v ? "1" : "0");
  }, [key]);

  /** One-off fix used to stamp a status change with where it happened. */
  const currentFix = useCallback(async (): Promise<LatLng | null> => {
    if (position) return position;
    if (!("geolocation" in navigator)) return null;
    // Never block a status change on a pending permission prompt or weak GPS.
    return new Promise((res) => {
      const timer = window.setTimeout(() => res(null), 4000);
      navigator.geolocation.getCurrentPosition(
        (p) => { window.clearTimeout(timer); res({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        () => { window.clearTimeout(timer); res(null); },
        { timeout: 4000, maximumAge: 60_000 },
      );
    });
  }, [position]);

  return { onDuty, toggle, state, position, currentFix };
}
