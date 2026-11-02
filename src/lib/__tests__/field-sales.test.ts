import { describe, expect, it } from "vitest";
import { routeForDay, splitRecipients, visitMinutes, weekdayOf } from "../field-sales";

describe("field sales", () => {
  it("weekday of 2026-11-02 is Monday", () => expect(weekdayOf("2026-11-02")).toBe(1));
  it("route lists only the rep's customers scheduled that weekday", () => {
    const customers = [{ id: "a", rep_id: "r", visit_days: [1] }, { id: "b", rep_id: "r", visit_days: [2] }, { id: "c", rep_id: "x", visit_days: [1] }];
    expect(routeForDay("r", "2026-11-02", customers, []).map(s => s.customer_id)).toEqual(["a"]);
  });
  it("visit states: in progress then done", () => {
    const customers = [{ id: "a", rep_id: "r", visit_days: [1] }];
    const v = { customer_id: "a", rep_id: "r", visit_date: "2026-11-02", started_at: "2026-11-02T08:00:00Z", ended_at: null, status: "planned" };
    expect(routeForDay("r", "2026-11-02", customers, [v])[0]?.state).toBe("in_progress");
    expect(routeForDay("r", "2026-11-02", customers, [{ ...v, ended_at: "2026-11-02T08:25:00Z", status: "completed" }])[0]?.state).toBe("done");
  });
  it("unscheduled customer visited today joins the route", () => {
    const v = { customer_id: "z", rep_id: "r", visit_date: "2026-11-02", started_at: "2026-11-02T08:00:00Z", ended_at: null, status: "planned" };
    expect(routeForDay("r", "2026-11-02", [], [v]).map(s => s.customer_id)).toEqual(["z"]);
  });
  it("visit duration in minutes", () => expect(visitMinutes("2026-11-02T08:00:00Z", "2026-11-02T08:25:00Z")).toBe(25));
  it("split shares go to rep, direct manager and the manager above", () => {
    const people = [{ id: "r1", manager_id: "s" }, { id: "r2", manager_id: "s" }, { id: "s", manager_id: "m" }, { id: "m", manager_id: null }];
    const { totals, unassigned } = splitRecipients([{ repId: "r1", shares: { rep: 60, supervisor: 25, manager: 15 } }, { repId: "r2", shares: { rep: 30, supervisor: 12.5, manager: 7.5 } }], people);
    expect(totals.get("s")).toBe(37.5); expect(totals.get("m")).toBe(22.5); expect(totals.get("r1")).toBe(60); expect(unassigned).toBe(0);
  });
  it("missing supervisor leaves the share unassigned", () => {
    const { totals, unassigned } = splitRecipients([{ repId: "r", shares: { rep: 60, supervisor: 25, manager: 15 } }], [{ id: "r", manager_id: null }]);
    expect(unassigned).toBe(40); expect(totals.size).toBe(1);
  });
});
