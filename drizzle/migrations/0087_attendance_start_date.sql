-- بداية احتساب الحضور والغياب على مستوى الشركة.
-- الأيام قبل التاريخ ده لا تُحسب غيابًا ولا تُخصم كيوم من غير تسجيل (NULL = من تاريخ تعيين كل موظف).
ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS attendance_start_date date;

COMMENT ON COLUMN public.payroll_settings.attendance_start_date IS
  'بداية احتساب الحضور والغياب: الأيام قبلها لا تُحسب غيابًا ولا خصمًا. NULL = من تاريخ التعيين.';

-- يُقرأ مع بقية سياسة الشركة: effective_settings يعيد صف الجدول كاملًا فلا يحتاج تعديلًا.
