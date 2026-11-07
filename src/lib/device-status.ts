/** What a supervisor sees about an employee's phone, from the last status the open app reported. */
export type DeviceStatusRow = { battery_pct: number | null; charging: boolean | null; app_visible: boolean; last_seen: string };
export type DeviceState = "working" | "background" | "battery_dead" | "off" | "unknown";

export const DEVICE_STATE_LABELS: Record<DeviceState, string> = {
  working: "شغال والتطبيق مفتوح",
  background: "التطبيق مقفول أو في الخلفية",
  battery_dead: "البطارية خلصت غالبًا",
  off: "الموبايل مقفول أو بدون إنترنت",
  unknown: "لم يفتح التطبيق بعد",
};

export function describeDevice(row: DeviceStatusRow | null | undefined, now: number): { state: DeviceState; minutesAgo: number | null } {
  if (!row) return { state: "unknown", minutesAgo: null };
  const minutesAgo = Math.max(0, Math.floor((now - Date.parse(row.last_seen)) / 60_000));
  if (row.app_visible && minutesAgo < 5) return { state: "working", minutesAgo };
  if (minutesAgo >= 10 && row.battery_pct != null && row.battery_pct <= 5 && !row.charging) return { state: "battery_dead", minutesAgo };
  if (!row.app_visible && minutesAgo < 60) return { state: "background", minutesAgo };
  if (minutesAgo < 5) return { state: "working", minutesAgo };
  return { state: minutesAgo < 60 ? "background" : "off", minutesAgo };
}
