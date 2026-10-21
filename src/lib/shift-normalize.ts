/** Factory overnight shifts, forgotten punches and early-morning normalization. Pure. */

/** A punch between 00:00 and 05:59 belongs to the previous working day. */
export function normalizeShiftDate(dateStr: string, timeStr: string): string {
  const h = Number(timeStr.split(":")[0]);
  if (h >= 0 && h < 6) {
    const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
    const dt = new Date(Date.UTC(y, m - 1, d - 1));
    return dt.toISOString().slice(0, 10);
  }
  return dateStr;
}

/** 2 free forgotten punches per month; the 3rd and later cost 1 day each. */
export function evaluateForgottenPunch(monthlyCountSoFar: number): { isFree: boolean; penaltyDays: number } {
  return monthlyCountSoFar < 2 ? { isFree: true, penaltyDays: 0 } : { isFree: false, penaltyDays: 1.0 };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return h * 60 + m;
};

/** Daily overtime stops counting at the cap time (21:00 by default). */
export function capOvertimeMinutes(punchOutHHMM: string, shiftEndHHMM: string, capHHMM = "21:00"): number {
  return Math.max(0, Math.min(toMin(punchOutHHMM), toMin(capHHMM)) - toMin(shiftEndHHMM));
}
