import { describe, expect, it } from "vitest";
import { mustChangePassword, newPasswordSchema, setupSteps } from "../onboarding";

describe("onboarding", () => {
  it("flags only explicit must_change_password", () => {
    expect(mustChangePassword({ must_change_password: true })).toBe(true);
    expect(mustChangePassword({ must_change_password: "true" })).toBe(false);
    expect(mustChangePassword(undefined)).toBe(false);
  });
  it("rejects weak new passwords", () => {
    expect(newPasswordSchema.safeParse({ password: "Start100" }).success).toBe(false);
    expect(newPasswordSchema.safeParse({ password: "Strong1Password" }).success).toBe(true);
  });
  it("marks steps done by counts", () => {
    const s = setupSteps({ sites: 1, departments: 0, shifts: 2, employees: 0 });
    expect(s.filter((x) => x.done).map((x) => x.key)).toEqual(["sites", "shifts"]);
  });
});
