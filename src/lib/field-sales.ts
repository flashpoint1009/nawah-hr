/** Field sales rules: weekly route days, visit outcomes and commission share recipients. Pure, no DB/React. */
export const DAY_LABEL = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"] as const;
export const VISIT_OUTCOME: Record<string, string> = { order: "طلب بضاعة", collection: "تحصيل", no_order: "بدون طلب", closed: "المحل مغلق" };

/** Weekday (0 = Sunday) of a YYYY-MM-DD date, independent of the device timezone. */
export function weekdayOf(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

type RouteCustomer = { id: string; rep_id: string; visit_days: number[] | null };
type RouteVisit = { customer_id: string; rep_id: string; visit_date: string; started_at: string | null; ended_at: string | null; status: string };
export type RouteStop = { customer_id: string; state: "pending" | "in_progress" | "done" };

/** A rep's stops for a date: customers scheduled on that weekday plus any visit already opened that day. */
export function routeForDay(repId: string, date: string, customers: RouteCustomer[], visits: RouteVisit[]): RouteStop[] {
  const day = weekdayOf(date);
  const todays = visits.filter(v => v.rep_id === repId && v.visit_date === date);
  const ids = new Set([...customers.filter(c => c.rep_id === repId && (c.visit_days ?? []).includes(day)).map(c => c.id), ...todays.filter(v => v.started_at).map(v => v.customer_id)]);
  return [...ids].map(id => {
    const vs = todays.filter(v => v.customer_id === id);
    const state = vs.some(v => v.started_at && !v.ended_at) ? "in_progress" : vs.some(v => v.ended_at || v.status === "completed") ? "done" : "pending";
    return { customer_id: id, state };
  });
}

export function visitMinutes(started: string | null, ended: string | null): number | null {
  if (!started || !ended) return null;
  return Math.max(0, Math.round((Date.parse(ended) - Date.parse(started)) / 60000));
}

/**
 * Split-model shares go to real people: supervisor = the rep's direct manager, manager = that supervisor's manager.
 * A missing level stays unassigned (reported, never given to someone else).
 */
export function splitRecipients(rows: { repId: string; shares: { rep: number; supervisor: number; manager: number } }[], people: { id: string; manager_id: string | null }[]) {
  const boss = (id: string | null) => (id ? people.find(p => p.id === id)?.manager_id ?? null : null);
  const totals = new Map<string, number>(); let unassigned = 0;
  const add = (id: string | null, v: number) => { if (!v) return; if (id) totals.set(id, Math.round(((totals.get(id) ?? 0) + v) * 100) / 100); else unassigned = Math.round((unassigned + v) * 100) / 100; };
  for (const r of rows) { const sup = boss(r.repId); add(r.repId, r.shares.rep); add(sup, r.shares.supervisor); add(boss(sup), r.shares.manager); }
  return { totals, unassigned };
}
