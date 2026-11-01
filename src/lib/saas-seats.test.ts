import { describe, expect, it } from "vitest";
import { seatsAvailable } from "./saas-rules";
describe("seatsAvailable", () => {
  it("allows filling the plan exactly", () => expect(seatsAvailable(25, 1, 24)).toBe(true));
  it("rejects going over the plan limit", () => expect(seatsAvailable(25, 1, 25)).toBe(false));
  it("rejects a company with no plan", () => expect(seatsAvailable(0, 0, 1)).toBe(false));
});
