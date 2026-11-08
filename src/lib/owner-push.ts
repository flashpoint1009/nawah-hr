import { supabase } from "@/integrations/supabase/client";
import { VAPID_PUBLIC_KEY } from "./push-keys";
import { b64urlToBytes } from "./web-push";

/**
 * Phone alerts for the platform owner (master).
 *
 * Company push is gated by each company's subscription plan; the owner's own
 * alerts are platform-level, so they live in their own address book that only a
 * master account can write to.
 */

export type OwnerPushState = "off" | "on" | "blocked";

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

export function ownerPushSupported(): boolean {
  return allowedHere() && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function workerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!ownerPushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration("/push-sw.js");
  if (existing) return existing;
  const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return registration;
}

export async function readOwnerPushState(): Promise<OwnerPushState> {
  if (!ownerPushSupported()) return "off";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration("/push-sw.js");
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  return subscription ? "on" : "off";
}

/** Asks for permission, subscribes the phone and stores the owner address. */
export async function enableOwnerPush(): Promise<"on" | "denied" | "unsupported"> {
  if (!ownerPushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const registration = await workerRegistration();
  if (!registration) return "unsupported";
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: new Uint8Array(b64urlToBytes(VAPID_PUBLIC_KEY)),
  });
  const json = subscription.toJSON();
  const keys = json.keys as { p256dh?: string; auth?: string } | undefined;
  if (!json.endpoint || !keys?.p256dh || !keys?.auth) return "unsupported";

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return "unsupported";
  const { error } = await supabase.from("owner_push_subscriptions").insert({
    user_id: userId,
    endpoint: json.endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
  });
  if (error) return "unsupported";
  await supabase.from("owner_push_subscriptions").delete().eq("user_id", userId).neq("endpoint", json.endpoint);
  return "on";
}

/** Drops the phone address so owner alerts stop arriving. */
export async function disableOwnerPush(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration("/push-sw.js");
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  await supabase.from("owner_push_subscriptions").delete().eq("endpoint", endpoint);
}
