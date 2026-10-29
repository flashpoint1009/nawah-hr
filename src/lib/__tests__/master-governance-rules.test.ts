import { describe, expect, it } from "vitest";
import { activeEmergency, canReopenPayroll, deviceAllowsPunch, governanceActionSchema } from "../master-governance-rules";
describe("master governance", () => {
  it("expires daily exceptions after the Cairo day", () => { expect(activeEmergency({ day: "2026-10-29", revoked_at: null }, "2026-10-30")).toBe(false); expect(activeEmergency({ day: "2026-10-29", revoked_at: null }, "2026-10-29")).toBe(true); });
  it("revoked exceptions do not apply", () => { expect(activeEmergency({ day: "2026-10-29", revoked_at: "2026-10-29T12:00:00Z" }, "2026-10-29")).toBe(false); });
  it("keeps paid payroll closed", () => { expect(canReopenPayroll("paid")).toBe(false); expect(canReopenPayroll("finalized")).toBe(true); expect(canReopenPayroll("draft")).toBe(false); });
  it("requires an approved device when enforced", () => { expect(deviceAllowsPunch(true, "pending")).toBe(false); expect(deviceAllowsPunch(true, "rejected")).toBe(false); expect(deviceAllowsPunch(true, "approved")).toBe(true); });
  it("does not silently enforce phones before company enables it", () => { expect(deviceAllowsPunch(false, null)).toBe(true); });
  it("requires an auditable reason and target", () => { expect(governanceActionSchema.safeParse({ action: "reopen", reason: "" }).success).toBe(false); expect(governanceActionSchema.safeParse({ action: "emergency", reason: "ظرف طارئ" }).success).toBe(false); });
});