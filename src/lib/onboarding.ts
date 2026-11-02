import { z } from "zod";

export const newPasswordSchema = z.object({
  password: z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/[0-9]/),
});

export function mustChangePassword(appMetadata: unknown): boolean {
  return !!appMetadata && typeof appMetadata === "object" && (appMetadata as Record<string, unknown>)["must_change_password"] === true;
}

export type SetupCounts = { departments: number; sites: number; shifts: number; employees: number };
export type SetupStep = { key: keyof SetupCounts; label: string; to: string; done: boolean };

export function setupSteps(c: SetupCounts): SetupStep[] {
  return [
    { key: "sites", label: "أضف أول فرع / موقع عمل", to: "/sites", done: c.sites > 0 },
    { key: "departments", label: "أضف أول قسم", to: "/departments", done: c.departments > 0 },
    { key: "shifts", label: "حدد مواعيد الوردية الأساسية", to: "/shifts", done: c.shifts > 0 },
    { key: "employees", label: "أضف أو استورد الموظفين", to: "/employees", done: c.employees > 0 },
  ];
}
