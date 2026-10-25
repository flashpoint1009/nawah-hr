import { describe, expect, it } from "vitest";
import { loginEmail, uniqueLoginEmail } from "../login-email";

describe("employee login emails", () => {
  it("uses first.last for Latin names on the company domain", () =>
    expect(loginEmail("Ahmed Hosny", "258", "@NILCO.COM")).toBe("ahmed.hosny@nilco.com"));
  it("uses Latin first name + code for Arabic names", () =>
    expect(loginEmail("مروة عفيفي", "348", "nilco.com")).toBe("marwa348@nilco.com"));
  it("adds the code when the Latin address is taken", () =>
    expect(uniqueLoginEmail("Ahmed Hosny", "259", "nilco.com", new Set(["ahmed.hosny@nilco.com"]))).toBe("ahmed.hosny259@nilco.com"));
});
