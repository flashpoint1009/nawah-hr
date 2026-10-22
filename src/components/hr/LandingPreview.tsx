import { useState } from "react";
import { Bell, CalendarDays, Check, ChevronDown, Clock, Fingerprint, LayoutDashboard, Plane, Search, TrendingUp, UserX, Users, Wallet, Banknote, FileText, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/nawah-logo.png";

type Tone = "teal" | "coral" | "ink" | "muted";
type View = {
  name: string; icon: typeof Fingerprint; title: string; subtitle: string;
  metrics: { label: string; value: string; note: string; icon: typeof Fingerprint; tone: Tone }[];
  tableTitle: string; columns: [string, string, string, string];
  rows: { name: string; dept: string; detail: string; status: string; tone: Tone }[];
  ring: { value: number; label: string; caption: string; legend: [string, string][] };
  chartTitle: string; chart: number[]; axis: string[];
};

const days = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];

const views: View[] = [
  {
    name: "الحضور والورديات", icon: Fingerprint, title: "متابعة الحضور", subtitle: "الخميس ٢٢ أكتوبر · كل الفروع",
    metrics: [
      { label: "حاضرون", value: "١٤٢", note: "من ١٦٨ موظفًا", icon: Users, tone: "teal" },
      { label: "متأخرون", value: "٩", note: "متوسط ١٢ دقيقة", icon: Clock, tone: "coral" },
      { label: "في إجازة", value: "١١", note: "معتمدة مسبقًا", icon: Plane, tone: "ink" },
      { label: "لم يسجلوا", value: "٦", note: "تم تنبيه المديرين", icon: UserX, tone: "muted" },
    ],
    tableTitle: "آخر تسجيلات البصمة", columns: ["الموظف", "الإدارة", "الحضور", "الحالة"],
    rows: [
      { name: "أحمد سمير", dept: "الإنتاج · المصنع", detail: "٠٧:٥٤ ص", status: "في الموعد", tone: "teal" },
      { name: "منى عادل", dept: "الموارد البشرية", detail: "٠٨:١٧ ص", status: "متأخر ١٧ د", tone: "coral" },
      { name: "كريم حسن", dept: "المبيعات · ميداني", detail: "٠٧:٥٩ ص", status: "في الموعد", tone: "teal" },
      { name: "سارة محمود", dept: "الحسابات", detail: "—", status: "إجازة سنوية", tone: "ink" },
    ],
    ring: { value: 92, label: "نسبة الالتزام", caption: "أعلى من الأسبوع الماضي بـ ٣٪", legend: [["في الموعد", "teal"], ["متأخر", "coral"]] },
    chartTitle: "الحضور خلال الأسبوع", chart: [86, 90, 88, 93, 91, 95, 92], axis: days,
  },
  {
    name: "الطلبات والموافقات", icon: CalendarDays, title: "صندوق الموافقات", subtitle: "طلبات بانتظار قرارك اليوم",
    metrics: [
      { label: "إجازات", value: "١٢", note: "٤ بانتظارك", icon: Plane, tone: "teal" },
      { label: "أذونات", value: "٥", note: "٢ اليوم", icon: Clock, tone: "coral" },
      { label: "مأموريات", value: "٣", note: "خارج المقر", icon: MapPin, tone: "ink" },
      { label: "سلف", value: "٢", note: "بانتظار الموارد", icon: Banknote, tone: "muted" },
    ],
    tableTitle: "طلبات حديثة", columns: ["الموظف", "نوع الطلب", "المدة", "الحالة"],
    rows: [
      { name: "محمد طارق", dept: "إجازة سنوية", detail: "يومان", status: "بانتظار المدير", tone: "coral" },
      { name: "هبة يوسف", dept: "إذن خروج", detail: "ساعتان", status: "معتمد", tone: "teal" },
      { name: "عمرو فتحي", dept: "مأمورية", detail: "يوم واحد", status: "معتمد", tone: "teal" },
      { name: "ريم خالد", dept: "سلفة", detail: "٣ أقساط", status: "قيد المراجعة", tone: "ink" },
    ],
    ring: { value: 78, label: "سرعة القرار", caption: "متوسط الرد خلال ٤ ساعات", legend: [["تم الرد", "teal"], ["بانتظار", "coral"]] },
    chartTitle: "الطلبات خلال الأسبوع", chart: [40, 62, 55, 70, 48, 66, 58], axis: days,
  },
  {
    name: "الرواتب", icon: Wallet, title: "مسير رواتب أكتوبر", subtitle: "مسودة · قبل الاعتماد والقفل",
    metrics: [
      { label: "صافي الرواتب", value: "١٫٨٤ م", note: "جنيه مصري", icon: Wallet, tone: "teal" },
      { label: "البدلات", value: "٢١٤ ك", note: "+٤٪ عن سبتمبر", icon: TrendingUp, tone: "ink" },
      { label: "الخصومات", value: "٣٨ ك", note: "تأخير وغياب", icon: UserX, tone: "coral" },
      { label: "القسائم", value: "١٦٨", note: "جاهزة للإرسال", icon: FileText, tone: "muted" },
    ],
    tableTitle: "مراجعة المسير", columns: ["الموظف", "الإدارة", "الصافي", "الحالة"],
    rows: [
      { name: "أحمد سمير", dept: "الإنتاج", detail: "٩٬٨٥٠ ج.م", status: "جاهز", tone: "teal" },
      { name: "منى عادل", dept: "الموارد البشرية", detail: "١٤٬٢٠٠ ج.م", status: "جاهز", tone: "teal" },
      { name: "كريم حسن", dept: "المبيعات", detail: "١١٬٦٠٠ ج.م", status: "مراجعة خصم", tone: "coral" },
      { name: "سارة محمود", dept: "الحسابات", detail: "١٣٬٤٧٥ ج.م", status: "جاهز", tone: "teal" },
    ],
    ring: { value: 96, label: "اكتمال المراجعة", caption: "٧ موظفين بانتظار المراجعة", legend: [["جاهز", "teal"], ["مراجعة", "coral"]] },
    chartTitle: "تكلفة الرواتب آخر ٧ أشهر", chart: [70, 72, 74, 73, 78, 80, 84], axis: ["أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر"],
  },
];

const sideNav: { icon: typeof Users; label: string; tab: number; badge?: string }[] = [
  { icon: LayoutDashboard, label: "لوحة القيادة", tab: -1 },
  { icon: Users, label: "الموظفون", tab: -1 },
  { icon: Fingerprint, label: "الحضور والورديات", tab: 0 },
  { icon: CalendarDays, label: "الموافقات", tab: 1, badge: "٤" },
  { icon: Wallet, label: "الرواتب", tab: 2 },
];


function AreaChart({ points }: { points: number[] }) {
  const w = 600, h = 120, min = Math.min(...points) - 10, max = Math.max(...points) + 4;
  const xy = points.map((p, i) => [w - (i / (points.length - 1)) * w, h - ((p - min) / (max - min)) * h] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return <svg viewBox={`0 0 ${w} ${h + 4}`} preserveAspectRatio="none" className="pv-area" aria-hidden="true">
    <defs><linearGradient id="pv-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" className="pv-stop-a" /><stop offset="100%" className="pv-stop-b" /></linearGradient></defs>
    {[0.25, 0.5, 0.75].map(g => <line key={g} x1="0" x2={w} y1={h * g} y2={h * g} className="pv-grid" />)}
    <path d={`${line} L${xy[xy.length - 1]?.[0] ?? 0},${h + 4} L${xy[0]?.[0] ?? w},${h + 4} Z`} fill="url(#pv-fill)" />
    <path d={line} className="pv-line" />
    {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 5 : 3} className={i === xy.length - 1 ? "pv-dot-last" : "pv-dot"} />)}
  </svg>;
}

export function LandingPreview() {
  const [active, setActive] = useState(0);
  const view = views[active];
  if (!view) return null;
  const circumference = 2 * Math.PI * 42;
  return <div className="product-showcase">
    <div role="tablist" aria-label="عرض المنصة" className="product-tabs">{views.map((item, i) => <Button key={item.name} variant="ghost" role="tab" id={`product-tab-${i}`} aria-selected={active === i} aria-controls="product-panel" onClick={() => setActive(i)} className={active === i ? "product-tab-selected" : ""}><item.icon />{item.name}</Button>)}</div>
    <div className="pv-frame" role="tabpanel" id="product-panel" aria-labelledby={`product-tab-${active}`}>
      <div className="pv-chrome"><div className="pv-dots"><i /><i /><i /></div><div className="pv-url">app.nawah.hr / {view.title}</div><span className="pv-sample">بيانات توضيحية</span></div>
      <div className="pv-app">
        <aside className="pv-side">
          <img src={logo} alt="نواة" className="pv-logo" />
          <span className="pv-side-label">القائمة</span>
          {sideNav.map(item => <div key={item.label} className={item.tab === active ? "pv-nav pv-nav-on" : "pv-nav"}><item.icon />{item.label}{item.badge && <b>{item.badge}</b>}</div>)}
          <div className="pv-company"><span>ن</span><div><strong>شركة النموذج</strong><small>٣ فروع · ١٦٨ موظفًا</small></div></div>
        </aside>
        <div className="pv-main">
          <div className="pv-top"><div className="pv-search"><Search />ابحث عن موظف أو طلب…</div><div className="pv-top-actions"><span className="pv-bell"><Bell /><i /></span><span className="pv-user"><span>م</span>مدير الموارد</span></div></div>
          <div className="pv-head"><div><h3>{view.title}</h3><small>{view.subtitle}</small></div><div className="pv-filters"><span>كل الفروع<ChevronDown /></span><span className="pv-filter-on">اليوم</span></div></div>
          <div className="pv-metrics">{view.metrics.map(m => <div key={m.label} className="pv-metric"><div className="pv-metric-top"><small>{m.label}</small><span className={`pv-ico pv-${m.tone}`}><m.icon /></span></div><strong>{m.value}</strong><em>{m.note}</em></div>)}</div>
          <div className="pv-grid-2">
            <div className="pv-card pv-table">
              <div className="pv-card-head"><strong>{view.tableTitle}</strong><span>عرض الكل</span></div>
              <div className="pv-row pv-row-head">{view.columns.map(c => <span key={c}>{c}</span>)}</div>
              {view.rows.map(r => <div key={r.name + r.detail} className="pv-row"><span className="pv-person"><i>{r.name.charAt(0)}</i>{r.name}</span><span className="pv-muted">{r.dept}</span><span>{r.detail}</span><span><em className={`pv-badge pv-${r.tone}`}>{r.status}</em></span></div>)}
            </div>
            <div className="pv-card pv-ring-card">
              <div className="pv-card-head"><strong>{view.ring.label}</strong></div>
              <div className="pv-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" className="pv-ring-bg" /><circle cx="50" cy="50" r="42" className="pv-ring-fg" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - view.ring.value / 100)} /></svg><div><strong>٪{view.ring.value.toLocaleString("ar-EG")}</strong></div></div>
              <p>{view.ring.caption}</p>
              <div className="pv-legend">{view.ring.legend.map(([l, t]) => <span key={l}><i className={`pv-${t}`} />{l}</span>)}</div>
            </div>
          </div>
          <div className="pv-card pv-chart"><div className="pv-card-head"><strong>{view.chartTitle}</strong><span className="pv-up"><TrendingUp />مستقر</span></div><AreaChart points={view.chart} /><div className="pv-days">{view.axis.map(d => <span key={d}>{d}</span>)}</div></div>
        </div>
      </div>
    </div>
  </div>;
}

export function LandingPhone() {
  return <div className="phone-showcase"><div className="phone-speaker" /><div className="phone-brand"><img src={logo} alt="نواة" /><Bell size={18} /></div><p className="phone-eyebrow">مساحة الموظف</p><h3>صباح الخير</h3><p className="phone-subtitle">يوم عمل جديد، وكل شيء جاهز.</p><div className="phone-today"><Fingerprint size={36} /><span>حضور اليوم</span><strong>٠٨:٠٠ ص</strong><small><Check size={13} />تم تسجيل الحضور</small></div><div className="phone-balances"><div><strong>٧</strong><span>رصيد السنوية</span></div><div><strong>٤</strong><span>رصيد العارضة</span></div></div><h4>آخر الطلبات</h4><div className="phone-request"><CalendarDays size={21} /><div><strong>إجازة سنوية</strong><span>يوم واحد</span></div><Check size={18} /></div><div className="phone-nav"><LayoutDashboard /><CalendarDays /><Users /></div><small className="phone-example">بيانات توضيحية</small></div>;
}
