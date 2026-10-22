/** Payroll sheet presentation (Sales Navigator layout): earnings / deductions breakdown, totals, review, bank export. Pure. */

export type SheetEntry = {
  user_id: string;
  base_salary: number | string; non_taxable_salary: number | string; gross_salary: number | string;
  overtime_earnings: number | string; bonuses?: number | string | null;
  absence_deductions: number | string; late_deductions: number | string; penalty_deductions?: number | string | null;
  advance_deduction: number | string; purchases_deduction?: number | string | null;
  social_insurance_emp: number | string; social_insurance_comp: number | string; income_tax: number | string;
  medical_insurance?: number | string | null; other_deductions?: number | string | null; net_salary: number | string;
  worked_days?: number | string | null; unpaid_days?: number | string | null; absent_days?: number | string | null;
  leave_days?: number | string | null; late_minutes?: number | null; early_leave_minutes?: number | null;
};

const n = (v: unknown) => Number(v ?? 0) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** One sheet row: الاجر / اضافي / مكافآت ⇒ إجمالي الاستحقاقات; غياب … خصومات أخرى ⇒ إجمالي الاستقطاعات. */
export function sheetRow(e: SheetEntry) {
  const basic = r2(n(e.gross_salary));
  const extra = r2(n(e.overtime_earnings));
  const bonus = r2(n(e.bonuses));
  const earnings = r2(basic + extra + bonus);
  const absence = r2(n(e.absence_deductions));
  const late = r2(n(e.late_deductions));
  const penalties = r2(n(e.penalty_deductions));
  const loans = r2(n(e.advance_deduction));
  const purchases = r2(n(e.purchases_deduction));
  const insE = r2(n(e.social_insurance_emp));
  const tax = r2(n(e.income_tax));
  const med = r2(n(e.medical_insurance));
  const other = r2(n(e.other_deductions));
  const deductions = r2(absence + late + penalties + loans + purchases + insE + tax + med + other);
  return { basic, extra, bonus, earnings, absence, late, penalties, loans, purchases, insE, tax, med, other, deductions, net: r2(earnings - deductions) };
}
export type SheetRow = ReturnType<typeof sheetRow>;

export const EARN_COLS: [string, keyof SheetRow][] = [["الاجر", "basic"], ["اضافي", "extra"], ["مكافآت و اخرى", "bonus"]];
export const DED_COLS: [string, keyof SheetRow][] = [
  ["غياب", "absence"], ["قيمة تأخير وانصراف مبكر", "late"], ["جزاءات", "penalties"], ["سلف", "loans"], ["مشتريات العاملين", "purchases"],
  ["تأمينات اجتماعية", "insE"], ["كسب العمل", "tax"], ["تامين طبي", "med"], ["خصومات أخرى", "other"],
];

/** Summary cards: إجمالي، تأمينات موظف، تأمينات صاحب العمل، تأمين طبي، ضريبة دخل، صافي الرواتب. */
export function sheetTotals(entries: SheetEntry[]) {
  return entries.reduce(
    (a, e) => ({
      gross: r2(a.gross + n(e.gross_salary)),
      insE: r2(a.insE + n(e.social_insurance_emp)),
      insEr: r2(a.insEr + n(e.social_insurance_comp)),
      med: r2(a.med + n(e.medical_insurance)),
      tax: r2(a.tax + n(e.income_tax)),
      net: r2(a.net + n(e.net_salary)),
    }),
    { gross: 0, insE: 0, insEr: 0, med: 0, tax: 0, net: 0 },
  );
}

export type PaymentMode = "all" | "bank" | "cash";
export const paidByBank = (bankAccount: string | null | undefined) => !!bankAccount && bankAccount.trim().length > 0;

export type ReviewIssue = { user_id: string | null; severity: "blocker" | "warning"; message: string };

/** Checks before final approval. Blockers stop the approval; warnings are shown. */
export function reviewSheet(
  entries: SheetEntry[],
  people: Map<string, { insurance_number?: string | null; bank_account?: string | null; base_salary?: number | string | null }>,
): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  if (!entries.length) issues.push({ user_id: null, severity: "blocker", message: "الكشف فارغ — ولّد الكشف أولًا" });
  for (const e of entries) {
    const row = sheetRow(e);
    const p = people.get(e.user_id);
    if (row.net < 0) issues.push({ user_id: e.user_id, severity: "blocker", message: "الصافي بالسالب" });
    if (n(e.gross_salary) <= 0) issues.push({ user_id: e.user_id, severity: "warning", message: "الراتب صفر — راجع ملف الموظف" });
    if (n(e.worked_days) === 0 && n(e.unpaid_days) > 0) issues.push({ user_id: e.user_id, severity: "warning", message: `لا يوجد أي حضور في الفترة — خصم ${n(e.unpaid_days)} يوم` });
    else if (n(e.unpaid_days) >= 5) issues.push({ user_id: e.user_id, severity: "warning", message: `${n(e.unpaid_days)} يوم بلا تسجيل` });
    if (p && !p.insurance_number && n(e.social_insurance_emp) > 0) issues.push({ user_id: e.user_id, severity: "warning", message: "خصم تأمينات بدون رقم تأميني" });
  }
  return issues;
}

/** Bank transfer CSV (Arabic headers, Excel BOM). Only employees with a bank account. */
export function bankCsv(rows: { code: string; name: string; bank_account: string | null | undefined; net: number }[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = rows.filter((r) => paidByBank(r.bank_account)).map((r) => [esc(r.code), esc(r.name), `="${r.bank_account!.trim()}"`, r.net.toFixed(2)].join(","));
  return "\ufeff" + ["كود الموظف,الاسم,رقم الحساب,الصافي", ...lines].join("\n");
}
