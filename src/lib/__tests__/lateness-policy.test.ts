import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, validatePolicy, validateTiers, type CompanyPolicy } from "../company-policy";
import { chargeableLateness, dayLateness, tierDaysFor } from "../lateness-policy";
import { computePayrollEntry } from "../payroll-engine";
import { validateAnnualRequest } from "../leave-rules";

const shift = { start_time: "09:00", end_time: "17:00", grace_minutes: 15 };
const p = (over: Partial<CompanyPolicy>): CompanyPolicy => ({ ...DEFAULT_POLICY, ...over });
const days = (mins: number[]) => mins.map((m, i) => ({ date: `2026-10-${String(i + 1).padStart(2, "0")}`, late_minutes: m }));

describe("company lateness policy", () => {
  it("«من أول دقيقة»: 3 minutes late counts 3 and is deducted", () => {
    expect(dayLateness("09:03", null, shift, "none").late).toBe(3);
    expect(chargeableLateness(days([3]), p({ late_grace_mode: "none" })).minutes).toBe(3);
  });

  it("daily grace: within the shift grace is 0, beyond it lateness counts from 09:15", () => {
    expect(dayLateness("09:15", null, shift, "daily").late).toBe(0);
    expect(dayLateness("09:17", null, shift, "daily").late).toBe(2);
    expect(dayLateness("10:05", null, shift, "daily_monthly").late).toBe(50);
  });

  it("monthly pool 120: nothing deducted up to 120, then every minute (even one)", () => {
    const policy = p({ late_grace_mode: "monthly", late_monthly_grace_minutes: 120 });
    expect(dayLateness("09:05", null, shift, "monthly").late).toBe(5);
    expect(chargeableLateness(days([60, 60]), policy).minutes).toBe(0);
    expect(chargeableLateness(days([60, 60, 1]), policy).minutes).toBe(1);
    expect(chargeableLateness(days([100, 50]), policy).minutes).toBe(30);
  });

  it("early leave: with lateness, separate from the first minute, or ignored", () => {
    const d = [{ date: "2026-10-01", late_minutes: 50, early_leave_minutes: 30 }];
    const base = { late_grace_mode: "monthly" as const, late_monthly_grace_minutes: 60 };
    expect(chargeableLateness(d, p({ ...base, early_leave_mode: "with_late" })).minutes).toBe(20);
    expect(chargeableLateness(d, p({ ...base, early_leave_mode: "separate" })).minutes).toBe(30);
    expect(chargeableLateness(d, p({ ...base, early_leave_mode: "ignore" })).minutes).toBe(0);
    expect(dayLateness("09:00", "16:30", shift, "none").early).toBe(30);
  });

  it("tiers: up to 30 = quarter day, up to 60 = half day, more = full day", () => {
    const t = DEFAULT_POLICY.late_tiers;
    expect([tierDaysFor(10, t), tierDaysFor(30, t), tierDaysFor(45, t), tierDaysFor(61, t)]).toEqual([0.25, 0.25, 0.5, 1]);
    expect(chargeableLateness(days([10, 45, 90]), p({ late_grace_mode: "none", late_deduction_method: "tiers" })).tierDays).toBe(1.75);
    expect(validateTiers([{ up_to: null, days: 1 }, { up_to: 30, days: 0.25 }]).length).toBeGreaterThan(0);
  });

  it("payroll uses the company charge: 30 min on 6000/30/8 = 12.5 at × 1", () => {
    const e = computePayrollEntry({ baseSalary: 6000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 999, overtimeMinutes: 0, advanceDue: 0, lateCharge: { minutes: 30, tierDays: 0 }, plan: { income_tax_enabled: false } });
    expect(e.late_deductions).toBe(12.5);
    const tier = computePayrollEntry({ baseSalary: 6000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, lateCharge: { minutes: 0, tierDays: 0.5 }, plan: { income_tax_enabled: false } });
    expect(tier.late_deductions).toBe(100);
  });
});

describe("annual leave request rules", () => {
  const rules = { annual_min_days_per_request: 1, annual_max_days_per_request: 1, annual_notice_days: 0 };
  it("a company that gives one day only rejects 2 days", () => {
    expect(validateAnnualRequest(1, "2026-10-25", "2026-10-23", rules)).toBeNull();
    expect(validateAnnualRequest(2, "2026-10-25", "2026-10-23", rules)).not.toBeNull();
  });
  it("0 = no limit per request", () => {
    expect(validateAnnualRequest(10, "2026-11-01", "2026-10-23", { ...rules, annual_max_days_per_request: 0 })).toBeNull();
  });
  it("notice of 3 days: 3 days ahead is fine, 2 days ahead is rejected", () => {
    const r = { ...rules, annual_max_days_per_request: 0, annual_notice_days: 3 };
    expect(validateAnnualRequest(1, "2026-10-26", "2026-10-23", r)).toBeNull();
    expect(validateAnnualRequest(1, "2026-10-25", "2026-10-23", r)).not.toBeNull();
  });
  it("max below min cannot be saved", () => {
    expect(validatePolicy({ ...DEFAULT_POLICY, annual_min_days_per_request: 3, annual_max_days_per_request: 2 }).length).toBeGreaterThan(0);
  });
});
