import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAttendanceReadiness } from "./use-attendance-readiness";

afterEach(() => vi.restoreAllMocks());
describe("attendance readiness", () => {
  it("does not request GPS on mount, preserving selfie without location", () => {
    const read = vi.fn();
    vi.stubGlobal("navigator", { onLine: true, geolocation: { getCurrentPosition: read } });
    const { result, unmount } = renderHook(useAttendanceReadiness);
    expect(result.current.online).toBe(true);
    expect(read).not.toHaveBeenCalled();
    unmount();
    vi.unstubAllGlobals();
  });
  it("updates on offline and reconnect without queuing a punch", () => {
    const nav = { onLine: true };
    vi.stubGlobal("navigator", nav);
    const { result, unmount } = renderHook(useAttendanceReadiness);
    act(() => { nav.onLine = false; window.dispatchEvent(new Event("offline")); });
    expect(result.current.online).toBe(false);
    act(() => { nav.onLine = true; window.dispatchEvent(new Event("online")); });
    expect(result.current.online).toBe(true);
    unmount();
    vi.unstubAllGlobals();
  });
  it("requests a fresh reading only on explicit action", async () => {
    const pos = { coords: { latitude: 30, longitude: 31, accuracy: 25 } };
    const read = vi.fn((resolve: (value: unknown) => void) => resolve(pos));
    vi.stubGlobal("navigator", { onLine: true, geolocation: { getCurrentPosition: read } });
    const { result, unmount } = renderHook(useAttendanceReadiness);
    await expect(result.current.locate()).resolves.toEqual(pos);
    expect(read.mock.calls).toHaveLength(1);
    expect(read).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    unmount();
    vi.unstubAllGlobals();
  });
});