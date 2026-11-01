import { describe, expect, it } from "vitest";
import { toggleCeiling } from "../company-screens";

describe("company screen matrix", () => {
  it("closing payroll also closes its reports", () => {
    const b = toggleCeiling([], "/payroll", false);
    expect(b).toContain("/payroll");
    expect(b).toContain("payroll:insurance");
  });
  it("opening a screen removes only it", () => {
    expect(toggleCeiling(["/payroll", "/advances"], "/advances", true)).toEqual(["/payroll"]);
  });
});
