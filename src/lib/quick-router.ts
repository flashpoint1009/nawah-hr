/**
 * Quick Router for «مساعد نواة»: matches common questions to app screens
 * locally, so navigation requests never call the AI. Pure and browser-safe.
 */
export type QuickLink = { screen: string; to: string; search?: Record<string, string>; title: string; hint: string; keywords: string[] };

/** Initial dictionary — top 20 screens. `screen` is the screen-access key used for permission checks. */
export const QUICK_LINKS: QuickLink[] = [
  { screen: "/dashboard", to: "/dashboard", title: "مركز القيادة", hint: "ملخص الشركة اليوم", keywords: ["لوحه", "داشبورد", "مركز القياده", "الرئيسيه", "ملخص الشركه"] },
  { screen: "/inbox", to: "/inbox", title: "صندوق الطلبات", hint: "اعتماد ورفض الطلبات", keywords: ["صندوق الطلبات", "اعتماد", "موافقه", "الطلبات المعلقه", "اقرار", "inbox"] },
  { screen: "/employees", to: "/employees", title: "دليل الموظفين", hint: "ملفات الموظفين وإضافة موظف", keywords: ["الموظفين", "اضافه موظف", "موظف جديد", "ملف موظف", "دليل"] },
  { screen: "/departments", to: "/departments", title: "الأقسام والوظائف", hint: "الأقسام والمسميات", keywords: ["الاقسام", "قسم", "الوظائف", "مسمى وظيفي"] },
  { screen: "/org-chart", to: "/org-chart", title: "الهيكل التنظيمي", hint: "شجرة الشركة", keywords: ["الهيكل", "هيكل تنظيمي", "شجره"] },
  { screen: "/reporting-lines", to: "/reporting-lines", title: "من يدير من", hint: "المديرون المباشرون", keywords: ["مين يدير", "من يدير", "المدير المباشر", "خطوط الاداره"] },
  { screen: "/attendance", to: "/attendance", title: "الحضور اليومي", hint: "حضور وغياب اليوم", keywords: ["الحضور اليومي", "حضور النهارده", "حضور اليوم", "الغياب", "بصمه"] },
  { screen: "/attendance-report", to: "/attendance-report", title: "تقرير الحضور", hint: "تقرير فترة كاملة", keywords: ["تقرير الحضور", "تقرير الغياب", "تقرير التاخير", "كشف حضور"] },
  { screen: "/attendance-edit", to: "/attendance-edit", title: "تعديل الحضور", hint: "تصحيح بأثر رجعي", keywords: ["تعديل الحضور", "تصحيح بصمه", "نسي البصمه", "تعديل بصمه"] },
  { screen: "/attendance-import", to: "/attendance-import", title: "استيراد البصمة", hint: "رفع ملف جهاز البصمة", keywords: ["استيراد", "ملف البصمه", "جهاز البصمه", "رفع اكسيل"] },
  { screen: "/payroll", to: "/payroll", title: "مسير الرواتب", hint: "كشف الرواتب الشهري", keywords: ["الرواتب", "مسير", "كشف الرواتب", "المرتبات", "قسيمه"] },
  { screen: "payroll:insurance", to: "/payroll", title: "تقرير التأمينات والضرائب", hint: "داخل مسير الرواتب", keywords: ["التامينات", "الضرائب", "تامين اجتماعي"] },
  { screen: "payroll:bank", to: "/payroll", title: "التصدير البنكي", hint: "ملف تحويل البنك", keywords: ["البنك", "تحويل بنكي", "تصدير بنكي"] },
  { screen: "/advances", to: "/advances", title: "السلف والأقساط", hint: "السلف وخصمها", keywords: ["سلف", "سلفه", "اقساط", "قرض"] },
  { screen: "/end-of-service", to: "/end-of-service", title: "مكافأة نهاية الخدمة", hint: "حساب المستحقات", keywords: ["نهايه الخدمه", "مكافاه", "استقاله", "اخلاء طرف"] },
  { screen: "/reports", to: "/reports", title: "مركز التقارير", hint: "كل التقارير", keywords: ["التقارير", "تقرير", "reports"] },
  { screen: "/settings", to: "/settings", title: "إعدادات الشركة", hint: "كل إعدادات الشركة", keywords: ["الاعدادات", "اعدادات", "سياسه الشركه"] },
  { screen: "settings:shifts", to: "/settings", search: { tab: "shifts" }, title: "الورديات والمواقع", hint: "مواعيد العمل والفروع", keywords: ["شيفت", "الشيفتات", "ورديه", "الورديات", "مواعيد العمل", "المواقع"] },
  { screen: "settings:leave", to: "/settings", search: { tab: "leave" }, title: "الإجازات والعطلات", hint: "سياسة الإجازات", keywords: ["سياسه الاجازات", "العطلات", "الاجازات الرسميه", "رصيد الاجازات"] },
  { screen: "self:team", to: "/m", title: "فريقي وطلبات الإقرار", hint: "فريقك المباشر", keywords: ["فريقي", "فريقى", "موظفيني", "طلبات فريقي"] },
];

/** Arabic-friendly normalization: drop diacritics/tatweel, unify alef/ya/ta-marbuta/hamza forms. */
export function normalizeArabic(s: string): string {
  return s.toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ؤئ]/g, "ء")
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

/** Questions that need numbers/analysis must go to the AI even if they mention a screen. */
const ANALYTIC = ["مين", "كام", "اكتر", "اكثر", "اقل", "ليه", "لماذا", "لخص", "حلل", "قارن", "عدد", "متوسط", "نسبه", "مقارنه"];
const NAV = ["افتح", "روح", "وديني", "فين", "شاشه", "صفحه", "عايز", "عاوز", "اظهر", "رابط", "لينك"];

/** Returns up to `max` permitted links for a navigation-style question, or [] to fall through to the AI. */
export function matchQuickLinks(text: string, allowed: ReadonlySet<string>, max = 3): QuickLink[] {
  const q = ` ${normalizeArabic(text)} `;
  if (!q.trim()) return [];
  const words = q.trim().split(" ");
  const nav = NAV.some((w) => words.includes(w));
  if (!nav && ANALYTIC.some((w) => words.includes(w))) return [];
  const scored = QUICK_LINKS.filter((l) => allowed.has(l.screen)).map((l) => {
    let score = 0;
    for (const k of l.keywords) { const nk = normalizeArabic(k); if (q.includes(nk)) score = Math.max(score, nk.length); }
    return { l, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  // Short questions (≤5 words) or explicit navigation are treated as "take me there".
  if (!scored.length || (!nav && words.length > 5)) return [];
  return scored.slice(0, max).map((x) => x.l);
}
