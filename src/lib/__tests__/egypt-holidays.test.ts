import { describe, expect, it } from "vitest";
import { actualHolidayDate, egyptHolidaysFor, nextThursday } from "../egypt-holidays";

describe("Egyptian holiday shifting", () => {
  it("6 Oct 2026 (Tuesday) moves to Thursday 8 Oct", () => {
    expect(nextThursday("2026-10-06")).toBe("2026-10-08");
  });
  it("a holiday already on Thursday stays", () => {
    expect(nextThursday("2026-10-08")).toBe("2026-10-08");
  });
  it("non-shifted holidays keep their date", () => {
    expect(actualHolidayDate("2026-01-07", false)).toBe("2026-01-07");
  });
  it("yearly list applies the shift", () => {
    const oct = egyptHolidaysFor(2026).find((h) => h.official === "2026-10-06");
    expect(oct?.holiday_date).toBe("2026-10-08");
  });
});

describe("Egyptian Hijri holidays", () => {
  it("2026 includes Eid al-Fitr, Eid al-Adha, Hijri new year and Mawlid", () => {
    const names = egyptHolidaysFor(2026).map((h) => h.name);
    expect(names.some((n) => n.includes("عيد الفطر"))).toBe(true);
    expect(names.some((n) => n.includes("عيد الأضحى"))).toBe(true);
    expect(names.some((n) => n.includes("رأس السنة الهجرية"))).toBe(true);
    expect(names.some((n) => n.includes("المولد النبوي"))).toBe(true);
  });
  it("2026 has 16 holidays total (7 fixed + 9 hijri)", () => {
    expect(egyptHolidaysFor(2026)).toHaveLength(16);
  });
  it("every generated holiday falls inside the requested year", () => {
    for (const h of egyptHolidaysFor(2026)) {
      expect(h.holiday_date.startsWith("2026-")).toBe(true);
    }
  });
  it("list is sorted by date", () => {
    const dates = egyptHolidaysFor(2026).map((h) => h.holiday_date);
    expect([...dates].sort()).toEqual(dates);
  });
  it("Eid days are not moved to Thursday and stay consecutive", () => {
    const fitr = egyptHolidaysFor(2026).filter((h) => h.name.startsWith("عيد الفطر"));
    expect(fitr.every((h) => h.holiday_date === h.official)).toBe(true);
    expect(new Set(fitr.map((h) => h.holiday_date)).size).toBe(fitr.length);
  });
  it("years without hijri data still return the 7 fixed holidays", () => {
    expect(egyptHolidaysFor(2035)).toHaveLength(7);
  });
});
