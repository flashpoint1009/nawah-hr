import { describe, expect, it } from "vitest";
import { isAttendanceRequired } from "../attendance-policy";

describe("isAttendanceRequired", () => {
  it("follows the job title by default", () => {
    expect(isAttendanceRequired("inherit", false)).toBe(false);
    expect(isAttendanceRequired("inherit", true)).toBe(true);
  });
  it("employee exemption beats job title", () => {
    expect(isAttendanceRequired("exempt", true)).toBe(false);
  });
  it("employee requirement beats exempt job title", () => {
    expect(isAttendanceRequired("required", false)).toBe(true);
  });
});
