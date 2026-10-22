import { describe, expect, it } from "vitest";
import { activeFilterCount, EMPTY_FILTERS, employeeRowFilter, filterEmployees, matchesQuery, NONE } from "../report-filters";

const emps = [
  { id: "a", full_name: "أحمد سمير", employee_code: "0045", phone: "01012345678", site_id: "s1", department_id: "d1", shift_id: "m", job_title: "عامل انتاج", manager_id: "c" },
  { id: "b", full_name: "منى عادل", employee_code: "EMP-0335", site_id: "s2", department_id: null, shift_id: "n", job_title: "محاسب", manager_id: "c" },
  { id: "c", full_name: "كريمة حسن", employee_code: "1001", site_id: "s1", department_id: "d2", shift_id: null, job_title: "مدير مصنع", manager_id: null },
];

describe("report filters", () => {
  it("searches by name ignoring hamza and taa marbuta", () => {
    expect(matchesQuery(emps[0]!, "احمد")).toBe(true);
    expect(matchesQuery(emps[2]!, "كريمه")).toBe(true);
    expect(matchesQuery(emps[0]!, "احمد عادل")).toBe(false);
  });

  it("searches by code with or without leading zeros / EMP prefix, and by phone", () => {
    expect(matchesQuery(emps[0]!, "45")).toBe(true);
    expect(matchesQuery(emps[0]!, "0045")).toBe(true);
    expect(matchesQuery(emps[1]!, "335")).toBe(true);
    expect(matchesQuery(emps[0]!, "0101234")).toBe(true);
  });

  it("combines branch, department, shift, job and manager", () => {
    const ids = (f: Partial<typeof EMPTY_FILTERS>) => filterEmployees(emps, { ...EMPTY_FILTERS, ...f }).map((e) => e.id);
    expect(ids({ siteId: "s1" })).toEqual(["a", "c"]);
    expect(ids({ siteId: "s1", departmentId: "d2" })).toEqual(["c"]);
    expect(ids({ departmentId: NONE })).toEqual(["b"]);
    expect(ids({ shiftId: NONE })).toEqual(["c"]);
    expect(ids({ jobTitle: "محاسب" })).toEqual(["b"]);
    expect(ids({ managerId: "c" })).toEqual(["a", "b"]);
  });

  it("keeps every row when no filter is set, even for unknown employees", () => {
    expect(employeeRowFilter(emps, EMPTY_FILTERS)("someone-else")).toBe(true);
    const keep = employeeRowFilter(emps, { ...EMPTY_FILTERS, siteId: "s2" });
    expect([keep("a"), keep("b"), keep("someone-else")]).toEqual([false, true, false]);
    expect(activeFilterCount({ ...EMPTY_FILTERS, q: "  ", siteId: "s1" })).toBe(1);
  });
});
