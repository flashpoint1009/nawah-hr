import { describe, expect, it } from "vitest";
import { employeePreview } from "../employee-preview";

const employee = { roles: ["employee"], canApprove: false, screens: null };
const allowed = (model: ReturnType<typeof employeePreview>, key: string) => model.screens.find((s) => s.key === key)?.allowed;
describe("employee-view simulation respects live access boundaries", () => {
  it("employee sees punching and requests but not HR even if explicitly selected", () => {
    const model = employeePreview({ ...employee, screens: ["self:attendance", "self:requests", "/employees"] }, () => true);
    expect(allowed(model, "self:attendance")).toBe(true);
    expect(allowed(model, "self:requests")).toBe(true);
    expect(allowed(model, "/employees")).toBe(false);
    expect(model.isHr).toBe(false);
  });
  it("supervisor with direct reports sees approvals without full HR", () => {
    const model = employeePreview({ roles: ["manager"], canApprove: true, screens: null }, () => true);
    expect(allowed(model, "self:team")).toBe(true);
    expect(allowed(model, "/inbox")).toBe(true);
    expect(allowed(model, "/payroll")).toBe(false);
  });
  it("hiding the inbox also removes team approval capability like useMe", () => {
    const model = employeePreview({ roles: ["manager"], canApprove: true, screens: ["self:team"] }, () => true);
    expect(allowed(model, "self:team")).toBe(false);
  });
  it("selected salary screens never override company entitlements", () => {
    const model = employeePreview(employee, (f) => f !== "payroll");
    expect(model.screens.find((s) => s.key === "self:pay")?.reason).toBe("plan");
  });
  it("report preview requires its parent center", () => {
    const model = employeePreview({ roles: ["hr_manager"], canApprove: false, screens: ["report:payroll"] }, () => true);
    expect(model.screens.find((s) => s.key === "report:payroll")?.reason).toBe("parent");
  });
  it("draft choices do not mutate saved choices", () => {
    const saved = ["self:attendance", "self:requests"];
    employeePreview({ ...employee, screens: saved }, () => true);
    expect(saved).toEqual(["self:attendance", "self:requests"]);
    expect(employeePreview({ ...employee, screens: [] }, () => true).screens.some((s) => s.allowed)).toBe(false);
  });
});