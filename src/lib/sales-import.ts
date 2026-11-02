/** Sales customers + visit routes Excel import: parse and review rows before sending. Pure. */

export type CustomerImportRow = { row: number; name: string; phone: string; address: string; route_name: string; rep_code: string };
export type ReviewedCustomerRow = { row: number; name: string; error?: string; customer?: CustomerImportRow };

export const CUSTOMER_IMPORT_HEADERS = ["اسم العميل", "الهاتف", "العنوان", "خط السير", "كود المندوب"] as const;
export const MAX_CUSTOMER_ROWS = 500;

const ALIASES: Record<string, keyof Omit<CustomerImportRow, "row">> = {
  "اسم العميل": "name", "العميل": "name", "الاسم": "name", "customer": "name", "name": "name",
  "الهاتف": "phone", "التليفون": "phone", "الموبايل": "phone", "phone": "phone",
  "العنوان": "address", "address": "address",
  "خط السير": "route_name", "خط الزيارة": "route_name", "المسار": "route_name", "route": "route_name",
  "كود المندوب": "rep_code", "المندوب": "rep_code", "rep": "rep_code", "rep code": "rep_code",
};

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

export function reviewCustomerRows(raw: Record<string, unknown>[], existing: { name: string; phone: string }[] = []): ReviewedCustomerRow[] {
  const known = new Set(existing.map((c) => `${clean(c.name).toLowerCase()}|${clean(c.phone)}`));
  const seen = new Set<string>();
  return raw.map((source, i) => {
    const row = i + 2;
    const v: CustomerImportRow = { row, name: "", phone: "", address: "", route_name: "", rep_code: "" };
    for (const [key, value] of Object.entries(source)) {
      const field = ALIASES[clean(key).toLowerCase()] ?? ALIASES[clean(key)];
      if (field) v[field] = clean(value);
    }
    v.phone = v.phone.replace(/[^\d+]/g, "");
    const id = `${v.name.toLowerCase()}|${v.phone}`;
    let error: string | undefined;
    if (v.name.length < 2 || v.name.length > 150) error = "اسم العميل من 2 إلى 150 حرفًا";
    else if (v.phone.length > 30) error = "رقم الهاتف طويل";
    else if (v.address.length > 300) error = "العنوان أطول من 300 حرف";
    else if (v.route_name.length > 100) error = "اسم خط السير أطول من 100 حرف";
    else if (!v.rep_code) error = "كود المندوب مطلوب";
    else if (seen.has(id)) error = "مكرر في الملف";
    else if (known.has(id)) error = "العميل مسجل بالفعل";
    seen.add(id);
    return error ? { row, name: v.name, error } : { row, name: v.name, customer: v };
  });
}

/** Routes summary for the preview: how many customers each route will hold. */
export function routeSummary(rows: CustomerImportRow[]): { route: string; customers: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.route_name || "بدون خط سير", (map.get(r.route_name || "بدون خط سير") ?? 0) + 1);
  return [...map].map(([route, customers]) => ({ route, customers })).sort((a, b) => b.customers - a.customers);
}
