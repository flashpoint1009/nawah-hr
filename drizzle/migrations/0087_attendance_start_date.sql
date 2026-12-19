ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS attendance_start_date date;

COMMENT ON COLUMN public.payroll_settings.attendance_start_date IS
  'بداية احتساب الحضور والغياب: الأيام قبلها لا تُحسب غيابًا ولا خصمًا. NULL = من تاريخ التعيين.';