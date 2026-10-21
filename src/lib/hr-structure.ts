export type StructureDepartment = { id: string; name: string; parent_department_id?: string | null };
export type StructureJob = { id: string; name: string; department_id: string | null };
export type StructureEmployee = {
  id: string; full_name: string | null; employee_code: string | null;
  department: string | null; job_title: string | null;
};
export type StructureGroup = {
  id: string; name: string; registered: boolean;
  jobs: { id: string; name: string; registered: boolean; employees: StructureEmployee[] }[];
  employeeCount: number;
  parent_department_id?: string | null;
};

/** Profile department is authoritative; a job's department must never move a person. */
export function buildHrStructure(departments: StructureDepartment[], jobs: StructureJob[], employees: StructureEmployee[]): StructureGroup[] {
  const groups: StructureGroup[] = departments.map((d) => ({
    id: d.id, name: d.name, registered: true, employeeCount: 0, parent_department_id: d.parent_department_id ?? null,
    jobs: jobs.filter((j) => j.department_id === d.id).map((j) => ({
      id: j.id, name: j.name, registered: true, employees: [],
    })),
  }));
  const unassignedJobs = jobs.filter((j) => !departments.some((d) => d.id === j.department_id));
  if (unassignedJobs.length) groups.push({ id: "unassigned", name: "بدون إدارة", registered: false, employeeCount: 0,
    jobs: unassignedJobs.map((j) => ({ id: j.id, name: j.name, registered: true, employees: [] })) });
  for (const employee of employees) {
    const departmentName = employee.department?.trim() || "بدون إدارة";
    let group = groups.find((d) => d.name.trim() === departmentName);
    if (!group) {
      group = { id: `department:${departmentName}`, name: departmentName, registered: false, jobs: [], employeeCount: 0 };
      groups.push(group);
    }
    const jobName = employee.job_title?.trim() || "بدون مسمى وظيفي";
    let job = group.jobs.find((j) => j.name.trim() === jobName);
    if (!job) {
      job = { id: `job:${group.id}:${jobName}`, name: jobName, registered: false, employees: [] };
      group.jobs.push(job);
    }
    job.employees.push(employee);
    group.employeeCount += 1;
  }
  return groups;
}

export function canParentDepartment(departments: StructureDepartment[], id: string, parentId: string): boolean {
  const visited = new Set<string>([id]);
  let current: string | null | undefined = parentId;
  while (current) {
    if (visited.has(current)) return false;
    visited.add(current);
    const department = departments.find((d) => d.id === current);
    if (!department) return false;
    current = department.parent_department_id;
  }
  return true;
}

export function orderDepartmentHierarchy(groups: StructureGroup[]) {
  const result: { group: StructureGroup; ancestors: string[] }[] = [];
  const seen = new Set<string>();
  const visit = (group: StructureGroup, ancestors: string[]) => {
    if (seen.has(group.id)) return;
    seen.add(group.id);
    result.push({ group, ancestors });
    groups.filter((g) => g.parent_department_id === group.id).forEach((child) => visit(child, [...ancestors, group.id]));
  };
  groups.filter((g) => !groups.some((p) => p.id === g.parent_department_id)).forEach((g) => visit(g, []));
  groups.forEach((g) => visit(g, []));
  return result;
}