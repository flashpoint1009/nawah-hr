import { SCREEN_CHOICES } from "./screen-access";

/** Turn one screen on/off in a company ceiling; closing a parent also closes its child screens and reports. */
export function toggleCeiling(blocked: readonly string[], key: string, on: boolean): string[] {
  if (on) return blocked.filter((k) => k !== key);
  const children = SCREEN_CHOICES.filter((c) => c.parent === key).map((c) => c.key);
  return [...new Set([...blocked, key, ...children])];
}
