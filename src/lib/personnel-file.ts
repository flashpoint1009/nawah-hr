/** Personnel file rules: Egyptian hiring documents, contract/probation alerts, custody. Pure. */

export const HIRING_DOCS = [
  { key: "national_id_copy", label: "صورة الرقم القومي" },
  { key: "birth_certificate", label: "شهادة الميلاد" },
  { key: "qualification", label: "أصل المؤهل الدراسي" },
  { key: "military", label: "الموقف من التجنيد" },
  { key: "work_record", label: "كعب العمل" },
  { key: "insurance_print", label: "برنت التأمينات (س/1 أو إخلاء)" },
  { key: "form_111", label: "نموذج 111 (الكشف الطبي)" },
  { key: "criminal_record", label: "الفيش الجنائي" },
  { key: "photos", label: "صور شخصية" },
  { key: "signed_contract", label: "عقد العمل موقّع" },
] as const;

export type HiringDocKey = (typeof HIRING_DOCS)[number]["key"];

export const CONTRACT_TYPES = { open: "غير محدد المدة", fixed: "محدد المدة", part_time: "دوام جزئي", seasonal: "موسمي / مؤقت" } as const;

/** Default probation under Labor Law 14/2025: 3 months from hire, editable per employee. */
export const DEFAULT_PROBATION_MONTHS = 3;

export function addMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

export function defaultProbationEnd(hireDate: string, months = DEFAULT_PROBATION_MONTHS): string {
  return addMonths(hireDate, months);
}

export function docsCompleteness(received: readonly string[]) {
  const set = new Set(received);
  const done = HIRING_DOCS.filter((d) => set.has(d.key));
  return {
    done: done.length,
    total: HIRING_DOCS.length,
    percent: Math.round((done.length / HIRING_DOCS.length) * 100),
    missing: HIRING_DOCS.filter((d) => !set.has(d.key)).map((d) => d.label),
  };
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export type FileAlert = { kind: "probation" | "contract"; level: "soon" | "overdue"; days: number; text: string };

/** Alerts: probation ending within 15 days, fixed contract ending within 30 days (or already passed). */
export function contractAlerts(
  f: { contract_type?: string | null; contract_end?: string | null; probation_end?: string | null },
  today: string,
  windows = { probation: 15, contract: 30 },
): FileAlert[] {
  const out: FileAlert[] = [];
  if (f.probation_end) {
    const d = daysBetween(today, f.probation_end);
    if (d < 0) out.push({ kind: "probation", level: "overdue", days: d, text: `انتهت فترة الاختبار منذ ${-d} يوم — قرر التثبيت` });
    else if (d <= windows.probation) out.push({ kind: "probation", level: "soon", days: d, text: `فترة الاختبار تنتهي بعد ${d} يوم` });
  }
  if (f.contract_end && f.contract_type !== "open") {
    const d = daysBetween(today, f.contract_end);
    if (d < 0) out.push({ kind: "contract", level: "overdue", days: d, text: `العقد انتهى منذ ${-d} يوم — جدّد أو أنهِ` });
    else if (d <= windows.contract) out.push({ kind: "contract", level: "soon", days: d, text: `العقد ينتهي بعد ${d} يوم` });
  }
  return out;
}

export type CustodyRow = { value: number | string; returned_at: string | null };

/** Open custody = not returned; blocks a clean clearance. */
export function openCustody<T extends CustodyRow>(rows: readonly T[]) {
  const open = rows.filter((r) => !r.returned_at);
  return { count: open.length, value: Math.round(open.reduce((s, r) => s + Number(r.value || 0), 0) * 100) / 100 };
}
