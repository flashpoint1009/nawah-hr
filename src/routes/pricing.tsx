import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft as ArrowBack, ArrowRight, CheckCircle2, ChevronDown, Fingerprint, Mail, Menu, Route as RouteIcon, Wallet, X } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { Button } from "@/components/ui/button";
import { MarketingVideos } from "@/components/hr/MarketingVideos";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";
import {
  ANNUAL_BILLABLE_MONTHS,
  estimatePlanCost,
  FIELD_REP_PRICE,
  INCLUDED_FIELD_REPS,
  PLAN_FEATURES,
  PLAN_TIERS,
  TRIAL_COMPANIES_LIMIT,
  type PlanTierSize,
  type PlanTrack,
} from "@/lib/pricing-rules";
import { LangToggle, useSiteLang } from "@/lib/site-lang";
import { WhatsAppButton } from "@/components/WhatsAppButton";

const HEAD_TITLE = "تسعير نواة | حضور فقط من 299 ج — حضور ومرتبات وطلبات من 500 ج شهريًا";
const HEAD_DESC = "أسعار نواة شهريًا للشركة بالجنيه المصري: حضور فقط (299 / 599 / 1200) أو حضور ومرتبات وطلبات (500 / 1000 / 2000) حتى 20 و50 و150 موظف. أول 5 مناديب ميدان داخل الباقة، والسنوي 10 شهور بدل 12، وشهر تجربة لأول 10 شركات.";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => ({
    ...pageHead(HEAD_TITLE, HEAD_DESC),
    meta: [
      ...pageHead(HEAD_TITLE, HEAD_DESC).meta,
      { property: "og:url", content: "https://nawah.storhup.com/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://nawah.storhup.com/pricing" }],
  }), component: Pricing,
});

type T = (ar: string, en: string) => string;
const getFaqs = (t: T) => [
  [t("الأسعار للموظف ولا للشركة كلها؟", "Are prices per employee or per company?"), t("الأسعار بالجنيه شهريًا للشركة بالكامل حسب الشريحة: حتى 20 أو 50 أو 150 موظف. باقة «حضور فقط» تبدأ من 299 ج، وباقة «حضور ومرتبات وطلبات» تبدأ من 500 ج شهريًا للشركة.", "Prices are flat monthly totals per company in EGP by employee tier (up to 20, 50, or 150 employees). Attendance Only starts at EGP 299, and Attendance, Payroll & Requests starts at EGP 500 per company monthly.")],
  [t("إزاي بتتحسب إضافة الميدان والمناديب؟", "How are field reps priced?"), t("أول 5 مناديب داخل الباقة بدون أي تكلفة إضافية. بعد أول 5 مناديب، يُضاف 30 جنيهًا شهريًا لكل مندوب إضافي فقط.", "The first 5 field reps are included in your plan at no extra cost. Each additional field rep beyond 5 is EGP 30 per month.")],
  [t("إيه ميزة الاشتراك السنوي وعرض التجربة؟", "How do annual billing and the trial offer work?"), t("الاشتراك السنوي يُحسب على 10 شهور بدل 12 شهرًا (توفر شهرين كاملين). كما يتوفر شهر تجربة مجاني لأول 10 شركات.", "Annual billing charges for 10 months instead of 12 (two months free). We also offer a 1-month free trial for the first 10 companies.")],
  [t("هل السيلفي بصمة وجه؟ وهل التتبع شغال طوال اليوم؟", "Is a selfie biometric recognition? Is tracking always on?"), t("السيلفي إثبات بالصورة وليس مطابقة بيومترية للوجه. مشاركة الموقع الميداني تكون أثناء العمل مع فتح الشاشة وتفعيل المشاركة؛ لا نَعِد بتتبع دائم في الخلفية.", "A selfie is photo evidence, not biometric face matching. Field location is shared while on duty, with the screen open and sharing enabled; it is not always-on background tracking.")],
  [t("إزاي بيتحسب عدد الموظفين؟", "How are employees counted?"), t("كل موظف مسجّل في الشركة بيدخل ضمن شريحة الشركة، حتى لو مالوش حساب دخول على النظام.", "Every registered employee counts toward your company tier, even without a sign-in account.")],
];

function Pricing() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [track, setTrack] = useState<PlanTrack>("full");
  const [tier, setTier] = useState<PlanTierSize>(20);
  const [fieldReps, setFieldReps] = useState(0);
  const [annual, setAnnual] = useState(false);
  const cost = estimatePlanCost({ track, tier, fieldReps });
  const { lang, t, dir } = useSiteLang();
  const ArrowLeft = lang === "en" ? ArrowRight : ArrowBack;
  const fmt = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "ar-EG");
  const faqs = getFaqs(t);
  const plans = [
    {
      id: "attendance" as const,
      Icon: Fingerprint,
      title: t("حضور فقط", "Attendance only"),
      description: t("تسجيل حضور وانصراف وتقارير جاهزة لشركتك.", "Attendance tracking and ready-to-export reports."),
      tiers: PLAN_TIERS.attendance,
      notes: [
        t("بصمة موبايل داخل الموقع أو سيلفي، واستيراد جهاز البصمة", "Mobile GPS or selfie check-in plus biometric device import"),
        t("تقارير حضور وتأخير وغياب وتصدير Excel", "Attendance, lateness and absence reports with Excel export"),
        t(`أول ${INCLUDED_FIELD_REPS} مناديب ميدان داخل الباقة`, `First ${INCLUDED_FIELD_REPS} field reps included`),
      ],
    },
    {
      id: "full" as const,
      Icon: Wallet,
      title: t("حضور ومرتبات وطلبات", "Attendance, payroll & requests"),
      description: t("المنظومة المتكاملة للحضور والرواتب وطلبات الموظفين.", "Complete attendance, payroll, and employee requests suite."),
      tiers: PLAN_TIERS.full,
      notes: [
        t("كل مزايا باقة حضور فقط", "Everything in Attendance only"),
        t("كشف الرواتب والتأمينات وقسائم الراتب والخصومات", "Payroll runs, social insurance, payslips and deductions"),
        t("طلبات الإجازات والأذونات والمأموريات والموافقات", "Leave, permission, mission requests and approvals"),
        t(`أول ${INCLUDED_FIELD_REPS} مناديب ميدان داخل الباقة`, `First ${INCLUDED_FIELD_REPS} field reps included`),
      ],
    },
  ];
  const comparison: { label: string; feature: keyof typeof PLAN_FEATURES.attendance }[] = [
    { label: t("جهاز بصمة أو سيلفي", "Biometric device or selfie"), feature: "selfie" },
    { label: t("GPS للمواقع الثابتة", "Fixed-site GPS"), feature: "fixedGps" },
    { label: t("تقارير الحضور وتصديرها", "Attendance reports and export"), feature: "attendanceReports" },
    { label: t(`أول ${INCLUDED_FIELD_REPS} مناديب ميدان داخل الباقة`, `First ${INCLUDED_FIELD_REPS} field reps included`), feature: "includedField" },
    { label: t("الرواتب والتأمينات", "Payroll and insurance"), feature: "payroll" },
    { label: t("طلبات الإجازات والأذونات", "Leave and permission requests"), feature: "employeeRequests" },
  ];
  useEffect(() => {
    function openFromLink() { if (window.location.hash !== "#demo") return; setDemoOpen(true); window.history.replaceState(null, "", window.location.pathname + window.location.search); }
    openFromLink(); window.addEventListener("hashchange", openFromLink); return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  return <div className="nawah-landing" dir={dir} lang={lang}><WhatsAppButton label={t("تواصل معنا على واتساب", "Chat with us on WhatsApp")} />
    <header className="landing-header"><div className="landing-container landing-header-inner"><Link to="/" aria-label={t("نواة — الرئيسية", "Nawah — Home")} className="landing-logo"><img src={logo} alt={t("نواة", "Nawah")} width={240} height={100} /></Link><nav className="landing-desktop-nav" aria-label={t("التنقل الرئيسي", "Main navigation")}><Link to="/">{t("الرئيسية", "Home")}</Link></nav><div className="landing-header-actions"><LangToggle /><Button asChild variant="ghost" className="landing-login"><Link to="/auth">{t("تسجيل الدخول", "Sign in")}<ArrowLeft /></Link></Button><Button onClick={() => setDemoOpen(true)} className="landing-cta header-demo">{t("اطلب ديمو الآن", "Request a demo")}<ArrowLeft /></Button><Button variant="ghost" size="icon" className="landing-menu-button" aria-label={menuOpen ? t("إغلاق القائمة", "Close menu") : t("فتح القائمة", "Open menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button></div></div>{menuOpen && <nav className="landing-mobile-nav" aria-label={t("قائمة الهاتف", "Mobile menu")}><Link to="/" onClick={() => setMenuOpen(false)}>{t("الرئيسية", "Home")}</Link><Link to="/auth">{t("تسجيل الدخول", "Sign in")}</Link></nav>}</header>
    <main>
      <section className="pricing-hero"><div className="landing-container">
        <span className="section-kicker">{t(`شهر تجربة لأول ${TRIAL_COMPANIES_LIMIT} شركات`, `1-month free trial for the first ${TRIAL_COMPANIES_LIMIT} companies`)}</span>
        <h1>{t("تسعير نواة", "Nawah pricing")}<br /><span>{t("واضح وشهريًا للشركة.", "Simple monthly company plans.")}</span></h1>
        <p>{t("اختر باقة «حضور فقط» أو «حضور ومرتبات وطلبات» حسب عدد موظفي شركتك. الأسعار بالجنيه شهريًا للشركة.", "Choose Attendance Only or Attendance, Payroll & Requests by your company size. All prices are in EGP per company per month.")}</p>
      </div></section>

      <section className="landing-section landing-container pricing-plans">
        <div className="pricing-grid pricing-grid-two">
          {plans.map(({ id, Icon, title, description, tiers, notes }) => <article className={`pricing-card pricing-tier-card pricing-tier-${id}`} key={id}>
            <div className="pricing-tier-head">
              <Icon className="pricing-plan-icon" aria-hidden="true" />
              <div>
                <h2>{title}</h2>
                <p className="pricing-plan-description">{description}</p>
              </div>
            </div>
            <ul className="pricing-tier-list" aria-label={title}>
              {tiers.map(row => <li key={row.maxEmployees}>
                <span>{t(`حتى ${row.maxEmployees} موظف`, `Up to ${row.maxEmployees} employees`)}</span>
                <strong dir="ltr">{fmt(row.monthly)} <small>{t("ج/شهر", "EGP/mo")}</small></strong>
              </li>)}
            </ul>
            <ul className="pricing-notes">{notes.map(note => <li key={note}><CheckCircle2 /><span>{note}</span></li>)}</ul>
            <Button className="landing-cta pricing-cta" onClick={() => setDemoOpen(true)}>{t("اطلب هذه الباقة", "Request this plan")}<ArrowLeft /></Button>
          </article>)}
        </div>
        <div className="pricing-footer-note">
          <p className="pricing-field-callout"><RouteIcon aria-hidden="true" />{t(`الميدان ${FIELD_REP_PRICE} جنيه للمندوب، وأول ${INCLUDED_FIELD_REPS} مناديب داخل الباقة`, `Field add-on: EGP ${FIELD_REP_PRICE} per rep, first ${INCLUDED_FIELD_REPS} reps included`)}</p>
          <p className="pricing-annual-note">{t(`السنوي ${ANNUAL_BILLABLE_MONTHS} شهور بدل 12، الأسعار بالجنيه شهريًا للشركة`, `Annual plan: ${ANNUAL_BILLABLE_MONTHS} months instead of 12 · Prices in EGP per company monthly`)}</p>
        </div>
      </section>

      <section className="pricing-calculator-band"><div className="landing-container">
        <h2>{t("احسب اشتراك شركتك", "Estimate your company subscription")}</h2>
        <p>{t("اختر نوع الباقة وشريحة الموظفين وعدد مناديب الميدان إن وجدوا.", "Choose your plan, employee tier, and optional field reps.")}</p>
        <div className="pricing-counts">
          <div className="pricing-count">
            <label>{t("الباقة", "Plan")}</label>
            <div className="pricing-toggle-group" role="group" aria-label={t("الباقة", "Plan")}>
              <button type="button" aria-pressed={track === "attendance"} className={track === "attendance" ? "active" : ""} onClick={() => setTrack("attendance")}>{t("حضور فقط", "Attendance only")}</button>
              <button type="button" aria-pressed={track === "full"} className={track === "full" ? "active" : ""} onClick={() => setTrack("full")}>{t("حضور ومرتبات وطلبات", "Attendance & payroll")}</button>
            </div>
          </div>
          <div className="pricing-count">
            <label>{t("شريحة الموظفين", "Company size")}</label>
            <div className="pricing-toggle-group" role="group" aria-label={t("شريحة الموظفين", "Company size")}>
              {([20, 50, 150] as const).map(size => <button key={size} type="button" aria-pressed={tier === size} className={tier === size ? "active" : ""} onClick={() => setTier(size)}>{t(`حتى ${size}`, `Up to ${size}`)}</button>)}
            </div>
          </div>
          <div className="pricing-count">
            <label htmlFor="count-field-reps">{t("مناديب الميدان", "Field reps")}<span>{t(`أول ${INCLUDED_FIELD_REPS} داخل الباقة · +${FIELD_REP_PRICE} ج للمندوب`, `First ${INCLUDED_FIELD_REPS} free · +${FIELD_REP_PRICE} EGP/rep`)}</span></label>
            <input id="count-field-reps" type="number" min={0} step={1} value={fieldReps} onChange={e => setFieldReps(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
            <span>{cost.billableFieldReps > 0 ? t(`${fmt(cost.billableFieldReps)} إضافي × ${FIELD_REP_PRICE} = ${fmt(cost.fieldMonthly)} جنيه شهريًا`, `${fmt(cost.billableFieldReps)} extra × ${FIELD_REP_PRICE} = ${fmt(cost.fieldMonthly)} EGP/mo`) : t("مشمول داخل الباقة (0 جنيه إضافي)", "Included in plan (EGP 0 extra)")}</span>
          </div>
        </div>
        <div className="pricing-billing-row">
          <div className="pricing-toggle-group" role="group" aria-label={t("دورة السداد", "Billing cycle")}>
            <button type="button" aria-pressed={!annual} className={!annual ? "active" : ""} onClick={() => setAnnual(false)}>{t("شهري", "Monthly")}</button>
            <button type="button" aria-pressed={annual} className={annual ? "active" : ""} onClick={() => setAnnual(true)}>{t(`سنوي (${ANNUAL_BILLABLE_MONTHS} شهور بدل 12)`, `Annual (${ANNUAL_BILLABLE_MONTHS} months for 12)`)}</button>
          </div>
        </div>
        <div className="pricing-total" aria-live="polite">
          <span>
            {annual ? t("الإجمالي السنوي", "Annual total") : t("الإجمالي الشهري", "Monthly total")}
            <small>
              {annual
                ? t(`10 شهور بدل 12 — توفر ${fmt(cost.yearlySavings)} جنيه سنويًا`, `10 months instead of 12 — save EGP ${fmt(cost.yearlySavings)} yearly`)
                : t(`الباقة ${fmt(cost.baseMonthly)} ج + الميدان ${fmt(cost.fieldMonthly)} ج`, `Plan EGP ${fmt(cost.baseMonthly)} + Field EGP ${fmt(cost.fieldMonthly)}`)}
            </small>
          </span>
          <strong data-testid="monthly-total">{fmt(annual ? cost.yearly : cost.monthly)} <small>{annual ? t("جنيه / سنة", "EGP / year") : t("جنيه / شهر", "EGP / month")}</small></strong>
        </div>
        <Button className="landing-cta" onClick={() => setDemoOpen(true)}>{t("ناقش اشتراكك معنا", "Discuss your subscription")}<ArrowLeft /></Button>
      </div></section>

      <section className="landing-section landing-container pricing-comparison"><h2>{t("قارن الباقات", "Compare plans")}</h2>
        <div className="pricing-table-scroll" tabIndex={0} role="region" aria-label={t("مقارنة الباقات", "Plan comparison")}><table><thead><tr><th scope="col">{t("الميزة", "Feature")}</th>{plans.map(plan => <th scope="col" key={plan.id}>{plan.title}<span>{t(`من ${fmt(plan.tiers[0]!.monthly)} ج / شهر`, `From EGP ${fmt(plan.tiers[0]!.monthly)} / mo`)}</span></th>)}</tr></thead><tbody>{comparison.map(row => <tr key={row.feature}><th scope="row">{row.label}</th>{plans.map(plan => <td key={plan.id}>{PLAN_FEATURES[plan.id][row.feature] ? <><CheckCircle2 aria-hidden="true" /><span className="sr-only">{t("متاح", "Included")}</span></> : <><span aria-hidden="true">—</span><span className="sr-only">{t("غير متاح", "Not included")}</span></>}</td>)}</tr>)}</tbody></table></div>
      </section>



      <MarketingVideos />
      <section className="pricing-faq landing-container"><div className="section-heading"><span className="section-kicker">{t("أسئلة حقيقية بجواب مباشر", "Real questions, direct answers")}</span><h2>{t("سؤال في بالك؟", "Have a question?")}<br /><span>{t("غالبًا الإجابة هنا.", "The answer is probably here.")}</span></h2></div>
        <div className="faq-list">{faqs.map(([q, a], i) => <details key={q} open={i === 0}><summary><ChevronDown size={18} /><span className="problem-text">{q}</span></summary><div className="solution"><p>{a}</p></div></details>)}</div>
      </section>

      <section className="landing-final"><div className="landing-container"><span className="section-kicker">{t("جاهز تجربها قبل ما تدفع جنيه؟", "Try it before you pay a pound?")}</span><h2>{t("شوفها بشركة زي", "See it with a company like")}<br /><span>{t("شركتك.", "yours.")}</span></h2><p>{t("نجهّز لك عرضًا تجريبيًا ببيانات شركتك الحقيقية، وتحكم بنفسك قبل الاشتراك.", "We prepare a demo with your real company data so you can decide before subscribing.")}</p><Button className="landing-cta" size="lg" onClick={() => setDemoOpen(true)}>{t("اطلب ديمو الآن", "Request a demo")}<ArrowLeft /></Button><span className="final-note">{t("حسابات شركات معتمدة · بدون تسجيل عام", "Approved company accounts · No public sign-up")}</span></div></section>
    </main>
    <footer className="landing-footer landing-container"><img src={logo} alt={t("نواة", "Nawah")} width={160} height={70} /><p>{t("نواة — إدارة الموارد البشرية والحضور والرواتب", "Nawah — HR, attendance and payroll management")}</p><nav className="flex flex-wrap items-center gap-4 text-xs" aria-label={t("روابط الموقع", "Site links")}><Link to="/" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("الرئيسية", "Home")}</Link><Link to="/terms" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("الشروط والأحكام", "Terms")}</Link><Link to="/privacy" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("سياسة الخصوصية", "Privacy")}</Link><Link to="/security" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("الأمان", "Security")}</Link><Link to="/help" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("مركز المساعدة", "Help center")}</Link><a href="mailto:info@storhup.com" dir="ltr" className="inline-flex items-center gap-1.5 text-[var(--landing-muted)] hover:text-[var(--landing-teal)]"><Mail className="h-3.5 w-3.5" aria-hidden="true" />info@storhup.com</a></nav><span>{t("صُممت ليوم العمل الحقيقي.", "Designed for the real workday.")}</span></footer>
    <DemoRequestForm open={demoOpen} onOpenChange={setDemoOpen} />
  </div>;
}
