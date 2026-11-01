/** Master platform radar: dues and alerts per company. Pure. */
export const PRICE_PER_EMPLOYEE_MONTH = 30;

export type RadarCompany = { id: string; name: string; suspended_at: string | null; created_at: string };
export type RadarSub = { tenant_id: string; status: string; starts_at: string };
export type RadarRow = {
  id: string; name: string; employees: number; punchesToday: number; monthlyDue: number;
  nextInvoice: string | null; status: "active" | "suspended" | "no_plan";
  alerts: string[];
};

/** Next monthly anniversary of the subscription start, on or after `today` (YYYY-MM-DD). */
export function nextInvoiceDate(startsAt: string, today: string): string {
  const s = new Date(startsAt.slice(0, 10) + "T00:00:00Z");
  const t = new Date(today + "T00:00:00Z");
  const day = s.getUTCDate();
  let y = t.getUTCFullYear(), m = t.getUTCMonth();
  const build = (yy: number, mm: number) => {
    const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
    return new Date(Date.UTC(yy, mm, Math.min(day, last)));
  };
  let d = build(y, m);
  if (d < s) d = s;
  if (d < t) { m += 1; if (m > 11) { m = 0; y += 1; } d = build(y, m); }
  return d.toISOString().slice(0, 10);
}

export function buildRadar(
  companies: RadarCompany[], subs: RadarSub[], employees: Record<string, number>,
  punches: Record<string, number>, admins: Record<string, number>, today: string,
): RadarRow[] {
  return companies.map((c) => {
    const sub = subs.find((s) => s.tenant_id === c.id);
    const n = employees[c.id] ?? 0;
    const status: RadarRow["status"] = c.suspended_at ? "suspended" : sub ? "active" : "no_plan";
    const alerts: string[] = [];
    if (status === "suspended") alerts.push("الشركة موقوفة");
    if (status === "no_plan") alerts.push("بدون باقة");
    if (!admins[c.id]) alerts.push("بدون مسؤول");
    if (n === 0) alerts.push("لا يوجد موظفون");
    else if (status === "active" && (punches[c.id] ?? 0) === 0) alerts.push("لا بصمات اليوم");
    return {
      id: c.id, name: c.name, employees: n, punchesToday: punches[c.id] ?? 0,
      monthlyDue: status === "active" ? n * PRICE_PER_EMPLOYEE_MONTH : 0,
      nextInvoice: sub && status === "active" ? nextInvoiceDate(sub.starts_at, today) : null,
      status, alerts,
    };
  });
}
