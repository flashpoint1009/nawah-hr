import { describe, expect, it } from "vitest";
import { buildRadar, nextInvoiceDate } from "../platform-radar";

describe("platform radar", () => {
  it("charges 30 EGP per employee per month for active companies", () => {
    const [r] = buildRadar([{ id: "a", name: "A", suspended_at: null, created_at: "2026-01-01" }],
      [{ tenant_id: "a", status: "active", starts_at: "2026-01-15" }], { a: 20 }, { a: 5 }, { a: 1 }, "2026-11-01");
    expect(r!.monthlyDue).toBe(600);
    expect(r!.alerts).toEqual([]);
  });
  it("suspended company owes nothing and is flagged", () => {
    const [r] = buildRadar([{ id: "a", name: "A", suspended_at: "2026-10-01", created_at: "2026-01-01" }],
      [{ tenant_id: "a", status: "active", starts_at: "2026-01-15" }], { a: 20 }, {}, { a: 1 }, "2026-11-01");
    expect(r!.monthlyDue).toBe(0);
    expect(r!.alerts).toContain("الشركة موقوفة");
  });
  it("next invoice is the monthly anniversary of the start date", () => {
    expect(nextInvoiceDate("2026-01-15", "2026-11-01")).toBe("2026-11-15");
    expect(nextInvoiceDate("2026-01-15", "2026-11-20")).toBe("2026-12-15");
    expect(nextInvoiceDate("2026-01-31", "2026-02-10")).toBe("2026-02-28");
  });
});
