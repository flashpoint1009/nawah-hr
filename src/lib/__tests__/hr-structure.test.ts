import { describe, expect, it } from "vitest";
import { buildHrStructure, canParentDepartment, orderDepartmentHierarchy } from "../hr-structure";

const departments = [{ id: "sales", name: "المبيعات" }, { id: "finance", name: "الحسابات" }];
const jobs = [{ id: "rep", name: "مندوب", department_id: "sales" }, { id: "accountant", name: "محاسب", department_id: "finance" }];
describe("HR department/job structure", () => {
  it("offers only the selected department's employees as head candidates, not child departments or matching jobs elsewhere", () => {
    const deps = [...departments, { id: "child", name: "الفرع", parent_department_id: "sales" }];
    const groups = buildHrStructure(deps, jobs, [
      { id: "sales-person", full_name: "أ", employee_code: null, department: " المبيعات ", job_title: "مندوب" },
      { id: "finance-person", full_name: "ب", employee_code: null, department: "الحسابات", job_title: "مندوب" },
      { id: "child-person", full_name: "ج", employee_code: null, department: "الفرع", job_title: "مندوب" },
      { id: "unassigned-person", full_name: "د", employee_code: null, department: null, job_title: null },
    ]);
    const candidates = groups.find((group) => group.id === "sales")?.jobs.flatMap((job) => job.employees) ?? [];
    expect(candidates.map((employee) => employee.id)).toEqual(["sales-person"]);
  });
  it("orders a child department under its parent and retains the full ancestry", () => {
    const deps = [{ id: "child", name: "فرع", parent_department_id: "sales" }, ...departments];
    const ordered = orderDepartmentHierarchy(buildHrStructure(deps, jobs, []));
    expect(ordered.map((x) => x.group.id)).toEqual(["sales", "child", "finance"]);
    expect(ordered[1]!.ancestors).toEqual(["sales"]);
  });
  it("rejects assigning a department to itself", () => {
    expect(canParentDepartment(departments, "sales", "sales")).toBe(false);
  });
  it("rejects a descendant as parent to prevent circular links", () => {
    const deps = [...departments, { id: "child", name: "فرع", parent_department_id: "sales" }];
    expect(canParentDepartment(deps, "sales", "child")).toBe(false);
    expect(canParentDepartment(deps, "child", "finance")).toBe(true);
  });
  it("places employees under their department and job", () => {
    const groups = buildHrStructure(departments, jobs, [{ id: "1", full_name: "موظف", employee_code: "312", department: "المبيعات", job_title: "مندوب" }]);
    expect(groups[0]!.jobs[0]!.employees.map((e) => e.id)).toEqual(["1"]);
    expect(groups[0]!.employeeCount).toBe(1);
    expect(groups[1]!.jobs[0]!.employees).toEqual([]);
  });
  it("preserves an employee's actual department even if the job belongs elsewhere", () => {
    const groups = buildHrStructure(departments, jobs, [{ id: "2", full_name: "موظف", employee_code: null, department: "الحسابات", job_title: "مندوب" }]);
    expect(groups[0]!.employeeCount).toBe(0);
    expect(groups[1]!.jobs.find((j) => j.name === "مندوب")?.employees.map((e) => e.id)).toEqual(["2"]);
  });
  it("keeps unassigned and unregistered employees visible exactly once", () => {
    const employees = [
      { id: "3", full_name: "أ", employee_code: null, department: null, job_title: null },
      { id: "4", full_name: "ب", employee_code: null, department: "إدارة قديمة", job_title: "وظيفة قديمة" },
    ];
    const groups = buildHrStructure(departments, jobs, employees);
    expect(groups.flatMap((d) => d.jobs.flatMap((j) => j.employees.map((e) => e.id)))).toEqual(["3", "4"]);
    expect(groups.find((d) => d.name === "بدون إدارة")?.jobs[0]!.name).toBe("بدون مسمى وظيفي");
  });
});