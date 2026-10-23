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
