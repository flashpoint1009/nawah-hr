/** قواعد التحكم في الحضور — مشتركة بين الخادم والواجهة والاختبارات */

export const DAY_STATUSES = ["present", "absent", "leave", "mission", "holiday", "excused", "penalty"] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

export const DAY_STATUS_LABELS: Record<string, string> = {
  present: "حاضر",
  late: "متأخر",
  absent: "غائب",
  leave: "إجازة",
  mission: "مأمورية",
  holiday: "عطلة",
  excused: "معذور",
  penalty: "جزاء",
  off: "راحة",
  future: "—",
};

/** الحالات التي تُحتسب يوم عمل مدفوع في الرواتب (لا خصم غياب) */
export const COUNTED_AS_PRESENT: string[] = ["present", "mission", "holiday", "excused", "penalty"];

export function computeDayStatus(input: {
  dayStatus: string | null;
  checkIn: string | null;
  lateMinutes: number;
  onLeave: boolean;
  isHoliday: boolean;
  isWorkDay: boolean;
  isFuture: boolean;
}): string {
  if (input.dayStatus) return input.dayStatus;
  if (input.onLeave) return "leave";
  if (input.checkIn) return input.lateMinutes > 0 ? "late" : "present";
  if (input.isHoliday) return "holiday";
  if (!input.isWorkDay) return "off";
  if (input.isFuture) return "future";
  return "absent";
}

/** دقائق التأخير تُحسب من بعد نهاية فترة السماح (09:00 + 15 ← 09:17 = دقيقتان) */
export function lateFrom(checkInHHMM: string, shiftStart: string | null, grace: number): number {
  if (!shiftStart) return 0;
  const [h = 0, m = 0] = checkInHHMM.split(":").map(Number);
  const [sh = 0, sm = 0] = shiftStart.split(":").map(Number);
  const diff = h * 60 + m - (sh * 60 + sm);
  return Math.max(0, diff - Math.max(0, grace));
}

/** وقت محلي (القاهرة +03:00) إلى ISO */
export function localToIso(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+03:00`).toISOString();
}

export function monthOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}
