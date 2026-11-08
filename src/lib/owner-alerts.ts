/**
 * Owner alerts for new demo / ad leads.
 *
 * Server-only module: it reads the push signing key from the server runtime and
 * talks to the managed email API. Load it lazily from server functions so it
 * never enters the browser bundle.
 */

/** The one inbox owner alerts go to. Never taken from a form submission. */
export const OWNER_ALERT_EMAIL = "fpoint1009@gmail.com";

/** Where a lead alert opens on the phone: the master console. */
export const OWNER_ALERT_URL = "/companies";

export interface LeadAlert {
  contact_name: string;
  company_name: string;
  phone: string;
  employee_count: number | null;
  job_title?: string | null;
  challenge?: string | null;
  city?: string | null;
  source?: string | null;
  id?: string;
}

export interface LeadAlertCopy {
  title: string;
  body: string;
  tag: string;
  url: string;
  source_label: string;
}

/** Landing-page requests read as "the site"; anything else came from an ad. */
export function leadSourceLabel(source?: string | null): string {
  return source === "site" || !source ? "الموقع" : "إعلان";
}

/** Builds the wording used by both the phone alert and the console toast. */
export function leadAlertCopy(lead: LeadAlert): LeadAlertCopy {
  const who = [lead.contact_name, lead.job_title].filter(Boolean).join(" · ");
  return {
    title: `طلب جديد: ${lead.company_name || lead.contact_name}`,
    body: [who, lead.employee_count === null ? null : `${lead.employee_count} موظف`, lead.phone].filter(Boolean).join(" · "),
    tag: "new-lead",
    url: OWNER_ALERT_URL,
    source_label: leadSourceLabel(lead.source),
  };
}

/** The privileged database client, used only for the owner address book. */
type AdminClient = { from: (table: string) => any };

async function sendOwnerEmail(lead: LeadAlert, copy: LeadAlertCopy): Promise<void> {
  const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
  await sendTemplateEmail("new-lead", OWNER_ALERT_EMAIL, {
    templateData: { ...lead, source_label: copy.source_label },
    idempotencyKey: `new-lead-${lead.id ?? `${lead.phone}-${Date.now()}`}`,
  });
}

async function sendOwnerPush(copy: LeadAlertCopy, admin: AdminClient): Promise<void> {
  const privateKey = process.env["VAPID_PRIVATE_KEY"];
  if (!privateKey) return;
  const { data, error } = await admin.from("owner_push_subscriptions").select("endpoint,p256dh,auth");
  if (error || !Array.isArray(data) || data.length === 0) return;
  const { sendPush, pushPayload } = await import("./web-push");
  const { VAPID_PUBLIC_KEY } = await import("./push-keys");
  const keys = {
    publicKey: VAPID_PUBLIC_KEY,
    privateKey,
    subject: process.env["VAPID_SUBJECT"] ?? "mailto:owner@nawah.app",
  };
  const payload = pushPayload({ title: copy.title, body: copy.body, tag: copy.tag, url: copy.url });
  const expired: string[] = [];
  for (const row of data as { endpoint: string; p256dh: string; auth: string }[]) {
    const result = await sendPush(
      { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
      payload,
      keys,
      3600,
    );
    if (result.expired) expired.push(row.endpoint);
  }
  if (expired.length) await admin.from("owner_push_subscriptions").delete().in("endpoint", expired);
}

/**
 * Tells the owner about one new lead over email and phone push.
 * Neither delivery may lose the stored request: every failure is swallowed.
 */
export async function notifyOwnerOfLead(lead: LeadAlert, admin: AdminClient): Promise<void> {
  const copy = leadAlertCopy(lead);
  await Promise.all([
    sendOwnerEmail(lead, copy).catch(() => undefined),
    sendOwnerPush(copy, admin).catch(() => undefined),
  ]);
}
