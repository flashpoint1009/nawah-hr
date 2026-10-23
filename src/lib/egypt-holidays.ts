// ============= Full file contents =============

/** Egyptian official holidays. National holidays are moved to the first Thursday on/after the date. */

export type EgyptHoliday = { month: number; day: number; name: string; shiftToThursday: boolean };

export const EGYPT_FIXED_HOLIDAYS: EgyptHoliday[] = [
  { month: 1, day: 7, name: "عيد الميلاد المجيد", shiftToThursday: false },
  { month: 1, day: 25, name: "عيد ثورة 25 يناير وعيد الشرطة", shiftToThursday: true },
  { month: 4, day: 25, name: "عيد تحرير سيناء", shiftToThursday: true },
  { month: 5, day: 1, name: "عيد العمال", shiftToThursday: true },
  { month: 6, day: 30, name: "ذكرى ثورة 30 يونيو", shiftToThursday: true },
  { month: 7, day: 23, name: "عيد ثورة 23 يوليو", shiftToThursday: true },
  { month: 10, day: 6, name: "عيد القوات المسلحة (6 أكتوبر)", shiftToThursday: true },
];

/**
 * Islamic (Hijri) holidays observed in Egypt, per Gregorian year.
 * Dates are the officially announced/expected dates; Egypt confirms exact
 * dates by moon sighting, so HR can adjust a row after import if needed.
 * Religious days are never moved to Thursday: Eid days are consecutive and the
 * announced dates are already the actual days off.
 */
export const EGYPT_HIJRI_HOLIDAYS: Record<number, Array<{ date: string; name: string }>> = {
  2025: [
    { date: "2025-03-30", name: "عيد الفطر المبارك (اليوم الأول)" },
    { date: "2025-03-31", name: "عيد الفطر المبارك (اليوم الثاني)" },
    { date: "2025-04-01", name: "عيد الفطر المبارك (اليوم الثالث)" },
    { date: "2025-06-06", name: "وقفة عرفات" },
    { date: "2025-06-07", name: "عيد الأضحى المبارك (اليوم الأول)" },
    { date: "2025-06-08", name: "عيد الأضحى المبارك (اليوم الثاني)" },
    { date: "2025-06-09", name: "عيد الأضحى المبارك (اليوم الثالث)" },
    { date: "2025-06-27", name: "رأس السنة الهجرية" },
    { date: "2025-09-05", name: "المولد النبوي الشريف" },
  ],
  2026: [
    { date: "2026-03-20", name: "عيد الفطر المبارك (اليوم الأول)" },
    { date: "2026-03-21", name: "عيد الفطر المبارك (اليوم الثاني)" },
    { date: "2026-03-22", name: "عيد الفطر المبارك (اليوم الثالث)" },
    { date: "2026-05-27", name: "وقفة عرفات" },
    { date: "2026-05-28", name: "عيد الأضحى المبارك (اليوم الأول)" },
    { date: "2026-05-29", name: "عيد الأضحى المبارك (اليوم الثاني)" },
    { date: "2026-05-30", name: "عيد الأضحى المبارك (اليوم الثالث)" },
    { date: "2026-06-17", name: "رأس السنة الهجرية" },
    { date: "2026-08-26", name: "المولد النبوي الشريف" },
  ],
  2027: [
    { date: "2027-03-10", name: "عيد الفطر المبارك (اليوم الأول)" },
    { date: "2027-03-11", name: "عيد الفطر المبارك (اليوم الثاني)" },
    { date: "2027-03-12", name: "عيد الفطر المبارك (اليوم الثالث)" },
    { date: "2027-05-17", name: "وقفة عرفات" },
    { date: "2027-05-18", name: "عيد الأضحى المبارك (اليوم الأول)" },
    { date: "2027-05-19", name: "عيد الأضحى المبارك (اليوم الثاني)" },
    { date: "2027-05-20", name: "عيد الأضحى المبارك (اليوم الثالث)" },
    { date: "2027-06-07", name: "رأس السنة الهجرية" },
    { date: "2027-08-15", name: "المولد النبوي الشريف" },
  ],
  2028: [
    { date: "2028-02-27", name: "عيد الفطر المبارك (اليوم الأول)" },
    { date: "2028-02-28", name: "عيد الفطر المبارك (اليوم الثاني)" },
    { date: "2028-02-29", name: "عيد الفطر المبارك (اليوم الثالث)" },
    { date: "2028-05-05", name: "وقفة عرفات" },
    { date: "2028-05-06", name: "عيد الأضحى المبارك (اليوم الأول)" },
    { date: "2028-05-07", name: "عيد الأضحى المبارك (اليوم الثاني)" },
    { date: "2028-05-08", name: "عيد الأضحى المبارك (اليوم الثالث)" },
    { date: "2028-05-26", name: "رأس السنة الهجرية" },
    { date: "2028-08-04", name: "المولد النبوي الشريف" },
  ],
  2029: [
    { date: "2029-02-15", name: "عيد الفطر المبارك (اليوم الأول)" },
    { date: "2029-02-16", name: "عيد الفطر المبارك (اليوم الثاني)" },
    { date: "2029-02-17", name: "عيد الفطر المبارك (اليوم الثالث)" },
    { date: "2029-04-25", name: "وقفة عرفات" },
    { date: "2029-04-26", name: "عيد الأضحى المبارك (اليوم الأول)" },
    { date: "2029-04-27", name: "عيد الأضحى المبارك (اليوم الثاني)" },
    { date: "2029-04-28", name: "عيد الأضحى المبارك (اليوم الثالث)" },
    { date: "2029-05-15", name: "رأس السنة الهجرية" },
    { date: "2029-07-24", name: "المولد النبوي الشريف" },
  ],
  2030: [
    { date: "2030-02-04", name: "عيد الفطر المبارك (اليوم الأول)" },
    { date: "2030-02-05", name: "عيد الفطر المبارك (اليوم الثاني)" },
    { date: "2030-02-06", name: "عيد الفطر المبارك (اليوم الثالث)" },
    { date: "2030-04-14", name: "وقفة عرفات" },
    { date: "2030-04-15", name: "عيد الأضحى المبارك (اليوم الأول)" },
    { date: "2030-04-16", name: "عيد الأضحى المبارك (اليوم الثاني)" },
    { date: "2030-04-17", name: "عيد الأضحى المبارك (اليوم الثالث)" },
    { date: "2030-05-04", name: "رأس السنة الهجرية" },
    { date: "2030-07-13", name: "المولد النبوي الشريف" },
  ],
};

/** Returns the first Thursday on or after the given YYYY-MM-DD date. */
export function nextThursday(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const add = (4 - d.getUTCDay() + 7) % 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

export function actualHolidayDate(isoDate: string, shift: boolean): string {
  return shift ? nextThursday(isoDate) : isoDate;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function egyptHolidaysFor(year: number) {
  const fixed = EGYPT_FIXED_HOLIDAYS.map((h) => {
    const official = `${year}-${pad(h.month)}-${pad(h.day)}`;
    const actual = actualHolidayDate(official, h.shiftToThursday);
    return {
      official,
      holiday_date: actual,
      name: actual !== official ? `${h.name} (مُرحّلة من ${official})` : h.name,
    };
  });

  const hijri = (EGYPT_HIJRI_HOLIDAYS[year] ?? []).map((h) => {
    const actual = h.date;
    return {
      official: h.date,
      holiday_date: actual,
      name: actual !== h.date ? `${h.name} (مُرحّلة من ${h.date})` : h.name,
    };
  });

  return [...fixed, ...hijri].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
}
