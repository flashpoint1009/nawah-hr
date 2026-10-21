import { createFileRoute } from "@tanstack/react-router";
import { EntityTable } from "@/components/hr/EntityTable";

export const Route = createFileRoute("/_authenticated/pay-plans")({
  head: () => ({ meta: [{ title: "خطط الأجور | نيلكو" }] }),
  component: () => (
    <EntityTable
      table="hr_pay_plans"
      title="خطط الأجور"
      subtitle="الإضافي والخصومات والمفاتيح القانونية لكل خطة"
      fields={[
        { key: "plan_no", label: "رقم الخطة", type: "number", required: true },
        { key: "name", label: "الاسم", required: true },
        { key: "pay_basis", label: "أساس الصرف", type: "select", options: [{ value: "attendance", label: "حسب الحضور" }, { value: "monthly", label: "شهري" }, { value: "hourly", label: "بالساعة" }] },
        { key: "overtime_rate", label: "معامل الإضافي", type: "number" },
        { key: "overtime_night_rate", label: "معامل الإضافي الليلي", type: "number", hideInTable: true },
        { key: "monthly_late_grace_minutes", label: "سماح التأخير الشهري (د)", type: "number" },
        { key: "late_permissions_per_month", label: "أذونات التأخير/شهر", type: "number", hideInTable: true },
        { key: "absence_deduction_multiplier", label: "معامل خصم الغياب", type: "number", hideInTable: true },
        { key: "late_deduction_multiplier", label: "معامل خصم التأخير", type: "number", hideInTable: true },
        { key: "attendance_exempt", label: "معفى من الحضور", type: "checkbox" },
        { key: "social_insurance_enabled", label: "تأمينات اجتماعية", type: "checkbox" },
        { key: "medical_insurance_enabled", label: "تأمين طبي", type: "checkbox", hideInTable: true },
        { key: "income_tax_enabled", label: "ضريبة الدخل", type: "checkbox" },
      ]}
    />
  ),
});
