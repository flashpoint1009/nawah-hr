import { describe, expect, it } from "vitest";
import { canAccessApprovals, canDecideClearance, canManageRole, canRevokeSelf, nextRoles, HR_ACCESS_ROLES } from "../role-rules";

describe("role-rules", () => {
  it("supervisors with direct reports can access approvals without HR access", () => {
    expect(canAccessApprovals(["manager"], true)).toBe(true);
    expect(canAccessApprovals(["employee"], false)).toBe(false);
    expect(canAccessApprovals(["manager"], false)).toBe(false);
    expect(canAccessApprovals(["hr_manager"], false)).toBe(true);
  });
  it("supervisors can decide only their direct report's manager clearance step", () => {
    expect(canDecideClearance(false, true, false, "manager")).toBe(true);
    expect(canDecideClearance(false, true, false, "hr")).toBe(false);
    expect(canDecideClearance(false, false, false, "manager")).toBe(false);
    expect(canDecideClearance(true, true, true, "manager")).toBe(false);
  });
  it("only admins can grant or revoke the admin role", () => {
    expect(canManageRole(["admin"], "admin")).toBe(true);
    expect(canManageRole(["hr_manager"], "admin")).toBe(false);
    expect(canManageRole(["hr_clerk"], "admin")).toBe(false);
    expect(canManageRole(["manager"], "admin")).toBe(false);
  });
  it("only system admins grant company administrator or HR manager", () => {
    for (const role of ["company_admin", "hr_manager"]) {
      expect(canManageRole(["admin"], role)).toBe(true);
      expect(canManageRole(["company_admin"], role)).toBe(false);
      expect(canManageRole(["hr_manager"], role)).toBe(false);
      expect(canManageRole(["hr_clerk"], role)).toBe(false);
    }
  });

  it("HR roles can manage non-admin roles", () => {
    for (const hr of HR_ACCESS_ROLES) {
      expect(canManageRole([hr], "hr_clerk")).toBe(true);
      expect(canManageRole([hr], "manager")).toBe(true);
      expect(canManageRole([hr], "employee")).toBe(true);
    }
  });

  it("plain managers and employees cannot manage any role", () => {
    expect(canManageRole(["manager"], "employee")).toBe(false);
    expect(canManageRole(["employee"], "manager")).toBe(false);
    expect(canManageRole([], "hr_clerk")).toBe(false);
  });

  it("unknown roles are never assignable", () => {
    expect(canManageRole(["admin"], "superuser")).toBe(false);
  });

  it("a user cannot revoke their own admin role", () => {
    expect(canRevokeSelf("u1", "u1", "admin")).toBe(false);
    expect(canRevokeSelf("u1", "u2", "admin")).toBe(true);
    expect(canRevokeSelf("u1", "u1", "manager")).toBe(true);
  });

  it("nextRoles grants and revokes without duplicates", () => {
    expect(nextRoles(["employee"], "manager", true).sort()).toEqual(["employee", "manager"]);
    expect(nextRoles(["employee", "manager"], "manager", true).sort()).toEqual(["employee", "manager"]);
    expect(nextRoles(["employee", "manager"], "manager", false)).toEqual(["employee"]);
  });
});

describe("delivery roles", () => {
  it("HR access can grant delivery manager and courier; plain staff cannot", () => {
    for (const role of ["delivery_manager", "courier"]) {
      expect(canManageRole(["company_admin"], role)).toBe(true);
      expect(canManageRole(["hr_clerk"], role)).toBe(true);
      expect(canManageRole(["delivery_manager"], role)).toBe(false);
      expect(canManageRole(["courier"], role)).toBe(false);
    }
  });
});
