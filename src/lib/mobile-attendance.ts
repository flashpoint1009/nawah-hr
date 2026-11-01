import { z } from "zod";

export const attendanceMethodSchema = z.enum(["disabled", "gps", "selfie", "gps_selfie"]);
export type AttendanceMethod = z.infer<typeof attendanceMethodSchema>;
export type AttendanceConfig = { method: AttendanceMethod; gps: boolean; selfie: boolean };
export const METHOD_LABELS: Record<AttendanceMethod, string> = {
  disabled: "أجهزة البصمة والاستيراد فقط", gps: "الموقع GPS", selfie: "سيلفي بدون موقع", gps_selfie: "الموقع + سيلفي",
};
export const needsGps = (m: AttendanceMethod) => m === "gps" || m === "gps_selfie";
export const needsSelfie = (m: AttendanceMethod) => m === "selfie" || m === "gps_selfie";
export function methodAvailable(c: AttendanceConfig): boolean {
  return c.method !== "disabled" && (!needsGps(c.method) || c.gps) && (!needsSelfie(c.method) || c.selfie);
}
export function parseAttendanceConfig(value: unknown): AttendanceConfig {
  return z.object({ method: attendanceMethodSchema, gps: z.boolean(), selfie: z.boolean() }).parse(value);
}
export function validSelfie(bytes: Uint8Array): boolean {
  return bytes.length > 100 && bytes.length <= 2 * 1024 * 1024 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
}