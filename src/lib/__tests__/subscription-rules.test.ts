import { expect, it } from "vitest";
import { featuresForLimit, requestFeature, routeFeature, canReceivePlanNotification, ALL_FEATURES } from "../subscription-rules";
it("25 employees includes attendance, missions and permissions without payroll", () => {
  expect(featuresForLimit(25)).toEqual(["attendance", "missions", "permissions", "notifications"]);
  expect(featuresForLimit(25)).not.toContain("payroll");
});
it("100 employees includes payroll and requests but not premium features", () => {
  expect(featuresForLimit(100)).toContain("payroll");
  expect(featuresForLimit(100)).toContain("leaves");
  for (const feature of ["advances", "pay_plans", "advanced_reports"]) expect(featuresForLimit(100)).not.toContain(feature);
});
it("250 employees includes all features", () => { expect(featuresForLimit(250)).toEqual(ALL_FEATURES); });
it("25 employee notifications reach company administrators only", () => {
  expect(canReceivePlanNotification(25, ["company_admin"])).toBe(true);
  for (const role of ["admin", "hr_manager", "manager", "employee"]) expect(canReceivePlanNotification(25, [role])).toBe(false);
});
it("missing subscription does not unlock features or notifications", () => {
  expect(featuresForLimit(0)).toEqual([]);
  expect(canReceivePlanNotification(null, ["company_admin"])).toBe(false);
});
it("requests and direct page URLs map to the same entitlements", () => {
  expect(requestFeature("mission")).toBe("missions");
  expect(requestFeature("advance")).toBe("advances");
  expect(routeFeature("/payslip/123")).toBe("payroll");
  expect(routeFeature("/attendance-report")).toBe("advanced_reports");
});it("delivery module is an add-on, never part of a package", () => {
  for (const limit of [25, 100, 250]) expect(featuresForLimit(limit)).not.toContain("courier");
  expect(routeFeature("/delivery")).toBe("courier");
  expect(routeFeature("/courier")).toBe("courier");
});
