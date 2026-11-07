import { describe, expect, it } from "vitest";
import { accuracyAcceptable, assignedSiteRule, checkPunchLocation, decidePunch, haversineMeters, siteContaining, type GeoSite } from "../gps-attendance";

const site = (over: Partial<GeoSite> = {}): GeoSite => ({
  id: "s1", name: "المقر الرئيسي", latitude: 30.0444, longitude: 31.2357, radius_meters: 200, is_active: true, ...over,
});

describe("haversineMeters", () => {
  it("is zero for the same point and ~111km per degree of latitude", () => {
    expect(haversineMeters([30, 31], [30, 31])).toBe(0);
    expect(haversineMeters([30, 31], [31, 31])).toBeGreaterThan(110000);
    expect(haversineMeters([30, 31], [31, 31])).toBeLessThan(112000);
  });
});

describe("siteContaining", () => {
  it("returns the site when the point is inside its radius", () => {
    // ~40m from the center
    expect(siteContaining(30.0448, 31.2357, [site()])?.id).toBe("s1");
  });
  it("returns null when the point is outside every radius", () => {
    // ~1.1km away
    expect(siteContaining(30.0544, 31.2357, [site()])).toBeNull();
  });
  it("skips inactive sites and sites without coordinates", () => {
    expect(siteContaining(30.0444, 31.2357, [site({ is_active: false })])).toBeNull();
    expect(siteContaining(30.0444, 31.2357, [site({ latitude: null })])).toBeNull();
  });
  it("uses a 150m default radius and picks the nearest center on overlap", () => {
    const near = site({ id: "near", latitude: 30.0445, radius_meters: null });
    const far = site({ id: "far", latitude: 30.0450, radius_meters: 500 });
    expect(siteContaining(30.0444, 31.2357, [far, near])?.id).toBe("near");
  });
});

describe("decidePunch", () => {
  it("is check-in with no row, check-out after check-in, then nothing", () => {
    expect(decidePunch(null)).toBe("check_in");
    expect(decidePunch({ check_in_at: null, check_out_at: null })).toBe("check_in");
    expect(decidePunch({ check_in_at: "2026-10-23T06:00:00Z", check_out_at: null })).toBe("check_out");
    expect(decidePunch({ check_in_at: "2026-10-23T06:00:00Z", check_out_at: "2026-10-23T14:00:00Z" })).toBeNull();
  });
});

describe("accuracyAcceptable", () => {
  it("accepts unknown or accurate readings and rejects coarse ones", () => {
    expect(accuracyAcceptable(null)).toBe(true);
    expect(accuracyAcceptable(50)).toBe(true);
    expect(accuracyAcceptable(101)).toBe(false);
  });
});

describe("checkPunchLocation (per-employee rule)", () => {
  it("automatically limits the default to the assigned site", () => {
    expect(assignedSiteRule(null, "factory")).toEqual({ mode: "site", site_id: "factory" });
    expect(assignedSiteRule({ mode: "anywhere" }, "factory")).toEqual({ mode: "anywhere" });
  });
  const a = site({ id: "a", name: "أ" });
  const b = site({ id: "b", name: "ب", latitude: 31.2, longitude: 29.9 });
  it("no rule = any company site", () => {
    expect(checkPunchLocation(null, 30.0444, 31.2357, [a, b])).toEqual({ ok: true, place: "أ" });
    expect(checkPunchLocation(null, 25, 32, [a, b]).ok).toBe(false);
  });
  it("site mode accepts only the chosen site", () => {
    expect(checkPunchLocation({ mode: "site", site_id: "b" }, 30.0444, 31.2357, [a, b]).ok).toBe(false);
    expect(checkPunchLocation({ mode: "site", site_id: "b" }, 31.2, 29.9, [a, b])).toEqual({ ok: true, place: "ب" });
  });
  it("zone mode checks the custom radius", () => {
    const rule = { mode: "zone" as const, zone_lat: 30, zone_lng: 31, zone_radius_m: 1000 };
    expect(checkPunchLocation(rule, 30.005, 31, []).ok).toBe(true);
    expect(checkPunchLocation(rule, 30.02, 31, []).ok).toBe(false);
  });
  it("anywhere always passes, exempt always refuses", () => {
    expect(checkPunchLocation({ mode: "anywhere" }, 0, 0, []).ok).toBe(true);
    expect(checkPunchLocation({ mode: "exempt" }, 30.0444, 31.2357, [a]).ok).toBe(false);
  });
});

describe("assigned site without coordinates", () => {
  it("falls back to company sites when the assigned site has no map point", () => {
    const sites = [{ id: "office", name: "Office", latitude: null, longitude: null, radius_meters: 100 }] as any;
    expect(assignedSiteRule(null, "office", sites)).toBeNull();
  });
});
