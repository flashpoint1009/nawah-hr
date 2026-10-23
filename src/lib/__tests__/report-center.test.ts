import { describe, expect, it } from "vitest";
import { columnTotals, defaultColumns, parseSavedConfig, sheetRows, visibleColumns } from "../report-center";

describe("report center", () => {
  it("employees report starts with code, name, department, branch", () => {
    expect(defaultColumns("employees")).toEqual(["code", "name", "department", "site"]);
  });

  it("drops salary columns when pay is hidden and keeps catalog order", () => {
    const cols = visibleColumns("employees", ["base_salary", "name", "code"], false).map((c) => c.key);
    expect(cols).toEqual(["code", "name"]);
    expect(visibleColumns("employees", ["base_salary", "code"], true).map((c) => c.key)).toEqual(["code", "base_salary"]);
  });

  it("totals sum numeric columns only", () => {
    const cols = visibleColumns("attendance", ["name", "late_minutes", "absent"], true);
    const rows = [{ name: "أ", late_minutes: 50, absent: 1 }, { name: "ب", late_minutes: 12.5, absent: 0 }];
    expect(columnTotals(rows, cols)).toEqual({ name: null, absent: 1, late_minutes: 62.5 });
    expect(sheetRows(rows, cols).at(-1)).toEqual(["الإجمالي (2)", 1, 62.5]);
  });

  it("saved config ignores unknown columns and falls back to defaults", () => {
    expect(parseSavedConfig("employees", { columns: ["bogus"] }).columns).toEqual(defaultColumns("employees"));
    expect(parseSavedConfig("employees", { columns: ["phone", "x"], filters: { siteId: "s1", n: 3 } })).toEqual({ columns: ["phone"], filters: { siteId: "s1" }, extra: {} });
  });
});
