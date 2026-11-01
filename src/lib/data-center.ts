// Master data center: which company tables the platform owner may inspect, fix or delete from.
export type DataTable = { key: string; label: string; columns: string[]; editable: string[]; order: string };

export const DATA_TABLES: DataTable[] = [
  { key: "profiles", label: "الموظفون", columns: ["id", "employee_code", "full_name", "job_title", "phone", "is_active"], editable: ["full_name", "job_title", "phone", "employee_code"], order: "employee_code" },
  { key: "hr_attendance", label: "الحضور", columns: ["id", "user_id", "date", "status", "check_in_at", "check_out_at"], editable: ["status"], order: "date" },
  { key: "hr_leave_requests", label: "الإجازات", columns: ["id", "user_id", "leave_type", "start_date", "end_date", "status"], editable: ["status"], order: "start_date" },
  { key: "hr_requests", label: "الأذونات والطلبات", columns: ["id", "user_id", "kind", "request_date", "status"], editable: ["status"], order: "request_date" },
  { key: "hr_advances", label: "السلف", columns: ["id", "user_id", "total_amount", "installments_count", "status"], editable: ["status"], order: "created_at" },
  { key: "hr_departments", label: "الأقسام", columns: ["id", "name", "code"], editable: ["name", "code"], order: "name" },
  { key: "hr_sites", label: "الفروع", columns: ["id", "name", "code", "is_active"], editable: ["name", "code"], order: "name" },
  { key: "hr_pending_punches", label: "بصمات معلقة", columns: ["id", "employee_code", "date", "check_in", "check_out"], editable: [], order: "date" },
  { key: "payroll_runs", label: "مسيرات الرواتب", columns: ["id", "period_start", "period_end", "status", "total_net"], editable: [], order: "period_start" },
];

export function findTable(key: string) {
  return DATA_TABLES.find((t) => t.key === key) ?? null;
}

/** Every master fix or delete must carry a clear written reason (min 10 characters). */
export function validReason(reason: string) {
  return reason.trim().length >= 10;
}

export function canEdit(table: string, field: string) {
  return !!findTable(table)?.editable.includes(field);
}
