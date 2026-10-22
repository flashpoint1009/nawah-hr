import { expect, it } from "vitest";
import { canProvisionCompany, validCallback, sameCompany, companyAccountSchema } from "../saas-rules";
it("only system admin creates companies and company administrators", () => {
  expect(canProvisionCompany(["admin"])).toBe(true);
  for (const role of ["company_admin", "hr_manager", "hr_clerk", "employee"]) expect(canProvisionCompany([role])).toBe(false);
});
it("callback must be within the next 24 hours", () => {
  const now = Date.parse("2026-10-22T07:20:00Z");
  expect(validCallback("2026-10-23T07:20:00Z", now)).toBe(true);
  expect(validCallback("2026-10-23T07:21:00Z", now)).toBe(false);
  expect(validCallback("2026-10-22T07:19:00Z", now)).toBe(false);
});
it("staff mutations cannot cross company boundaries", () => {
  expect(sameCompany("a", "a")).toBe(true);
  expect(sameCompany("a", "b")).toBe(false);
});
it("provisioning cannot assign system admin to a company account", () => {
  expect(companyAccountSchema.shape.role.safeParse("admin").success).toBe(false);
  expect(companyAccountSchema.shape.role.safeParse("company_admin").success).toBe(true);
  expect(companyAccountSchema.shape.role.safeParse("hr_manager").success).toBe(true);
});