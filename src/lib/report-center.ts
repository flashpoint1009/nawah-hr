/** Report center: column catalogs, column selection and totals. Pure — no React/DB. */

export type ReportType = "employees" | "attendance" | "payroll" | "leaves" | "advances" | "requests";
export type ColKind = "text" | "number" | "money" | "date";
export type ReportColumn = { key: string; label: string; kind: ColKind; pay?: boolean; default?: boolean };
export type ReportRow = Record<string, string | number | null>;

const t = (key: string, label: string, def = false): ReportColumn => ({ key, label, kind: "text", default: def });
const n = (key: string, label: string, def = false): ReportColumn => ({ key, label, kind: "number", default: def });
const m = (key: string, label: string, def = false): ReportColumn => ({ key, label, kind: "money", pay: true, default: def });
const d = (key: string, label: string, def = false): ReportColumn => ({ key, label, kind: "date", default: def });

/** Employee identity columns shared by every report. */
const WHO: ReportColumn[] = [t("code", "الكود", true), t("name", "الاسم", true), t("department", "الإدارة", true), t("site", "الفرع", true), t("job", "الوظيفة"), t("shift", "الوردية"), t("manager", "المدير المباشر")];

export const REPORTS: Record<ReportType, { title: string; ranged: boolean; columns: ReportColumn[] }> = {
  employees: {
    title: "تقرير الموظفين", ranged: false,
    columns: [
      ...WHO, t("plan", "خطة الأجور"), t("phone", "الهاتف"), t("email", "البريد"), t("national_id", "الرقم القومي"),
      d("hire_date", "تاريخ التعيين"), t("insurance_number", "الرقم التأميني"), t("status", "الحالة"),
      t("education", "المؤهل"), t("social_status", "الحالة الاجتماعية"), t("military_status", "الموقف من التجنيد"), t("religion", "الديانة"),
      m("base_salary", "الأساسي"), m("non_taxable", "غير الخاضع"), m("gross", "إجمالي الراتب"), m("insurance_wage", "الأجر التأميني"),
      { key: "bank_account", label: "الحساب البنكي", kind: "text", pay: true },
    ],
  },
  attendance: {
    title: "تقرير الحضور والتأخير", ranged: true,
    columns: [
      ...WHO, n("present", "حاضر", true), n("late", "متأخر", true), n("absent", "غائب", true), n("leave", "إجازة", true),
      n("mission", "مأمورية"), n("holiday", "عطلة"), n("off", "راحة"), n("late_minutes", "دقائق التأخير", true),
      n("overtime_minutes", "دقائق الإضافي"), n("unrecorded", "أيام بلا تسجيل", true),
    ],
  },
  payroll: {
    title: "تقرير الرواتب والتأمينات", ranged: false,
    columns: [
      ...WHO, n("worked_days", "أيام العمل"), n("paid_days", "أيام مدفوعة", true), n("absent_days", "غياب"),
      m("base_salary", "الأساسي"), m("non_taxable", "غير الخاضع"), m("gross", "الإجمالي", true), m("bonuses", "مكافآت وبدلات"),
      m("overtime", "عمل إضافي"), m("late_ded", "خصم التأخير"), m("absence_ded", "خصم الغياب"), m("penalty_ded", "جزاءات"),
      m("advance_ded", "أقساط السلف"), m("medical", "تأمين طبي"), m("si_emp", "تأمينات الموظف", true), m("si_comp", "حصة الشركة"),
      m("tax", "كسب العمل", true), m("other_ded", "خصومات أخرى"), m("net", "الصافي", true), t("insurance_number", "الرقم التأميني"),
      { key: "bank_account", label: "الحساب البنكي", kind: "text", pay: true },
    ],
  },
  leaves: {
    title: "تقرير الإجازات", ranged: true,
    columns: [...WHO, t("type", "النوع", true), d("from", "من", true), d("to", "إلى", true), n("days", "الأيام", true), n("paid_days", "مدفوعة"), n("unpaid_days", "بدون أجر"), t("status", "الحالة", true), t("reason", "السبب")],
  },
  advances: {
    title: "تقرير السلف", ranged: true,
    columns: [...WHO, d("date", "التاريخ", true), m("amount", "قيمة السلفة", true), n("installments", "عدد الأقساط", true), m("installment", "القسط الشهري"), t("status", "الحالة", true)],
  },
  requests: {
    title: "تقرير الأذونات والإضافي", ranged: true,
    columns: [...WHO, t("type", "النوع", true), d("date", "التاريخ", true), n("minutes", "الدقائق", true), t("status", "الحالة", true), t("reason", "السبب")],
  },
};

export const REPORT_TYPES = Object.keys(REPORTS) as ReportType[];

export function defaultColumns(type: ReportType): string[] {
  return REPORTS[type].columns.filter((c) => c.default).map((c) => c.key);
}

/** Chosen columns in catalog order; unknown keys dropped, salary columns dropped when pay is hidden. */
export function visibleColumns(type: ReportType, selected: readonly string[], showPay: boolean): ReportColumn[] {
  const set = new Set(selected);
  return REPORTS[type].columns.filter((c) => set.has(c.key) && (showPay || !c.pay));
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Sum of every number/money column; text/date columns get null. */
export function columnTotals(rows: readonly ReportRow[], cols: readonly ReportColumn[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const c of cols) {
    out[c.key] = c.kind === "number" || c.kind === "money"
      ? round2(rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0))
      : null;
  }
  return out;
}

/** Spreadsheet rows: header, data, totals line. */
export function sheetRows(rows: readonly ReportRow[], cols: readonly ReportColumn[]): (string | number)[][] {
  const totals = columnTotals(rows, cols);
  const totalLine = cols.map((c, i) => (i === 0 ? `الإجمالي (${rows.length})` : totals[c.key] ?? ""));
  return [cols.map((c) => c.label), ...rows.map((r) => cols.map((c) => r[c.key] ?? "")), totalLine];
}

export type SavedReportConfig = { columns: string[]; filters?: Record<string, string>; extra?: Record<string, string> };

/** Reads a stored config defensively; falls back to the report's default columns. */
export function parseSavedConfig(type: ReportType, raw: unknown): SavedReportConfig {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const known = new Set(REPORTS[type].columns.map((c) => c.key));
  const cols = Array.isArray(o["columns"]) ? o["columns"].filter((k): k is string => typeof k === "string" && known.has(k)) : [];
  const strMap = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, x]) => typeof x === "string")) as Record<string, string>;
  return { columns: cols.length ? cols : defaultColumns(type), filters: strMap(o["filters"]), extra: strMap(o["extra"]) };
}
