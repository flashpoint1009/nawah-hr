import { describe, expect, it } from "vitest";

import { applyPayBasis, workedHours } from "../pay-basis";

describe("employee pay basis", () => {
  const d = { absence: 300, late: 50 };
  it("attendance basis keeps both deductions", () => expect(applyPayBasis("attendance", d)).toEqual(d));
  it("absence-only drops late deduction", () => expect(applyPayBasis("absence_only", d)).toEqual({ absence: 300, late: 0 }));
  it("fixed salary has no attendance deductions", () => expect(applyPayBasis("fixed", d)).toEqual({ absence: 0, late: 0 }));
  it("hourly pay counts worked hours minus break", () => {
    expect(workedHours([{ check_in_at: "2026-10-01T06:00:00Z", check_out_at: "2026-10-01T15:00:00Z" }], 60)).toBe(8);
  });
});
