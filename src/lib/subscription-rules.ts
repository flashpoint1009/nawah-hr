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
/** Optional business modules a system admin switches on per company, on top of the package. */
export const MODULE_LABELS = {
  courier: "توصيل الطلبات والتحصيل",
  tasks: "المهام والتكليفات",
  sales: "المبيعات والزيارات",
  forms: "النماذج والموافقات المخصصة",
} as const;
export type ModuleKey = keyof typeof MODULE_LABELS;
export const ALL_MODULES = Object.keys(MODULE_LABELS) as ModuleKey[];
export type Entitlement = PlanFeature | ModuleKey;
export const ALL_ENTITLEMENTS: Entitlement[] = [...ALL_FEATURES, ...ALL_MODULES];
export const ENTITLEMENT_LABELS: Record<Entitlement, string> = { ...FEATURE_LABELS, ...MODULE_LABELS };
export function isModuleKey(v: string): v is ModuleKey {
  return (ALL_MODULES as string[]).includes(v);
}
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
export function routeFeature(path: string): Entitlement | undefined {
  if (path === "/tasks") return "tasks";
  if (path === "/sales") return "sales";
  if (path === "/forms") return "forms";
  if (path === "/delivery" || path === "/courier") return "courier";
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
/**
 * What the app tells a company when a screen is blocked by its package rather than by the user's role:
 * name the package it is on, say the feature is not included, and point at the existing pricing page.
 */
export function packageGateMessage(feature: Entitlement, planName: string | null | undefined) {
  const label = ENTITLEMENT_LABELS[feature];
  const plan = (planName ?? "").trim();
  return {
    title: plan ? `${label} غير مشمولة في باقة ${plan}` : `${label} غير مشمولة في باقتك الحالية`,
    body: plan
      ? "الباقة الحالية لا تشمل هذه الميزة. قارن الباقات واطلب الترقية، أو تواصل مع إدارة نواة لتفعيل باقة تشملها."
      : "الشركة غير مرتبطة بباقة نشطة. قارن الباقات واطلب الترقية، أو تواصل مع إدارة نواة لتفعيل الباقة.",
  };
}
