/**
 * Biometric fingerprint sheet import. Pure — no React/DOM/DB.
 * Parses raw sheet rows (code / date / time), dedupes, pairs first-last punches per day,
 * and builds hr_attendance insert rows for matched employee codes.
 */

export type Punch = { code: string; date: string; time: string; row: number };
export type ParsedSheet = { punches: Punch[]; errors: string[] };

/** "EMP-0045" / "0045" / "45.0" → "45". */
export function normalizeCode(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .replace(/\.0+$/, "")
    .replace(/^emp-?/i, "")
    .replace(/^0+(?=\d)/, "");
}

const norm = (v: unknown) => String(v ?? "").replace(/\s/g, "").toLowerCase();

/** Excel serial day → ISO date; strings pass through after normalization. */
export function toIsoDate(v: unknown): string | null {
  if (typeof v === "number" && v > 20000 && v < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + v * 86_400_000).toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/) ?? s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (!m) return null;
  const [y, mo, d] = m[1]!.length === 4 ? [m[1]!, m[2]!, m[3]!] : [m[3]!, m[2]!, m[1]!];
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

const AM_MARK = /(?:\bam\b|\ba\.m\.?|صباحً?ا?|ص|Õ)\s*$/i;
const PM_MARK = /(?:\bpm\b|\bp\.m\.?|مساءً?|م|ã)\s*$/i;

/**
 * Excel day fraction (or full date-time serial) → "HH:MM". Strings accept
 * "HH:MM[:SS]" with an optional AM/PM marker, including Arabic ص/م and the
 * Õ/ã characters ZKTeco-style exports produce when Arabic is read as Latin-1.
 * A leading date in the same cell is ignored.
 */
export function toHmTime(v: unknown): string | null {
  if (typeof v === "number" && v >= 0) {
    const frac = v < 1 ? v : v - Math.floor(v);
    const mins = Math.round(frac * 24 * 60) % (24 * 60);
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  }
  const s = String(v ?? "").trim().replace(/^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})[ T]*/, "");
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(.*)$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const rest = m[3] ?? "";
  if (min > 59) return null;
  if (AM_MARK.test(rest) || PM_MARK.test(rest)) {
    if (h < 1 || h > 12) return null;
    const pm = PM_MARK.test(rest);
    h = pm ? (h === 12 ? 12 : h + 12) : h === 12 ? 0 : h;
  } else if (rest.trim()) {
    return null;
  }
  return h > 23 ? null : `${String(h).padStart(2, "0")}:${m[2]}`;
}

const CODE_HEADER = /كود|رقمالموظف|code|^no\.?$|^ac-?no\.?$|userid|enroll|badge|personnelid|^id$/;
const DATE_HEADER = /تاريخ|date/;
const TIME_HEADER = /وقت|time|ساعة/;

/**
 * Find the header row and parse every row after it. Supports separate date and
 * time columns, or one combined "Date/Time" column as exported by fingerprint
 * devices (code column "No.").
 */
export function parsePunchSheet(rows: unknown[][]): ParsedSheet {
  const headerIdx = rows.findIndex((r) => {
    const cells = r.map(norm);
    return cells.some((c) => CODE_HEADER.test(c)) && cells.some((c) => DATE_HEADER.test(c)) && cells.some((c) => TIME_HEADER.test(c));
  });
  if (headerIdx < 0) throw new Error("لازم الشيت يحتوي أعمدة: كود الموظف (أو No.)، والتاريخ والوقت (أو Date/Time)");
  const h = rows[headerIdx]!.map(norm);
  const codeCol = h.findIndex((c) => CODE_HEADER.test(c));
  const dateCol = h.findIndex((c) => DATE_HEADER.test(c));
  const separateTime = h.findIndex((c, i) => i !== dateCol && TIME_HEADER.test(c) && !DATE_HEADER.test(c));
  const timeCol = separateTime >= 0 ? separateTime : dateCol;

  const punches: Punch[] = [];
  const errors: string[] = [];
  rows.slice(headerIdx + 1).forEach((r, i) => {
    const rowNo = headerIdx + i + 2;
    const code = normalizeCode(r[codeCol]);
    const date = toIsoDate(typeof r[dateCol] === "number" ? Math.floor(r[dateCol] as number) : r[dateCol]);
    const time = toHmTime(r[timeCol]);
    if (!code && !date && !time) return;
    if (!code || !date || !time) {
      errors.push(`صف ${rowNo}: كود أو تاريخ أو وقت غير صحيح`);
      return;
    }
    punches.push({ code, date, time, row: rowNo });
  });
  return { punches, errors };
}

/**
 * Employee code → user id. When two employees normalize to the same code
 * (e.g. "335" and "EMP-0335"), the one whose stored code is exactly that
 * number wins; if still tied the code is ambiguous and never matched.
 */
export function buildCodeMap(employees: { id: string; employee_code: string }[]): { map: Map<string, string>; ambiguous: string[] } {
  const groups = new Map<string, { id: string; exact: boolean }[]>();
  for (const e of employees) {
    const code = normalizeCode(e.employee_code);
    if (!code) continue;
    const exact = String(e.employee_code).trim().replace(/^0+(?=\d)/, "") === code;
    groups.set(code, [...(groups.get(code) ?? []), { id: e.id, exact }]);
  }
  const map = new Map<string, string>();
  const ambiguous: string[] = [];
  for (const [code, list] of groups) {
    const pick = list.length === 1 ? list : list.filter((x) => x.exact);
    if (pick.length === 1) map.set(code, pick[0]!.id);
    else ambiguous.push(code);
  }
  return { map, ambiguous: ambiguous.sort() };
}

/** Cairo UTC offset ("+03:00" in summer time, "+02:00" otherwise) for an ISO date. */
export function cairoOffset(isoDate: string): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", timeZoneName: "shortOffset" })
    .formatToParts(new Date(`${isoDate}T10:00:00Z`))
    .find((p) => p.type === "timeZoneName")?.value ?? "GMT+2";
  const m = part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  return m ? `${m[1]}${m[2]!.padStart(2, "0")}:${m[3] ?? "00"}` : "+02:00";
}

export type DayStatus = "present" | "mission" | "leave";
export type DayPair = {
  code: string; date: string; check_in: string | null; check_out: string | null; punches: number;
  /** Set only by reviewed daily sheets that name the day (mission / leave). */
  status?: DayStatus; note?: string;
};

/** Per code+date: first punch = check-in, last = check-out; identical timestamps deduped. */
export function pairPunches(punches: Punch[]): { days: DayPair[]; duplicatesSkipped: number } {
  const byDay = new Map<string, string[]>();
  for (const p of punches) {
    const k = `${p.code}|${p.date}`;
    byDay.set(k, [...(byDay.get(k) ?? []), p.time]);
  }
  const days: DayPair[] = [];
  let duplicatesSkipped = 0;
  for (const [k, times] of byDay) {
    const unique = [...new Set(times)].sort();
    duplicatesSkipped += times.length - unique.length;
    const [code, date] = k.split("|") as [string, string];
    days.push({ code, date, check_in: unique[0]!, check_out: unique.length > 1 ? unique[unique.length - 1]! : null, punches: unique.length });
  }
  days.sort((a, b) => (a.date + a.code).localeCompare(b.date + b.code));
  return { days, duplicatesSkipped };
}

export type AttendanceInsert = {
  tenant_id: string;
  user_id: string;
  date: string;
  status: string;
  check_in_at: string | null;
  check_out_at: string | null;
  source: string;
};

/**
 * Build hr_attendance rows for matched codes. Days for unknown codes are
 * returned as `pending` so they can be kept until that employee is added.
 */
export function buildAttendanceRows(
  days: DayPair[],
  codeToUserId: Map<string, string>,
  tenantId: string,
  existingKeys: Set<string>,
): { rows: AttendanceInsert[]; unmatchedCodes: string[]; alreadyRecorded: number; pending: DayPair[] } {
  const rows: AttendanceInsert[] = [];
  const unmatched = new Set<string>();
  const pending: DayPair[] = [];
  let alreadyRecorded = 0;
  for (const d of days) {
    const userId = codeToUserId.get(d.code);
    if (!userId) {
      unmatched.add(d.code);
      pending.push(d);
      continue;
    }
    if (existingKeys.has(`${userId}|${d.date}`)) {
      alreadyRecorded++;
      continue;
    }
    rows.push({
      tenant_id: tenantId,
      user_id: userId,
      date: d.date,
      status: d.status ?? "present",
      check_in_at: d.check_in ? `${d.date}T${d.check_in}:00${cairoOffset(d.date)}` : null,
      check_out_at: d.check_out ? `${d.date}T${d.check_out}:00${cairoOffset(d.date)}` : null,
      source: "biometric_excel",
    });
  }
  return { rows, unmatchedCodes: [...unmatched].sort(), alreadyRecorded, pending };
}

/** Reviewed-sheet note → day status: «مأمورية» = mission, «إجازة» = leave, else present. */
export function noteToStatus(note: unknown): DayStatus {
  const n = String(note ?? "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه");
  if (/ماموري/.test(n)) return "mission";
  if (/اجاز/.test(n)) return "leave";
  return "present";
}

function isDateTimeCell(v: unknown): boolean {
  if (typeof v === "number") return v > 20000 && v < 80000;
  return /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})[ T]+\d{1,2}:\d{2}/.test(String(v ?? "").trim());
}
const isCodeCell = (v: unknown) => /^\s*(emp-?)?\d{1,8}(\.0+)?\s*$/i.test(String(v ?? ""));

/**
 * Reviewed daily sheet without a header: one row per employee per day —
 * code, name, check-in date-time, check-out date-time, note. A 00:00–00:00 day
 * has no punches (e.g. a leave). The note decides mission / leave.
 */
export function parseDailySheet(rows: unknown[][]): { days: DayPair[]; errors: string[]; duplicatesSkipped: number } | null {
  const filled = rows.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  const looksDaily = (r: unknown[]) => isCodeCell(r[0]) && r.slice(1).some(isDateTimeCell);
  if (!filled.length || filled.filter(looksDaily).length / filled.length < 0.6) return null;
  const seen = new Set<string>();
  const days: DayPair[] = [];
  const errors: string[] = [];
  let duplicatesSkipped = 0;
  rows.forEach((r, i) => {
    if (!r.some((c) => String(c ?? "").trim() !== "")) return;
    const stamps = r.slice(1).filter(isDateTimeCell);
    const code = normalizeCode(r[0]);
    const first = stamps[0];
    const date = first === undefined ? null : toIsoDate(typeof first === "number" ? Math.floor(first) : first);
    if (!isCodeCell(r[0]) || !code || !date) { errors.push(`صف ${i + 1}: كود أو تاريخ غير صحيح`); return; }
    const key = `${code}|${date}`;
    if (seen.has(key)) { duplicatesSkipped++; return; }
    seen.add(key);
    const tIn = toHmTime(first);
    const tOut = stamps[1] === undefined ? null : toHmTime(stamps[1]);
    const noPunch = tIn === "00:00" && (tOut === null || tOut === "00:00");
    const lastIdx = r.reduce<number>((acc, c, idx) => (idx > 0 && isDateTimeCell(c) ? idx : acc), 0);
    const note = r.slice(lastIdx + 1).map((c) => String(c ?? "").trim()).find((c) => c && !/^[\d.]+$/.test(c)) ?? "";
    const status = noteToStatus(note);
    const check_in = noPunch ? null : tIn;
    const check_out = noPunch || !tOut || tOut === tIn ? null : tOut;
    days.push({ code, date, check_in, check_out, punches: (check_in ? 1 : 0) + (check_out ? 1 : 0), status, ...(note ? { note } : {}) });
  });
  days.sort((a, b) => (a.date + a.code).localeCompare(b.date + b.code));
  return { days, errors, duplicatesSkipped };
}

/** Any supported sheet → days: device punch export (with header) or reviewed daily sheet. */
export function readAttendanceSheet(rows: unknown[][]): { days: DayPair[]; errors: string[]; duplicatesSkipped: number; format: "punches" | "daily" } {
  try {
    const { punches, errors } = parsePunchSheet(rows);
    return { ...pairPunches(punches), errors, format: "punches" };
  } catch (e) {
    const daily = parseDailySheet(rows);
    if (daily) return { ...daily, format: "daily" };
    throw e;
  }
}

export type AttendanceCorrection = { user_id: string; date: string; status: DayStatus; reason: string };

/**
 * Days already recorded whose reviewed sheet names a different status
 * (e.g. recorded present, sheet says mission) — applied as audited edits.
 */
export function buildCorrections(days: DayPair[], codeToUserId: Map<string, string>, existingStatus: Map<string, string>): AttendanceCorrection[] {
  const out: AttendanceCorrection[] = [];
  for (const d of days) {
    if (!d.status || d.status === "present") continue;
    const userId = codeToUserId.get(d.code);
    const current = userId ? existingStatus.get(`${userId}|${d.date}`) : undefined;
    if (!userId || current === undefined || current === d.status) continue;
    out.push({ user_id: userId, date: d.date, status: d.status, reason: `من ملف المراجعة: ${d.note?.trim() || (d.status === "mission" ? "مأمورية" : "إجازة")}` });
  }
  return out;
}
