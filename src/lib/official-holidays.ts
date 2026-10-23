/** Company official-holiday calendar: Egyptian suggestions merged with what HR approved. Pure. */

export type SuggestedHoliday = { official: string; holiday_date: string; name: string };
export type ApprovedHoliday = { id: string; holiday_date: string; official_date: string | null; name: string };

export type CalendarRow = {
  date: string;
  official: string | null;
  name: string;
  /** Approved rows are paid days off and never deducted from salary. */
  approvedId: string | null;
};

/** One row per date: approved rows win; suggestions without an approved row stay pending. */
export function mergeHolidayCalendar(suggested: SuggestedHoliday[], approved: ApprovedHoliday[]): CalendarRow[] {
  const rows = new Map<string, CalendarRow>();
  for (const s of suggested) {
    if (!rows.has(s.holiday_date)) rows.set(s.holiday_date, { date: s.holiday_date, official: s.official, name: s.name, approvedId: null });
  }
  // A suggestion whose official date was approved on another (moved) day is no longer pending.
  const approvedOfficial = new Set(approved.map((a) => a.official_date).filter(Boolean));
  for (const [d, r] of rows) if (r.official && approvedOfficial.has(r.official)) rows.delete(d);
  for (const a of approved) rows.set(a.holiday_date, { date: a.holiday_date, official: a.official_date, name: a.name, approvedId: a.id });
  return [...rows.values()].sort((x, y) => x.date.localeCompare(y.date));
}

/** Suggestions still waiting for approval, ready to insert. */
export function pendingHolidays(rows: CalendarRow[]) {
  return rows.filter((r) => !r.approvedId).map((r) => ({ holiday_date: r.date, official_date: r.official, name: r.name }));
}
