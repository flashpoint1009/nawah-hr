/** هل الموظف مُلزم بتسجيل الحضور؟ اختيار الموظف يغلب إعداد المسمى الوظيفي. */
export type AttendanceMode = "inherit" | "required" | "exempt";

export const ATTENDANCE_MODE_LABELS: Record<AttendanceMode, string> = {
  inherit: "حسب المسمى الوظيفي",
  required: "يسجّل حضور",
  exempt: "معفى من الحضور",
};

export function isAttendanceRequired(
  mode: string | null | undefined,
  titleRequired: boolean | null | undefined,
): boolean {
  if (mode === "required") return true;
  if (mode === "exempt") return false;
  return titleRequired !== false;
}
