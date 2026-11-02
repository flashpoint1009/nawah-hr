import { describe, it, expect } from "vitest";
import { blankSetup, companySetupSchema, newSetupSite, responsibleSchema, reviewSetupWorkbook, setupCanEdit, starterSetup } from "../company-setup";
import { hrEmployeeProfiles } from "../hr-employees";
describe("company setup", () => {
  it.each(["مدير الشركة", "مدير الموارد البشرية"])("allows the administrator to choose %s as their job", job_title => {
    expect(responsibleSchema.parse({ job_title, employed: true, base_salary: 10000, non_taxable_salary: 2000 }).job_title).toBe(job_title);
  });
  it("requires a job when opting into employment", () => {
    expect(responsibleSchema.safeParse({ job_title: "", employed: true, base_salary: 0, non_taxable_salary: 0 }).success).toBe(false);
  });
  it("allows a login-only administrator without a job", () => {
    expect(responsibleSchema.parse({ job_title: "", employed: false, base_salary: 0, non_taxable_salary: 0 }).employed).toBe(false);
  });
  it("includes administrators in HR only when they opt into employment", () => {
    expect(hrEmployeeProfiles([{ id: "login-only", hr_hidden: true }, { id: "employed", hr_hidden: false }]).map(p => p.id)).toEqual(["employed"]);
  });
  it("retains the name handed over by master", () => expect(starterSetup("شركة العميل").company.name).toBe("شركة العميل"));
  it("offers an eight-hour basic shift without persisting anything", () => expect(starterSetup("شركة").shift).toMatchObject({ start_time: "09:00", end_time: "17:00", enabled: true }));
  it("starts blank without changing saved input or statutory divisor", () => { const s = starterSetup("شركة"); const b = blankSetup(s); expect(b.shift.enabled).toBe(false); expect(s.shift.enabled).toBe(true); expect(b.policy.salary_day_divisor).toBe(30); });
  it("sites inherit company rules unless special rules are selected", () => { const s = newSetupSite(starterSetup("شركة").policy); expect(s.special).toBe(false); expect(s.method).toBeNull(); });
  it("denies master operating edits", () => expect(setupCanEdit(["admin", "company_admin"], true)).toBe(false));
  it("allows company owner but not employee", () => { expect(setupCanEdit(["company_admin"], false)).toBe(true); expect(setupCanEdit(["employee"], false)).toBe(false); });
  it("rejects GPS sites without coordinates", () => { const d = starterSetup("شركة"); d.sites = [{ ...newSetupSite(d.policy), name: "مصنع", code: "F", special: true, method: "gps" }]; expect(companySetupSchema.safeParse(d).success).toBe(false); });
  it("stages imported cycle without applying or mutating current policy", () => { const s = starterSetup("شركة"); const r = reviewSetupWorkbook({ السياسة: [{ الحقل: "cycle_start_day", القيمة: "25" }] }, s); expect(r.draft.policy.cycle_start_day).toBe(25); expect(s.policy.cycle_start_day).toBe(1); });
  it("rejects employee placement into an unknown site", () => { const r = reviewSetupWorkbook({ الموظفون: [{ "كود الموظف": "001", الاسم: "أحمد", الفرع: "مصنع" }] }, starterSetup("شركة")); expect(r.errors).toContain("001: موقع غير موجود مصنع"); });
  it("retains staged employees in a resumable draft", () => { const r = reviewSetupWorkbook({ الموظفون: [{ "كود الموظف": "001", الاسم: "أحمد" }] }, starterSetup("شركة")); expect(companySetupSchema.parse(r.draft).employees[0]?.code).toBe("001"); });
});