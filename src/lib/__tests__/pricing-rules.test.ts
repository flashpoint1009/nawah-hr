import { describe, expect, it } from "vitest";
import { estimateCost } from "../pricing-rules";

describe("estimateCost", () => {
  it("charges 1 EGP per employee per day = 30/month", () => {
    expect(estimateCost(50)).toEqual({ employees: 50, daily: 50, monthly: 1500, yearly: 18000 });
  });
  it("ignores negative and fractional input", () => {
    expect(estimateCost(-3).monthly).toBe(0);
    expect(estimateCost(10.7).monthly).toBe(300);
  });
});
