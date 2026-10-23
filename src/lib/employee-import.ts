/** Bulk employee import (company setup wizard): parse + validate Excel rows. Pure. */

export type EmployeeImportRow = {
  row: number;
  code: string;
  name: string;
  phone: string;
  nationalId: string;
  hireDate: string;
  jobTitle: string;
  department: string;
  site: string;
  shift: string;
  email: string;
  base: number;
  nonTaxable: number;
  insuranceWage: number;
  insuranceNumber: string;
  bankAccount: string;
};

export type ReviewedEmployeeRow = {
  row: number;
  code: string;
  name: string;
  error?: string;
  employee?: EmployeeImportRow;
};

export const EMPLOYEE_IMPORT_HEADERS = [
  "كود الموظف", "الاسم", "الوظيفة", "تاريخ التعيين", "الهاتف", "الرقم القومي",
  "القسم", "الفرع", "الوردية", "البريد الإلكتروني",
  "الراتب الأساسي", "غير الخاضع", "الأجر التأميني", "الرقم التأميني", "الحساب البنكي",
] as const;

const ALIASES: Record<string, keyof typeof FIELD_MAP> = {
  "كود الموظف": "code", "الكود": "code", code: "code", "emp code": "code", "كود": "code",
  "الاسم": "name", "اسم الموظف": "name", name: "name",
  "الوظيفة": "jobTitle", "المسمى الوظيفي": "jobTitle", job: "jobTitle",
  "تاريخ التعيين": "hireDate", "التعيين": "hireDate", "hire date": "hireDate",
  "الهاتف": "phone", "الموبايل": "phone", phone: "phone",
  "الرقم القومي": "nationalId", "national id": "nationalId",
  "القسم": "department", "الإدارة": "department", "الادارة": "department", department: "department",
  "الفرع": "site", "الموقع": "site", site: "site", branch: "site",
  "الوردية": "shift", "الشيفت": "shift", shift: "shift",
  "البريد الإلكتروني": "email", "البريد": "email", email: "email",
  "الراتب الأساسي": "base", "الأساسي": "base", "راتب شهري": "base", base: "base",
  "غير الخاضع": "nonTaxable", "غير خاضع": "nonTaxable",
  "الأجر التأميني": "insuranceWage", "الراتب التأميني": "insuranceWage",
  "الرقم التأميني": "insuranceNumber",
  "الحساب البنكي": "bankAccount", "حساب بنكي": "bankAccount",
};
const FIELD_MAP = {
  code: "code", name: "name", jobTitle: "jobTitle", hireDate: "hireDate", phone: "phone",
  nationalId: "nationalId", department: "department", site: "site", shift: "shift", email: "email",
  base: "base", nonTaxable: "nonTaxable", insuranceWage: "insuranceWage",
  insuranceNumber: "insuranceNumber", bankAccount: "bankAccount",
} as const;

const CODE_RE = /^[A-Za-z0-9-]{1,20}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cell(raw: Record<string, unknown>, field: keyof typeof FIELD_MAP): unknown {
  for (const [key, value] of Object.entries(raw)) {
    const alias = ALIASES[String(key).trim().toLowerCase()] ?? ALIASES[String(key).trim()];
    if (alias === field) return value;
  }
  return "";
}

const text = (v: unknown) => String(v ?? "").trim();

function num(v: unknown): number | null {
  if (v === "" || v === null || v === undefined) return 0;
  const parsed = Number(String(v).replace(/[,٬]/g, "").trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Excel serial date (days since 1899-12-30) or YYYY-MM-DD or DD/MM/YYYY → ISO date, else "". */
export function importDate(v: unknown): string {
  if (typeof v === "number" && v > 20000 && v < 60000) {
    return new Date(Math.round((v - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
  }
  const s = text(v);
  if (ISO_DATE_RE.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]!}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return "";
}

/**
 * Validate raw sheet rows. `existingCodes` = codes already registered in the company.
 * A row is importable only when it has a valid unique code and a name; money fields must be numbers ≥ 0.
 */
export function reviewEmployeeRows(raw: Record<string, unknown>[], existingCodes: Set<string>): ReviewedEmployeeRow[] {
  const seen = new Set<string>();
  return raw.map((r, i) => {
    const row: EmployeeImportRow = {
      row: i + 2, // header is row 1 in the sheet
      code: text(cell(r, "code")),
      name: text(cell(r, "name")),
      phone: text(cell(r, "phone")),
      nationalId: text(cell(r, "nationalId")),
      hireDate: importDate(cell(r, "hireDate")),
      jobTitle: text(cell(r, "jobTitle")),
      department: text(cell(r, "department")),
      site: text(cell(r, "site")),
      shift: text(cell(r, "shift")),
      email: text(cell(r, "email")).toLowerCase(),
      base: num(cell(r, "base")) ?? NaN,
      nonTaxable: num(cell(r, "nonTaxable")) ?? NaN,
      insuranceWage: num(cell(r, "insuranceWage")) ?? NaN,
      insuranceNumber: text(cell(r, "insuranceNumber")),
      bankAccount: text(cell(r, "bankAccount")),
    };
    let error = "";
    if (!row.code) error = "الكود مفقود";
    else if (!CODE_RE.test(row.code)) error = "الكود يجب أن يكون أرقامًا أو حروفًا إنجليزية فقط (حتى ٢٠ حرفًا)";
    else if (seen.has(row.code.toLowerCase())) error = "الكود مكرر داخل الملف";
    else if (existingCodes.has(row.code.toLowerCase())) error = "الكود مسجل مسبقًا في الشركة";
    else if (!row.name) error = "الاسم مفقود";
    else if ([row.base, row.nonTaxable, row.insuranceWage].some(Number.isNaN)) error = "راتب غير صالح — راجع أعمدة الرواتب";
    else if (row.email && !row.email.includes("@")) error = "البريد الإلكتروني غير صالح";
    seen.add(row.code.toLowerCase());
    return error ? { row: row.row, code: row.code, name: row.name, error } : { row: row.row, code: row.code, name: row.name, employee: row };
  });
}
