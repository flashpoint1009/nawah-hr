import { describe, expect, it } from "vitest";
import {
  NOTIFICATION_KINDS,
  defaultNotificationRule,
  mergeNotificationRules,
  notificationRecipients,
} from "../notification-rules";

describe("notification routing rules", () => {
  it("covers the four kinds the database trigger emits", () => {
    expect([...NOTIFICATION_KINDS].sort()).toEqual(
      ["attendance_early", "attendance_late", "request_decided", "request_new"].sort(),
    );
  });

  it("defaults every kind to enabled with no extra recipient", () => {
    const merged = mergeNotificationRules([]);
    expect(merged).toHaveLength(4);
    for (const rule of merged) {
      expect(rule.enabled).toBe(true);
      expect(rule.extraRecipientId).toBeNull();
    }
  });

  it("saved rows override defaults per kind only", () => {
    const merged = mergeNotificationRules([
      { kind: "request_new", enabled: false, extra_recipient_id: "u-1" },
    ]);
    const byKind = new Map(merged.map((r) => [r.kind, r]));
    expect(byKind.get("request_new")?.enabled).toBe(false);
    expect(byKind.get("request_new")?.extraRecipientId).toBe("u-1");
    expect(byKind.get("attendance_late")?.enabled).toBe(true);
  });

  it("a disabled kind notifies nobody", () => {
    const rule = { ...defaultNotificationRule("attendance_late"), enabled: false };
    expect(notificationRecipients(rule, ["mgr-1"])).toEqual([]);
  });

  it("appends the extra recipient to the default audience", () => {
    const rule = { ...defaultNotificationRule("request_new"), extraRecipientId: "u-9" };
    expect(notificationRecipients(rule, [null, "mgr-1"])).toEqual([null, "mgr-1", "u-9"]);
  });

  it("never duplicates a recipient already in the default audience", () => {
    const rule = { ...defaultNotificationRule("request_decided"), extraRecipientId: "mgr-1" };
    expect(notificationRecipients(rule, ["mgr-1"])).toEqual(["mgr-1"]);
  });
});
