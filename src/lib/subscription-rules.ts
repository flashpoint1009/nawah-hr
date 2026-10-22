export const FEATURE_LABELS = {
  attendance: "تسجيل الحضور والانصراف",
  missions: "متابعة المأموريات",
  permissions: "الأذونات والموافقات",
  notifications: "إشعارات التطبيق والموبايل",
  leaves: "الإجازات وأرصدتها",
  overtime: "طلبات العمل الإضافي",
  payroll: "مسير الرواتب وقسائم الموظفين",
  advances: "السلف والأقساط",
  pay_plans: "خطط الأجور والبدلات والخصومات",
  advanced_reports: "تقارير الحضور المتقدمة والتصدير",
  clearance: "إخلاء الطرف ونهاية الخدمة",
} as const;
export type PlanFeature = keyof typeof FEATURE_LABELS;
export const ALL_FEATURES = Object.keys(FEATURE_LABELS) as PlanFeature[];
export function featuresForLimit(limit: number): PlanFeature[] {
  const basic: PlanFeature[] = ["attendance", "missions", "permissions", "notifications"];
  if (limit === 25) return basic;
  if (limit === 100) return [...basic, "leaves", "overtime", "payroll"];
  if (limit === 250) return [...ALL_FEATURES];
  return [];
}
export function requestFeature(kind: string): PlanFeature {
  if (kind === "mission") return "missions";
  if (kind === "permission") return "permissions";
  if (kind === "overtime") return "overtime";
  if (kind === "advance") return "advances";
  if (kind === "clearance") return "clearance";
  return "leaves";
}
export function routeFeature(path: string): PlanFeature | undefined {
  if (path === "/payroll" || path.startsWith("/payslip/")) return "payroll";
  if (path === "/pay-plans") return "pay_plans";
  if (path === "/advances") return "advances";
  if (path === "/attendance-report") return "advanced_reports";
  if (path === "/end-of-service") return "clearance";
  if (path === "/statutory") return "payroll";
  return undefined;
}
export function canReceivePlanNotification(limit: number | null, roles: readonly string[]): boolean {
  return limit != null && (limit !== 25 || roles.includes("company_admin"));
}