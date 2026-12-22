import { describe, expect, it } from "vitest";
import { canManageScreens, screenAllowed, screenForPath, SCREEN_CHOICES } from "../screen-access";
const employee = { roles: ["employee"], canApprove: false };
const hr = { roles: ["hr_clerk"], canApprove: true };
describe("employee screen choices stay inside role boundaries", () => {
  it("only verified master manages screen choices", () => {
    expect(canManageScreens(["admin"], true)).toBe(true);
    for (const role of ["admin", "company_admin", "hr_manager", "hr_clerk", "manager", "employee", "courier"]) expect(canManageScreens([role])).toBe(false);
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
  it("the company owner is never locked out by a per-user screen list, but staff still are", () => {
    const owner = { roles: ["company_admin"], canApprove: true };
    expect(screenAllowed("/payroll", owner, ["/dashboard", "/employees"])).toBe(true);
    expect(screenAllowed("/payroll", owner, [])).toBe(true);
    expect(screenAllowed("/payroll", hr, [])).toBe(false);
    // The company ceiling and the role boundary still apply to the owner.
    expect(screenAllowed("/payroll", { ...owner, blocked: ["/payroll"] }, null)).toBe(false);
    expect(screenAllowed("/companies", owner, null)).toBe(false);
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
import { canDistributeScreens, SCREEN_TEMPLATES, SCREEN_CHOICES as ALL, screenAllowed as allowed } from "../screen-access";
describe("company screen ceiling and templates", () => {
  it("HR manager distributes screens, plain employee cannot", () => {
    expect(canDistributeScreens(["hr_manager"])).toBe(true);
    expect(canDistributeScreens(["employee"])).toBe(false);
  });
  it("blocked company screen is hidden for non-master", () => {
    expect(allowed("/payroll", { roles: ["hr_manager"], canApprove: true, blocked: ["/payroll"] }, null)).toBe(false);
    expect(allowed("/payroll", { roles: ["admin"], canApprove: true, isMaster: true, blocked: ["/payroll"] }, null)).toBe(true);
  });
  it("employee template is punch and requests only", () => {
    const t = SCREEN_TEMPLATES.find((x) => x.id === "employee")!;
    expect(ALL.filter(t.pick).map((c) => c.key)).toEqual(["self:attendance", "self:report", "self:requests", "self:pay"]);
  });
});
