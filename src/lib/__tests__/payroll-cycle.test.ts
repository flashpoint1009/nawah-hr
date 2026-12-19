import { describe, expect, it } from "vitest";
import { attendancePaidDays, daysLeftInCycle, payrollCycle, payrollMonthOf, withoutHolidays } from "../payroll-cycle";
import { computePayrollEntry } from "../payroll-engine";

describe("payroll cycle 25 → 24", () => {
  it("October payroll runs from 25 September to 24 October", () => {
    expect(payrollCycle("2026-10", 25)).toEqual({ from: "2026-09-25", to: "2026-10-24" });
    expect(payrollCycle("2026-01", 25)).toEqual({ from: "2025-12-25", to: "2026-01-24" });
    expect(payrollCycle("2026-02", 1)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("a day on or after the 25th belongs to next month's payroll", () => {
    expect(payrollMonthOf("2026-10-24", 25)).toBe("2026-10");
    expect(payrollMonthOf("2026-10-25", 25)).toBe("2026-11");
    expect(payrollMonthOf("2026-12-28", 25)).toBe("2027-01");
  });
});

describe("attendance-based paid days", () => {
  const cycle = { from: "2026-10-01", to: "2026-10-07" }; // Thu..Wed, Fri = 10-02
  it("pays present, late, mission, paid leave, Friday and official holidays; unrecorded days are unpaid", () => {
    const r = attendancePaidDays({
      cycle, today: "2026-10-31", holidays: ["2026-10-06"],
      rows: [
        { date: "2026-10-01", status: "present" },
        { date: "2026-10-03", status: "late" },
        { date: "2026-10-04", status: "mission" },
        { date: "2026-10-07", status: "absent" },
      ],
      approvedLeave: [],
    });
    // 10-01 present, 10-02 Friday, 10-03 late, 10-04 mission, 10-05 nothing, 10-06 holiday, 10-07 absent
    expect(r).toMatchObject({ cycleDays: 7, paidDays: 5, workedDays: 3, unrecordedDays: 1, absentDays: 1 });
  });

  it("approved leave covers days without punches; days before hire and in the future are not unrecorded", () => {
    const r = attendancePaidDays({
      cycle, today: "2026-10-05", hireDate: "2026-10-03", holidays: [],
      rows: [], approvedLeave: [{ start: "2026-10-04", end: "2026-10-04" }],
    });
    // 10-01,10-02 before hire; 10-03 unrecorded; 10-04 leave; 10-05 unrecorded; 10-06,10-07 future
    expect(r).toMatchObject({ beforeHireDays: 2, unrecordedDays: 2, paidDays: 1, leaveDays: 1, pendingDays: 2 });
  });

  it("days before the company start date are neither absence nor an unpaid day", () => {
    const r = attendancePaidDays({
      cycle, today: "2026-10-31", startDate: "2026-10-05", holidays: [], rows: [], approvedLeave: [],
    });
    // 10-01..10-04 before the company start date; 10-05 unrecorded; 10-06,10-07 unrecorded
    expect(r).toMatchObject({ cycleDays: 7, beforeStartDays: 4, unrecordedDays: 3, absentDays: 0, paidDays: 0 });
  });

  it("a hire date after the company start date still wins for that employee", () => {
    const r = attendancePaidDays({
      cycle, today: "2026-10-31", startDate: "2026-10-01", hireDate: "2026-10-06", holidays: [], rows: [], approvedLeave: [],
    });
    expect(r).toMatchObject({ beforeHireDays: 5, unrecordedDays: 2, beforeStartDays: 0 });
  });

  it("each unpaid day deducts gross ÷ 30 with no penalty multiplier", () => {
    const e = computePayrollEntry({
      baseSalary: 6000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0,
      lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, unpaidDays: 3,
      plan: { absence_deduction_multiplier: 2, social_insurance_enabled: false, income_tax_enabled: false },
    });
    expect(e.absence_deductions).toBe(600); // 3 × 6000/30
  });

  it("monthly-paid (exempt) employees are not deducted for unrecorded days", () => {
    const e = computePayrollEntry({
      baseSalary: 6000, nonTaxableSalary: 0, insuranceWage: 0, absentDays: 0, unpaidLeaveDays: 0, penaltyDays: 0,
      lateMinutes: 0, overtimeMinutes: 0, advanceDue: 0, unpaidDays: 3, plan: { attendance_exempt: true },
    });
    expect(e.absence_deductions).toBe(0);
  });
});

describe("approved official holidays are never deducted", () => {
  const cycle = { from: "2026-10-05", to: "2026-10-08" }; // Mon..Thu, no Friday
  it("a holiday marked absent or not recorded is a paid day, not absence or unpaid", () => {
    const r = attendancePaidDays({
      cycle, today: "2026-10-31", holidays: ["2026-10-06", "2026-10-08"],
      rows: [{ date: "2026-10-05", status: "present" }, { date: "2026-10-06", status: "absent" }, { date: "2026-10-07", status: "present" }],
      approvedLeave: [],
    });
    expect(r).toMatchObject({ paidDays: 4, holidayDays: 2, absentDays: 0, unrecordedDays: 0 });
  });
  it("working on a holiday still counts as a worked day", () => {
    const r = attendancePaidDays({ cycle, today: "2026-10-31", holidays: ["2026-10-06"], rows: [{ date: "2026-10-06", status: "late" }], approvedLeave: [] });
    expect(r.workedDays).toBe(1);
    expect(r.holidayDays).toBe(0);
  });
  it("lateness and forgotten punches on a holiday are dropped before charging", () => {
    const rows = [{ date: "2026-10-06", late_minutes: 30 }, { date: "2026-10-07", late_minutes: 10 }];
    expect(withoutHolidays(rows, ["2026-10-06"])).toEqual([{ date: "2026-10-07", late_minutes: 10 }]);
  });
  it("unapproved holidays are not paid: the day stays unrecorded", () => {
    const r = attendancePaidDays({ cycle: { from: "2026-10-06", to: "2026-10-06" }, today: "2026-10-31", holidays: [], rows: [], approvedLeave: [] });
    expect(r.unrecordedDays).toBe(1);
  });
});

describe("rest days follow the employee's pay plan", () => {
  const cycle = { from: "2026-10-17", to: "2026-10-24" }; // Sat 17 … Sat 24
  const rows = ["2026-10-18", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"].filter((d) => d !== "2026-10-23").map((date) => ({ date, status: "present" }));
  it("sales plan (Friday only): an unrecorded Saturday is one unpaid day", () => {
    const r = attendancePaidDays({ cycle, today: "2026-10-31", rows, approvedLeave: [], holidays: [], weekendDays: [5] });
    expect(r.unrecordedDays).toBe(2); // Sat 17 + Sat 24
  });
  it("administration plan (Friday + Saturday): Saturdays are paid rest", () => {
    const r = attendancePaidDays({ cycle, today: "2026-10-31", rows, approvedLeave: [], holidays: [], weekendDays: [5, 6] });
    expect(r.unrecordedDays).toBe(0);
  });
  it("a sheet made on 23 Oct cannot judge 24 Oct yet", () => {
    const r = attendancePaidDays({ cycle, today: "2026-10-23", rows, approvedLeave: [], holidays: [], weekendDays: [5] });
    expect(r.pendingDays).toBe(1);
    expect(r.unrecordedDays).toBe(1);
    expect(daysLeftInCycle({ from: "2026-09-25", to: "2026-10-24" }, "2026-10-23")).toBe(1);
    expect(daysLeftInCycle({ from: "2026-09-25", to: "2026-10-24" }, "2026-10-24")).toBe(0);
  });
});
