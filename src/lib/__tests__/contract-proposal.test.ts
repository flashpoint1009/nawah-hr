import { describe, it, expect } from "vitest";
import { computeContract, DEFAULT_CONTRACT_DISCOUNT } from "../contract-proposal";

describe("computeContract", () => {
  it("default discount is 20%", () => expect(DEFAULT_CONTRACT_DISCOUNT).toBe(20));
  it("applies 20% to a quarterly mixed contract", () => {
    // 10×30 + 20×50 + 5×150 = 2050 / month
    const r = computeContract({ attendance: 10, location: 20, field: 5, discountPct: 20, cycle: "quarterly", setupFee: 0 });
    expect(r.monthlyGross).toBe(2050);
    expect(r.monthlyNet).toBe(1640);
    expect(r.periodGross).toBe(6150);
    expect(r.periodDiscount).toBe(1230);
    expect(r.periodNet).toBe(4920);
  });
  it("adds setup fee to first payment only", () => {
    const r = computeContract({ attendance: 0, location: 10, field: 0, discountPct: 20, cycle: "yearly", setupFee: 3000 });
    expect(r.periodNet).toBe(4800);
    expect(r.firstPayment).toBe(7800);
  });
  it("clamps discount above 100", () => {
    expect(computeContract({ attendance: 1, location: 0, field: 0, discountPct: 150, cycle: "monthly", setupFee: 0 }).periodNet).toBe(0);
  });
});
