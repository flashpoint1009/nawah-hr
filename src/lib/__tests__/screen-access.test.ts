import { describe, expect, it } from "vitest";
import { canManageScreens, screenAllowed, screenForPath, SCREEN_CHOICES } from "../screen-access";
const employee = { roles: ["employee"], canApprove: false };
const hr = { roles: ["hr_clerk"], canApprove: true };
describe("employee screen choices stay inside role boundaries", () => {
  it("only company and HR managers or system admins manage screen choices", () => {
    for (const role of ["company_admin", "hr_manager", "admin"]) expect(canManageScreens([role])).toBe(true);
    for (const role of ["hr_clerk", "manager", "employee", "courier"]) expect(canManageScreens([role])).toBe(false);
  });
  it("an employee can be limited to punching and requests without HR or pay screens", () => {
    const choices = ["self:attendance", "self:requests", "/employees"];
    expect(screenAllowed("self:attendance", employee, choices)).toBe(true);
    expect(screenAllowed("self:requests", employee, choices)).toBe(true);
    expect(screenAllowed("self:pay", employee, choices)).toBe(false);
    expect(screenAllowed("/employees", employee, choices)).toBe(false);
  });
  it("a supervisor sees approvals but no HR reports even if selected", () => {
    const ctx = { roles: ["manager"], canApprove: true };
    expect(screenAllowed("/inbox", ctx, ["/inbox"])).toBe(true);
    expect(screenAllowed("/reports", ctx, ["/reports"])).toBe(false);
  });
  it("couriers cannot open the dispatcher screen", () => {
    const ctx = { roles: ["courier"], canApprove: false };
    expect(screenAllowed("/courier", ctx, null)).toBe(true);
    expect(screenAllowed("/delivery", ctx, null)).toBe(false);
  });
  it("report choices require both their own key and the report center", () => {
    expect(screenAllowed("report:payroll", hr, ["/reports", "report:payroll"])).toBe(true);
    expect(screenAllowed("report:payroll", hr, ["/reports"])).toBe(false);
    expect(screenAllowed("report:payroll", hr, ["report:payroll"])).toBe(false);
  });
  it("choices never bypass the subscription", () => {
    expect(screenAllowed("self:pay", employee, null, () => false)).toBe(false);
    expect(screenAllowed("/courier", { roles: ["courier"], canApprove: false }, ["/courier"], () => false)).toBe(false);
  });
  it("null inherits role defaults while an empty custom selection denies everything", () => {
    expect(screenAllowed("/employees", hr, null)).toBe(true);
    expect(screenAllowed("/employees", hr, [])).toBe(false);
  });
  it("direct detail links share their parent screen restriction", () => {
    expect(screenForPath("/employees/123")).toBe("/employees");
    expect(screenForPath("/payslip/123")).toBe("self:pay");
  });
  it("all six reports and company settings remain in the catalogue", () => {
    expect(SCREEN_CHOICES.filter((c) => c.key.startsWith("report:")).map((c) => c.key)).toEqual(["report:employees", "report:attendance", "report:payroll", "report:leaves", "report:advances", "report:requests"]);
    expect(SCREEN_CHOICES.some((c) => c.key === "settings:access")).toBe(true);
  });
});