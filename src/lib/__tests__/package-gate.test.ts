import { describe, expect, it } from "vitest";
import { screenGateReason } from "../screen-access";
import { packageGateMessage, type Entitlement } from "../subscription-rules";

// Starter-style company: the package carries attendance but not payroll.
const starter = (feature: Entitlement) => feature !== "payroll";
const hrAdmin = { roles: ["company_admin"], canApprove: true };

describe("a package gap is not reported as a permission gap", () => {
  it("an HR admin whose package lacks payroll is blocked by the plan, with the feature named", () => {
    expect(screenGateReason("/payroll", hrAdmin, null, starter)).toEqual({ allowed: false, reason: "plan", feature: "payroll" });
  });
  it("the same screen stays a role problem for an employee", () => {
    expect(screenGateReason("/payroll", { roles: ["employee"], canApprove: false }, null, starter).reason).toBe("role");
  });
  it("the plan reason wins over a screen that was never granted to this user", () => {
    expect(screenGateReason("/payroll", { roles: ["hr_manager"], canApprove: true }, [], starter).reason).toBe("plan");
  });
  it("with the feature in the package, a missing grant is a selection problem again", () => {
    expect(screenGateReason("/payroll", { roles: ["hr_manager"], canApprove: true }, [], () => true).reason).toBe("selection");
  });
  it("an included feature with a normal grant allows the route", () => {
    expect(screenGateReason("/payroll", hrAdmin, null, () => true)).toEqual({ allowed: true, reason: "allowed" });
  });
  it("a company ceiling block stays a role answer even when the package also lacks the feature", () => {
    expect(screenGateReason("/payroll", { ...hrAdmin, blocked: ["/payroll"] }, null, starter).reason).toBe("role");
  });
  it("a report screen blocked by the package names its own entitlement", () => {
    expect(screenGateReason("report:payroll", hrAdmin, ["/reports", "report:payroll"], starter)).toEqual({ allowed: false, reason: "plan", feature: "payroll" });
  });
  it("a report screen blocked by its parent center stays a parent answer", () => {
    expect(screenGateReason("report:payroll", hrAdmin, ["report:payroll"], () => true).reason).toBe("parent");
  });
});

describe("the package message names the package and the upgrade path", () => {
  it("names the package the company is on and the missing feature", () => {
    const message = packageGateMessage("payroll", "ستارتر — حتى 25 موظفًا");
    expect(message.title).toContain("ستارتر — حتى 25 موظفًا");
    expect(message.title).toContain("مسير الرواتب وقسائم الموظفين");
    expect(message.body).toContain("ترقية");
  });
  it("still reads correctly when the company has no active package", () => {
    const message = packageGateMessage("payroll", null);
    expect(message.title).toContain("باقتك");
    expect(message.body).toContain("باقة");
  });
});
