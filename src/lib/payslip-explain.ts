import { sheetRow, type SheetEntry } from "./payroll-sheet";

export type ExplainStep = { label: string; formula: string; value: number };

const n = (v: unknown) => Number(v ?? 0) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Working minutes per day used to price a late minute: day value ÷ (8 hours × 60). */
export const WORKDAY_MINUTES = 480;

/**
 * "How was this payslip calculated?" — human-readable steps with the entry's own numbers.
 * Only non-zero items are listed; the order follows the payroll engine:
 * gross → day value → unpaid days → lateness → insurance → tax → net.
 */
export function payslipExplain(entry: SheetEntry): ExplainStep[] {
  const c = sheetRow(entry);
  const gross = c.basic;
  if (gross <= 0) return [];
  const dayValue = r2(gross / 30);
  const steps: ExplainStep[] = [
    { label: "المرتب الشهري الإجمالي", formula: "الأساسي + غير الخاضع للضريبة", value: gross },
    { label: "قيمة اليوم", formula: "الإجمالي ÷ 30 يومًا", value: dayValue },
  ];

  const unpaid = n(entry.unpaid_days);
  if (unpaid > 0 && c.absence > 0) {
    steps.push({ label: "خصم الأيام غير المدفوعة", formula: `${unpaid.toLocaleString("ar-EG")} يوم × قيمة اليوم`, value: c.absence });
  }

  if (c.late > 0) {
    const minuteValue = dayValue / WORKDAY_MINUTES;
    const charged = Math.round(c.late / minuteValue);
    steps.push({
      label: "خصم التأخير والانصراف المبكر",
      formula: `${charged.toLocaleString("ar-EG")} دقيقة خاضعة (بعد السماح) × قيمة الدقيقة`,
      value: c.late,
    });
  }

  if (c.penalties > 0) steps.push({ label: "الجزاءات", formula: "حسب قواعد الجزاءات في خطة الأجور", value: c.penalties });
  if (c.insE > 0) steps.push({ label: "حصة الموظف في التأمينات الاجتماعية", formula: "11% من الأجر التأميني (قانون 148/2019)", value: c.insE });
  if (c.tax > 0) {
    steps.push({
      label: "ضريبة كسب العمل",
      formula: "شرائح سنوية على الأساسي المقبوض فعليًا (بعد نصيبه من الخصومات) ÷ 12",
      value: c.tax,
    });
  }
  if (c.med > 0) steps.push({ label: "التأمين الطبي", formula: "حسب خطة الأجور (مبلغ ثابت أو نسبة)", value: c.med });
  if (c.loans > 0) steps.push({ label: "أقساط السلف", formula: "قسط الشهر الحالي", value: c.loans });
  if (c.purchases > 0) steps.push({ label: "مشتريات العاملين", formula: "مستحقات الشركة على الموظف", value: c.purchases });
  if (c.other > 0) steps.push({ label: "خصومات أخرى", formula: "خصومات يدوية مسجلة", value: c.other });

  steps.push({ label: "صافي الراتب", formula: "إجمالي المستحقات − إجمالي الاستقطاعات", value: c.net });
  return steps;
}
