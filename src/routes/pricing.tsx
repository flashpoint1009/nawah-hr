import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft as ArrowBack, ArrowRight, CheckCircle2, ChevronDown, Fingerprint, Mail, MapPin, Menu, Route as RouteIcon, X } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { Button } from "@/components/ui/button";
import { MarketingVideos } from "@/components/hr/MarketingVideos";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";
import { estimateMixedCost, MONTHLY_PRICES, PLAN_FEATURES, type PlanCounts } from "@/lib/pricing-rules";
import { LangToggle, useSiteLang } from "@/lib/site-lang";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => ({
    ...pageHead("أسعار نواة | حضور 30، مواقع 50، إضافة ميدان 100 جنيه", "باقات نواة لكل موظف شهريًا: حضور وتقارير دون GPS بـ30 جنيهًا، مواقع ثابتة ورواتب بـ50، وإضافة ميدان بـ100 للموظف المحدد فقط. احسب تكلفة شركتك."),
    meta: [
      ...pageHead("أسعار نواة | حضور 30، مواقع 50، إضافة ميدان 100 جنيه", "باقات نواة لكل موظف شهريًا: حضور وتقارير دون GPS بـ30 جنيهًا، مواقع ثابتة ورواتب بـ50، وإضافة ميدان بـ100 للموظف المحدد فقط. احسب تكلفة شركتك.").meta,
      { property: "og:url", content: "https://nawah.storhup.com/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://nawah.storhup.com/pricing" }],
  }), component: Pricing,
});

type T = (ar: string, en: string) => string;
const getFaqs = (t: T) => [
  [t("هل الـ30 جنيه تشمل كل المنصة؟", "Does EGP 30 include the whole platform?"), t("لا. تشمل الحضور بجهاز ثابت أو سيلفي دون GPS وتقارير الحضور فقط. باقة 50 تضيف GPS للمواقع الثابتة والرواتب وطلبات الموظفين، وإضافة الميدان 100 جنيه للموظف المحدد فقط.", "No. It covers fixed-device or selfie attendance without GPS and attendance reports only. EGP 50 adds fixed-site GPS, payroll and employee requests. The field add-on is EGP 100 for selected employees only.")],
  [t("ينفع موظفين الشركة يكونوا على باقات مختلفة؟", "Can employees have different plans?"), t("نعم، تختار لكل موظف حسب احتياجه: 30 أو 50 جنيهًا، ومن يحتاج الميدان يكون 50 + 100 = 150 جنيهًا شهريًا. لا تُضاف تكلفة الميدان لباقي الموظفين.", "Yes. Choose EGP 30 or 50 for each employee. Field employees cost 50 + 100 = EGP 150 monthly. Other employees are not charged for the field add-on.")],
  [t("هل السيلفي بصمة وجه؟ وهل التتبع شغال طوال اليوم؟", "Is a selfie biometric recognition? Is tracking always on?"), t("السيلفي إثبات بالصورة وليس مطابقة بيومترية للوجه. مشاركة الموقع الميداني تكون أثناء العمل مع فتح الشاشة وتفعيل المشاركة؛ لا نَعِد بتتبع دائم في الخلفية.", "A selfie is photo evidence, not biometric face matching. Field location is shared while on duty, with the screen open and sharing enabled; it is not always-on background tracking.")],
  [t("إزاي بيتحسب عدد الموظفين؟", "How are employees counted?"), t("كل موظف مسجّل في الشركة بيدخل في الحساب، حتى لو مالوش حساب دخول على النظام.", "Every registered employee counts, even without a sign-in account.")],
];

function Pricing() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [counts, setCounts] = useState<PlanCounts>({ attendance: 1, location: 0, field: 0 });
  const cost = estimateMixedCost(counts);
  const { lang, t, dir } = useSiteLang();
  const ArrowLeft = lang === "en" ? ArrowRight : ArrowBack;
  const fmt = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "ar-EG");
  const faqs = getFaqs(t);
  const plans = [
    { id: "attendance" as const, Icon: Fingerprint, title: t("الحضور والتقارير", "Attendance & reports"), price: MONTHLY_PRICES.attendance, description: t("حضور بسيط، دون طلب الموقع.", "Simple attendance, without GPS."), notes: [t("بصمة جهاز ثابت بالمقر واستيراد سجلاته", "Fixed-site device attendance and log import"), t("سيلفي من خارج الموقع دون GPS", "Off-site selfie without GPS"), t("تقارير حضور وانصراف وتصدير Excel", "Attendance reports and Excel export"), t("لا تشمل الرواتب أو طلبات الموظفين", "Payroll and employee requests not included")] },
    { id: "location" as const, Icon: MapPin, title: t("المواقع والموارد", "Locations & HR"), price: MONTHLY_PRICES.location, description: t("للموظف الذي يحتاج موقعًا ثابتًا ورواتب.", "For fixed-site attendance and payroll."), notes: [t("كل مزايا الحضور والتقارير", "All attendance and reporting features"), t("بصمة GPS داخل نطاق المواقع الثابتة", "GPS check-in within fixed-site boundaries"), t("سيلفي من المواقع الخارجية حسب سياسة الشركة", "External-site selfies under company policy"), t("الرواتب والتأمينات وطلبات الإجازات والأذونات", "Payroll, insurance, leave and permission requests")] },
    { id: "field" as const, Icon: RouteIcon, title: t("إضافة الميدان", "Field add-on"), price: MONTHLY_PRICES.fieldAddOn, description: t("فقط للمندوب أو الموظف الذي يتحرك ميدانيًا.", "Only for employees working in the field."), notes: [t("تُضاف لباقة الـ50 للموظف المحدد فقط", "Added only to selected EGP 50 employees"), t("مشاركة الموقع أثناء العمل والشاشة مفتوحة", "On-duty location sharing with the screen open"), t("خطوط سير وزيارات وإثبات الوصول", "Routes, visits and proof of arrival"), t("مبيعات أو توصيل وتوقيع وعمولات حسب النشاط", "Sales or delivery, signatures and commissions")] },
  ];
  const comparison: { label: string; feature: keyof typeof PLAN_FEATURES.attendance }[] = [
    { label: t("جهاز ثابت أو سيلفي دون GPS", "Fixed device or selfie without GPS"), feature: "selfie" },
    { label: t("تقارير الحضور وتصديرها", "Attendance reports and export"), feature: "attendanceReports" },
    { label: t("GPS للمواقع الثابتة", "Fixed-site GPS"), feature: "fixedGps" },
    { label: t("الرواتب والتأمينات", "Payroll and insurance"), feature: "payroll" },
    { label: t("طلبات الإجازات والأذونات", "Leave and permission requests"), feature: "employeeRequests" },
    { label: t("الميدان والمبيعات أو التوصيل", "Field, sales or delivery"), feature: "field" },
  ];
  useEffect(() => {
    function openFromLink() { if (window.location.hash !== "#demo") return; setDemoOpen(true); window.history.replaceState(null, "", window.location.pathname + window.location.search); }
    openFromLink(); window.addEventListener("hashchange", openFromLink); return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  return <div className="nawah-landing" dir={dir} lang={lang}><WhatsAppButton label={t("تواصل معنا على واتساب", "Chat with us on WhatsApp")} />
    <header className="landing-header"><div className="landing-container landing-header-inner"><Link to="/" aria-label={t("نواة — الرئيسية", "Nawah — Home")} className="landing-logo"><img src={logo} alt={t("نواة", "Nawah")} width={240} height={100} /></Link><nav className="landing-desktop-nav" aria-label={t("التنقل الرئيسي", "Main navigation")}><Link to="/">{t("الرئيسية", "Home")}</Link></nav><div className="landing-header-actions"><LangToggle /><Button asChild variant="ghost" className="landing-login"><Link to="/auth">{t("تسجيل الدخول", "Sign in")}<ArrowLeft /></Link></Button><Button onClick={() => setDemoOpen(true)} className="landing-cta header-demo">{t("اطلب ديمو الآن", "Request a demo")}<ArrowLeft /></Button><Button variant="ghost" size="icon" className="landing-menu-button" aria-label={menuOpen ? t("إغلاق القائمة", "Close menu") : t("فتح القائمة", "Open menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button></div></div>{menuOpen && <nav className="landing-mobile-nav" aria-label={t("قائمة الهاتف", "Mobile menu")}><Link to="/" onClick={() => setMenuOpen(false)}>{t("الرئيسية", "Home")}</Link><Link to="/auth">{t("تسجيل الدخول", "Sign in")}</Link></nav>}</header>
    <main>
      <section className="pricing-hero"><div className="landing-container">
        <span className="section-kicker">{t("ابدأ بـ30 جنيه للموظف في الشهر.", "Start at EGP 30 per employee per month.")}</span>
        <h1>{t("باقات نواة", "Nawah plans")}<br /><span>{t("حسب احتياج كل موظف.", "For each employee’s needs.")}</span></h1>
        <p>{t("حضور وتقارير بـ30، مواقع ورواتب بـ50، وإضافة ميدان بـ100 للموظف المعني فقط. اجمع الباقات داخل شركتك دون دفع تكلفة الميدان للجميع.", "Attendance and reports at EGP 30, locations and payroll at EGP 50, plus EGP 100 for selected field employees only. Mix plans within your company.")}</p>
      </div></section>

      <section className="landing-section landing-container pricing-plans"><div className="pricing-grid">
        {plans.map(({ id, Icon, title, price, description, notes }) => <article className={`pricing-card pricing-plan-${id}`} key={id}>
          <Icon className="pricing-plan-icon" aria-hidden="true" /><h2>{title}</h2><p className="pricing-plan-description">{description}</p>
          <div className="pricing-amount"><strong dir="ltr">{id === "field" ? "+" : ""}{price}</strong><span>{t("جنيه / موظف / شهر", "EGP / employee / month")}</span></div>
          <div className="pricing-monthly">{id === "field" ? t("50 + 100 = 150 جنيهًا إجماليًا", "50 + 100 = EGP 150 total") : id === "attendance" ? t("ما يعادل جنيهًا واحدًا في اليوم", "Equivalent to EGP 1 per day") : t("GPS ثابت، دون تتبع ميداني", "Fixed-site GPS, without field tracking")}</div>
          <ul className="pricing-notes">{notes.map(note => <li key={note}><CheckCircle2 /><span>{note}</span></li>)}</ul>
          <Button className="landing-cta pricing-cta" onClick={() => setDemoOpen(true)}>{id === "field" ? t("اطلب إضافة الميدان", "Request field add-on") : t("اطلب هذه الباقة", "Request this plan")}<ArrowLeft /></Button>
        </article>)}
      </div></section>

      <section className="pricing-calculator-band"><div className="landing-container">
        <h2>{t("احسب اشتراك شركتك", "Estimate your company subscription")}</h2><p>{t("كل موظف في فئة واحدة فقط؛ موظفو الميدان محسوبون بسعر 150 شامل باقة الـ50 والإضافة.", "Count each employee once. Field employees are EGP 150 including the EGP 50 plan and add-on.")}</p>
        <div className="pricing-counts">{plans.map(plan => <div className="pricing-count" key={plan.id}>
          <label htmlFor={`count-${plan.id}`}>{plan.title}<span>{plan.id === "field" ? "150" : plan.price} {t("ج / شهر", "EGP / month")}</span></label>
          <input id={`count-${plan.id}`} type="number" min={0} step={1} value={counts[plan.id]} onChange={e => setCounts(previous => ({ ...previous, [plan.id]: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))} />
          <span>{fmt(cost.breakdown[plan.id])} {t("جنيه شهريًا", "EGP monthly")}</span>
        </div>)}</div>
        <div className="pricing-total" aria-live="polite"><span>{t("الإجمالي الشهري", "Monthly total")}<small>{fmt(cost.employees)} {t("موظفًا — دون تكرار", "employees — counted once")}</small></span><strong data-testid="monthly-total">{fmt(cost.monthly)} <small>{t("جنيه", "EGP")}</small></strong></div>
        <Button className="landing-cta" onClick={() => setDemoOpen(true)}>{t("ناقش اشتراكك معنا", "Discuss your subscription")}<ArrowLeft /></Button>
      </div></section>

      <section className="landing-section landing-container pricing-comparison"><h2>{t("قارن الباقات", "Compare plans")}</h2>
        <div className="pricing-table-scroll" tabIndex={0} role="region" aria-label={t("مقارنة الباقات", "Plan comparison")}><table><thead><tr><th scope="col">{t("الميزة", "Feature")}</th>{plans.map(plan => <th scope="col" key={plan.id}>{plan.title}<span>{plan.id === "field" ? "150" : plan.price} {t("ج / شهر", "EGP / month")}</span></th>)}</tr></thead><tbody>{comparison.map(row => <tr key={row.feature}><th scope="row">{row.label}</th>{plans.map(plan => <td key={plan.id}>{PLAN_FEATURES[plan.id][row.feature] ? <><CheckCircle2 aria-hidden="true" /><span className="sr-only">{t("متاح", "Included")}</span></> : <><span aria-hidden="true">—</span><span className="sr-only">{t("غير متاح", "Not included")}</span></>}</td>)}</tr>)}</tbody></table></div>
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
