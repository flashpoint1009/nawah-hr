import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Bell, Building2, CalendarClock, CheckCircle2, ChevronDown, Fingerprint, Menu, ShieldCheck, Smartphone, Users, Wallet, X } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import heroOffice from "@/assets/hero-office.jpg";
import { Button } from "@/components/ui/button";
import { MarketingVideos } from "@/components/hr/MarketingVideos";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";
import { LandingPhone, LandingPreview } from "@/components/hr/LandingPreview";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    ...pageHead("نواة | برنامج الموارد البشرية والرواتب في مصر", "نواة منصة عربية لإدارة الموارد البشرية والرواتب في مصر: الحضور والانصراف، الإجازات، التأمينات وضريبة كسب العمل، وفق قانون العمل 14/2025. اطلب عرضًا تجريبيًا."),
    meta: [
      ...pageHead("نواة | برنامج الموارد البشرية والرواتب في مصر", "نواة منصة عربية لإدارة الموارد البشرية والرواتب في مصر: الحضور والانصراف، الإجازات، التأمينات وضريبة كسب العمل، وفق قانون العمل 14/2025. اطلب عرضًا تجريبيًا.").meta,
      { property: "og:url", content: "https://nawah.storhup.com/" },
      { property: "og:image", content: "https://nawah.storhup.com/og-nawah-v2.jpg" },
      { name: "twitter:image", content: "https://nawah.storhup.com/og-nawah-v2.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://nawah.storhup.com/" }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify([{"@context": "https://schema.org", "@type": "Organization", "@id": "https://nawah.storhup.com/#organization", "name": "نواة", "alternateName": "Nawah HR", "url": "https://nawah.storhup.com/"}, {"@context": "https://schema.org", "@type": "WebSite", "name": "نواة", "url": "https://nawah.storhup.com/", "inLanguage": "ar-EG", "publisher": {"@id": "https://nawah.storhup.com/#organization"}}, {"@context": "https://schema.org", "@type": "SoftwareApplication", "name": "نواة", "applicationCategory": "BusinessApplication", "operatingSystem": "Web", "url": "https://nawah.storhup.com/", "description": "نواة منصة عربية لإدارة الموارد البشرية والرواتب في مصر: الحضور والانصراف، الإجازات، التأمينات وضريبة كسب العمل، وفق قانون العمل 14/2025. اطلب عرضًا تجريبيًا.", "inLanguage": "ar-EG"}]) }],
  }), component: Index,
});
const modules = [
  { icon: Fingerprint, title: "حضور واضح. ورديات منظمة.", text: "تابع الحضور والانصراف، واستورد سجلات البصمة، وراجع التأخير والورديات من مكان واحد.", tag: "الحضور والورديات", points: ["استيراد البصمة من Excel", "تقرير شهري للتأخير", "أجهزة لكل فرع"] },
  { icon: CalendarClock, title: "كل طلب في مساره الصحيح.", text: "إجازات ومأموريات وأذونات؛ الموظف يرسل طلبه والمدير يتابع القرار.", tag: "الطلبات والموافقات", points: ["تنبيه فوري للمدير", "القرار يرجع للموظف"] },
  { icon: Wallet, title: "من الحضور إلى قسيمة الراتب.", text: "خطط أجور وبدلات وخصومات وسلف، مع التأمينات والضرائب.", tag: "الرواتب والأجور", points: ["قسيمة لكل موظف", "قفل الشهر بعد الاعتماد"] },
  { icon: Building2, title: "شركة واحدة. فروع متصلة.", text: "ملفات الموظفين والإدارات والفروع والصلاحيات؛ تنظيم يناسب فرق المقر والمصنع والميدان.", tag: "الموظفون والهيكل", points: ["صلاحيات حسب الدور", "نطاق لكل فرع", "هيكل إداري واضح"] },
];
const tickerItems = [
  [ShieldCheck, "صلاحيات حسب الدور والفرع"],
  [Smartphone, "للمكتب والهاتف"],
  [Fingerprint, "استيراد البصمة من Excel"],
  [Bell, "تنبيهات فورية بالصوت"],
  [CheckCircle2, "متوافق مع قانون العمل 14/2025"],
  [Wallet, "التأمينات والضرائب تلقائيًا"],
  [CalendarClock, "موافقات المدير المباشر"],
  [Building2, "فروع ومصانع متعددة"],
  [Users, "تجربة عربية كاملة"],
] as const;
const problems = [
  ["سجلات البصمة متفرقة في ملفات، ومراجعتها بتاخد أيام؟", "ارفع ملف البصمة كما هو؛ نواة تكتشف التكرار والصفوف التالفة، وتطلع لك تقرير شهري بالتأخير والغياب لكل موظف وفرع."],
  ["طلبات الإجازة والسلف بتضيع بين الورق والرسائل؟", "كل طلب له مسار واضح: الموظف يرسله من الهاتف، يوصل تنبيه فوري للمدير المباشر والموارد البشرية، والقرار يرجع للموظف."],
  ["حساب الرواتب كل شهر بياخد وقت وفيه أخطاء؟", "خطط أجور فيها البدلات والخصومات والسلف والأقساط، مع حسابات التأمينات والضرائب، وقفل الشهر بعد الاعتماد حتى لا يتغير شيء بعده."],
  ["رصيد الإجازات مش واضح للموظف ولا للموارد البشرية؟", "الرصيد يتحسب تلقائيًا كل شهر حسب قواعد الشركة، والموظف يشوف رصيده وطلباته من الهاتف بدون ما يسأل حد."],
  ["بيانات الرواتب الحساسة ممكن يشوفها أي حد؟", "كل مستخدم يشوف اللي يخصه فقط حسب دوره وفرعه، والرواتب مخفية برمز إضافي حتى داخل الموارد البشرية."],
  ["فروع ومصانع كتير وصعب تتابعها من مكان واحد؟", "لوحة عمليات لحظية تعرض الحضور والغياب والتأخير لكل فرع، مع تنبيه عند غياب وردية كاملة."],
];
function Index() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    function openFromLink() { if (window.location.hash !== "#demo") return; setDemoOpen(true); window.history.replaceState(null, "", window.location.pathname + window.location.search); }
    openFromLink(); window.addEventListener("hashchange", openFromLink); return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  const nav: [string, string][] = [["#features", "المميزات"], ["#mobile", "نواة على الهاتف"], ["#videos", "الفيديوهات"], ["#faq", "المشاكل والحلول"], ["/pricing", "الأسعار"]];
  return <div className="nawah-landing">
    <header className="landing-header"><div className="landing-container landing-header-inner"><a href="#" aria-label="نواة — الرئيسية" className="landing-logo"><img src={logo} alt="نواة" width={240} height={100} /></a><nav className="landing-desktop-nav" aria-label="التنقل الرئيسي">{nav.map(([href, label]) => href.startsWith("#") ? <a href={href} key={href}>{label}</a> : <Link to={href} key={href}>{label}</Link>)}</nav><div className="landing-header-actions"><Button asChild variant="ghost" className="landing-login"><Link to="/auth">تسجيل الدخول<ArrowLeft /></Link></Button><Button onClick={() => setDemoOpen(true)} className="landing-cta header-demo">اطلب ديمو الآن<ArrowLeft /></Button><Button variant="ghost" size="icon" className="landing-menu-button" aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</Button></div></div>{menuOpen && <nav className="landing-mobile-nav" aria-label="قائمة الهاتف">{nav.map(([href, label]) => href.startsWith("#") ? <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a> : <Link key={href} to={href} onClick={() => setMenuOpen(false)}>{label}</Link>)}<Link to="/auth">تسجيل الدخول</Link></nav>}</header>
    <main>
      <section className="landing-hero"><img src={heroOffice} alt="" className="landing-hero-photo" /><div className="landing-hero-wash" /><div className="landing-container hero-content"><div className="landing-eyebrow"><span />نواة · منصة الموارد البشرية والرواتب</div><span className="hero-law-badge"><ShieldCheck />متوافق مع قانون العمل 14/2025</span><h1 className="hero-slogan">قلب شركتك<br className="hero-mobile-break" /> <span>ينبض في نواة.</span></h1><h2>موظفوك. حضورك. رواتبك.<br className="hero-mobile-break" /> في مكان واحد.</h2><p>مساحة عمل عربية تربط تفاصيل يوم العمل،<br className="hidden sm:block" /> من أول بصمة حضور إلى آخر موافقة وقسيمة راتب.</p><div className="hero-actions"><Button onClick={() => setDemoOpen(true)} size="lg" className="landing-cta">اطلب ديمو الآن<ArrowLeft /></Button><Button asChild size="lg" variant="ghost" className="landing-explore"><a href="#platform">اكتشف نواة<ChevronDown /></a></Button></div><div className="hero-ticker" aria-label="مميزات نواة"><div className="hero-ticker-track">{[0, 1].map(copy => <div className="hero-ticker-set" key={copy} aria-hidden={copy === 1}>{tickerItems.map(([Icon, label]) => { const I = Icon as typeof Bell; return <span key={String(label)}><I />{String(label)}<i /></span>; })}</div>)}</div></div><div id="platform" className="hero-product"><LandingPreview /></div></div></section>
      <section className="landing-audience"><div className="landing-container"><p>مصممة لتفاصيل العمل الحقيقي</p><div><span><Building2 />المقرات والشركات</span><span><Fingerprint />المصانع والورديات</span><span><Users />الفرق الميدانية</span><span><ShieldCheck />إدارة الفروع</span></div></div></section>
      <section id="features" className="landing-section landing-container"><div className="section-heading"><span className="section-kicker">مساحة واحدة، تفاصيل مترابطة</span><h2>كل ما يدير يوم العمل.<br /><span>وكل من يصنعه.</span></h2><p>أقل تشتتًا بين الملفات، وأكثر وضوحًا بين الموظفين والمديرين والموارد البشرية.</p></div><div className="landing-module-grid">{modules.map((m, i) => <article key={m.tag} className={`landing-module module-${i}`}><div className="module-icon"><m.icon /></div><span className="module-tag">{m.tag}</span><h3>{m.title}</h3><p>{m.text}</p><ul className="module-points">{m.points.map(pt => <li key={pt}><CheckCircle2 />{pt}</li>)}</ul></article>)}</div></section>
      <section id="mobile" className="landing-mobile-section"><div className="landing-container mobile-section-inner"><div className="mobile-copy"><span className="section-kicker">نواة، أينما كان فريقك</span><h2>يوم العمل<br />معك على <span>الهاتف.</span></h2><p>بوابة للموظف، ومساحة للمدير. التفاصيل المهمة قريبة، حتى بعيدًا عن المكتب.</p><div className="mobile-benefits">{[[CalendarClock, "الأرصدة والطلبات", "متابعة الإجازات وإرسال الطلبات من الهاتف."], [Users, "فريقك وموافقاتك", "راجع طلبات الفريق حسب دورك وصلاحياتك."], [Bell, "تنبيهات تبقيك على اطلاع", "إشعارات للطلبات والقرارات حسب دورك."]].map(([Icon, title, text]) => { const I = Icon as typeof Bell; return <div key={String(title)}><I /><div><h3>{String(title)}</h3><p>{String(text)}</p></div></div>; })}</div><Button onClick={() => setDemoOpen(true)} className="landing-cta" size="lg">شاهدها في الديمو<ArrowLeft /></Button></div><div className="mobile-visual"><LandingPhone /><div className="mobile-floating-note"><CheckCircle2 /><div><strong>تم اعتماد الطلب</strong><span>كل قرار يصل لصاحبه</span></div></div></div></div></section>
      <section id="trust" className="landing-trust"><div className="landing-container"><div className="section-heading"><span className="section-kicker">لماذا تثق بنا شركتك</span><h2>مبنية على القانون.<br /><span>ومختبَرة قبل كل راتب.</span></h2></div><div className="trust-stats">{[["قانون العمل 14/2025", "امتثال موثّق مادة بمادة، والتأمينات 148/2019"], ["220+ اختبار آلي", "كل قاعدة حساب في الرواتب والحضور محمية باختبارات"], ["عزل كامل للبيانات", "بيانات كل شركة منفصلة تمامًا عن غيرها"], ["حماية إضافية للرواتب", "الرواتب مخفية برمز PIN حتى داخل الموارد البشرية"]].map(([t, s]) => <div key={t} className="trust-stat"><strong>{t}</strong><span>{s}</span></div>)}</div></div></section>
      <MarketingVideos />
      <section id="faq" className="landing-faq landing-container"><div><span className="section-kicker">مشاكل نعرفها كويس</span><h2>مشكلة تعرفها.<br /><span>وحل جاهز في نواة.</span></h2><p>عندك مشكلة مختلفة؟<br />نسمعها منك ونوريك حلها في الديمو.</p><Button variant="ghost" className="faq-demo" onClick={() => setDemoOpen(true)}>احكي لنا مشكلتك<ArrowLeft /></Button></div><div className="faq-list">{problems.map(([q, a], i) => <details key={q} open={i === 0}><summary><span className="problem-label">المشكلة</span><span className="problem-text">{q}</span><ChevronDown size={18} /></summary><div className="solution"><span className="solution-label"><CheckCircle2 />الحل في نواة</span><p>{a}</p></div></details>)}</div></section>
      <section className="landing-final"><div className="landing-container"><span className="section-kicker">الخطوة التالية، تبدأ هنا</span><h2>خلّي كل تفاصيل شركتك<br />تجتمع في <span>نواة.</span></h2><p>شاهد المنصة، وناقش احتياجات فريقك، ونجهّز لك مساحة شركتك.</p><Button className="landing-cta" size="lg" onClick={() => setDemoOpen(true)}>اطلب ديمو الآن<ArrowLeft /></Button><span className="final-note">حسابات شركات معتمدة · بدون تسجيل عام</span></div></section>
    </main><footer className="landing-footer landing-container"><img src={logo} alt="نواة" width={160} height={70} /><p>نواة — إدارة الموارد البشرية والحضور والرواتب</p><nav className="flex flex-wrap items-center gap-4 text-xs" aria-label="روابط قانونية"><Link to="/pricing" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الأسعار</Link><Link to="/terms" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الشروط والأحكام</Link><Link to="/privacy" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">سياسة الخصوصية</Link><Link to="/security" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الأمان</Link><Link to="/help" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">مركز المساعدة</Link></nav><span>صُممت ليوم العمل الحقيقي.</span></footer><DemoRequestForm open={demoOpen} onOpenChange={setDemoOpen} />
  </div>;
}
