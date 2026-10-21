/**
 * Payroll attendance cycle for a salary month.
 * startDay = 1 → calendar month. startDay = 25 → 25th of previous month to 24th of this month.
 */
export function payrollCycle(month: string, startDay: number): { start: string; end: string } {
  const [y = 1970, m = 1] = month.split("-").map(Number);
  const day = Math.min(28, Math.max(1, Math.floor(startDay || 1)));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (day === 1) {
    return { start: iso(new Date(Date.UTC(y, m - 1, 1))), end: iso(new Date(Date.UTC(y, m, 0))) };
  }
  return {
    start: iso(new Date(Date.UTC(y, m - 2, day))),
    end: iso(new Date(Date.UTC(y, m - 1, day - 1))),
  };
}
