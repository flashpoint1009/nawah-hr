import { describe, expect, it } from "vitest";
import { canAssignManager } from "../manager-chain";

const links = [
  { id: "ceo", manager_id: null },
  { id: "mgr", manager_id: "ceo" },
  { id: "emp", manager_id: "mgr" },
];

describe("reporting-line cycle guard", () => {
  it("allows a normal manager assignment", () => {
    expect(canAssignManager(links, "emp", "ceo")).toBe(true);
  });
  it("rejects assigning an employee as their own manager", () => {
    expect(canAssignManager(links, "emp", "emp")).toBe(false);
  });
  it("rejects a direct report as manager (A manages B, B cannot manage A)", () => {
    expect(canAssignManager(links, "mgr", "emp")).toBe(false);
  });
  it("rejects an indirect report as manager (CEO cannot report to a subordinate)", () => {
    expect(canAssignManager(links, "ceo", "emp")).toBe(false);
  });
  it("allows clearing the manager", () => {
    expect(canAssignManager(links, "emp", null)).toBe(true);
  });
  it("tolerates a missing node without looping forever", () => {
    expect(canAssignManager(links, "emp", "ghost")).toBe(true);
  });
});
