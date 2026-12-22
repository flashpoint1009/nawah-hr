import { HR_ACCESS_ROLES } from "./role-rules";
import { REPORTS, type ReportType } from "./report-center";
import { routeFeature, type Entitlement } from "./subscription-rules";

export type AccessContext = { roles: readonly string[]; canApprove: boolean; isMaster?: boolean; blocked?: readonly string[] };
export type ScreenChoice = { key: string; label: string; group: string; boundary: "all" | "hr" | "approvals" | "dispatch" | "courier" | "admin" | "access"; feature?: Entitlement | undefined; parent?: string };
const hr = (key: string, label: string, group: string): ScreenChoice => ({ key, label, group, boundary: "hr" });
export const SCREEN_CHOICES: ScreenChoice[] = [
  { key: "self:attendance", label: "البصمة — حضور وانصراف", group: "خدماتي", boundary: "all", feature: "attendance" },
  { key: "self:report", label: "تقرير أيام حضوري", group: "خدماتي", boundary: "all", feature: "attendance" },
  { key: "self:requests", label: "طلباتي وتقديم طلب جديد", group: "خدماتي", boundary: "all" },
  { key: "self:pay", label: "راتبي وقسائمي", group: "خدماتي", boundary: "all", feature: "payroll" },
  { key: "self:team", label: "فريقي وطلبات الإقرار", group: "خدماتي", boundary: "approvals" },
  hr("/dashboard", "مركز القيادة", "الإدارة"),
  { key: "/inbox", label: "صندوق الطلبات والإقرار", group: "الإدارة", boundary: "approvals" },
  hr("/employees", "دليل الموظفين وملفاتهم", "الموظفون"),
  hr("/departments", "الأقسام والوظائف", "الموظفون"),
  hr("/org-chart", "الهيكل التنظيمي", "الموظفون"),
  hr("/reporting-lines", "من يدير من", "الموظفون"),
  hr("/attendance", "الحضور اليومي", "الحضور"),
  hr("/attendance-report", "تقرير الحضور", "الحضور"),
  hr("/attendance-edit", "تعديل الحضور بأثر رجعي", "الحضور"),
  hr("/attendance-import", "استيراد البصمة", "الحضور"),
  hr("/payroll", "مسير الرواتب", "الرواتب"),
  hr("/advances", "السلف والأقساط", "الرواتب"),
  hr("/end-of-service", "مكافأة نهاية الخدمة", "الرواتب"),
  { ...hr("payroll:insurance", "تقرير التأمينات والضرائب", "تقارير الرواتب"), parent: "/payroll", feature: "payroll" },
  { ...hr("payroll:bank", "التصدير البنكي", "تقارير الرواتب"), parent: "/payroll", feature: "payroll" },
  { ...hr("payroll:form1", "نموذج ١ — أجور العاملين", "تقارير الرواتب"), parent: "/payroll", feature: "payroll" },
  { ...hr("payroll:form2", "نموذج ٢ — الاشتراكات الشهرية", "تقارير الرواتب"), parent: "/payroll", feature: "payroll" },
  hr("/reports", "مركز التقارير", "التقارير"),
  ...Object.entries(REPORTS).map(([key, value]): ScreenChoice => ({ ...hr(`report:${key}`, value.title, "التقارير"), parent: "/reports", feature: key === "attendance" ? "advanced_reports" : key === "payroll" ? "payroll" : key === "advances" ? "advances" : undefined })),
  { key: "/delivery", label: "لوحة التوصيل والتسويات والخريطة", group: "التوصيل", boundary: "dispatch", feature: "courier" },
  { key: "/courier", label: "توصيلاتي", group: "التوصيل", boundary: "courier", feature: "courier" },
  { key: "/tasks", label: "المهام والتكليفات", group: "التشغيل", boundary: "all", feature: "tasks" },
  { key: "/sales", label: "المبيعات والزيارات", group: "التشغيل", boundary: "all", feature: "sales" },
  { key: "/forms", label: "النماذج والموافقات", group: "التشغيل", boundary: "all", feature: "forms" },
  { ...hr("settings:tasks", "حدود المهام اليومية", "الإعدادات"), parent: "/settings", feature: "tasks" },
  hr("/settings", "إعدادات الشركة", "الإعدادات"),
  ...[["attendance", "الحضور والتأخير"], ["shifts", "الورديات والمواقع"], ["penalties", "الجزاءات والخصومات"], ["leave", "الإجازات والعطلات"], ["salary", "الرواتب والخطط"], ["devices", "الأجهزة"]].map(([key, label]): ScreenChoice => ({ ...hr(`settings:${key}`, label ?? "", "الإعدادات"), parent: "/settings", feature: key === "salary" ? "payroll" : undefined })),
  { key: "settings:access", label: "إدارة الأدوار والصلاحيات", group: "الإعدادات", boundary: "access", parent: "/settings" },
  { key: "/companies", label: "الشركات وطلبات الديمو", group: "إدارة النظام", boundary: "admin" },
];

/** The company owner runs their own company: a per-user screen list never locks the owner out. */
export function isCompanyOwner(roles: readonly string[]): boolean {
  return roles.includes("company_admin");
}

export function canManageScreens(roles: readonly string[], isMaster = false): boolean {
  return isMaster && roles.includes("admin");
}

/** Company HR leaders distribute screens to their staff, inside the ceiling master sets per company. */
export function canDistributeScreens(roles: readonly string[], isMaster = false): boolean {
  return canManageScreens(roles, isMaster) || roles.some((r) => r === "company_admin" || r === "hr_manager");
}

/** Screens only master may grant; company HR can never hand them out. */
export const MASTER_ONLY_SCREENS = ["settings:access", "/companies"] as const;
export const masterOnlyScreen = (key: string) => (MASTER_ONLY_SCREENS as readonly string[]).includes(key);

export type ScreenTemplate = { id: string; label: string; hint: string; pick: (c: ScreenChoice) => boolean };
const reportKeys = (c: ScreenChoice) => c.key === "/reports" || c.key.startsWith("report:");
export const SCREEN_TEMPLATES: ScreenTemplate[] = [
  { id: "employee", label: "موظف", hint: "يبصم ويطلب فقط", pick: (c) => ["self:attendance", "self:report", "self:requests", "self:pay"].includes(c.key) },
  { id: "manager", label: "مدير مباشر", hint: "يبصم ويطلب ويوافق على طلبات فريقه", pick: (c) => c.group === "خدماتي" || c.key === "/inbox" },
  { id: "specialist", label: "أخصائي موارد", hint: "الموظفون والحضور والطلبات دون الرواتب والإعدادات", pick: (c) => c.group === "خدماتي" || ["/inbox", "/employees", "/departments", "/org-chart", "/reporting-lines", "/attendance", "/attendance-report", "/attendance-import"].includes(c.key) },
  { id: "gm", label: "مدير عام", hint: "لوحة الرئيس والتقارير المركزية", pick: (c) => c.group === "خدماتي" || ["/dashboard", "/inbox", "/org-chart", "/attendance-report"].includes(c.key) || reportKeys(c) },
];

export function withinRole(choice: ScreenChoice, ctx: AccessContext): boolean {
  const isHr = ctx.roles.some((r) => HR_ACCESS_ROLES.includes(r as typeof HR_ACCESS_ROLES[number]));
  switch (choice.boundary) {
    case "all": return true;
    case "hr": return isHr;
    case "approvals": return ctx.canApprove;
    case "dispatch": return ctx.roles.some((r) => ["admin", "company_admin", "delivery_manager"].includes(r));
    case "courier": return ctx.roles.includes("courier");
    case "admin": return canManageScreens(ctx.roles, ctx.isMaster);
    case "access": return canDistributeScreens(ctx.roles, ctx.isMaster);
  }
}

/** Why a screen is or is not reachable, in the order the app explains it: role boundary, then the company package, then the screen granted to this user, then the parent screen. */
export type ScreenGateReason = "allowed" | "role" | "plan" | "selection" | "parent";
export type ScreenGate = { allowed: boolean; reason: ScreenGateReason; feature?: Entitlement };

/**
 * Separates a package gap from a permission gap: a company whose package lacks a feature gets
 * reason "plan" (with the missing entitlement), while a user whose role or granted screens
 * exclude the screen gets "role" or "selection". The route guard reads this so a package gap
 * never reads as a permissions problem.
 */
export function screenGateReason(key: string, ctx: AccessContext, selected: readonly string[] | null, hasFeature: (f: Entitlement) => boolean = () => true): ScreenGate {
  const choice = SCREEN_CHOICES.find((c) => c.key === key);
  if (!choice || !withinRole(choice, ctx)) return { allowed: false, reason: "role" };
  if (!ctx.isMaster && ctx.blocked?.includes(key)) return { allowed: false, reason: "role" };
  const feature = choice.feature ?? (key.startsWith("/") ? routeFeature(key) : null);
  if (feature && !hasFeature(feature)) return { allowed: false, reason: "plan", feature };
  // The company owner (مدير الشركة) is limited by role and company ceiling only, never by a per-user screen list.
  if (selected !== null && !isCompanyOwner(ctx.roles) && !selected.includes(key)) return { allowed: false, reason: "selection" };
  if (choice.parent) {
    const parent = screenGateReason(choice.parent, ctx, selected, hasFeature);
    if (!parent.allowed) return parent.reason === "plan" ? parent : { allowed: false, reason: "parent" };
  }
  return { allowed: true, reason: "allowed" };
}

export function screenAllowed(key: string, ctx: AccessContext, selected: readonly string[] | null, hasFeature: (f: Entitlement) => boolean = () => true): boolean {
  return screenGateReason(key, ctx, selected, hasFeature).allowed;
}

export function screenForPath(path: string): string | null {
  if (path.startsWith("/payslip/")) return "self:pay";
  if (path.startsWith("/employees/")) return "/employees";
  const aliases: Record<string, string> = { "/sites": "settings:shifts", "/shifts": "settings:shifts", "/devices": "settings:devices", "/holidays": "settings:leave", "/statutory": "settings:salary", "/pay-plans": "settings:salary", "/hr-permissions": "settings:access" };
  return aliases[path] ?? (SCREEN_CHOICES.some((c) => c.key === path) ? path : null);
}

export const reportScreen = (type: ReportType) => `report:${type}`;