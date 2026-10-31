import { payrollCycle } from "./payroll-cycle";

export const HR_PILLARS = [
  { id: "people", title: "شؤون الموظفين والهيكل", items: ["/employees", "/org-chart", "/departments", "/reporting-lines"] },
  { id: "time", title: "الحضور والميدان", items: ["/attendance", "/attendance-report", "/attendance-edit", "/attendance-import"] },
  { id: "requests", title: "الطلبات والإجازات", items: ["/inbox"] },
  { id: "payroll", title: "الرواتب والعمليات المالية", items: ["/payroll", "/advances", "/end-of-service"] },
  { id: "reports", title: "التقارير والرقابة", items: ["/reports"] },
] as const;

export type FileProfile = { full_name?: string | null; phone?: string | null; national_id?: string | null; hire_date?: string | null; job_title?: string | null; department_id?: string | null; site_id?: string | null; manager_id?: string | null };
const FILE_FIELDS = ["full_name", "phone", "national_id", "hire_date", "job_title", "department_id", "site_id", "manager_id"] as const;
export function fileCompletion(profile: FileProfile) {
  const completed = FILE_FIELDS.filter(key => !!profile[key]?.trim()).length;
  return { completed, total: FILE_FIELDS.length, percent: Math.round(completed / FILE_FIELDS.length * 100) };
}

export type RequestCategory = "leave" | "mission" | "permission" | "overtime" | "advance";
export type RequestSummaryItem = { category: RequestCategory; status: string };
export function requestCounts(items: readonly RequestSummaryItem[]) {
  const counts: Record<RequestCategory, number> = { leave: 0, mission: 0, permission: 0, overtime: 0, advance: 0 };
  for (const item of items) if (item.status === "pending") counts[item.category]++;
  return counts;
}

export type CalendarRun = { id: string; period_start: string; period_end: string; status: string };
export function annualPayroll(year: number, startDay: number, runs: readonly CalendarRun[]) {
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`;
    const cycle = payrollCycle(month, startDay);
    const run = runs.find(r => r.period_start === cycle.from && r.period_end === cycle.to) ?? null;
    return { month, cycle, run };
  });
}

export function advanceSummary(advances: readonly { id: string; status: string; total_amount: number }[], installments: readonly { advance_id: string; status: string; amount: number; due_month: string }[], month: string) {
  const active = new Set(advances.filter(a => a.status === "disbursed" || a.status === "settled").map(a => a.id));
  const relevant = installments.filter(i => active.has(i.advance_id));
  return {
    pending: advances.filter(a => a.status === "pending").length,
    disbursed: advances.filter(a => a.status === "disbursed").length,
    deducted: relevant.filter(i => i.status === "deducted").reduce((s, i) => s + Number(i.amount), 0),
    remaining: relevant.filter(i => i.status === "pending").reduce((s, i) => s + Number(i.amount), 0),
    due: relevant.filter(i => i.status === "pending" && i.due_month.slice(0, 7) === month).reduce((s, i) => s + Number(i.amount), 0),
  };
}