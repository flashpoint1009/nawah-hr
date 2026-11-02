import { describe, expect, it } from "vitest";
import { inventoryEffect, stockAvailable } from "../inventory-rules";
describe("multiwarehouse inventory", () => {
  it("reserves on approval without issuing", () => expect(inventoryEffect("pending", "approved", 3)).toEqual({ quantity: 0, reserved: 3 }));
  it("issues and clears reservation on delivery", () => expect(inventoryEffect("prepared", "delivered", 3)).toEqual({ quantity: -3, reserved: -3 }));
  it("preparation retains the reservation", () => expect(inventoryEffect("approved", "prepared", 3)).toEqual({ quantity: 0, reserved: 0 }));
  it("cancel releases without reducing physical stock", () => expect(inventoryEffect("approved", "cancelled", 3)).toEqual({ quantity: 0, reserved: -3 }));
  it("only unreserved quantity is available", () => expect(stockAvailable(10, 3)).toBe(7));
});