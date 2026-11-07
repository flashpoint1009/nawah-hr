import { useRef, useState } from "react";
import { ChevronDown, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import intro from "@/assets/videos/nawah_intro.mp4.asset.json";
import attendance from "@/assets/videos/nawah_attendance_payroll.mp4.asset.json";
import price from "@/assets/videos/nawah_start_price.mp4.asset.json";
import introPoster from "@/assets/videos/nawah_intro.jpg.asset.json";
import attendancePoster from "@/assets/videos/nawah_attendance_payroll.jpg.asset.json";
import pricePoster from "@/assets/videos/nawah_start_price.jpg.asset.json";
import "./MarketingVideos.css";
import { useSiteLang } from "@/lib/site-lang";
type T = (ar: string, en: string) => string;

const getVideos = (t: T) => [
  { id: "intro", title: t("نواة في مكان واحد", "Nawah in one place"), description: t("موظفوك، حضورك، رواتبك وطلبات فريقك.", "Your people, attendance, payroll and team requests."), asset: intro, poster: introPoster, duration: t("٢٢٫٥ ثانية", "22.5 sec") },
  { id: "attendance", title: t("من الحضور إلى الرواتب", "From attendance to payroll"), description: t("حضور وطلبات ورواتب حسب إعدادات شركتك.", "Attendance, requests and pay by your company settings."), asset: attendance, poster: attendancePoster, duration: t("٢٤٫٥ ثانية", "24.5 sec") },
  { id: "price", title: t("ابدأ بـ٣٠ جنيه", "Start at EGP 30"), description: t("حضور وتقارير فقط دون GPS؛ الرواتب والميدان في الباقات الأعلى.", "Attendance and reports only, without GPS; payroll and field tools are in higher plans."), asset: price, poster: pricePoster, duration: t("٢٢٫٥ ثانية", "22.5 sec") },
] as const;
const getQuestions = (t: T) => [
  { question: t("الموظف محتاج يشوف كل شاشات الشركة؟", "Does every employee see all company screens?"), answer: t("لا؛ كل مستخدم يشوف ما يخصه حسب دوره وصلاحياته، من الحضور والطلبات إلى الموافقات وتقارير الموارد البشرية.", "No. Each user sees only what fits their role and permissions, from attendance and requests to approvals and HR reports."), video: "intro", time: 11 },
  { question: t("لو شركتي مش بتستخدم GPS، ينفع أسجل الحضور بالسيلفي؟", "If my company doesn't use GPS, can we check in with a selfie?"), answer: t("نعم، إذا كانت السيلفي متاحة لشركتك واختارها المسؤول كطريقة الحضور. السيلفي إثبات بالصورة، وليست مطابقة بيومترية للوجه، ولا تحتاج الموقع عند استخدام طريقة السيلفي.", "Yes, if selfie is enabled for your company and the admin chooses it. A selfie is photo evidence, not biometric face matching, and needs no location."), video: "attendance", time: 8 },
  { question: t("الحضور والإضافي بيأثروا على الرواتب إزاي؟", "How do attendance and overtime affect pay?"), answer: t("الحساب يتبع خطة الأجر وقواعد الشركة للدوام والحضور والبدلات والخصومات والإضافي. الموارد البشرية تراجع مسودة كشف الرواتب قبل اعتمادها؛ الفيديو يعرض رحلة العمل بصورة توضيحية.", "Pay follows the pay plan and company rules for hours, attendance, allowances, deductions and overtime. HR reviews the draft payroll before approval; the video shows the flow for illustration."), video: "attendance", time: 17 },
  { question: t("٣٠ جنيه دي للشركة كلها ولا لكل موظف؟", "Is EGP 30 for the whole company or per employee?"), answer: t("لكل موظف شهريًا: ٣٠ للحضور بجهاز ثابت أو سيلفي دون GPS وتقارير الحضور فقط. ٥٠ تضيف GPS للمواقع الثابتة والرواتب والطلبات. الميدان إضافة ١٠٠ للموظف المعني فقط، بإجمالي ١٥٠؛ ليس لكل الشركة.", "Per employee monthly: EGP 30 for fixed-device or selfie attendance without GPS and attendance reports only. EGP 50 adds fixed-site GPS, payroll and requests. Field is an extra EGP 100 for selected employees only, totaling EGP 150, not for the whole company."), video: "price", time: 10 },
] as const;

export function MarketingVideos() {
  const { t } = useSiteLang();
  const videos = getVideos(t), questions = getQuestions(t);
  const players = useRef<Record<string, HTMLVideoElement | null>>({});
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [playBlocked, setPlayBlocked] = useState(false);
  async function watch(id: string, time: number) {
    const player = players.current[id];
    if (!player) return;
    player.scrollIntoView({ block: "center", behavior: "instant" });
    player.focus({ preventScroll: true });
    player.currentTime = time;
    try { await player.play(); setPlayBlocked(false); } catch { setPlayBlocked(true); }
  }
  return <section id="videos" className="marketing-videos landing-section landing-container" aria-labelledby="marketing-videos-title">
    <div className="section-heading"><span className="section-kicker">{t("شاهد نواة", "Watch Nawah")}</span><h2 id="marketing-videos-title">{t("يوم شركتك،", "Your company's day,")}<br /><span>{t("في ثلاث لقطات.", "in three clips.")}</span></h2></div>
    <div className="marketing-video-grid">{videos.map(video => <article key={video.id} id={`video-${video.id}`} className="marketing-video-item">
      <video ref={node => { players.current[video.id] = node; }} controls playsInline preload="none" poster={video.poster.url} aria-label={video.title} tabIndex={0} onError={() => setErrors(previous => ({ ...previous, [video.id]: true }))} onPlay={() => { Object.entries(players.current).forEach(([id, player]) => { if (id !== video.id) player?.pause(); }); }}>
        <source src={video.asset.url} type="video/mp4" />
        <a href={video.asset.url}>{t("فتح فيديو", "Open video")} {video.title}</a>
      </video>
      <h3>{video.title}</h3><p>{video.description}</p><p>{video.duration}</p>
      {errors[video.id] && <div className="marketing-video-error" role="status">{t("تعذر تحميل الفيديو.", "The video could not load.")} <a href={video.asset.url} target="_blank" rel="noreferrer">{t("افتح الفيديو مباشرة", "Open it directly")}</a></div>}
    </article>)}</div>
    <p className="marketing-video-note">{t("الواجهات والبيانات داخل الفيديوهات توضيحية.", "Screens and data in the videos are illustrative. Videos are in Arabic.")}</p>
    <div className="marketing-video-questions"><h3>{t("أسئلة عن الحضور والرواتب", "Questions about attendance and payroll")}</h3><div className="faq-list">{questions.map(item => <details key={item.question}><summary><span className="problem-text">{item.question}</span><ChevronDown size={18} /></summary><div className="solution"><p>{item.answer}</p><Button variant="ghost" className="marketing-watch" onClick={() => void watch(item.video, item.time)}><Play size={16} />{t("شاهد الإجابة في الفيديو", "Watch the answer in the video")}</Button></div></details>)}</div>
      {playBlocked && <p role="status" className="marketing-video-error">{t("اضغط تشغيل داخل الفيديو لمتابعة المشاهدة.", "Press play inside the video to continue.")}</p>}
    </div>
  </section>;
}
