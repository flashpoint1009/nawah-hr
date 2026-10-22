import { describe, expect, it } from "vitest";
import { buildAttendanceRows, buildCodeMap, cairoOffset, normalizeCode, pairPunches, parsePunchSheet, toHmTime, toIsoDate } from "../biometric-import";

describe("biometric import", () => {
  it("normalizes employee codes", () => {
    expect(normalizeCode("EMP-0045")).toBe("45");
    expect(normalizeCode("0045.0")).toBe("45");
    expect(normalizeCode(106)).toBe("106");
  });

  it("converts excel serial dates and day-fraction times", () => {
    expect(toIsoDate(45992)).toBe("2025-12-01"); // excel serial day
    expect(toIsoDate("2026-10-05")).toBe("2026-10-05");
    expect(toIsoDate("5/10/2026")).toBe("2026-10-05");
    expect(toHmTime(0.375)).toBe("09:00"); // 9/24
    expect(toHmTime("17:30")).toBe("17:30");
    expect(toHmTime("25:00")).toBeNull();
  });

  it("parses a sheet with an Arabic header and reports bad rows", () => {
    const { punches, errors } = parsePunchSheet([
      ["كود الموظف", "التاريخ", "الوقت"],
      ["EMP-45", "2026-10-01", "08:05"],
      ["45", "2026-10-01", "17:10"],
      ["", "2026-10-01", "17:10"],
    ]);
    expect(punches.map((p) => [p.code, p.time])).toEqual([["45", "08:05"], ["45", "17:10"]]);
    expect(errors.length).toBe(1);
  });

  it("throws when the header is missing", () => {
    expect(() => parsePunchSheet([["a", "b"]])).toThrow("كود الموظف");
  });

  it("pairs first/last punches per day and skips exact duplicates", () => {
    const { days, duplicatesSkipped } = pairPunches([
      { code: "45", date: "2026-10-01", time: "17:10", row: 3 },
      { code: "45", date: "2026-10-01", time: "08:05", row: 2 },
      { code: "45", date: "2026-10-01", time: "08:05", row: 4 },
      { code: "45", date: "2026-10-02", time: "08:00", row: 5 },
    ]);
    expect(duplicatesSkipped).toBe(1);
    expect(days).toEqual([
      { code: "45", date: "2026-10-01", check_in: "08:05", check_out: "17:10", punches: 2 },
      { code: "45", date: "2026-10-02", check_in: "08:00", check_out: null, punches: 1 },
    ]);
  });

  it("builds attendance rows only for matched codes and skips recorded days", () => {
    const map = new Map([["45", "u1"]]);
    const existing = new Set(["u1|2026-10-02"]);
    const { rows, unmatchedCodes, alreadyRecorded, pending } = buildAttendanceRows(
      [
        { code: "45", date: "2026-10-01", check_in: "08:05", check_out: "17:10", punches: 2 },
        { code: "45", date: "2026-10-02", check_in: "08:00", check_out: null, punches: 1 },
        { code: "99", date: "2026-10-01", check_in: "09:00", check_out: null, punches: 1 },
      ],
      map,
      "t1",
      existing,
    );
    expect(rows).toEqual([
      {
        tenant_id: "t1",
        user_id: "u1",
        date: "2026-10-01",
        status: "present",
        check_in_at: "2026-10-01T08:05:00+03:00",
        check_out_at: "2026-10-01T17:10:00+03:00",
        source: "biometric_import",
      },
    ]);
    expect(unmatchedCodes).toEqual(["99"]);
    expect(alreadyRecorded).toBe(1);
    // fingerprints of an unknown employee are kept, not dropped
    expect(pending).toEqual([{ code: "99", date: "2026-10-01", check_in: "09:00", check_out: null, punches: 1 }]);
  });

  it("reads the fingerprint device export: No. + combined Date/Time with ص/م", () => {
    const { punches, errors } = parsePunchSheet([
      ["Department", "Name", "No.", "Date/Time", "Location ID", "ID Number", "VerifyCode", "CardNo"],
      ["OUR COMPANY", "45", "45", "14/10/2026 08:44:00 Õ", "101", "", "FP", ""],
      ["OUR COMPANY", "45", "45", "14/10/2026 04:33:37 ã", "101", "", "FP", ""],
      ["OUR COMPANY", "2008", "2008", "21/10/2026 12:10:00 ص", "102", "", "FACE", ""],
      ["OUR COMPANY", "2008", "2008", "21/10/2026 12:30:00 م", "102", "", "FACE", ""],
    ]);
    expect(errors).toEqual([]);
    expect(punches.map((p) => [p.code, p.date, p.time])).toEqual([
      ["45", "2026-10-14", "08:44"],
      ["45", "2026-10-14", "16:33"],
      ["2008", "2026-10-21", "00:10"],
      ["2008", "2026-10-21", "12:30"],
    ]);
  });

  it("converts 12-hour times with English and Arabic markers", () => {
    expect(toHmTime("05:09 PM")).toBe("17:09");
    expect(toHmTime("12:05 AM")).toBe("00:05");
    expect(toHmTime("07:58:07 ص")).toBe("07:58");
    expect(toHmTime("13:00 م")).toBeNull();
  });

  it("matches the plain employee code before a prefixed duplicate", () => {
    const { map, ambiguous } = buildCodeMap([
      { id: "plain", employee_code: "335" },
      { id: "prefixed", employee_code: "EMP-0335" },
      { id: "a", employee_code: "EMP-0007" },
      { id: "b", employee_code: "EMP-007" },
    ]);
    expect(map.get("335")).toBe("plain");
    expect(map.has("7")).toBe(false);
    expect(ambiguous).toEqual(["7"]);
  });

  it("uses Cairo summer time until late October and winter time after", () => {
    expect(cairoOffset("2026-10-21")).toBe("+03:00");
    expect(cairoOffset("2026-12-01")).toBe("+02:00");
  });
});
