/**
 * Pure rules for «مساعد نواة» (phase 1: HR leaders and direct managers, read-only).
 * No React / DOM / database imports — the server and the UI both use these.
 */
import { HR_ACCESS_ROLES } from "./role-rules";

export type AssistantAudience = "hr" | "manager";
export type AssistantActor = { roles: readonly string[]; isMaster: boolean; hasReports: boolean };

/** Who may open the assistant. Master is the platform owner and never reads company data through it. */
export function assistantAudience(actor: AssistantActor): AssistantAudience | null {
  if (actor.isMaster) return null;
  if (actor.roles.some((r) => (HR_ACCESS_ROLES as readonly string[]).includes(r))) return "hr";
  if (actor.hasReports || actor.roles.includes("manager")) return "manager";
  return null;
}

export type AssistantToolName =
  | "attendance_day"
  | "lateness_ranking"
  | "pending_requests"
  | "leave_overview"
  | "find_employee"
  | "team_overview";

export const ASSISTANT_TOOLS: Record<AssistantToolName, { label: string; hrScreen: string }> = {
  attendance_day: { label: "حضور يوم", hrScreen: "/attendance" },
  lateness_ranking: { label: "ترتيب التأخير", hrScreen: "/attendance-report" },
  pending_requests: { label: "الطلبات المعلقة", hrScreen: "/inbox" },
  leave_overview: { label: "الإجازات", hrScreen: "/inbox" },
  find_employee: { label: "بحث عن موظف", hrScreen: "/employees" },
  team_overview: { label: "الفريق والأقسام", hrScreen: "/employees" },
};
export const ASSISTANT_TOOL_NAMES = Object.keys(ASSISTANT_TOOLS) as AssistantToolName[];

/** Screen that must be allowed for a tool: HR follows the real screen, managers follow «فريقي». */
export function toolScreen(tool: AssistantToolName, audience: AssistantAudience): string {
  return audience === "hr" ? ASSISTANT_TOOLS[tool].hrScreen : "self:team";
}

/** Tools the actor may call, given a screen check that already applies company ceiling, plan and personal screens. */
export function allowedTools(audience: AssistantAudience, screenOk: (screen: string) => boolean): AssistantToolName[] {
  return ASSISTANT_TOOL_NAMES.filter((t) => screenOk(toolScreen(t, audience)));
}

export const ASSISTANT_DAILY_LIMIT = 60;
export const ASSISTANT_MAX_QUESTION = 1500;
export const ASSISTANT_HISTORY_TURNS = 30;
export const ASSISTANT_MAX_RANGE_DAYS = 92;

export function validateQuestion(raw: unknown): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: "اكتب سؤالك أولًا" };
  const text = raw.trim();
  if (!text) return { ok: false, error: "اكتب سؤالك أولًا" };
  if (text.length > ASSISTANT_MAX_QUESTION) return { ok: false, error: `السؤال أطول من ${ASSISTANT_MAX_QUESTION} حرف` };
  return { ok: true, text };
}

export function dailyLimitReached(sentToday: number, limit = ASSISTANT_DAILY_LIMIT): boolean {
  return sentToday >= limit;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = 86_400_000;
const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`);
const fromTime = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Normalise a model-supplied date range: valid ISO dates, from ≤ to, never in the future, at most 92 days. */
export function clampRange(from: unknown, to: unknown, today: string, fallbackDays = 30): { from: string; to: string } {
  let end = typeof to === "string" && ISO.test(to) && !Number.isNaN(toTime(to)) ? to : today;
  if (end > today) end = today;
  let start = typeof from === "string" && ISO.test(from) && !Number.isNaN(toTime(from)) ? from : fromTime(toTime(end) - (fallbackDays - 1) * dayMs);
  if (start > end) start = end;
  const earliest = fromTime(toTime(end) - (ASSISTANT_MAX_RANGE_DAYS - 1) * dayMs);
  if (start < earliest) start = earliest;
  return { from: start, to: end };
}

export function validDay(value: unknown, today: string): string {
  return typeof value === "string" && ISO.test(value) && !Number.isNaN(toTime(value)) && value <= today ? value : today;
}

export type DayRow = { user_id: string; status: string; late_minutes: number; check_in_at: string | null };
export type Person = { id: string; name: string };

const PRESENT = new Set(["present", "late", "mission"]);

/** One day's attendance picture for a set of employees; employees without a row are «لم يسجل». */
export function summarizeDay(rows: readonly DayRow[], people: readonly Person[], cap = 30) {
  const ids = new Set(people.map((p) => p.id));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const mine = rows.filter((r) => ids.has(r.user_id));
  const seen = new Set(mine.map((r) => r.user_id));
  const late = mine.filter((r) => r.late_minutes > 0).sort((a, b) => b.late_minutes - a.late_minutes);
  const names = (list: readonly string[]) => list.slice(0, cap).map((id) => nameOf.get(id) ?? "—");
  return {
    employees: people.length,
    present: mine.filter((r) => PRESENT.has(r.status)).length,
    late: late.length,
    absent: mine.filter((r) => r.status === "absent").length,
    leave: mine.filter((r) => r.status === "leave").length,
    not_recorded: people.filter((p) => !seen.has(p.id)).length,
    late_list: late.slice(0, cap).map((r) => ({ name: nameOf.get(r.user_id) ?? "—", minutes: r.late_minutes })),
    absent_names: names(mine.filter((r) => r.status === "absent").map((r) => r.user_id)),
    leave_names: names(mine.filter((r) => r.status === "leave").map((r) => r.user_id)),
    not_recorded_names: names(people.filter((p) => !seen.has(p.id)).map((p) => p.id)),
  };
}

/** Employees ranked by total late minutes in a range (ties: more late days first, then name). */
export function rankLateness(rows: readonly { user_id: string; late_minutes: number }[], people: readonly Person[], limit = 10) {
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const totals = new Map<string, { minutes: number; days: number }>();
  for (const r of rows) {
    if (!nameOf.has(r.user_id) || r.late_minutes <= 0) continue;
    const t = totals.get(r.user_id) ?? { minutes: 0, days: 0 };
    t.minutes += r.late_minutes;
    t.days += 1;
    totals.set(r.user_id, t);
  }
  return [...totals.entries()]
    .map(([id, t]) => ({ name: nameOf.get(id) ?? "—", late_days: t.days, late_minutes: t.minutes }))
    .sort((a, b) => b.late_minutes - a.late_minutes || b.late_days - a.late_days || a.name.localeCompare(b.name, "ar"))
    .slice(0, Math.max(1, Math.min(50, limit)));
}

/** Short Arabic line shown on the tool card. */
export function toolSummary(tool: AssistantToolName, output: Record<string, unknown>): string {
  const n = (k: string) => Number(output[k] ?? 0).toLocaleString("ar-EG");
  switch (tool) {
    case "attendance_day":
      return `حاضر ${n("present")} · متأخر ${n("late")} · غائب ${n("absent")} · إجازة ${n("leave")} · لم يسجل ${n("not_recorded")}`;
    case "lateness_ranking":
      return `${n("count")} موظف متأخر في الفترة`;
    case "pending_requests":
      return `${n("count")} طلب منتظر`;
    case "leave_overview":
      return `${n("count")} إجازة في الفترة`;
    case "find_employee":
      return `${n("count")} نتيجة`;
    case "team_overview":
      return `${n("employees")} موظف`;
  }
}

export const ASSISTANT_SUGGESTIONS: Record<AssistantAudience, string[]> = {
  hr: ["مين اتأخر النهارده؟", "إيه الطلبات المعلقة؟", "أكتر 5 متأخرين الشهر ده", "مين في إجازة الأسبوع ده؟"],
  manager: ["مين من فريقي حضر النهارده؟", "طلبات فريقي المنتظرة", "مين اتأخر من فريقي الشهر ده؟", "مين من فريقي في إجازة؟"],
};
