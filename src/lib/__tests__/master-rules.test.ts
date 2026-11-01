import { describe, expect, it } from "vitest";
import { canGovern, loginAddress } from "../master-rules";
describe("exclusive master governance", () => {
  it("only verified master with admin can govern", () => {
    expect(canGovern(["admin"], true)).toBe(true);
    expect(canGovern(["admin"], false)).toBe(false);
    expect(canGovern(["hr_manager"], false)).toBe(false);
    expect(canGovern(["company_admin"], false)).toBe(false);
    expect(canGovern(["employee"], true)).toBe(false);
  });
  it("accepts master as login while preserving employee emails", () => {
    expect(loginAddress("master")).toBe("master@nawah.com");
    expect(loginAddress(" MASTER ")).toBe("master@nawah.com");
    expect(loginAddress("master@nawah.com")).toBe("master@nawah.com");
    expect(loginAddress("employee@nilco.com")).toBe("employee@nilco.com");
  });
});