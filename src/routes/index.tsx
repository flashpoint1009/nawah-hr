import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Bell, Building2, CalendarClock, CheckCircle2, ChevronDown, Fingerprint, Menu, ShieldCheck, Smartphone, Users, Wallet, X } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import heroOffice from "@/assets/hero-office.jpg";
import { Button } from "@/components/ui/button";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";
import { LandingPhone, LandingPreview } from "@/components/hr/LandingPreview";
import { FEATURE_LABELS, featuresForLimit } from "@/lib/subscription-rules";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({ meta: [
    { title: "نواة — إدارة الموارد البشرية والحضور والرواتب" },
    { name: "description", content: "نواة منصة عربية لإدارة موظفي شركتك، الحضور والورديات، الطلبات والرواتب. اكتشف الباقات واطلب عرضًا مخصصًا لشركتك." },
    { property: "og:title", content: "نواة — إدارة الموارد البشرية والحضور والرواتب" },
    { property: "og:description", content: "موظفوك، حضورك، ورواتبك في مساحة عمل واحدة. اكتشف نواة واطلب ديمو لشركتك." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }), component: Index,
});
const modules = [
  { icon: Fingerprint, title: "حضور واضح. ورديات منظمة.", text: "تابع الحضور والانصراف، واستورد سجلات البصمة، وراجع التأخير والورديات من مكان واحد.", tag: "الحضور والورديات" },
  { icon: CalendarClock, title: "كل طلب في مساره الصحيح.", text: "إجازات ومأموريات وأذونات وموافقات؛ الموظف يرسل طلبه والمدير يتابع القرار.", tag: "الطلبات والموافقات" },
  { icon: Wallet, title: "من الحضور إلى قسيمة الراتب.", text: "خطط أجور وبدلات وخصومات وسلف، مع حسابات التأمينات والضرائب وقسائم الموظفين.", tag: "الرواتب والأجور" },
  { icon: Building2, title: "شركة واحدة. فروع متصلة.", text: "ملفات الموظفين والإدارات والفروع والصلاحيات؛ تنظيم يناسب فرق المقر والمصنع والميدان.", tag: "الموظفون والهيكل" },
];
const faqs = [
  ["هل نواة مناسبة لشركتي؟", "نواة مخصصة لإدارة الموارد البشرية والحضور والرواتب في الشركات والمصانع والمقرات والفرق الميدانية. اطلب ديمو لعرض احتياجات شركتك واختيار الباقة المناسبة."],
  ["هل كل الباقات تشمل الرواتب؟", "لا. باقة ٢٥ موظفًا تشمل الحضور والمأموريات والأذونات، وإشعارات مدير الشركة فقط، دون رواتب. باقة ١٠٠ تضيف الإجازات والإضافي والرواتب، وباقة ٢٥٠ تشمل كل المميزات."],
  ["هل يستطيع الموظف استخدام نواة من الهاتف؟", "نعم، من بوابة الموظف يستطيع متابعة الحضور والأرصدة والطلبات، ويستطيع المدير متابعة فريقه والموافقات حسب صلاحياته وباقة الشركة."],
  ["كيف يتم إنشاء حسابات الشركة؟", "التسجيل العام مغلق. ينشئ مدير النظام الشركة وحسابات مسؤوليها، ثم يتم تنظيم وصول الموظفين حسب الصلاحيات."],
  ["هل يمكن استيراد البيانات الحالية؟", "تدعم نواة استيراد سجلات أجهزة البصمة من Excel، وتجهيز بيانات دخول الموظفين عبر استيراد مرتبط بكود الموظف. نراجع معك احتياجات نقل بيانات شركتك خلال الديمو."],
];
function Index() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    function openFromLink() { if (window.location.hash !== "#demo") return; setDemoOpen(true); window.history.replaceState(null, "", window.location.pathname + window.location.search); }
    openFromLink(); window.addEventListener("hashchange", openFromLink); return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  const nav = [["#features", "المميزات"], ["#mobile", "نواة على الهاتف"], ["#plans", "الباقات"], ["#faq", "الأسئلة الشائعة"]];
  return <div className="nawah-landing">
    <header className="landing-header"><div className="landing-container landing-header-inner"><a href="#" aria-label="نواة — الرئيسية" className="landing-logo"><img src={logo} alt="نواة" width={240} height={100} /></a><nav className="landing-desktop-nav" aria-label="التنقل الرئيسي">{nav.map(([href, label]) => <a href={href} key={href}>{label}</a>)}</nav><div className="landing-header-actions"><Button asChild variant="ghost" className="landing-login"><Link to="/auth">تسجيل الدخول<ArrowLeft /></Link></Button><Button onClick={() => setDemoOpen(true)} className="landing-cta header-demo">اطلب ديمو الآن<ArrowLeft /></Button><Button variant="ghost" size="icon" className="landing-menu-button" aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button></div></div>{menuOpen && <nav className="landing-mobile-nav" aria-label="قائمة الهاتف">{nav.map(([href, label]) => <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>)}<Link to="/auth">تسجيل الدخول</Link></nav>}</header>
    <main>
      <section className="landing-hero"><img src={heroOffice} alt="" className="landing-hero-photo" /><div className="landing-hero-wash" /><div className="landing-container hero-content"><div className="landing-eyebrow"><span />الموارد البشرية، بنواة واحدة</div><h1><span>نواة</span> لإدارة الموارد البشرية</h1><h2>موظفوك. حضورك. رواتبك.<br className="hero-mobile-break" /> في مكان واحد.</h2><p>مساحة عمل عربية تربط تفاصيل يوم العمل،<br className="hidden sm:block" /> من أول بصمة حضور إلى آخر موافقة وقسيمة راتب.</p><div className="hero-actions"><Button onClick={() => setDemoOpen(true)} size="lg" className="landing-cta">اطلب ديمو الآن<ArrowLeft /></Button><Button asChild size="lg" variant="ghost" className="landing-explore"><a href="#platform">اكتشف نواة<ChevronDown /></a></Button></div><div className="hero-proof"><span><ShieldCheck />صلاحيات حسب الدور</span><span><Smartphone />للمكتب والهاتف</span><span><CheckCircle2 />تجربة عربية كاملة</span></div><div id="platform" className="hero-product"><LandingPreview /></div></div></section>
      <section className="landing-audience"><div className="landing-container"><p>مصممة لتفاصيل العمل الحقيقي</p><div><span><Building2 />المقرات والشركات</span><span><Fingerprint />المصانع والورديات</span><span><Users />الفرق الميدانية</span><span><ShieldCheck />إدارة الفروع</span></div></div></section>
      <section id="features" className="landing-section landing-container"><div className="section-heading"><span className="section-kicker">مساحة واحدة، تفاصيل مترابطة</span><h2>كل ما يدير يوم العمل.<br /><span>وكل من يصنعه.</span></h2><p>أقل تشتتًا بين الملفات، وأكثر وضوحًا بين الموظفين والمديرين والموارد البشرية.</p></div><div className="landing-module-grid">{modules.map((m, i) => <article key={m.tag} className={`landing-module module-${i}`}><div className="module-top"><m.icon /><span>0{i + 1}</span></div><span className="module-tag">{m.tag}</span><h3>{m.title}</h3><p>{m.text}</p><a href="#platform">اكتشف المنصة<ArrowLeft size={16} /></a></article>)}</div></section>
      <section id="mobile" className="landing-mobile-section"><div className="landing-container mobile-section-inner"><div className="mobile-copy"><span className="section-kicker">نواة، أينما كان فريقك</span><h2>يوم العمل<br />معك على <span>الهاتف.</span></h2><p>بوابة للموظف، ومساحة للمدير. التفاصيل المهمة قريبة، حتى بعيدًا عن المكتب.</p><div className="mobile-benefits">{[[CalendarClock, "الأرصدة والطلبات", "متابعة الإجازات وإرسال الطلبات من الهاتف."], [Users, "فريقك وموافقاتك", "راجع طلبات الفريق حسب دورك وصلاحياتك."], [Bell, "تنبيهات تبقيك على اطلاع", "إشعارات للطلبات والقرارات حسب باقة الشركة."]].map(([Icon, title, text]) => { const I = Icon as typeof Bell; return <div key={String(title)}><I /><div><h3>{String(title)}</h3><p>{String(text)}</p></div></div>; })}</div><Button onClick={() => setDemoOpen(true)} className="landing-cta" size="lg">شاهدها في الديمو<ArrowLeft /></Button></div><div className="mobile-visual"><LandingPhone /><div className="mobile-floating-note"><CheckCircle2 /><div><strong>تم اعتماد الطلب</strong><span>كل قرار يصل لصاحبه</span></div></div></div></div></section>
      <section id="plans" className="landing-section landing-container"><div className="section-heading"><span className="section-kicker">مساحة تناسب حجم شركتك</span><h2>باقات واضحة.<span> وخطوة تالية أسهل.</span></h2><p>اختَر المميزات المناسبة لفريقك، واطلب عرضًا مخصصًا لشركتك.</p></div><div className="landing-plan-grid">{[25, 100, 250].map((limit, i) => <article className={`landing-plan ${i === 1 ? "plan-featured" : ""}`} key={limit}>{i === 1 && <span className="plan-badge">حضور ورواتب</span>}<span className="plan-name">{["الأساسية", "المتكاملة", "الشاملة"][i]}</span><h3>{["٢٥", "١٠٠", "٢٥٠"][i]}<span>موظفًا</span></h3><p>{["الحضور والطلبات اليومية", "إدارة الفريق ومسير الرواتب", "كل تفاصيل الموارد البشرية"][i]}</p><Button onClick={() => setDemoOpen(true)} variant={i === 1 ? "default" : "outline"} className={i === 1 ? "landing-cta" : "plan-button"}>اطلب عرضًا لشركتك<ArrowLeft /></Button><ul>{featuresForLimit(limit).map(f => <li key={f}><CheckCircle2 />{limit === 25 && f === "notifications" ? "إشعارات لمدير الشركة فقط" : FEATURE_LABELS[f]}</li>)}</ul>{limit === 25 && <small className="plan-note">لا تشمل الرواتب</small>}</article>)}</div></section>
      <section id="faq" className="landing-faq landing-container"><div><span className="section-kicker">قبل أن نبدأ</span><h2>أسئلة مهمة.<br /><span>إجابات واضحة.</span></h2><p>لديك احتياجات مختلفة؟<br />نتعرف عليها خلال الديمو.</p><Button variant="ghost" className="faq-demo" onClick={() => setDemoOpen(true)}>تحدث معنا<ArrowLeft /></Button></div><div className="faq-list">{faqs.map(([q, a]) => <details key={q}><summary>{q}<ChevronDown size={18} /></summary><p>{a}</p></details>)}</div></section>
      <section className="landing-final"><div className="landing-container"><span className="section-kicker">الخطوة التالية، تبدأ هنا</span><h2>خلّي كل تفاصيل شركتك<br />تجتمع في <span>نواة.</span></h2><p>شاهد المنصة، وناقش احتياجات فريقك، واختر الباقة المناسبة.</p><Button className="landing-cta" size="lg" onClick={() => setDemoOpen(true)}>اطلب ديمو الآن<ArrowLeft /></Button><span className="final-note">حسابات شركات معتمدة · بدون تسجيل عام</span></div></section>
    </main><footer className="landing-footer landing-container"><img src={logo} alt="نواة" width={160} height={70} /><p>نواة — إدارة الموارد البشرية والحضور والرواتب</p><span>صُممت ليوم العمل الحقيقي.</span></footer><DemoRequestForm open={demoOpen} onOpenChange={setDemoOpen} />
  </div>;
}
