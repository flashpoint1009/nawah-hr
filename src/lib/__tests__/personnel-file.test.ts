import { describe, expect, it } from "vitest";
import { contractAlerts, defaultProbationEnd, docsCompleteness, openCustody } from "../personnel-file";
import { computePayrollEntry, restDayOvertimeMinutes } from "../payroll-engine";

describe("personnel file", () => {
  it("probation defaults to 3 months from hire, clamped to month end", () => {
    expect(defaultProbationEnd("2026-01-10")).toBe("2026-04-10");
    expect(defaultProbationEnd("2025-11-30")).toBe("2026-02-28");
  });
  it("counts hiring documents", () => {
    const c = docsCompleteness(["work_record", "form_111"]);
    expect(c.done).toBe(2);
    expect(c.total).toBe(10);
    expect(c.percent).toBe(20);
  });
  it("warns 15 days before probation end and 30 days before a fixed contract ends", () => {
    expect(contractAlerts({ probation_end: "2026-11-15" }, "2026-11-01")[0]?.level).toBe("soon");
    expect(contractAlerts({ probation_end: "2026-11-20" }, "2026-11-01")).toHaveLength(0);
    expect(contractAlerts({ contract_type: "fixed", contract_end: "2026-10-30" }, "2026-11-01")[0]?.level).toBe("overdue");
    expect(contractAlerts({ contract_type: "open", contract_end: "2026-11-05" }, "2026-11-01")).toHaveLength(0);
  });
  it("sums only unreturned custody", () => {
    expect(openCustody([{ value: 5000, returned_at: null }, { value: 300, returned_at: "2026-01-01" }])).toEqual({ count: 1, value: 5000 });
  });
});

describe("overtime by company rules", () => {
  const base = { baseSalary: 7200, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0, lateMinutes: 0, advanceDue: 0, plan: { income_tax_enabled: false, social_insurance_enabled: false } };
  // day = 240, hour = 30
  it("pays normal overtime at 1.35 and rest-day overtime at 2 by default", () => {
    expect(computePayrollEntry({ ...base, overtimeMinutes: 60 }).overtime_earnings).toBe(40.5);
    expect(computePayrollEntry({ ...base, overtimeMinutes: 120, overtimeRestMinutes: 60 }).overtime_earnings).toBe(100.5);
  });
  it("uses the company's own rates when edited", () => {
    expect(computePayrollEntry({ ...base, overtimeMinutes: 60, overtimeRestMinutes: 60, plan: { ...base.plan, overtime_rest_rate: 1.5 } }).overtime_earnings).toBe(45);
  });
  it("finds rest-day minutes on Friday and approved holidays", () => {
    const rows = [{ date: "2026-11-06", overtime_minutes: 30 }, { date: "2026-11-02", overtime_minutes: 20 }, { date: "2026-11-03", overtime_minutes: 10 }];
    expect(restDayOvertimeMinutes(rows, ["2026-11-03"], [5])).toBe(40);
  });
});
