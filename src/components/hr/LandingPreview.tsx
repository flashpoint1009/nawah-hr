import { useState } from "react";
import { Bell, CalendarDays, Fingerprint, LayoutDashboard, Users, Wallet, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/nawah-logo.png";

const views = [
  { name: "الحضور والورديات", icon: Fingerprint, title: "متابعة الحضور", values: ["١٨", "٣", "٢", "١"], labels: ["في الموعد", "متأخر", "في إجازة", "لم يسجل"], details: ["الوردية الصباحية", "الوردية الصباحية", "الوردية المسائية"], statuses: ["في الموعد", "متأخر", "في الموعد"] },
  { name: "الطلبات والموافقات", icon: CalendarDays, title: "صندوق الموافقات", values: ["٤", "٢", "١", "٣"], labels: ["إجازات", "أذونات", "مأموريات", "تم اعتمادها"], details: ["إجازة سنوية", "إذن خروج", "مأمورية"], statuses: ["قيد المراجعة", "تم الاعتماد", "قيد المراجعة"] },
  { name: "الرواتب", icon: Wallet, title: "مسير الرواتب", values: ["٢٤", "٣", "٢", "١"], labels: ["موظفًا", "بدلات", "خصومات", "مسير الشهر"], details: ["راتب شهري", "راتب شهري", "راتب شهري"], statuses: ["مسودة", "مسودة", "مسودة"] },
];
export function LandingPreview() {
  const [active, setActive] = useState(0);
  const view = views[active];
  if (!view) return null;
  return <div className="product-showcase">
    <div role="tablist" aria-label="عرض المنصة" className="product-tabs">{views.map((item, i) => <Button key={item.name} variant="ghost" role="tab" id={`product-tab-${i}`} aria-selected={active === i} aria-controls="product-panel" onClick={() => setActive(i)} className={active === i ? "product-tab-selected" : ""}><item.icon />{item.name}</Button>)}</div>
    <div className="product-browser" role="tabpanel" id="product-panel" aria-labelledby={`product-tab-${active}`}>
      <div className="browser-top"><div className="browser-dots"><i /><i /><i /></div><span>نواة · مساحة عمل الشركة</span><small>بيانات توضيحية</small></div>
      <div className="product-app"><aside className="product-sidebar"><img src={logo} alt="نواة" /><div className="selected"><LayoutDashboard />لوحة القيادة</div><div><Users />الموظفون</div><div><Fingerprint />الحضور والورديات</div><div><CalendarDays />الموافقات</div><div><Wallet />الرواتب</div><p>NAWAH HR</p></aside>
      <div className="product-main"><div className="product-topline"><span>مساحة العمل / {view.title}</span><Bell size={16} /></div><div className="product-title"><div><small>كل التفاصيل في مكان واحد</small><h3>{view.title}</h3></div><span>نظرة على يوم العمل</span></div>
      <div className="product-metrics">{view.labels.map((label, i) => <div key={label}><span className={`metric-symbol metric-${i}`}><Check size={14} /></span><strong>{view.values[i]}</strong><small>{label}</small></div>)}</div>
      <div className="product-table"><div className="product-table-title"><strong>ملخص الموظفين</strong><span>عرض اليوم</span></div><div className="product-row table-heading"><span>الموظف</span><span>التفاصيل</span><span>الحالة</span></div>{view.details.map((detail, i) => <div key={i} className="product-row"><span className="sample-person"><i>{i + 1}</i>موظف ٠٠{i + 1}</span><span>{detail}</span><span><em className={i === 1 ? "sample-status warm" : "sample-status"}>{view.statuses[i]}</em></span></div>)}</div>
      <div className="product-chart"><div><strong>ملخص أسبوع العمل</strong><span>الحضور المسجل</span></div><div className="chart-columns">{["bar-a", "bar-b", "bar-c", "bar-d", "bar-e", "bar-f", "bar-g"].map((bar, i) => <div key={bar}><i className={bar} /><span>{["س", "ح", "ن", "ث", "ر", "خ", "ج"][i]}</span></div>)}</div></div>
      </div></div>
    </div>
  </div>;
}

export function LandingPhone() {
  return <div className="phone-showcase"><div className="phone-speaker" /><div className="phone-brand"><img src={logo} alt="نواة" /><Bell size={18} /></div><p className="phone-eyebrow">مساحة الموظف</p><h3>صباح الخير</h3><p className="phone-subtitle">يوم عمل جديد، وكل شيء جاهز.</p><div className="phone-today"><Fingerprint size={36} /><span>حضور اليوم</span><strong>٠٨:٠٠ ص</strong><small><Check size={13} />تم تسجيل الحضور</small></div><div className="phone-balances"><div><strong>٧</strong><span>رصيد السنوية</span></div><div><strong>٤</strong><span>رصيد العارضة</span></div></div><h4>آخر الطلبات</h4><div className="phone-request"><CalendarDays size={21} /><div><strong>إجازة سنوية</strong><span>يوم واحد</span></div><Check size={18} /></div><div className="phone-nav"><LayoutDashboard /><CalendarDays /><Users /></div><small className="phone-example">بيانات توضيحية</small></div>;
}