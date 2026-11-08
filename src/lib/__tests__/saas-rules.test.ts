import { expect, it } from "vitest";
import { campaignLeadSchema, quickCampaignLeadSchema, canProvisionCompany, validCallback, sameCompany, buildCompanySchema, companyAccountSchema, visibleMasterCompany } from "../saas-rules";

const campaignLead = {
  contact_name: "أحمد محمد",
  job_title: "مدير الموارد البشرية",
  company_name: "شركة النيل",
  phone: "01012345678",
  employee_count: 30,
  challenge: "حساب الرواتب",
  city: "القاهرة",
  source: "fb_payroll",
};

it("quick campaign requests accept only name and phone and preserve ad source", () => {
  expect(quickCampaignLeadSchema.parse({ contact_name: "أحمد محمد", phone: "01012345678", source: "fb_payroll" })).toEqual({ contact_name: "أحمد محمد", phone: "01012345678", source: "fb_payroll" });
  expect(quickCampaignLeadSchema.parse({ contact_name: "أحمد محمد", phone: "01012345678" }).source).toBe("start");
});
it("quick campaign requests still require a valid name and phone", () => {
  expect(quickCampaignLeadSchema.safeParse({ contact_name: "", phone: "01012345678" }).success).toBe(false);
  expect(quickCampaignLeadSchema.safeParse({ contact_name: "أحمد محمد", phone: "invalid" }).success).toBe(false);
});

it("campaign leads include the applicant job title", () => {
  expect(campaignLeadSchema.parse(campaignLead).job_title).toBe("مدير الموارد البشرية");
  expect(campaignLeadSchema.safeParse({ ...campaignLead, job_title: "" }).success).toBe(false);
});
it("hides only the retained softrose demo from master company lists", () => {
  expect(visibleMasterCompany({ id: "00000000-0000-0000-0000-000000000001" })).toBe(false);
  expect(visibleMasterCompany({ id: "71000000-0000-4000-8000-000000000099" })).toBe(true);
});
it("only system admin creates companies and company administrators", () => {
  expect(canProvisionCompany(["admin"])).toBe(true);
  for (const role of ["company_admin", "hr_manager", "hr_clerk", "employee"]) expect(canProvisionCompany([role])).toBe(false);
});
it("callback must be within the next 24 hours", () => {
  const now = Date.parse("2026-10-22T07:20:00Z");
  expect(validCallback("2026-10-23T07:20:00Z", now)).toBe(true);
  expect(validCallback("2026-10-23T07:21:00Z", now)).toBe(false);
  expect(validCallback("2026-10-22T07:19:00Z", now)).toBe(false);
});
it("staff mutations cannot cross company boundaries", () => {
  expect(sameCompany("a", "a")).toBe(true);
  expect(sameCompany("a", "b")).toBe(false);
});
it("provisioning cannot assign system admin to a company account", () => {
  expect(companyAccountSchema.shape.role.safeParse("admin").success).toBe(false);
  expect(companyAccountSchema.shape.role.safeParse("company_admin").success).toBe(true);
  expect(companyAccountSchema.shape.role.safeParse("hr_manager").success).toBe(true);
});
it("allows automatic administrator emails for both company creation paths", () => {
  expect(companyAccountSchema.shape.email.safeParse("").success).toBe(true);
  expect(companyAccountSchema.shape.email.safeParse(undefined).success).toBe(true);
  expect(buildCompanySchema.shape.email.safeParse("").success).toBe(true);
  expect(buildCompanySchema.shape.email.safeParse("not-an-email").success).toBe(false);
});