import { describe, expect, it } from "vitest";
import { advanceSummary, annualPayroll, fileCompletion, HR_PILLARS, requestCounts } from "../hr-workspace";
import { MENU_ITEMS, defaultMenu, resolveMenu, visibleMenu } from "../menu-layout";
import { screenAllowed } from "../screen-access";

describe("HR workspace organization", () => {
  it("assigns every available menu key once and preserves all five pillars", () => {
    const sections = defaultMenu();
    expect(HR_PILLARS.map(p => p.id)).toEqual(["people", "time", "requests", "payroll", "reports"]);
    for (const p of HR_PILLARS) expect(sections.find(s => s.id === p.id)?.items).toEqual(p.items);
    expect(sections.flatMap(s => s.items).sort()).toEqual(MENU_ITEMS.map(i => i.key).sort());
  });
  it("never replaces a saved custom company menu", () => {
    const custom = [{ id: "old", title: "تشغيل", items: ["/inbox", "/employees"] }];
    expect(resolveMenu(null, custom)).toBe(custom);
  });
  it("keeps employees out of all HR pillars while preserving own attendance", () => {
    const ctx = { roles: ["employee"], canApprove: false };
    const visible = visibleMenu(defaultMenu(), key => key === "/m" || screenAllowed(key, ctx, null));
    expect(visible.flatMap(s => s.items)).toContain("self:attendance");
    expect(visible.some(s => HR_PILLARS.some(p => p.id === s.id))).toBe(false);
  });
  it("does not expose payroll when the plan denies it", () => {
    const visible = visibleMenu(defaultMenu(), key => screenAllowed(key, { roles: ["hr_manager"], canApprove: true }, null, feature => feature !== "payroll"));
    expect(visible.flatMap(s => s.items)).not.toContain("/payroll");
  });
  it("counts pending categories without approved or rejected requests", () => {
    expect(requestCounts([{ category: "permission", status: "pending" }, { category: "permission", status: "approved" }, { category: "leave", status: "pending" }, { category: "advance", status: "rejected" }])).toEqual({ leave: 1, mission: 0, permission: 1, overtime: 0, advance: 0 });
  });
  it("tracks completion without considering salary or inventing documents", () => {
    expect(fileCompletion({ full_name: "موظف", phone: "   ", national_id: "123", hire_date: "2026-01-01", job_title: "مندوب" })).toEqual({ completed: 4, total: 8, percent: 50 });
  });
  it("creates exactly twelve months and honors Nilco 25 to 24 across years", () => {
    const calendar = annualPayroll(2026, 25, [{ id: "jan", period_start: "2025-12-25", period_end: "2026-01-24", status: "paid" }]);
    expect(calendar).toHaveLength(12);
    expect(calendar[0]?.cycle).toEqual({ from: "2025-12-25", to: "2026-01-24" });
    expect(calendar[0]?.run?.status).toBe("paid");
    expect(calendar[11]?.month).toBe("2026-12");
  });
  it("never labels a partial run as the full month's payroll", () => {
    const calendar = annualPayroll(2026, 1, [{ id: "partial", period_start: "2026-02-01", period_end: "2026-02-15", status: "finalized" }]);
    expect(calendar[1]?.cycle).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(calendar[1]?.run).toBeNull();
  });
  it("separates deducted, pending and waived installments and scopes to selected advances", () => {
    const result = advanceSummary([{ id: "a", status: "disbursed", total_amount: 900 }, { id: "pending", status: "pending", total_amount: 200 }], [
      { advance_id: "a", status: "deducted", amount: 300, due_month: "2026-09-01" },
      { advance_id: "a", status: "pending", amount: 300, due_month: "2026-10-01" },
      { advance_id: "a", status: "waived", amount: 300, due_month: "2026-11-01" },
      { advance_id: "other", status: "pending", amount: 999, due_month: "2026-10-01" },
    ], "2026-10");
    expect(result).toEqual({ pending: 1, disbursed: 1, deducted: 300, remaining: 300, due: 300 });
  });
});