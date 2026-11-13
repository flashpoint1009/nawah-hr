import { describe, expect, it } from "vitest";
import { matchQuickLinks, QUICK_LINKS } from "../quick-router";

const all = new Set(QUICK_LINKS.map((l) => l.screen));
describe("quick router", () => {
  it("has a 20-screen dictionary", () => { expect(QUICK_LINKS).toHaveLength(20); });
  it("routes a navigation request to the payroll screen", () => { expect(matchQuickLinks("عايز كشف الرواتب", all)[0]?.to).toBe("/payroll"); });
  it("matches spelling variants (أ/ا، ة/ه)", () => { expect(matchQuickLinks("إضافة موظف", all)[0]?.screen).toBe("/employees"); });
  it("sends analytic questions to the AI", () => { expect(matchQuickLinks("مين اكتر 3 اتأخروا الشهر ده", all)).toEqual([]); });
  it("never offers a screen the user is not allowed to open", () => { expect(matchQuickLinks("كشف الرواتب", new Set(["/attendance"]))).toEqual([]); });
});
