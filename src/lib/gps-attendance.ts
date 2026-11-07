/** GPS mobile attendance rules. Pure — no React/DOM/DB imports. */

export type GeoSite = {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  radius_meters: number | null;
  is_active: boolean | null;
};

/** Haversine distance in meters between two [lat, lng] points. */
export function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * The active site whose geofence contains the point, or null.
 * Sites without coordinates are skipped. When several contain the point, the nearest center wins.
 */
export function siteContaining(lat: number, lng: number, sites: readonly GeoSite[]): GeoSite | null {
  let best: { site: GeoSite; dist: number } | null = null;
  for (const site of sites) {
    if (site.is_active === false) continue;
    if (site.latitude == null || site.longitude == null) continue;
    const dist = haversineMeters([lat, lng], [site.latitude, site.longitude]);
    const radius = site.radius_meters ?? 150;
    if (dist <= radius && (!best || dist < best.dist)) best = { site, dist };
  }
  return best?.site ?? null;
}

export type TodayRow = { check_in_at: string | null; check_out_at: string | null } | null | undefined;

/** What a GPS tap should do now: first tap = check-in, second = check-out, after that nothing. */
export function decidePunch(today: TodayRow): "check_in" | "check_out" | null {
  if (!today || !today.check_in_at) return "check_in";
  if (!today.check_out_at) return "check_out";
  return null;
}

/** Reject readings too inaccurate to trust (meters). */
export const MAX_ACCURACY_M = 100;
export function accuracyAcceptable(accuracyM: number | null | undefined): boolean {
  return accuracyM == null || accuracyM <= MAX_ACCURACY_M;
}

/** Per-employee punch rule chosen by HR. Missing rule = "company" (any active company site). */
export type PunchMode = "company" | "site" | "zone" | "anywhere" | "exempt";
export type PunchRule = {
  mode: PunchMode;
  site_id?: string | null;
  zone_lat?: number | null;
  zone_lng?: number | null;
  zone_radius_m?: number | null;
} | null | undefined;

export const PUNCH_MODE_LABELS: Record<PunchMode, string> = {
  company: "أي موقع للشركة",
  site: "موقع محدد فقط",
  zone: "منطقة محددة",
  anywhere: "من أي مكان",
  exempt: "معفى من البصمة",
};

export type PunchCheck = { ok: true; place: string } | { ok: false; error: string };

/** Explicit employee exceptions win; otherwise assigned site is the default geofence. */
export function assignedSiteRule(rule: PunchRule, siteId: string | null | undefined, sites?: readonly GeoSite[]): PunchRule {
  if (!((!rule || rule.mode === "company") && siteId)) return rule;
  // Only geofence to the assigned site when it is active and has map coordinates; otherwise fall back to company sites.
  if (sites && !sites.some((s) => s.id === siteId && s.latitude != null && s.longitude != null)) return rule;
  return { mode: "site", site_id: siteId };
}

/** Whether a phone punch at (lat, lng) is accepted under the employee's rule. */
export function checkPunchLocation(rule: PunchRule, lat: number, lng: number, sites: readonly GeoSite[]): PunchCheck {
  const mode = rule?.mode ?? "company";
  if (mode === "exempt") return { ok: false, error: "أنت معفى من البصمة؛ لا تحتاج لتسجيل حضور" };
  if (mode === "anywhere") return { ok: true, place: "خارج المقر" };
  if (mode === "zone") {
    if (rule?.zone_lat == null || rule?.zone_lng == null || !rule.zone_radius_m) return { ok: false, error: "منطقة البصمة الخاصة بك غير مضبوطة" };
    return haversineMeters([lat, lng], [rule.zone_lat, rule.zone_lng]) <= rule.zone_radius_m
      ? { ok: true, place: "المنطقة المحددة" }
      : { ok: false, error: "أنت خارج المنطقة المسموح لك بالبصمة منها" };
  }
  const allowed = mode === "site" ? sites.filter((s) => s.id === rule?.site_id) : sites;
  const site = siteContaining(lat, lng, allowed);
  if (site) return { ok: true, place: site.name };
  return { ok: false, error: mode === "site" ? "لازم تبصم من الموقع المحدد لك" : "أنت خارج نطاق أي موقع معتمد للشركة" };
}
