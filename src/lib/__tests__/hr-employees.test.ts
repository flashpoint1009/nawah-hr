import { describe, expect, it } from "vitest";
import { hrEmployeeProfiles } from "../hr-employees";

describe("login-only administrative accounts", () => {
  const profiles = [
    { employee_code: "MASTER", hr_hidden: true, is_active: true },
    { employee_code: "EMP-0336", hr_hidden: true, is_active: true },
    { employee_code: "EMP-9058A3", hr_hidden: true, is_active: true },
    { employee_code: "EMP-0334", hr_hidden: false, is_active: true },
    { employee_code: "EMP-0022", hr_hidden: false, is_active: true },
    { employee_code: "EMP-0061", hr_hidden: false, is_active: true },
  ];
  for (const code of ["MASTER", "EMP-0336", "EMP-9058A3"]) {
    it(`excludes ${code} from HR without deactivating its login`, () => {
      expect(hrEmployeeProfiles(profiles).map(p => p.employee_code)).not.toContain(code);
      expect(profiles.find(p => p.employee_code === code)?.is_active).toBe(true);
    });
  }
  it("retains the other employees in the supplied screenshot", () => {
    expect(hrEmployeeProfiles(profiles).map(p => p.employee_code)).toEqual(["EMP-0334", "EMP-0022", "EMP-0061"]);
  });
});