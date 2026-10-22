import { supabase } from "@/integrations/supabase/client";
import { VAPID_PUBLIC_KEY } from "./push-keys";

export type PushEnableResult = "on" | "denied" | "unsupported";
export type PushState = "off" | "on" | "blocked";

/** Never offer phone alerts inside the editor preview or a preview host. */
function allowedHere(): boolean {
  if (typeof window === "undefined") return false;
  if (window.self !== window.top) return false;
  const host = window.location.hostname;
  if (host.startsWith("id-preview--") || host.startsWith("preview--")) return false;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return false;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return false;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return false;
  return true;
}

function applicationServerKey(): Uint8Array {
  const b64 = VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function pushSupported(): boolean {
  return allowedHere() && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function workerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration("/push-sw.js");
  if (existing) return existing;
  const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return registration;
}

export async function readPushState(): Promise<PushState> {
  if (!pushSupported()) return "off";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration("/push-sw.js");
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  return subscription ? "on" : "off";
}

/** Asks for permission, subscribes the phone and stores the address for delivery. */
export async function enablePush(): Promise<PushEnableResult> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const registration = await workerRegistration();
  if (!registration) return "unsupported";
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(),
  });
  const json = subscription.toJSON();
  const keys = json.keys as { p256dh?: string; auth?: string } | undefined;
  if (!json.endpoint || !keys?.p256dh || !keys?.auth) return "unsupported";

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return "unsupported";
  const { data: profile } = await supabase.from("profiles").select("tenant_id").eq("id", userId).single();
  const tenantId = (profile as { tenant_id: string } | null)?.tenant_id;
  if (!tenantId) return "unsupported";

  const { error } = await supabase.from("push_subscriptions").insert({
    tenant_id: tenantId,
    user_id: userId,
    endpoint: json.endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    user_agent: navigator.userAgent.slice(0, 200),
  });
  if (error) return "unsupported";
  await supabase.from("push_subscriptions").delete().eq("user_id", userId).neq("endpoint", json.endpoint);
  return "on";
}

/** Drops the phone address so alerts stop arriving. */
export async function disablePush(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration("/push-sw.js");
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}
