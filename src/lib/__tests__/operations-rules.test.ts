import { describe, expect, it } from "vitest";
import { canAssignTask, taskLimitsSchema, salesTotal, validCollection, canDecideRequest, formSchema } from "../operations-rules";
import { routeFeature, ALL_MODULES } from "../subscription-rules";
import { screenAllowed } from "../screen-access";
describe("operating modules", () => {
  it("a configured daily cap cannot be exceeded", () => { expect(canAssignTask(3, 2)).toBe(true); expect(canAssignTask(3, 3)).toBe(false); });
  it("zero daily cap means unlimited", () => expect(canAssignTask(0, 500)).toBe(true));
  it("target cannot exceed a nonzero cap", () => { expect(taskLimitsSchema.safeParse({ daily_min: 4, daily_max: 3 }).success).toBe(false); expect(taskLimitsSchema.safeParse({ daily_min: 4, daily_max: 0 }).success).toBe(true); });
  it("order totals derive from quantities and prices", () => expect(salesTotal([{ quantity: 3, unit_price: 10 }, { quantity: 2, unit_price: 12.5 }])).toBe(55));
  it("collection cannot exceed remaining balance", () => { expect(validCollection(100, 70, 30)).toBe(true); expect(validCollection(100, 70, 31)).toBe(false); expect(validCollection(100, 70, 0)).toBe(false); });
  it("only the current approver can decide", () => { expect(canDecideRequest("b", "owner", "pending", ["a", "b"], 1)).toBe(false); expect(canDecideRequest("b", "owner", "pending", ["a", "b"], 2)).toBe(true); });
  it("self approval and completed requests are forbidden", () => { expect(canDecideRequest("a", "a", "pending", ["a"], 1)).toBe(false); expect(canDecideRequest("a", "owner", "approved", ["a"], 1)).toBe(false); });
  it("form requires eligible sized nonduplicated chains", () => expect(formSchema.safeParse({ title: "اختبار", fields: [{ key: "name", label: "الاسم", type: "text", required: true }], approvers: [] }).success).toBe(false));
  it("modules map to guarded routes", () => { for (const module of ["tasks", "sales", "forms"] as const) { expect(ALL_MODULES).toContain(module); expect(routeFeature(`/${module}`)).toBe(module); expect(screenAllowed(`/${module}`, { roles: ["employee"], canApprove: false, blocked: [`/${module}`] }, null)).toBe(false); expect(screenAllowed(`/${module}`, { roles: ["employee"], canApprove: false }, null, () => false)).toBe(false); } });
});