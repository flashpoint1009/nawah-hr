import { describe, expect, it } from "vitest";
import { methodAvailable, needsGps, needsSelfie, validSelfie } from "../mobile-attendance";
describe("company mobile attendance", () => {
  it("allows selfie without the GPS package or coordinates", () => {
    expect(methodAvailable({ method: "selfie", gps: false, selfie: true })).toBe(true);
    expect(needsGps("selfie")).toBe(false);
  });
  it("requires both entitlements for combined attendance", () => {
    expect(methodAvailable({ method: "gps_selfie", gps: false, selfie: true })).toBe(false);
    expect(methodAvailable({ method: "gps_selfie", gps: true, selfie: false })).toBe(false);
    expect(methodAvailable({ method: "gps_selfie", gps: true, selfie: true })).toBe(true);
    expect(needsGps("gps_selfie") && needsSelfie("gps_selfie")).toBe(true);
  });
  it("blocks disabled attendance and selfie without entitlement", () => {
    expect(methodAvailable({ method: "disabled", gps: true, selfie: true })).toBe(false);
    expect(methodAvailable({ method: "selfie", gps: true, selfie: false })).toBe(false);
  });
  it("accepts bounded JPEG evidence and rejects other bytes", () => {
    const bytes = new Uint8Array(200); bytes.set([255,216,255]);
    expect(validSelfie(bytes)).toBe(true);
    expect(validSelfie(new Uint8Array(200))).toBe(false);
    expect(validSelfie(new Uint8Array(2*1024*1024+1))).toBe(false);
  });
});