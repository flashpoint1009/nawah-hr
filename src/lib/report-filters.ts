/** Shared report filters (name/code search, branch, department, shift, job, manager). Pure — no React/DB. */

export type ReportFilters = {
  q: string;
  siteId: string;
  departmentId: string;
  shiftId: string;
  jobTitle: string;
  managerId: string;
};

export const EMPTY_FILTERS: ReportFilters = { q: "", siteId: "", departmentId: "", shiftId: "", jobTitle: "", managerId: "" };

/** Value of a select meaning "employees with no value set". */
export const NONE = "__none__";

export type FilterableEmployee = {
  id: string;
  full_name: string | null;
  employee_code: string | null;
  phone?: string | null;
  personal_email?: string | null;
  national_id?: string | null;
  job_title?: string | null;
  site_id?: string | null;
  department_id?: string | null;
  shift_id?: string | null;
  manager_id?: string | null;
};

/** Arabic-tolerant: ignores case, diacritics, tatweel, and أ/إ/آ/ا, ة/ه, ى/ي differences. */
export function foldArabic(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word of the search must appear in name, code, phone, email or national ID. Codes ignore leading zeros. */
export function matchesQuery(e: FilterableEmployee, q: string): boolean {
  const words = foldArabic(q).split(" ").filter(Boolean);
  if (!words.length) return true;
  const code = String(e.employee_code ?? "");
  const hay = foldArabic([e.full_name, code, code.replace(/^(emp-?)?0*/i, ""), e.phone, e.personal_email, e.national_id].filter(Boolean).join(" "));
  return words.every((w) => hay.includes(w.replace(/^0+(?=\d)/, "")) || hay.includes(w));
}

const pick = (selected: string, value: string | null | undefined) =>
  !selected || (selected === NONE ? !value : value === selected);

export function matchesFilters(e: FilterableEmployee, f: ReportFilters): boolean {
  return (
    matchesQuery(e, f.q) &&
    pick(f.siteId, e.site_id) &&
    pick(f.departmentId, e.department_id) &&
    pick(f.shiftId, e.shift_id) &&
    pick(f.managerId, e.manager_id) &&
    (!f.jobTitle || (e.job_title ?? "").trim() === f.jobTitle)
  );
}

export function filterEmployees<T extends FilterableEmployee>(emps: T[], f: ReportFilters): T[] {
  return emps.filter((e) => matchesFilters(e, f));
}

/** Ids of matching employees — for filtering rows keyed by user_id. */
export function matchingIds(emps: FilterableEmployee[], f: ReportFilters): Set<string> {
  return new Set(filterEmployees(emps, f).map((e) => e.id));
}

export function activeFilterCount(f: ReportFilters): number {
  return Object.values(f).filter((v) => String(v).trim() !== "").length;
}

/** Sorted distinct job titles for the job filter. */
export function jobTitles(emps: FilterableEmployee[]): string[] {
  return [...new Set(emps.map((e) => (e.job_title ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
}

/**
 * user_id predicate for rows of other tables. With no employee filter set it
 * keeps every row, even ones whose employee profile the viewer cannot read.
 */
export function employeeRowFilter(emps: FilterableEmployee[], f: ReportFilters): (userId: string) => boolean {
  if (!activeFilterCount(f)) return () => true;
  const ids = matchingIds(emps, f);
  return (userId) => ids.has(userId);
}
