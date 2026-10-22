/** Retroactive attendance editing: month grid and day patches. Pure — no React/DOM/DB imports. */
import { rangeDays, type DateRange } from "./date-range";
import { cairoOffset } from "./biometric-import";

export const EDIT_STATUSES = ["present", "late", "absent", "leave", "mission", "holiday", "off"] as const;
export type EditStatus = (typeof EDIT_STATUSES)[number];
export const EDIT_STATUS_LABELS: Record<EditStatus, string> = {
  present: "حاضر", late: "متأخر", absent: "غائب", leave: "إجازة", mission: "مأمورية", holiday: "عطلة", off: "راحة",
};
export const LEAVE_TYPE_LABELS: Record<string, string> = {
  annual: "اعتيادية (تُخصم من الرصيد)", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر (تُخصم من المرتب)", mission: "مأمورية",
};

export type AttRow = {
  id: string; date: string; status: string;
  check_in_at: string | null; check_out_at: string | null;
  late_minutes: number; early_leave_minutes: number; overtime_minutes: number;
  edit_reason?: string | null; original_status?: string | null;
};

export type DayLine = { date: string; weekday: number; row: AttRow | null };

/** Every day of the range with its record (or null when nothing was recorded). */
export function monthLines(range: DateRange, rows: AttRow[]): DayLine[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return rangeDays(range).map((date) => ({ date, weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), row: byDate.get(date) ?? null }));
}

/** Month totals for the summary strip. */
export function lineTotals(lines: DayLine[], weekend: number[]) {
  // present counts days attended on time; late counts days with lateness
  const t = { present: 0, late: 0, absent: 0, leave: 0, mission: 0, unrecorded: 0, lateMinutes: 0, earlyMinutes: 0, overtimeMinutes: 0 };
  for (const l of lines) {
    const r = l.row;
    if (!r) { if (!weekend.includes(l.weekday)) t.unrecorded++; continue; }
    // late days are usually stored as "present" with late minutes
    if (r.status === "late" || (r.late_minutes > 0 && r.status === "present")) t.late++;
    else if (r.status in t) (t as Record<string, number>)[r.status]! += 1;
    t.lateMinutes += r.late_minutes; t.earlyMinutes += r.early_leave_minutes ?? 0; t.overtimeMinutes += r.overtime_minutes;
  }
  return t;
}

/** "HH:MM" in Cairo for a stored timestamp. */
export function cairoHHMM(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Cairo" });
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);

/** Cairo wall time on `date` → ISO. A checkout earlier than the check-in is the next morning. */
export function cairoIso(date: string, hhmm: string, afterHHMM?: string): string {
  const day = afterHHMM && HHMM.test(afterHHMM) && toMin(hhmm) < toMin(afterHHMM) ? nextDay(date) : date;
  return new Date(`${day}T${hhmm}:00${cairoOffset(day)}`).toISOString();
}

export type DayForm = {
  status: EditStatus;
  checkIn: string; checkOut: string;
  lateMinutes: number; earlyMinutes: number; overtimeMinutes: number;
  reason: string;
};

export function formFromRow(row: AttRow | null): DayForm {
  return {
    status: (row?.status as EditStatus) ?? "present",
    checkIn: cairoHHMM(row?.check_in_at ?? null), checkOut: cairoHHMM(row?.check_out_at ?? null),
    lateMinutes: row?.late_minutes ?? 0, earlyMinutes: row?.early_leave_minutes ?? 0, overtimeMinutes: row?.overtime_minutes ?? 0,
    reason: "",
  };
}

export type DayPatch = {
  status: EditStatus; check_in_at: string | null; check_out_at: string | null;
  late_minutes: number; early_leave_minutes: number; overtime_minutes: number; edit_reason: string;
};

/** Validate the form and build the row values. Non-working statuses clear lateness / early leave. */
export function buildDayPatch(date: string, f: DayForm): { patch: DayPatch | null; errors: string[] } {
  const errors: string[] = [];
  if (f.reason.trim().length < 3) errors.push("سبب التعديل إلزامي (3 أحرف على الأقل)");
  if (f.checkIn && !HHMM.test(f.checkIn)) errors.push("وقت الدخول غير صحيح");
  if (f.checkOut && !HHMM.test(f.checkOut)) errors.push("وقت الخروج غير صحيح");
  if (f.checkOut && !f.checkIn) errors.push("لا يمكن تسجيل خروج بدون دخول");
  for (const [v, label] of [[f.lateMinutes, "دقائق التأخير"], [f.earlyMinutes, "دقائق الانصراف المبكر"], [f.overtimeMinutes, "دقائق الإضافي"]] as const) {
    if (!Number.isInteger(v) || v < 0 || v > 1440) errors.push(`${label}: رقم صحيح من 0 إلى 1440`);
  }
  if (errors.length) return { patch: null, errors };
  const working = f.status === "present" || f.status === "late";
  const late = working ? f.lateMinutes : 0;
  return {
    errors,
    patch: {
      status: working ? (late > 0 ? "late" : "present") : f.status,
      check_in_at: working && f.checkIn ? cairoIso(date, f.checkIn) : null,
      check_out_at: working && f.checkIn && f.checkOut ? cairoIso(date, f.checkOut, f.checkIn) : null,
      late_minutes: late,
      early_leave_minutes: working ? f.earlyMinutes : 0,
      overtime_minutes: working || f.status === "mission" ? f.overtimeMinutes : 0,
      edit_reason: f.reason.trim(),
    },
  };
}

/** Group sorted dates into consecutive runs (one leave request per run). */
export function consecutiveRuns(dates: string[]): DateRange[] {
  const sorted = [...new Set(dates)].sort();
  const out: DateRange[] = [];
  for (const d of sorted) {
    const last = out[out.length - 1];
    if (last && nextDay(last.to) === d) last.to = d;
    else out.push({ from: d, to: d });
  }
  return out;
}
