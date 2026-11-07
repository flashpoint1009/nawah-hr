/**
 * Punches captured on the phone while there is no internet.
 * The phone keeps the real capture time and location, then sends them in order once the connection returns.
 * The database is the final judge (time window, order, geofence, locked periods).
 */
export type OfflinePunch = { id: string; at: string; lat: number; lng: number; accuracy_m: number | null };

/** Same window the database accepts: a saved punch older than this is refused there too. */
export const OFFLINE_MAX_AGE_MS = 18 * 60 * 60 * 1000;
/** Today has at most a check-in and a check-out. */
export const OFFLINE_MAX_PENDING = 2;

export function parseQueue(raw: string | null): OfflinePunch[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter((p): p is OfflinePunch => !!p && typeof p === "object" && typeof (p as OfflinePunch).id === "string" && typeof (p as OfflinePunch).at === "string"
      && Number.isFinite((p as OfflinePunch).lat) && Number.isFinite((p as OfflinePunch).lng));
  } catch { return []; }
}

/** Drops expired items and keeps capture order. */
export function liveQueue(queue: OfflinePunch[], now: number): OfflinePunch[] {
  return queue.filter(p => { const t = Date.parse(p.at); return Number.isFinite(t) && t <= now + 120_000 && now - t <= OFFLINE_MAX_AGE_MS; })
    .sort((a, b) => a.at.localeCompare(b.at));
}

/** Adds a punch unless the day already has a check-in and check-out waiting, or the last one is under a minute old. */
export function addToQueue(queue: OfflinePunch[], punch: OfflinePunch, now: number): { queue: OfflinePunch[]; added: boolean } {
  const live = liveQueue(queue, now);
  const last = live[live.length - 1];
  if (live.length >= OFFLINE_MAX_PENDING || (last && Date.parse(punch.at) - Date.parse(last.at) < 60_000)) return { queue: live, added: false };
  return { queue: [...live, punch], added: true };
}
