import { describe, expect, it } from "vitest";
import { addToQueue, liveQueue } from "../offline-punch";
import { describeDevice } from "../device-status";
import { openingTotal, parseOpeningAdvances } from "../opening-advances";
import { CLEARANCE_STEPS } from "../leave-rules";
import { canDecideClearance } from "../role-rules";

const now = Date.parse("2026-11-07T08:00:00Z");
const p = (at: string, id = at) => ({ id, at, lat: 30, lng: 31, accuracy_m: 10 });

describe("offline punches", () => {
  it("keeps at most check-in and check-out and ignores a second press within a minute", () => {
    let q = addToQueue([], p("2026-11-07T06:00:00Z"), now).queue;
    expect(addToQueue(q, p("2026-11-07T06:00:30Z"), now).added).toBe(false);
    q = addToQueue(q, p("2026-11-07T07:30:00Z"), now).queue;
    expect(q).toHaveLength(2);
    expect(addToQueue(q, p("2026-11-07T07:50:00Z"), now).added).toBe(false);
  });
  it("drops punches older than 18 hours", () => {
    expect(liveQueue([p("2026-11-06T13:00:00Z"), p("2026-11-06T15:00:00Z")], now).map(x => x.at)).toEqual(["2026-11-06T15:00:00Z"]);
  });
});

describe("phone status", () => {
  it("open app seen 2 minutes ago is working", () => expect(describeDevice({ battery_pct: 50, charging: false, app_visible: true, last_seen: "2026-11-07T07:58:00Z" }, now).state).toBe("working"));
  it("silent for 20 minutes at 3% battery is battery dead", () => expect(describeDevice({ battery_pct: 3, charging: false, app_visible: true, last_seen: "2026-11-07T07:40:00Z" }, now).state).toBe("battery_dead"));
  it("app sent to background 10 minutes ago", () => expect(describeDevice({ battery_pct: 60, charging: false, app_visible: false, last_seen: "2026-11-07T07:50:00Z" }, now).state).toBe("background"));
  it("silent for two hours is off", () => expect(describeDevice({ battery_pct: 60, charging: false, app_visible: true, last_seen: "2026-11-07T06:00:00Z" }, now).state).toBe("off"));
});

describe("opening advances import", () => {
  it("groups installments by reference and totals the remaining balance", () => {
    const r = parseOpeningAdvances([["E1", "ADV-9", "2026-05-01", "2026-12", 500], ["E1", "ADV-9", "2026-05-01", "2026-11", 500]]);
    expect(r.errors).toEqual([]);
    expect(r.advances[0]!.installments.map(i => i.month)).toEqual(["2026-11", "2026-12"]);
    expect(openingTotal(r.advances[0]!)).toBe(1000);
  });
  it("rejects a repeated month in the same reference", () => {
    expect(parseOpeningAdvances([["E1", "A", "2026-05-01", "2026-11", 1], ["E1", "A", "2026-05-01", "2026-11", 1]]).errors).toHaveLength(1);
  });
});

describe("clearance stages", () => {
  it("ends with HR after finance", () => expect(CLEARANCE_STEPS.map(s => s.key).slice(-2)).toEqual(["finance", "hr"]));
  it("sales manager may decide only the sales stage", () => {
    expect(canDecideClearance(false, false, false, "sales", ["manager"])).toBe(true);
    expect(canDecideClearance(false, false, false, "finance", ["manager"])).toBe(false);
    expect(canDecideClearance(false, false, false, "fleet", ["delivery_manager"])).toBe(true);
  });
});
