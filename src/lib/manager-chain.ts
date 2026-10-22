export type ManagerLink = { id: string; manager_id: string | null };

/**
 * A manager must never be one of the employee's own reports (direct or
 * indirect) — that would create a circular reporting line and break approval
 * chains. Walks up from the proposed manager; if we reach the employee, the
 * assignment is a cycle and is rejected.
 */
export function canAssignManager(links: ManagerLink[], employeeId: string, managerId: string | null): boolean {
  if (!managerId) return true;
  if (managerId === employeeId) return false;
  const byId = new Map(links.map((l) => [l.id, l.manager_id]));
  const visited = new Set<string>([employeeId]);
  let current: string | null | undefined = managerId;
  while (current) {
    if (visited.has(current)) return false;
    visited.add(current);
    current = byId.get(current);
  }
  return true;
}
