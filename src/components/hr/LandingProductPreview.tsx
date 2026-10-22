import { useState } from "react";
import { Bell, CalendarDays, Check, Fingerprint, LayoutDashboard, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import logo from "@/assets/nawah-logo.png";

const views = [
  { label: "الحضور والورديات", icon: Fingerprint, title: "متابعة الحضور", metrics: [["١٨", "في الموعد"], ["٣", "متأخر"], ["٢", "في إجازة"], ["١", "لم يسجل"]], rows: [["موظف ٠٠١", "الوردية الصباحية", "٠٨:٠٠", "في الموعد"], ["موظف ٠٠٢", "الوردية الصباحية", "٠٨:١٥", "متأخر"], ["موظف ٠٠٣", "الوردية الصباحية", "٠٧:٥٥", "في الموعد"]] },
  { label: "الطلبات والموافقات", icon: CalendarDays, title: "صندوق الموافقات", metrics: [["٤", "طلبات إجازة"], ["٢", "أذونات"], ["١", "مأمورية"], ["٣", "تم اعتمادها"]], rows: [["موظف ٠٠١", "إجازة سنوية", "يوم واحد", "قيد المراجعة"], ["موظف ٠٠٢", "إذن خروج", "ساعتان", "تم الاعتماد"], ["موظف ٠٠٣", "مأمورية", "يوم واحد", "قيد المراجعة"]] },
  { label: "الرواتب", icon: Wallet, title: "مسير الرواتب", metrics: [["٢٤", "موظفًا"], ["٣", "بدلات"], ["٢", "خصومات"], ["١", "مسير الشهر"]], rows: [["موظف ٠٠١", "راتب شهري", "قسيمة راتب", "مسودة"], ["موظف ٠٠٢", "راتب شهري", "قسيمة راتب", "مسودة"], ["موظف ٠٠٣", "راتب شهري", "قسيمة راتب", "مسودة"]] },
];

export function LandingProductPreview() {
  const [active, setActive] = useState(0);
  const view = views[active];
  if (!view) return null;
  return <div className="landing-product-wrap">
    <div className="landing-preview-tabs" role="tablist" aria-label="عرض المنصة">
      {views.map((item, i) => <Button key={item.label} role="tab" aria-selected={active === i} aria-controls="landing-preview-panel" id={`preview-tab-${i}`} variant="ghost" onClick={() => setActive(i)} className={active === i ? "preview-tab-active" : ""}><item.icon />{item.label}</Button>)}
    </div>
    <div className="landing-device" role="tabpanel" id="landing-preview-panel" aria-labelledby={`preview-tab-${active}`}>
      <div className="landing-device-bar"><span /><span /><span /><p>نواة · مساحة عمل الشركة</p><span className="preview-example">بيانات توضيحية</span></div>
      <div className="landing-dashboard">
        <aside className="preview-sidebar"><div className="preview-brand"><img src={logo} alt="" /><strong>نواة</strong></div><div className="preview-nav-selected"><LayoutDashboard />لوحة القيادة</div><div><Users />الموظفون</div><div><Fingerprint />الحضور</div><div><CalendarDays />الموافقات</div><div><Wallet />الرواتب</div><span className="preview-sidebar-end">NAWAH HR</span></aside>
        <div className="preview-main"><div className="preview-top"><span>مساحة العمل / {view.title}</span><Bell /></div><div className="preview-heading"><div><p>نظرة على يوم العمل</p><h3>{view.title}</h3></div><span className="preview-date">الوردية الصباحية</span></div>
          <div className="preview-metrics">{view.metrics.map(([value, label], i) => <div key={label}><span className={`preview-metric-icon metric-${i}`}><Check /></span><strong>{value}</strong><p>{label}</p></div>)}</div>
          <div className="preview-table"><div className="preview-table-title"><strong>ملخص الموظفين</strong><span>عرض اليوم</span></div><div className="preview-row preview-table-head"><span>الموظف</span><span>التفاصيل</span><span>التوقيت / النوع</span><span>الحالة</span></div>{view.rows.map((row, i) => <div className="preview-row" key={row[0]}><span className="preview-person"><i>{i + 1}</i>{row[0]}</span><span>{row[1]}</span><span>{row[2]}</span><span><em className={i === 1 ? "preview-status-warm" : "preview-status"}>{row[3]}</em></span></div>)}</div>
          <div className="preview-chart"><div><strong>حركة الحضور</strong><span>خلال أسبوع العمل</span></div><div className="preview-bars">{[65, 82, 72, 95, 87, 58, 76].map((height, i) => <div key={i}><span style={{ height: `${height}%` }} /><small>{["س", "ح", "ن", "ث", "ر", "خ", "ج"][i]}</small></div>)}</div></div>
        </div>
      </div>
    </div>
  </div>;
}

export function LandingPhonePreview() {
  return <div className="landing-phone"><div className="phone-camera" /><div className="phone-top"><img src={logo} alt="شعار نواة" /><strong>نواة</strong><Bell /></div><div className="phone-greeting"><p>يوم عمل جديد</p><h3>صباح الخير</h3><span>مساحة الموظف</span></div><div className="phone-attendance"><Fingerprint /><span>حضور اليوم</span><strong>٠٨:٠٠ ص</strong><p><span />تم تسجيل الحضور</p></div><div className="phone-balances"><div><strong>٧</strong><span>رصيد السنوية</span></div><div><strong>٤</strong><span>رصيد العارضة</span></div></div><h4>آخر الطلبات</h4><div className="phone-request"><CalendarDays /><div><strong>إجازة سنوية</strong><span>يوم واحد</span></div><Check /></div><div className="phone-bottom"><LayoutDashboard /><CalendarDays /><Users /></div><p className="phone-example">بيانات توضيحية</p></div>;
}