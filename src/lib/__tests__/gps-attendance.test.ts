import { describe, expect, it } from "vitest";
import { accuracyAcceptable, decidePunch, haversineMeters, siteContaining, type GeoSite } from "../gps-attendance";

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
