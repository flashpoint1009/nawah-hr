/** Factory attendance rules (fingerprint import, forgotten punches, overnight checkout, overtime cap). */

/** A checkout before this minute of the next morning belongs to the previous work day. */
export const OVERNIGHT_CUTOFF_MIN = 6 * 60;
/** Overtime after shift end is counted only until 21:00 unless HR edits the day manually. */
export const OVERTIME_CAP_MIN = 21 * 60;
/** Free forgotten punches per calendar month; each one beyond this deducts one day. */
export const FREE_FORGOTTEN_PUNCHES = 2;

/**
 * Normalizes a day's in/out minutes. A checkout earlier than check-in and before 06:00 is an overnight
 * checkout (stored on the same work day, +24h). Otherwise reversed times are swapped as a data-entry fix.
 */
export function normalizeDayMinutes(inMin: number | null, outMin: number | null) {
  if (inMin == null || outMin == null || outMin >= inMin) return { inMin, outMin, overnight: false };
  if (outMin < OVERNIGHT_CUTOFF_MIN) return { inMin, outMin: outMin + 1440, overnight: true };
  return { inMin: outMin, outMin: inMin, overnight: false };
}

/** Converts minutes since work-day midnight (may exceed 24h) to a Cairo (UTC+3) ISO timestamp. */
export function cairoIsoAt(date: string, minutes: number): string {
  const base = Date.parse(`${date}T00:00:00+03:00`);
  return new Date(base + minutes * 60000).toISOString();
}

/** After-shift overtime minutes, capped at 21:00. `outMin` may exceed 1440 for overnight checkouts. */
export function cappedAfterOvertime(outMin: number, shiftEndMin: number, capMin = OVERTIME_CAP_MIN) {
  return Math.max(0, Math.min(outMin, capMin) - shiftEndMin);
}

/** Decides how a forgotten punch is settled given how many were already recorded this month. */
export function forgottenPunchOutcome(alreadyThisMonth: number) {
  const n = alreadyThisMonth + 1;
  return { sequence: n, deductDay: n > FREE_FORGOTTEN_PUNCHES };
}
