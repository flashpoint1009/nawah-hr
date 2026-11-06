import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft as ArrowBack, ArrowRight, CheckCircle2, ChevronDown, Fingerprint, Menu, ShieldCheck, Smartphone, Users, Wallet, X } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { Button } from "@/components/ui/button";
import { MarketingVideos } from "@/components/hr/MarketingVideos";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";
import { estimateCost } from "@/lib/pricing-rules";
import { LangToggle, useSiteLang } from "@/lib/site-lang";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => ({
    ...pageHead("أسعار نواة | ابدأ بـ30 جنيه للموظف في الشهر", "ابدأ مع نواة بـ30 جنيه للموظف في الشهر، ما يعادل جنيهًا واحدًا في اليوم. برنامج موارد بشرية وحضور ورواتب للشركات في مصر. اطلب عرضًا تجريبيًا."),
    meta: [
      ...pageHead("أسعار نواة | ابدأ بـ30 جنيه للموظف في الشهر", "ابدأ مع نواة بـ30 جنيه للموظف في الشهر، ما يعادل جنيهًا واحدًا في اليوم. برنامج موارد بشرية وحضور ورواتب للشركات في مصر. اطلب عرضًا تجريبيًا.").meta,
      { property: "og:url", content: "https://nawah.storhup.com/pricing" },
    ],
    links: [{ rel: "canonical", href: "https://nawah.storhup.com/pricing" }],
  }), component: Pricing,
});

type T = (ar: string, en: string) => string;
const getIncluded = (t: T): [typeof Users, string, string][] => [
  [Users, t("الموظفون والهيكل", "People & structure"), t("ملفات كاملة، أقسام وفروع، وصلاحيات حسب الدور.", "Full files, departments, branches and role-based permissions.")],
  [Fingerprint, t("الحضور والبصمة", "Attendance & fingerprint"), t("بصمة من الموبايل بالموقع، واستيراد سجلات الأجهزة من Excel.", "Mobile check-in with location, and device log import from Excel.")],
  [Wallet, t("الرواتب والتأمينات", "Payroll & insurance"), t("حساب القسيمة بالمصروف الفعلي، والتأمينات وضريبة كسب العمل تلقائيًا.", "Payslips on actual pay, with automatic social insurance and income tax.")],
  [ShieldCheck, t("التزام القوانين", "Legal compliance"), t("متوافق مع قانون العمل 14/2025 والتأمينات 148/2019.", "Compliant with Egyptian Labor Law 14/2025 and Social Insurance Law 148/2019.")],
  [Smartphone, t("تطبيق «خدماتي»", "Employee self-service app"), t("حضور ورواتب وطلبات لكل موظف من هاتفه.", "Attendance, pay and requests for every employee on their phone.")],
];


const getFaqs = (t: T) => [
  [t("هل في باقات أو مميزات مدفوعة إضافية؟", "Are there extra paid plans or features?"), t("سعر البداية 30 جنيهًا للموظف في الشهر. الميزات والموديولات المتاحة تتحدد حسب اشتراك شركتك؛ ناقش احتياجاتك معنا في العرض التوضيحي.", "Pricing starts at EGP 30 per employee per month. Available features and modules depend on your subscription; discuss your needs with us in the demo.")],
  [t("إزاي بيتحسب عدد الموظفين؟", "How are employees counted?"), t("كل موظف مسجّل في الشركة بيدخل في الحساب، حتى لو مالوش حساب دخول على النظام.", "Every registered employee counts, even without a sign-in account.")],
  [t("لو الموظف مش شغال شهر كامل؟", "What if an employee works part of the month?"), t("السعر بيتحسب على الموظفين المسجّلين في كل يوم. لو موظف اتعيّن أو انتهت خدمته، الحساب بيتغير مع التغيير.", "Pricing is based on registered employees each day. When someone joins or leaves, the cost changes with it.")],
];

function Pricing() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [employees, setEmployees] = useState(50);
  const cost = estimateCost(employees);
  const { lang, t, dir } = useSiteLang();
  const ArrowLeft = lang === "en" ? ArrowRight : ArrowBack;
  const fmt = (n: number) => n.toLocaleString(lang === "en" ? "en-US" : "ar-EG");
  const included = getIncluded(t), faqs = getFaqs(t);
  useEffect(() => {
    function openFromLink() { if (window.location.hash !== "#demo") return; setDemoOpen(true); window.history.replaceState(null, "", window.location.pathname + window.location.search); }
    openFromLink(); window.addEventListener("hashchange", openFromLink); return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  return <div className="nawah-landing" dir={dir} lang={lang}>
    <header className="landing-header"><div className="landing-container landing-header-inner"><Link to="/" aria-label={t("نواة — الرئيسية", "Nawah — Home")} className="landing-logo"><img src={logo} alt={t("نواة", "Nawah")} width={240} height={100} /></Link><nav className="landing-desktop-nav" aria-label={t("التنقل الرئيسي", "Main navigation")}><Link to="/">{t("الرئيسية", "Home")}</Link></nav><div className="landing-header-actions"><LangToggle /><Button asChild variant="ghost" className="landing-login"><Link to="/auth">{t("تسجيل الدخول", "Sign in")}<ArrowLeft /></Link></Button><Button onClick={() => setDemoOpen(true)} className="landing-cta header-demo">{t("اطلب ديمو الآن", "Request a demo")}<ArrowLeft /></Button><Button variant="ghost" size="icon" className="landing-menu-button" aria-label={menuOpen ? t("إغلاق القائمة", "Close menu") : t("فتح القائمة", "Open menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button></div></div>{menuOpen && <nav className="landing-mobile-nav" aria-label={t("قائمة الهاتف", "Mobile menu")}><Link to="/" onClick={() => setMenuOpen(false)}>{t("الرئيسية", "Home")}</Link><Link to="/auth">{t("تسجيل الدخول", "Sign in")}</Link></nav>}</header>
    <main>
      <section className="pricing-hero"><div className="landing-container">
        <span className="section-kicker">{t("ابدأ بـ30 جنيه للموظف في الشهر.", "Start at EGP 30 per employee per month.")}</span>
        <h1>{t("جنيه واحد للموظف", "One pound per employee")}<br /><span>{t("في اليوم.", "per day.")}</span></h1>
        <p>{t("سعر البداية 30 جنيهًا للموظف في الشهر. اختر احتياجات شركتك وناقش الميزات المطلوبة في العرض التوضيحي.", "Pricing starts at EGP 30 per employee per month. Choose what your company needs and discuss features in the demo.")}</p>
      </div></section>

      <section className="landing-section landing-container"><div className="pricing-grid">
        <div className="pricing-card">
          <span className="pricing-badge">{t("سعر واحد لكل الشركة", "One price for the whole company")}</span>
          <div className="pricing-amount"><strong>1</strong><span>{t("جنيه / موظف / يوم", "EGP / employee / day")}</span></div>
          <div className="pricing-monthly">{t("= 30 جنيهًا للموظف في الشهر", "= EGP 30 per employee per month")}</div>
          <Button className="landing-cta pricing-cta" size="lg" onClick={() => setDemoOpen(true)}>{t("ابدأ بـ 30 جنيه", "Start at EGP 30")}<ArrowLeft /></Button>
          <ul className="pricing-notes">
            <li><CheckCircle2 />{t("كل الموظفين المسجّلين في شركتك يدخلون في الحساب.", "All registered employees in your company are counted.")}</li>
            <li><CheckCircle2 />{t("بدون حد أدنى لعدد الموظفين.", "No minimum number of employees.")}</li>
            <li><CheckCircle2 />{t("دعم عربي كامل من فريق نواة.", "Full support from the Nawah team in Arabic and English.")}</li>
          </ul>
        </div>
        <div className="pricing-side">
          <h2>{t("نواة حسب احتياجات شركتك", "Nawah, fitted to your company")}</h2>
          <ul className="pricing-included">{included.map(([Icon, title, text]) => { const I = Icon as typeof Users; return <li key={title}><I /><div><strong>{title}</strong><p>{text}</p></div></li>; })}</ul>
        </div>
      </div></section>

      <section className="landing-section landing-container"><div className="pricing-card" style={{ maxWidth: 640, marginInline: "auto" }}>
        <span className="pricing-badge">{t("احسب تكلفتك", "Estimate your cost")}</span>
        <label className="block text-sm font-medium" htmlFor="emp-count">{t("عدد موظفي شركتك: ", "Your number of employees: ")}<strong>{cost.employees}</strong></label>
        <input id="emp-count" type="range" min={1} max={1000} value={employees} onChange={(e) => setEmployees(Number(e.target.value))} className="w-full accent-primary my-3" />
        <input type="number" min={1} value={employees} onChange={(e) => setEmployees(Number(e.target.value))} aria-label={t("عدد الموظفين", "Number of employees")} className="w-28 rounded-md border bg-background px-2 py-1 text-foreground" />
        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
          <div><div className="text-xs opacity-80">{t("يوميًا", "Daily")}</div><strong>{fmt(cost.daily)} {t("ج", "EGP")}</strong></div>
          <div><div className="text-xs opacity-80">{t("شهريًا", "Monthly")}</div><strong>{fmt(cost.monthly)} {t("ج", "EGP")}</strong></div>
          <div><div className="text-xs opacity-80">{t("سنويًا", "Yearly")}</div><strong>{fmt(cost.yearly)} {t("ج", "EGP")}</strong></div>
        </div>
      </div></section>



      <MarketingVideos />
      <section className="pricing-faq landing-container"><div className="section-heading"><span className="section-kicker">{t("أسئلة حقيقية بجواب مباشر", "Real questions, direct answers")}</span><h2>{t("سؤال في بالك؟", "Have a question?")}<br /><span>{t("غالبًا الإجابة هنا.", "The answer is probably here.")}</span></h2></div>
        <div className="faq-list">{faqs.map(([q, a], i) => <details key={q} open={i === 0}><summary><ChevronDown size={18} /><span className="problem-text">{q}</span></summary><div className="solution"><p>{a}</p></div></details>)}</div>
      </section>

      <section className="landing-final"><div className="landing-container"><span className="section-kicker">{t("جاهز تجربها قبل ما تدفع جنيه؟", "Try it before you pay a pound?")}</span><h2>{t("شوفها بشركة زي", "See it with a company like")}<br /><span>{t("شركتك.", "yours.")}</span></h2><p>{t("نجهّز لك عرضًا تجريبيًا ببيانات شركتك الحقيقية، وتحكم بنفسك قبل الاشتراك.", "We prepare a demo with your real company data so you can decide before subscribing.")}</p><Button className="landing-cta" size="lg" onClick={() => setDemoOpen(true)}>{t("اطلب ديمو الآن", "Request a demo")}<ArrowLeft /></Button><span className="final-note">{t("حسابات شركات معتمدة · بدون تسجيل عام", "Approved company accounts · No public sign-up")}</span></div></section>
    </main>
    <footer className="landing-footer landing-container"><img src={logo} alt={t("نواة", "Nawah")} width={160} height={70} /><p>{t("نواة — إدارة الموارد البشرية والحضور والرواتب", "Nawah — HR, attendance and payroll management")}</p><nav className="flex flex-wrap items-center gap-4 text-xs" aria-label={t("روابط الموقع", "Site links")}><Link to="/" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("الرئيسية", "Home")}</Link><Link to="/terms" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("الشروط والأحكام", "Terms")}</Link><Link to="/privacy" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("سياسة الخصوصية", "Privacy")}</Link><Link to="/security" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("الأمان", "Security")}</Link><Link to="/help" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">{t("مركز المساعدة", "Help center")}</Link></nav><span>{t("صُممت ليوم العمل الحقيقي.", "Designed for the real workday.")}</span></footer>
    <DemoRequestForm open={demoOpen} onOpenChange={setDemoOpen} />
  </div>;
}
