import { describe, it, expect } from "vitest";
import { computeContract, DEFAULT_CONTRACT_DISCOUNT } from "../contract-proposal";

describe("computeContract", () => {
  it("default discount is 20%", () => expect(DEFAULT_CONTRACT_DISCOUNT).toBe(20));
  it("applies 20% to a quarterly full-plan contract with extra field reps", () => {
    // Full up to 50 = 1000 + (10 - 5) * 30 = 1150 / month
    const r = computeContract({ track: "full", tier: 50, fieldReps: 10, discountPct: 20, cycle: "quarterly", setupFee: 0 });
    expect(r.monthlyGross).toBe(1150);
    expect(r.monthlyNet).toBe(920);
    expect(r.periodGross).toBe(3450);
    expect(r.periodDiscount).toBe(690);
    expect(r.periodNet).toBe(2760);
  });
  it("charges 10 months for yearly contracts and adds setup fee to first payment only", () => {
    // Full up to 20 = 500/mo, 10 months = 5000 gross, 20% discount = 4000 net + 3000 setup = 7000
    const r = computeContract({ track: "full", tier: 20, fieldReps: 5, discountPct: 20, cycle: "yearly", setupFee: 3000 });
    expect(r.months).toBe(10);
    expect(r.periodGross).toBe(5000);
    expect(r.periodNet).toBe(4000);
    expect(r.firstPayment).toBe(7000);
  });
  it("clamps discount above 100", () => {
    expect(computeContract({ track: "attendance", tier: 20, fieldReps: 0, discountPct: 150, cycle: "monthly", setupFee: 0 }).periodNet).toBe(0);
  });
});
