/** Opening advance balances carried over from a previous system: one row per remaining installment. */
export const OPENING_HEADERS = ["كود الموظف", "مرجع السلفة", "تاريخ السلفة", "شهر القسط", "قيمة القسط"] as const;

export type OpeningAdvance = { employee_code: string; reference: string; issued_on: string; installments: { month: string; amount: number }[] };
export type OpeningResult = { advances: OpeningAdvance[]; errors: string[] };

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

/** Rows exclude the header. Excel serial dates are converted; installments of one reference are grouped. */
export function parseOpeningAdvances(rows: unknown[][]): OpeningResult {
  const groups = new Map<string, OpeningAdvance>();
  const errors: string[] = [];
  rows.forEach((row, idx) => {
    if (!row || row.every(c => String(c ?? "").trim() === "")) return;
    const line = idx + 2;
    const code = String(row[0] ?? "").trim();
    const reference = String(row[1] ?? "").trim();
    const date = cellDate(row[2]);
    const month = cellMonth(row[3]);
    const amount = Number(String(row[4] ?? "").replace(/,/g, ""));
    if (!code || !reference) { errors.push(`سطر ${line}: الكود والمرجع مطلوبان`); return; }
    if (!date) { errors.push(`سطر ${line}: تاريخ السلفة غير صحيح (YYYY-MM-DD)`); return; }
    if (!month) { errors.push(`سطر ${line}: شهر القسط غير صحيح (YYYY-MM)`); return; }
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) { errors.push(`سطر ${line}: قيمة القسط غير صحيحة`); return; }
    const g = groups.get(reference);
    if (g && (g.employee_code !== code || g.issued_on !== date)) { errors.push(`سطر ${line}: المرجع ${reference} مكرر لموظف أو تاريخ مختلف`); return; }
    if (g?.installments.some(i => i.month === month)) { errors.push(`سطر ${line}: الشهر ${month} مكرر في المرجع ${reference}`); return; }
    const target = g ?? { employee_code: code, reference, issued_on: date, installments: [] };
    target.installments.push({ month, amount });
    groups.set(reference, target);
  });
  const advances = [...groups.values()].map(a => ({ ...a, installments: [...a.installments].sort((x, y) => x.month.localeCompare(y.month)) }));
  return { advances, errors };
}

export const openingTotal = (a: OpeningAdvance) => Math.round(a.installments.reduce((s, i) => s + i.amount, 0) * 100) / 100;

function cellDate(v: unknown): string | null {
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  return isDate(s) ? s : null;
}
function cellMonth(v: unknown): string | null {
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 7);
  const s = String(v ?? "").trim().slice(0, 7);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : null;
}
