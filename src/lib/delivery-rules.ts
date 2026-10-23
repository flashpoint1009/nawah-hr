/**
 * Pure rules for the order-delivery (courier) module.
 * Mirrors the database guards in dl_orders_before_update / dl_transition_ok.
 * No React/DOM/DB imports — fully unit-testable.
 */

export const DELIVERY_STATUSES = ["new", "assigned", "out_for_delivery", "delivered", "postponed", "failed", "returned", "cancelled"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
export type DeliveryActor = "dispatcher" | "courier";

export const STATUS_LABELS: Record<DeliveryStatus, string> = {
  new: "جديد",
  assigned: "مُسند للمندوب",
  out_for_delivery: "خرج للتوصيل",
  delivered: "تم التسليم",
  postponed: "مؤجل",
  failed: "تعذّر التسليم",
  returned: "مرتجع",
  cancelled: "ملغي",
};

/** Orders still in the courier's hands (goods or follow-up). */
export const OPEN_STATUSES: DeliveryStatus[] = ["assigned", "out_for_delivery", "postponed", "failed"];
export const CLOSED_STATUSES: DeliveryStatus[] = ["delivered", "returned", "cancelled"];

export const FAIL_REASONS = [
  "العميل لا يرد",
  "العميل رفض الاستلام",
  "العنوان غير صحيح أو غير مكتمل",
  "العميل غير موجود بالعنوان",
  "خلاف على السعر",
  "البضاعة تالفة",
  "أخرى",
] as const;

const DISPATCH: Record<DeliveryStatus, DeliveryStatus[]> = {
  new: ["assigned", "cancelled"],
  assigned: ["new", "out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered", "postponed", "failed"],
  postponed: ["assigned", "new", "out_for_delivery", "cancelled"],
  failed: ["assigned", "out_for_delivery", "returned"],
  returned: ["new", "assigned", "cancelled"],
  delivered: [],
  cancelled: [],
};
const COURIER: Record<DeliveryStatus, DeliveryStatus[]> = {
  new: [],
  assigned: ["out_for_delivery"],
  out_for_delivery: ["delivered", "postponed", "failed"],
  postponed: ["out_for_delivery"],
  failed: ["out_for_delivery"],
  returned: [],
  delivered: [],
  cancelled: [],
};

export function nextStatuses(from: DeliveryStatus, actor: DeliveryActor): DeliveryStatus[] {
  return (actor === "dispatcher" ? DISPATCH : COURIER)[from];
}
export function canTransition(from: DeliveryStatus, to: DeliveryStatus, actor: DeliveryActor): boolean {
  return from === to || nextStatuses(from, actor).includes(to);
}
/** A courier can only be (re)assigned before the parcel leaves with someone. */
export function canReassign(status: DeliveryStatus): boolean {
  return ["new", "assigned", "postponed", "failed", "returned"].includes(status);
}

export type StatusUpdate = {
  to: DeliveryStatus;
  cod: number;
  collected?: number | null;
  note?: string | null;
  failReason?: string | null;
  postponedTo?: string | null;
  today: string;
};
/** Same checks the database applies; returns an Arabic message or null when valid. */
export function validateStatusUpdate(u: StatusUpdate): string | null {
  const note = (u.note ?? "").trim();
  if (u.to === "delivered") {
    if (u.collected == null || !Number.isFinite(u.collected)) return "سجّل المبلغ المحصّل";
    if (u.collected < 0) return "المبلغ المحصّل لا يكون بالسالب";
    if (round2(u.collected) !== round2(u.cod) && !note) return "اكتب سبب اختلاف المبلغ المحصّل عن المطلوب";
  }
  if (u.to === "failed" && !(u.failReason ?? "").trim()) return "اختر سبب تعذّر التسليم";
  if (u.to === "postponed" && (!u.postponedTo || u.postponedTo < u.today)) return "حدد موعد التأجيل (اليوم أو بعده)";
  return null;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------- Phones, maps & locations ----------

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
export function westernDigits(s: string): string {
  return s.replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));
}

/** Normalizes Egyptian numbers to 01xxxxxxxxx / 0xxxxxxxx; keeps foreign +numbers; null when invalid. */
export function normalizePhone(raw: unknown): string | null {
  if (raw == null) return null;
  const text = westernDigits(String(raw)).trim();
  if (!text) return null;
  const plus = text.startsWith("+") || text.startsWith("00");
  let digits = text.replace(/\D/g, "");
  if (digits.startsWith("0020")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("20") && digits.length === 12) digits = "0" + digits.slice(2);
  else if (/^1[0125]\d{8}$/.test(digits)) digits = "0" + digits;
  if (/^01[0125]\d{8}$/.test(digits)) return digits;
  if (/^0[2-9]\d{7,9}$/.test(digits)) return digits;
  if (plus && digits.length >= 8 && digits.length <= 15) return "+" + digits.replace(/^00/, "");
  return null;
}

export function whatsappLink(phone: string): string {
  const d = phone.replace(/\D/g, "");
  const intl = d.startsWith("01") && d.length === 11 ? "20" + d.slice(1) : d;
  return `https://wa.me/${intl}`;
}

export type LatLng = { lat: number; lng: number };
const validLatLng = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** Reads "lat,lng" or a Google Maps link (@lat,lng · q= · ll= · query= · !3d!4d). */
export function parseLocation(raw: unknown): LatLng | null {
  if (raw == null) return null;
  let s = westernDigits(String(raw)).trim();
  try { s = decodeURIComponent(s); } catch { /* keep raw text */ }
  if (!s) return null;
  const num = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`),
    new RegExp(`@${num},\\s*${num}`),
    new RegExp(`[?&](?:q|ll|query|destination|daddr)=(?:loc:)?${num},\\s*${num}`),
    new RegExp(`^${num}\\s*[,،]\\s*${num}$`),
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (validLatLng(lat, lng)) return { lat, lng };
    }
  }
  return null;
}

export function mapsLink(o: { latitude: number | null; longitude: number | null; address?: string | null; area?: string | null }): string {
  if (o.latitude != null && o.longitude != null) return `https://www.google.com/maps/dir/?api=1&destination=${o.latitude},${o.longitude}`;
  const q = [o.address, o.area].filter(Boolean).join("، ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Greedy nearest-next run sheet; orders without coordinates keep their order at the end. */
export function orderByNearest<T extends { latitude: number | null; longitude: number | null }>(items: T[], start?: LatLng | null): T[] {
  const located = items.filter((i) => i.latitude != null && i.longitude != null);
  const rest = items.filter((i) => i.latitude == null || i.longitude == null);
  const out: T[] = [];
  let here: LatLng | null = start ?? null;
  const pool = [...located];
  while (pool.length) {
    let best = 0;
    if (here) {
      let bestD = Infinity;
      pool.forEach((p, i) => {
        const d = distanceMeters(here!, { lat: p.latitude!, lng: p.longitude! });
        if (d < bestD) { bestD = d; best = i; }
      });
    }
    const [next] = pool.splice(best, 1);
    out.push(next!);
    here = { lat: next!.latitude!, lng: next!.longitude! };
  }
  return [...out, ...rest];
}

/** Live-tracking throttle: send when 60s passed, or after 15s when moved 75m+. */
export function shouldSendPing(last: { lat: number; lng: number; at: number } | null, next: LatLng, now: number): boolean {
  if (!last) return true;
  const elapsed = now - last.at;
  if (elapsed >= 60_000) return true;
  return elapsed >= 15_000 && distanceMeters(last, next) >= 75;
}

/** A courier is "online" when the last location arrived within the window. */
export function isOnline(lastSeen: string | null, now: number, minutes = 10): boolean {
  return !!lastSeen && now - Date.parse(lastSeen) <= minutes * 60_000;
}

// ---------- Dashboards & settlement ----------

type MoneyRow = { status: string; cod_amount: number | string; collected_amount: number | string | null };
export function summarizeOrders(rows: MoneyRow[]) {
  const byStatus = Object.fromEntries(DELIVERY_STATUSES.map((s) => [s, 0])) as Record<DeliveryStatus, number>;
  let expected = 0;
  let collected = 0;
  for (const r of rows) {
    const s = r.status as DeliveryStatus;
    if (s in byStatus) byStatus[s] += 1;
    if (s !== "cancelled") expected += Number(r.cod_amount) || 0;
    if (s === "delivered") collected += Number(r.collected_amount) || 0;
  }
  const finished = byStatus.delivered + byStatus.failed + byStatus.returned;
  return {
    total: rows.length,
    byStatus,
    open: OPEN_STATUSES.reduce((n, s) => n + byStatus[s], 0) + byStatus.new,
    expected: round2(expected),
    collected: round2(collected),
    successRate: finished ? Math.round((byStatus.delivered / finished) * 100) : null,
  };
}

/** What the courier must hand over now: cash of delivered orders and parcels of failed ones. */
export function settlementPreview(rows: (MoneyRow & { settlement_id: string | null })[]) {
  const pending = rows.filter((r) => !r.settlement_id);
  const delivered = pending.filter((r) => r.status === "delivered");
  const failed = pending.filter((r) => r.status === "failed");
  return {
    deliveredCount: delivered.length,
    returnCount: failed.length,
    stillOut: pending.filter((r) => r.status === "out_for_delivery" || r.status === "postponed" || r.status === "assigned").length,
    expected: round2(delivered.reduce((n, r) => n + (Number(r.collected_amount) || 0), 0)),
  };
}

/** Positive = shortage owed by the courier, negative = surplus handed in. */
export function settlementDifference(expected: number, received: number): number {
  return round2(expected - received);
}

// ---------- Excel import ----------

export type OrderDraft = {
  row: number;
  ref: string | null;
  customer_name: string;
  phone: string;
  alt_phone: string | null;
  address: string;
  area: string | null;
  latitude: number | null;
  longitude: number | null;
  cod_amount: number;
  notes: string | null;
  courier_id: string | null;
  scheduled_date: string;
};
export type ImportError = { row: number; message: string };

const ALIASES: Record<string, string[]> = {
  ref: ["رقم الطلب", "كود الطلب", "رقم الاوردر", "الاوردر", "order", "order no", "order number", "order id", "ref", "reference"],
  customer_name: ["اسم العميل", "العميل", "الاسم", "اسم المستلم", "المستلم", "name", "customer", "customer name", "client"],
  phone: ["الهاتف", "التليفون", "الموبايل", "المحمول", "رقم الهاتف", "رقم الموبايل", "تليفون", "موبايل", "phone", "mobile", "tel", "telephone"],
  alt_phone: ["هاتف اخر", "رقم اخر", "هاتف 2", "موبايل 2", "alt phone", "phone 2", "phone2", "mobile 2"],
  address: ["العنوان", "عنوان العميل", "العنوان بالتفصيل", "address", "full address"],
  area: ["المنطقه", "الحي", "المدينه", "المحافظه", "area", "zone", "city", "district"],
  location: ["الموقع", "اللوكيشن", "لوكيشن", "رابط الموقع", "الاحداثيات", "location", "maps", "google maps", "map link"],
  latitude: ["خط العرض", "lat", "latitude"],
  longitude: ["خط الطول", "lng", "lon", "long", "longitude"],
  cod_amount: ["المبلغ", "مبلغ التحصيل", "التحصيل", "المطلوب تحصيله", "قيمه الطلب", "الاجمالي", "cod", "amount", "total", "price"],
  notes: ["ملاحظات", "ملاحظه", "notes", "note", "comments"],
  courier_code: ["كود المندوب", "المندوب", "رقم المندوب", "courier", "courier code", "driver"],
  scheduled_date: ["تاريخ التوصيل", "التاريخ", "موعد التسليم", "date", "delivery date"],
};

export function normalizeHeader(h: string): string {
  return westernDigits(h)
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[_\-.:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIAS_INDEX = new Map<string, string>();
for (const [field, names] of Object.entries(ALIASES)) for (const n of names) ALIAS_INDEX.set(normalizeHeader(n), field);

export function mapHeaders(headers: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const h of headers) {
    const field = ALIAS_INDEX.get(normalizeHeader(h));
    if (field && !Object.values(out).includes(field)) out[h] = field;
  }
  return out;
}

export function parseAmount(raw: unknown): number | null {
  if (raw == null || raw === "") return 0;
  if (typeof raw === "number") return Number.isFinite(raw) ? round2(raw) : null;
  const s = westernDigits(String(raw)).replace(/[,،\s]|ج\.?م|جنيه|egp|le/gi, "").replace("٫", ".");
  if (!s) return 0;
  const n = Number(s);
  return Number.isFinite(n) ? round2(n) : null;
}

/** Excel serial, yyyy-mm-dd or dd/mm/yyyy → yyyy-mm-dd; null when invalid. */
export function parseSheetDate(raw: unknown): string | null {
  if (typeof raw === "number" && raw > 20000 && raw < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(raw) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = westernDigits(String(raw ?? "")).trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) return iso(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) return iso(+m[3]!, +m[2]!, +m[1]!);
  return null;
}
function iso(y: number, mo: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const text = (v: unknown) => (v == null ? "" : String(v).trim());

export function parseOrderRows(
  rows: Record<string, unknown>[],
  opts: { couriersByCode: Map<string, string>; today: string; existingRefs?: Set<string> },
): { orders: OrderDraft[]; errors: ImportError[]; missingColumns: string[] } {
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const map = mapHeaders(headers);
  const fields = new Set(Object.values(map));
  const missingColumns = [
    !fields.has("customer_name") && "اسم العميل",
    !fields.has("phone") && "الهاتف",
    !fields.has("address") && !fields.has("location") && "العنوان",
  ].filter((x): x is string => !!x);
  const orders: OrderDraft[] = [];
  const errors: ImportError[] = [];
  if (missingColumns.length) return { orders, errors, missingColumns };
  const seenRefs = new Set<string>();
  rows.forEach((raw, i) => {
    const row = i + 2; // header is row 1 in the sheet
    const v: Record<string, unknown> = {};
    for (const [h, f] of Object.entries(map)) v[f] = raw[h];
    if (Object.values(v).every((x) => text(x) === "")) return;
    const fail = (message: string): void => { errors.push({ row, message }); };
    const name = text(v["customer_name"]);
    if (!name) return fail("اسم العميل فارغ");
    const phone = normalizePhone(v["phone"]);
    if (!phone) return fail(`رقم الهاتف غير صحيح: ${text(v["phone"]) || "فارغ"}`);
    const loc = parseLocation(v["location"]) ?? (v["latitude"] != null && v["longitude"] != null ? parseLocation(`${text(v["latitude"])},${text(v["longitude"])}`) : null);
    const address = text(v["address"]) || (loc ? "حسب الموقع على الخريطة" : "");
    if (!address) return fail("العنوان فارغ");
    const amount = parseAmount(v["cod_amount"]);
    if (amount == null || amount < 0) return fail(`مبلغ التحصيل غير صحيح: ${text(v["cod_amount"])}`);
    const ref = text(v["ref"]) || null;
    if (ref) {
      if (seenRefs.has(ref)) return fail(`رقم الطلب ${ref} مكرر في الملف`);
      if (opts.existingRefs?.has(ref)) return fail(`رقم الطلب ${ref} موجود من قبل`);
      seenRefs.add(ref);
    }
    let courier: string | null = null;
    const code = text(v["courier_code"]);
    if (code) {
      courier = opts.couriersByCode.get(code) ?? opts.couriersByCode.get(code.replace(/^0+/, "")) ?? null;
      if (!courier) return fail(`كود المندوب ${code} غير موجود أو ليس مندوب توصيل`);
    }
    let date = opts.today;
    if (text(v["scheduled_date"])) {
      const d = parseSheetDate(v["scheduled_date"]);
      if (!d) return fail(`تاريخ التوصيل غير مفهوم: ${text(v["scheduled_date"])}`);
      date = d < opts.today ? opts.today : d;
    }
    orders.push({
      row, ref, customer_name: name.slice(0, 150), phone, alt_phone: normalizePhone(v["alt_phone"]),
      address: address.slice(0, 500), area: text(v["area"]) || null,
      latitude: loc?.lat ?? null, longitude: loc?.lng ?? null, cod_amount: amount,
      notes: text(v["notes"]) || null, courier_id: courier, scheduled_date: date,
    });
  });
  return { orders, errors, missingColumns };
}

/** Template headers offered for download. */
export const IMPORT_TEMPLATE_HEADERS = ["رقم الطلب", "اسم العميل", "الهاتف", "هاتف آخر", "العنوان", "المنطقة", "الموقع", "المبلغ", "ملاحظات", "كود المندوب", "تاريخ التوصيل"];
