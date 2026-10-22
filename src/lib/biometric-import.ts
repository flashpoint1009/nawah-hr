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

/** Excel day fraction → "HH:MM"; strings pass through. */
export function toHmTime(v: unknown): string | null {
  if (typeof v === "number" && v >= 0 && v < 1) {
    const mins = Math.round(v * 24 * 60);
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  }
  const m = String(v ?? "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  return h > 23 || Number(m[2]) > 59 ? null : `${String(h).padStart(2, "0")}:${m[2]}`;
}

/** Find the header row (code + date + time columns) and parse every row after it. */
export function parsePunchSheet(rows: unknown[][]): ParsedSheet {
  const headerIdx = rows.findIndex((r) => {
    const cells = r.map(norm);
    return cells.some((c) => /كود|code/.test(c)) && cells.some((c) => /تاريخ|date/.test(c)) && cells.some((c) => /وقت|time|ساعة/.test(c));
  });
  if (headerIdx < 0) throw new Error("لازم الشيت يحتوي أعمدة: كود الموظف، التاريخ، الوقت");
  const h = rows[headerIdx]!.map(norm);
  const codeCol = h.findIndex((c) => /كود|code/.test(c));
  const dateCol = h.findIndex((c) => /تاريخ|date/.test(c));
  const timeCol = h.findIndex((c) => /وقت|time|ساعة/.test(c));

  const punches: Punch[] = [];
  const errors: string[] = [];
  rows.slice(headerIdx + 1).forEach((r, i) => {
    const rowNo = headerIdx + i + 2;
    const code = normalizeCode(r[codeCol]);
    const date = toIsoDate(r[dateCol]);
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

export type DayPair = { code: string; date: string; check_in: string; check_out: string | null; punches: number };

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
  check_in_at: string;
  check_out_at: string | null;
  source: string;
};

/** Build hr_attendance rows for matched codes; unmatched codes are reported, not inserted. */
export function buildAttendanceRows(
  days: DayPair[],
  codeToUserId: Map<string, string>,
  tenantId: string,
  existingKeys: Set<string>,
): { rows: AttendanceInsert[]; unmatchedCodes: string[]; alreadyRecorded: number } {
  const rows: AttendanceInsert[] = [];
  const unmatched = new Set<string>();
  let alreadyRecorded = 0;
  for (const d of days) {
    const userId = codeToUserId.get(d.code);
    if (!userId) {
      unmatched.add(d.code);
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
      status: "present",
      check_in_at: `${d.date}T${d.check_in}:00+03:00`,
      check_out_at: d.check_out ? `${d.date}T${d.check_out}:00+03:00` : null,
      source: "biometric_import",
    });
  }
  return { rows, unmatchedCodes: [...unmatched].sort(), alreadyRecorded };
}
