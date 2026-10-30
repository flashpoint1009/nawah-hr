import { describe, it, expect } from "vitest";
import { defaultMenu, moveItem, reorder, resolveMenu, validateMenu, visibleMenu } from "../menu-layout";

describe("master menu layout", () => {
  it("employee layout wins over company layout", () => {
    const company = [{ id: "a", title: "الشركة", items: ["/m"] }];
    const employee = [{ id: "b", title: "الموظف", items: ["self:requests"] }];
    expect(resolveMenu(employee, company)).toEqual(employee);
  });
  it("restoring employee inherits company", () => {
    const company = [{ id: "a", title: "الشركة", items: ["/m"] }];
    expect(resolveMenu(null, company)).toEqual(company);
  });
  it("moving a screen assigns it to exactly one section", () => {
    expect(moveItem([{ id: "a", title: "أ", items: ["/m"] }, { id: "b", title: "ب", items: [] }], "/m", "b")).toEqual([{ id: "a", title: "أ", items: [] }, { id: "b", title: "ب", items: ["/m"] }]);
  });
  it("reorders menus", () => { expect(reorder(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]); });
  it("never shows disallowed screens after customization", () => {
    expect(visibleMenu([{ id: "a", title: "خاص", items: ["/payroll", "self:requests"] }], key => key === "self:requests")[0]?.items).toEqual(["self:requests"]);
  });
  it("rejects unknown or repeated screens", () => {
    expect(validateMenu([{ id: "a", title: "أ", items: ["/payroll", "/payroll"] }])).toBe(false);
    expect(validateMenu([{ id: "a", title: "أ", items: ["/unknown"] }])).toBe(false);
    expect(validateMenu(defaultMenu())).toBe(true);
  });
});