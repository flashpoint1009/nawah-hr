/** طريقة احتساب راتب الموظف */
export type PayBasis = "attendance" | "absence_only" | "fixed" | "hourly";

export const PAY_BASIS_LABELS: Record<PayBasis, string> = {
  attendance: "حسب الحضور (خصم غياب وتأخير)",
  absence_only: "خصم الغياب فقط (بدون تأخير)",
  fixed: "راتب ثابت (بدون خصومات حضور)",
  hourly: "بالساعة (حسب ساعات العمل الفعلية)",
};

/** يطبّق طريقة الاحتساب على خصومات الحضور */
export function applyPayBasis(basis: string | null | undefined, d: { absence: number; late: number }) {
  switch (basis) {
    case "fixed":
    case "hourly":
      return { absence: 0, late: 0 };
    case "absence_only":
      return { absence: d.absence, late: 0 };
    default:
      return d;
  }
}

/** ساعات العمل الفعلية من سجلات الحضور بعد خصم الاستراحة */
export function workedHours(logs: { check_in_at: string | null; check_out_at: string | null }[], breakMinutes = 0): number {
  let minutes = 0;
  for (const l of logs) {
    if (!l.check_in_at || !l.check_out_at) continue;
    const m = (new Date(l.check_out_at).getTime() - new Date(l.check_in_at).getTime()) / 60_000;
    if (m > 0) minutes += Math.max(0, m - breakMinutes);
  }
  return Math.round((minutes / 60) * 100) / 100;
}
