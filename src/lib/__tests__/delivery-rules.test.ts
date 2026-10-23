import { describe, expect, it } from "vitest";
import {
  canTransition, canReassign, validateStatusUpdate, normalizePhone, parseLocation, orderByNearest,
  shouldSendPing, summarizeOrders, settlementPreview, settlementDifference, parseOrderRows, parseSheetDate, whatsappLink,
} from "../delivery-rules";

describe("delivery status flow", () => {
  it("courier picks up, then delivers, postpones or reports failure", () => {
    expect(canTransition("assigned", "out_for_delivery", "courier")).toBe(true);
    for (const to of ["delivered", "postponed", "failed"] as const) expect(canTransition("out_for_delivery", to, "courier")).toBe(true);
  });
  it("courier cannot cancel, return, or deliver without picking up", () => {
    expect(canTransition("out_for_delivery", "cancelled", "courier")).toBe(false);
    expect(canTransition("failed", "returned", "courier")).toBe(false);
    expect(canTransition("assigned", "delivered", "courier")).toBe(false);
  });
  it("delivered and cancelled orders are final for everyone", () => {
    expect(canTransition("delivered", "out_for_delivery", "dispatcher")).toBe(false);
    expect(canTransition("cancelled", "new", "dispatcher")).toBe(false);
  });
  it("courier cannot be changed while the parcel is out", () => {
    expect(canReassign("out_for_delivery")).toBe(false);
    expect(canReassign("delivered")).toBe(false);
    expect(canReassign("failed")).toBe(true);
  });
});

describe("status update checks", () => {
  const today = "2026-10-23";
  it("delivered needs the collected amount, and a reason when it differs", () => {
    expect(validateStatusUpdate({ to: "delivered", cod: 250, collected: null, today })).toBe("سجّل المبلغ المحصّل");
    expect(validateStatusUpdate({ to: "delivered", cod: 250, collected: 200, today })).toBe("اكتب سبب اختلاف المبلغ المحصّل عن المطلوب");
    expect(validateStatusUpdate({ to: "delivered", cod: 250, collected: 200, note: "خصم متفق عليه", today })).toBeNull();
    expect(validateStatusUpdate({ to: "delivered", cod: 250, collected: 250, today })).toBeNull();
  });
  it("failure needs a reason and postponing needs today or later", () => {
    expect(validateStatusUpdate({ to: "failed", cod: 0, today })).toBe("اختر سبب تعذّر التسليم");
    expect(validateStatusUpdate({ to: "postponed", cod: 0, postponedTo: "2026-10-22", today })).not.toBeNull();
    expect(validateStatusUpdate({ to: "postponed", cod: 0, postponedTo: "2026-10-23", today })).toBeNull();
  });
});

describe("phones and locations", () => {
  it("normalizes Egyptian mobiles from any common format", () => {
    expect(normalizePhone("+20 101 234 5678")).toBe("01012345678");
    expect(normalizePhone("1012345678")).toBe("01012345678");
    expect(normalizePhone("٠١١٢٣٤٥٦٧٨٩")).toBe("01123456789");
    expect(normalizePhone("123")).toBeNull();
    expect(whatsappLink("01012345678")).toBe("https://wa.me/201012345678");
  });
  it("reads coordinates and Google Maps links", () => {
    expect(parseLocation("30.0561, 31.3301")).toEqual({ lat: 30.0561, lng: 31.3301 });
    expect(parseLocation("https://www.google.com/maps/place/x/@30.05,31.33,17z")).toEqual({ lat: 30.05, lng: 31.33 });
    expect(parseLocation("https://maps.google.com/?q=29.96,31.25")).toEqual({ lat: 29.96, lng: 31.25 });
    expect(parseLocation("مدينة نصر")).toBeNull();
  });
  it("orders the run sheet by nearest next stop, unlocated last", () => {
    const a = { id: "a", latitude: 30.0, longitude: 31.0 };
    const b = { id: "b", latitude: 30.5, longitude: 31.5 };
    const c = { id: "c", latitude: 30.1, longitude: 31.1 };
    const x = { id: "x", latitude: null, longitude: null };
    expect(orderByNearest([b, x, c, a], { lat: 30, lng: 31 }).map((o) => o.id)).toEqual(["a", "c", "b", "x"]);
  });
  it("throttles location pings to once a minute unless moving", () => {
    const last = { lat: 30, lng: 31, at: 0 };
    expect(shouldSendPing(null, { lat: 30, lng: 31 }, 0)).toBe(true);
    expect(shouldSendPing(last, { lat: 30, lng: 31 }, 30_000)).toBe(false);
    expect(shouldSendPing(last, { lat: 30.002, lng: 31 }, 20_000)).toBe(true);
    expect(shouldSendPing(last, { lat: 30, lng: 31 }, 60_000)).toBe(true);
  });
});

describe("cash", () => {
  const rows = [
    { status: "delivered", cod_amount: 250, collected_amount: 250, settlement_id: null },
    { status: "delivered", cod_amount: 100, collected_amount: 90, settlement_id: null },
    { status: "delivered", cod_amount: 50, collected_amount: 50, settlement_id: "s1" },
    { status: "failed", cod_amount: 300, collected_amount: null, settlement_id: null },
    { status: "cancelled", cod_amount: 999, collected_amount: null, settlement_id: null },
  ];
  it("dashboard totals exclude cancelled orders from expected cash", () => {
    const s = summarizeOrders(rows);
    expect(s.expected).toBe(700);
    expect(s.collected).toBe(390);
    expect(s.successRate).toBe(75);
  });
  it("settlement covers unsettled delivered cash and failed parcels only", () => {
    expect(settlementPreview(rows)).toEqual({ deliveredCount: 2, returnCount: 1, stillOut: 0, expected: 340 });
    expect(settlementDifference(340, 330)).toBe(10);
    expect(settlementDifference(340, 345)).toBe(-5);
  });
});

describe("orders sheet import", () => {
  const couriers = new Map([["105", "courier-uuid"]]);
  const today = "2026-10-23";
  it("maps Arabic headers, phones, links and couriers", () => {
    const { orders, errors } = parseOrderRows([
      { "رقم الطلب": "A1", "اسم العميل": "محمد", "الموبايل": "1012345678", "العنوان": "مدينة نصر", "اللوكيشن": "30.05,31.33", "المبلغ": "1,250", "كود المندوب": 105 },
    ], { couriersByCode: couriers, today });
    expect(errors).toEqual([]);
    expect(orders[0]).toMatchObject({ ref: "A1", phone: "01012345678", latitude: 30.05, cod_amount: 1250, courier_id: "courier-uuid", scheduled_date: today });
  });
  it("rejects bad rows with their sheet row number", () => {
    const { orders, errors } = parseOrderRows([
      { "الاسم": "أ", "الهاتف": "12", "العنوان": "x" },
      { "الاسم": "ب", "الهاتف": "01012345678", "العنوان": "x", "كود المندوب": "999" },
      { "الاسم": "ج", "الهاتف": "01012345678", "العنوان": "x", "المبلغ": "-5" },
    ], { couriersByCode: couriers, today });
    expect(orders).toHaveLength(0);
    expect(errors.map((e) => e.row)).toEqual([2, 3, 4]);
  });
  it("flags duplicate order numbers and missing columns", () => {
    const dup = parseOrderRows([
      { "الاسم": "أ", "الهاتف": "01012345678", "العنوان": "x", "رقم الطلب": "7" },
      { "الاسم": "ب", "الهاتف": "01012345678", "العنوان": "x", "رقم الطلب": "7" },
    ], { couriersByCode: couriers, today, existingRefs: new Set() });
    expect(dup.errors[0]?.message).toContain("مكرر");
    expect(parseOrderRows([{ "foo": 1 }], { couriersByCode: couriers, today }).missingColumns).toEqual(["اسم العميل", "الهاتف", "العنوان"]);
  });
  it("reads Excel dates and never schedules in the past", () => {
    expect(parseSheetDate(46318)).toBe("2026-10-23");
    expect(parseSheetDate("25/10/2026")).toBe("2026-10-25");
    const { orders } = parseOrderRows([{ "الاسم": "أ", "الهاتف": "01012345678", "العنوان": "x", "التاريخ": "2026-10-01" }], { couriersByCode: couriers, today });
    expect(orders[0]?.scheduled_date).toBe(today);
  });
});
