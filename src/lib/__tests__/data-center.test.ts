import { describe, it, expect } from "vitest";
import { validReason, canEdit, findTable } from "../data-center";
describe("data center rules", () => {
  it("requires a reason of at least 10 characters", () => { expect(validReason("خطأ")).toBe(false); expect(validReason("تكرار سجل البصمة")).toBe(true); });
  it("only allowlisted fields are editable", () => { expect(canEdit("profiles", "full_name")).toBe(true); expect(canEdit("profiles", "base_salary")).toBe(false); expect(canEdit("user_roles", "role")).toBe(false); });
  it("unknown tables are rejected", () => { expect(findTable("user_roles")).toBeNull(); });
});
