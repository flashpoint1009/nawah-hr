import { describe, expect, it } from "vitest";
import { canImportCredentials, canUpdateCredentials, reviewCredentials, credentialBatchSchema } from "../credential-import";
describe("credential import", () => {
  const row = {employee_code:"001", email:"STAFF@example.com", password:"SamplePass123"};
  it("matches exact employee codes including leading zeros", () => expect(reviewCredentials([row])[0]?.credential?.code).toBe("001"));
  it("normalizes email", () => expect(reviewCredentials([row])[0]?.credential?.email).toBe("staff@example.com"));
  it("rejects duplicate employee codes", () => expect(reviewCredentials([row, {...row, email:"other@example.com"}])[1]?.error).toBeTruthy());
  it("rejects duplicate emails", () => expect(reviewCredentials([row, {...row, employee_code:"002"}])[1]?.error).toBeTruthy());
  it("rejects numeric passwords", () => expect(reviewCredentials([{...row,password:12345678}])[0]?.credential).toBeNull());
  it("limits privileged credential changes to administrators", () => { expect(canImportCredentials(["hr_manager"])).toBe(false); expect(canImportCredentials(["company_admin"])).toBe(true); });
  it("rejects cross company, self and protected account edits", () => {
    expect(canUpdateCredentials("a","b",["admin"],[],"t1","t2")).toBe(false);
    expect(canUpdateCredentials("a","a",["admin"],[],"t1","t1")).toBe(false);
    expect(canUpdateCredentials("a","b",["company_admin"],["admin"],"t1","t1")).toBe(false);
    expect(canUpdateCredentials("a","b",["company_admin"],["employee"],"t1","t1")).toBe(true);
  });
  it("rejects invalid server payloads", () => expect(credentialBatchSchema.safeParse([{code:"001",email:"bad",password:"1"}]).success).toBe(false));
});