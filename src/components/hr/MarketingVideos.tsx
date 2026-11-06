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

const videos = [
  { id: "intro", title: "نواة في مكان واحد", description: "موظفوك، حضورك، رواتبك وطلبات فريقك.", asset: intro, poster: introPoster, duration: "٢٢٫٥ ثانية" },
  { id: "attendance", title: "من الحضور إلى الرواتب", description: "حضور وطلبات ورواتب حسب إعدادات شركتك.", asset: attendance, poster: attendancePoster, duration: "٢٤٫٥ ثانية" },
  { id: "price", title: "ابدأ بـ٣٠ جنيه", description: "للموظف في الشهر، ما يعادل جنيهًا واحدًا في اليوم.", asset: price, poster: pricePoster, duration: "٢٢٫٥ ثانية" },
] as const;
const questions = [
  { question: "الموظف محتاج يشوف كل شاشات الشركة؟", answer: "لا؛ كل مستخدم يشوف ما يخصه حسب دوره وصلاحياته، من الحضور والطلبات إلى الموافقات وتقارير الموارد البشرية.", video: "intro", time: 11 },
  { question: "لو شركتي مش بتستخدم GPS، ينفع أسجل الحضور بالسيلفي؟", answer: "نعم، إذا كانت السيلفي متاحة لشركتك واختارها المسؤول كطريقة الحضور. السيلفي إثبات بالصورة، وليست مطابقة بيومترية للوجه، ولا تحتاج الموقع عند استخدام طريقة السيلفي.", video: "attendance", time: 8 },
  { question: "الحضور والإضافي بيأثروا على الرواتب إزاي؟", answer: "الحساب يتبع خطة الأجر وقواعد الشركة للدوام والحضور والبدلات والخصومات والإضافي. الموارد البشرية تراجع مسودة كشف الرواتب قبل اعتمادها؛ الفيديو يعرض رحلة العمل بصورة توضيحية.", video: "attendance", time: 17 },
  { question: "٣٠ جنيه دي للشركة كلها ولا لكل موظف؟", answer: "سعر البداية ٣٠ جنيهًا لكل موظف في الشهر، ما يعادل جنيهًا واحدًا في اليوم للموظف. ناقش احتياجات شركتك والميزات المطلوبة في العرض التوضيحي.", video: "price", time: 10 },
] as const;

export function MarketingVideos() {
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
    <div className="section-heading"><span className="section-kicker">شاهد نواة</span><h2 id="marketing-videos-title">يوم شركتك،<br /><span>في ثلاث لقطات.</span></h2></div>
    <div className="marketing-video-grid">{videos.map(video => <article key={video.id} id={`video-${video.id}`} className="marketing-video-item">
      <video ref={node => { players.current[video.id] = node; }} controls playsInline preload="none" poster={video.poster.url} aria-label={video.title} tabIndex={0} onError={() => setErrors(previous => ({ ...previous, [video.id]: true }))} onPlay={() => { Object.entries(players.current).forEach(([id, player]) => { if (id !== video.id) player?.pause(); }); }}>
        <source src={video.asset.url} type="video/mp4" />
        <a href={video.asset.url}>فتح فيديو {video.title}</a>
      </video>
      <h3>{video.title}</h3><p>{video.description}</p><p>{video.duration}</p>
      {errors[video.id] && <div className="marketing-video-error" role="status">تعذر تحميل الفيديو. <a href={video.asset.url} target="_blank" rel="noreferrer">افتح الفيديو مباشرة</a></div>}
    </article>)}</div>
    <p className="marketing-video-note">الواجهات والبيانات داخل الفيديوهات توضيحية.</p>
    <div className="marketing-video-questions"><h3>أسئلة عن الحضور والرواتب</h3><div className="faq-list">{questions.map(item => <details key={item.question}><summary><span className="problem-text">{item.question}</span><ChevronDown size={18} /></summary><div className="solution"><p>{item.answer}</p><Button variant="ghost" className="marketing-watch" onClick={() => void watch(item.video, item.time)}><Play size={16} />شاهد الإجابة في الفيديو</Button></div></details>)}</div>
      {playBlocked && <p role="status" className="marketing-video-error">اضغط تشغيل داخل الفيديو لمتابعة المشاهدة.</p>}
    </div>
  </section>;
}
