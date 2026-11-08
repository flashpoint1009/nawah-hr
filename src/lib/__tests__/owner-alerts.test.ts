import { expect, it } from "vitest";
import { OWNER_ALERT_EMAIL, OWNER_ALERT_URL, leadAlertCopy, leadSourceLabel } from "../owner-alerts";

const adLead = {
  contact_name: "أحمد محمد",
  job_title: "مدير الموارد البشرية",
  company_name: "شركة النيل",
  phone: "01012345678",
  employee_count: 30,
  challenge: "حساب الرواتب",
  city: "القاهرة",
  source: "fb_payroll",
};

it("alerts only ever go to the owner's own inbox", () => {
  expect(OWNER_ALERT_EMAIL).toBe("fpoint1009@gmail.com");
});

it("names the company, the applicant and the phone in the alert", () => {
  const copy = leadAlertCopy(adLead);
  expect(copy.title).toBe("طلب جديد: شركة النيل");
  expect(copy.body).toBe("أحمد محمد · مدير الموارد البشرية · 30 موظف · 01012345678");
  expect(copy.url).toBe(OWNER_ALERT_URL);
});

it("seeps the job title when the form had none", () => {
  const copy = leadAlertCopy({ ...adLead, job_title: null });
  expect(copy.body).toBe("أحمد محمد · 30 موظف · 01012345678");
});

it("tells a landing-page request from an ad request", () => {
  expect(leadSourceLabel("site")).toBe("الموقع");
  expect(leadSourceLabel(null)).toBe("الموقع");
  expect(leadSourceLabel("fb_payroll")).toBe("إعلان");
});
