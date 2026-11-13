import { describe, expect, it } from "vitest";
import { allowedTools, assistantAudience, clampRange, dailyLimitReached, rankLateness, summarizeDay, toolScreen, validateQuestion, validDay } from "../assistant-rules";

describe("assistant audience", () => {
  it("master never gets the assistant, even with admin role", () => {
    expect(assistantAudience({ roles: ["admin"], isMaster: true, hasReports: true })).toBeNull();
  });
  it("HR roles get the HR assistant", () => {
    expect(assistantAudience({ roles: ["hr_manager"], isMaster: false, hasReports: false })).toBe("hr");
    expect(assistantAudience({ roles: ["company_admin"], isMaster: false, hasReports: true })).toBe("hr");
  });
  it("a manager with reports gets the team assistant", () => {
    expect(assistantAudience({ roles: ["employee"], isMaster: false, hasReports: true })).toBe("manager");
  });
  it("a plain employee does not get it in phase 1", () => {
    expect(assistantAudience({ roles: ["employee"], isMaster: false, hasReports: false })).toBeNull();
  });
});

describe("assistant tools follow screen permissions", () => {
  it("managers are bound to «فريقي»", () => {
    expect(toolScreen("attendance_day", "manager")).toBe("self:team");
    expect(allowedTools("manager", (s) => s !== "self:team")).toEqual([]);
  });
  it("HR loses a tool when its screen is not granted", () => {
    const tools = allowedTools("hr", (s) => s !== "/attendance-report");
    expect(tools).not.toContain("lateness_ranking");
    expect(tools).toContain("attendance_day");
  });
});

describe("limits and dates", () => {
  it("caps at 60 questions a day", () => {
    expect(dailyLimitReached(59)).toBe(false);
    expect(dailyLimitReached(60)).toBe(true);
  });
  it("rejects empty and overlong questions", () => {
    expect(validateQuestion("  ").ok).toBe(false);
    expect(validateQuestion("x".repeat(1501)).ok).toBe(false);
    expect(validateQuestion(" مين اتأخر؟ ")).toEqual({ ok: true, text: "مين اتأخر؟" });
  });
  it("never reads future dates and caps ranges at 92 days", () => {
    expect(clampRange("2026-01-01", "2026-12-31", "2026-11-13")).toEqual({ from: "2026-08-14", to: "2026-11-13" });
    expect(clampRange(undefined, undefined, "2026-11-13")).toEqual({ from: "2026-10-15", to: "2026-11-13" });
    expect(validDay("2026-12-01", "2026-11-13")).toBe("2026-11-13");
  });
});

describe("attendance math", () => {
  const people = [{ id: "a", name: "أحمد" }, { id: "b", name: "بسمة" }, { id: "c", name: "كريم" }];
  it("counts a day and lists who did not punch", () => {
    const s = summarizeDay([
      { user_id: "a", status: "late", late_minutes: 20, check_in_at: "x" },
      { user_id: "b", status: "absent", late_minutes: 0, check_in_at: null },
      { user_id: "z", status: "present", late_minutes: 0, check_in_at: "x" },
    ], people);
    expect(s).toMatchObject({ employees: 3, present: 1, late: 1, absent: 1, not_recorded: 1 });
    expect(s.not_recorded_names).toEqual(["كريم"]);
  });
  it("ranks lateness by total minutes, outsiders ignored", () => {
    const r = rankLateness([
      { user_id: "a", late_minutes: 10 }, { user_id: "a", late_minutes: 15 },
      { user_id: "b", late_minutes: 40 }, { user_id: "z", late_minutes: 500 },
    ], people);
    expect(r).toEqual([{ name: "بسمة", late_days: 1, late_minutes: 40 }, { name: "أحمد", late_days: 2, late_minutes: 25 }]);
  });
});
