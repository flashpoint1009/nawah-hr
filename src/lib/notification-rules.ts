/**
 * Per-company notification routing rules (pure logic, no React/DB).
 * The database trigger `hr_notify_event` applies the same rules: a rule row
 * can disable a notification kind entirely or add one extra recipient.
 */

export const NOTIFICATION_KINDS = [
  "attendance_late",
  "attendance_early",
  "request_new",
  "request_decided",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_KIND_LABELS: Record<NotificationKind, string> = {
  attendance_late: "تأخير موظف عن موعد الحضور",
  attendance_early: "انصراف موظف قبل الموعد",
  request_new: "طلب جديد (إجازة / سلفة / أخرى)",
  request_decided: "قرار على طلب (موافقة أو رفض)",
};

export const NOTIFICATION_KIND_DEFAULT_TARGETS: Record<NotificationKind, string> = {
  attendance_late: "المدير المباشر، أو الموارد البشرية لو مفيش مدير",
  attendance_early: "المدير المباشر، أو الموارد البشرية لو مفيش مدير",
  request_new: "الموارد البشرية + المدير المباشر",
  request_decided: "صاحب الطلب نفسه",
};

export type NotificationRule = {
  kind: NotificationKind;
  enabled: boolean;
  extraRecipientId: string | null;
};

/** Default rule when the company never saved one: on, no extra recipient. */
export function defaultNotificationRule(kind: NotificationKind): NotificationRule {
  return { kind, enabled: true, extraRecipientId: null };
}

/** Merges saved rows over defaults so every kind always has a rule to render. */
export function mergeNotificationRules(
  saved: ReadonlyArray<Pick<NotificationRule, "kind" | "enabled"> & { extra_recipient_id?: string | null }>,
): NotificationRule[] {
  const byKind = new Map(saved.map((r) => [r.kind, r]));
  return NOTIFICATION_KINDS.map((kind) => {
    const row = byKind.get(kind);
    if (!row) return defaultNotificationRule(kind);
    return { kind, enabled: row.enabled, extraRecipientId: row.extra_recipient_id ?? null };
  });
}

/**
 * Who receives a notification of this kind, given the rule and the default
 * audience. The extra recipient is appended only when different from every
 * default recipient, so nobody gets the same alert twice.
 */
export function notificationRecipients(
  rule: NotificationRule,
  defaultRecipients: ReadonlyArray<string | null>,
): Array<string | null> {
  if (!rule.enabled) return [];
  const out: Array<string | null> = [...defaultRecipients];
  if (rule.extraRecipientId && !out.includes(rule.extraRecipientId)) out.push(rule.extraRecipientId);
  return out;
}
