import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronDown, Fingerprint, Menu, ShieldCheck, Smartphone, Users, Wallet, X } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { Button } from "@/components/ui/button";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "الأسعار — نواة | جنيه واحد للموظف في اليوم" },
      { name: "description", content: "باقة نواة بجنيه واحد للموظف في اليوم (30 جنيهًا للموظف في الشهر): ابدأ من غير باقات فرعية ولا رسوم مخفية — الرواتب والتأمينات، الحضور والبصمة، الطلبات، والتقارير." },
      { property: "og:title", content: "الأسعار — نواة | جنيه واحد للموظف في اليوم" },
      { property: "og:description", content: "30 جنيهًا للموظف في الشهر بس. ابدأ من غير رسوم مخفية. اطلب عرضًا تجريبيًا." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://nawah.storhup.com/pricing" }],
  }),
  component: Pricing,
});

const included: [typeof Users, string, string][] = [
  [Users, "الموظفون والهيكل", "ملفات كاملة، أقسام وفروع، وصلاحيات حسب الدور."],
  [Fingerprint, "الحضور والبصمة", "بصمة من الموبايل بالموقع، واستيراد سجلات الأجهزة من Excel."],
  [Wallet, "الرواتب والتأمينات", "حساب القسيمة بالمصروف الفعلي، والتأمينات وضريبة كسب العمل تلقائيًا."],
  [ShieldCheck, "التزام القوانين", "متوافق مع قانون العمل 14/2025 والتأمينات 148/2019."],
  [Smartphone, "تطبيق «خدماتي»", "حضور ورواتب وطلبات لكل موظف من هاتفه."],
];

const examples = [
  { count: 50, month: "1,500", year: "18,000" },
  { count: 100, month: "3,000", year: "36,000" },
  { count: 250, month: "7,500", year: "90,000" },
];

const faqs = [
  ["هل في باقات أو مميزات مدفوعة إضافية؟", "لأ. سعر واحد لكل شركة: جنيه واحد لكل موظف في اليوم، يعني 30 جنيهًا للموظف في الشهر — بدون باقات فرعية ولا رسوم مخفية."],
  ["إزاي بيتحسب عدد الموظفين؟", "كل موظف مسجّل في الشركة بيدخل في الحساب، حتى لو مالوش حساب دخول على النظام."],
  ["لو الموظف مش شغال شهر كامل؟", "السعر بيتحسب على الموظفين المسجّلين في كل يوم. لو موظف اتعيّن أو انتهت خدمته، الحساب بيتغير مع التغيير."],
];

function Pricing() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    function openFromLink() { if (window.location.hash !== "#demo") return; setDemoOpen(true); window.history.replaceState(null, "", window.location.pathname + window.location.search); }
    openFromLink(); window.addEventListener("hashchange", openFromLink); return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  return <div className="nawah-landing">
    <header className="landing-header"><div className="landing-container landing-header-inner"><Link to="/" aria-label="نواة — الرئيسية" className="landing-logo"><img src={logo} alt="نواة" width={240} height={100} /></Link><nav className="landing-desktop-nav" aria-label="التنقل الرئيسي"><Link to="/">الرئيسية</Link></nav><div className="landing-header-actions"><Button asChild variant="ghost" className="landing-login"><Link to="/auth">تسجيل الدخول<ArrowLeft /></Link></Button><Button onClick={() => setDemoOpen(true)} className="landing-cta header-demo">اطلب ديمو الآن<ArrowLeft /></Button><Button variant="ghost" size="icon" className="landing-menu-button" aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button></div></div>{menuOpen && <nav className="landing-mobile-nav" aria-label="قائمة الهاتف"><Link to="/" onClick={() => setMenuOpen(false)}>الرئيسية</Link><Link to="/auth">تسجيل الدخول</Link></nav>}</header>
    <main>
      <section className="pricing-hero"><div className="landing-container">
        <span className="section-kicker">سعر واحد. بلا مفاجآت.</span>
        <h1>جنيه واحد للموظف<br /><span>في اليوم.</span></h1>
        <p>يعني 30 جنيهًا للموظف في الشهر بس. ابدأ من غير باقات فرعية ولا رسوم مخفية — والسعر يتحرك مع عدد موظفيك.</p>
      </div></section>

      <section className="landing-section landing-container"><div className="pricing-grid">
        <div className="pricing-card">
          <span className="pricing-badge">سعر واحد لكل الشركة</span>
          <div className="pricing-amount"><strong>1</strong><span>جنيه / موظف / يوم</span></div>
          <div className="pricing-monthly">= 30 جنيهًا للموظف في الشهر</div>
          <Button className="landing-cta pricing-cta" size="lg" onClick={() => setDemoOpen(true)}>ابدأ بـ 30 جنيه<ArrowLeft /></Button>
          <ul className="pricing-notes">
            <li><CheckCircle2 />كل الموظفين المسجّلين في شركتك يدخلون في الحساب.</li>
            <li><CheckCircle2 />بدون حد أدنى لعدد الموظفين.</li>
            <li><CheckCircle2 />دعم عربي كامل من فريق نواة.</li>
          </ul>
        </div>
        <div className="pricing-side">
          <h2>كل شيء في السعر ده</h2>
          <ul className="pricing-included">{included.map(([Icon, title, text]) => { const I = Icon as typeof Users; return <li key={title}><I /><div><strong>{title}</strong><p>{text}</p></div></li>; })}</ul>
        </div>
      </div></section>

      <section className="pricing-examples"><div className="landing-container">
        <h2>أمثلة بسرعة الحساب</h2>
        <p>عدد موظفيك × 30 جنيهًا = فاتورتك شهريًا. مفيش أي حاجة تانية.</p>
        <div className="pricing-examples-grid">{examples.map(e => <div key={e.count} className="pricing-example"><span className="pricing-example-count"><Users />{e.count} موظف</span><strong>{e.month} <i>ج/شهر</i></strong><span>{e.year} ج/سنة</span></div>)}</div>
      </div></section>

      <section className="pricing-faq landing-container"><div className="section-heading"><span className="section-kicker">أسئلة حقيقية بجواب مباشر</span><h2>سؤال في بالك؟<br /><span>غالبًا الإجابة هنا.</span></h2></div>
        <div className="faq-list">{faqs.map(([q, a], i) => <details key={q} open={i === 0}><summary><ChevronDown size={18} /><span className="problem-text">{q}</span></summary><div className="solution"><p>{a}</p></div></details>)}</div>
      </section>

      <section className="landing-final"><div className="landing-container"><span className="section-kicker">جاهز تجربها قبل ما تدفع جنيه؟</span><h2>شوفها بشركة زي<br /><span>شركتك.</span></h2><p>نجهّز لك عرضًا تجريبيًا ببيانات شركتك الحقيقية، وتحكم بنفسك قبل الاشتراك.</p><Button className="landing-cta" size="lg" onClick={() => setDemoOpen(true)}>اطلب ديمو الآن<ArrowLeft /></Button><span className="final-note">حسابات شركات معتمدة · بدون تسجيل عام</span></div></section>
    </main>
    <footer className="landing-footer landing-container"><img src={logo} alt="نواة" width={160} height={70} /><p>نواة — إدارة الموارد البشرية والحضور والرواتب</p><nav className="flex flex-wrap items-center gap-4 text-xs" aria-label="روابط الموقع"><Link to="/" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الرئيسية</Link><Link to="/terms" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الشروط والأحكام</Link><Link to="/privacy" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">سياسة الخصوصية</Link><Link to="/security" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الأمان</Link><Link to="/help" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">مركز المساعدة</Link></nav><span>صُممت ليوم العمل الحقيقي.</span></footer>
    <DemoRequestForm open={demoOpen} onOpenChange={setDemoOpen} />
  </div>;
}
