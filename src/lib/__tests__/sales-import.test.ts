import { describe, expect, it } from "vitest";
import { reviewCustomerRows, routeSummary } from "../sales-import";

describe("sales customer import", () => {
  it("reads Arabic headers and keeps the route and rep code", () => {
    const [r] = reviewCustomerRows([{ "اسم العميل": " سوبر ماركت النور ", "الهاتف": "0100 123 4567", "العنوان": "شبرا", "خط السير": "خط الأحد", "كود المندوب": "E010" }]);
    expect(r?.customer).toEqual({ row: 2, name: "سوبر ماركت النور", phone: "01001234567", address: "شبرا", route_name: "خط الأحد", rep_code: "E010" });
  });
  it("requires a rep code", () => {
    expect(reviewCustomerRows([{ "اسم العميل": "صيدلية", "الهاتف": "1" }])[0]?.error).toBe("كود المندوب مطلوب");
  });
  it("flags the same customer twice in one file", () => {
    const rows = reviewCustomerRows([{ "اسم العميل": "محل أ", "الهاتف": "1", "كود المندوب": "E1" }, { "اسم العميل": "محل أ", "الهاتف": "1", "كود المندوب": "E2" }]);
    expect(rows[1]?.error).toBe("مكرر في الملف");
  });
  it("flags a customer already in the company", () => {
    const rows = reviewCustomerRows([{ "اسم العميل": "محل أ", "الهاتف": "1", "كود المندوب": "E1" }], [{ name: "محل أ", phone: "1" }]);
    expect(rows[0]?.error).toBe("العميل مسجل بالفعل");
  });
  it("counts customers per route", () => {
    const ok = reviewCustomerRows([
      { "اسم العميل": "أ أ", "خط السير": "الأحد", "كود المندوب": "E1" },
      { "اسم العميل": "ب ب", "خط السير": "الأحد", "كود المندوب": "E1" },
      { "اسم العميل": "ج ج", "كود المندوب": "E1" },
    ]).flatMap((r) => (r.customer ? [r.customer] : []));
    expect(routeSummary(ok)).toEqual([{ route: "الأحد", customers: 2 }, { route: "بدون خط سير", customers: 1 }]);
  });
});
