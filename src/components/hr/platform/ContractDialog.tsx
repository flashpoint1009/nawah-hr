import { useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { computeContract, DEFAULT_CONTRACT_DISCOUNT, type BillingCycle } from "@/lib/contract-proposal";
import { FIELD_REP_PRICE, INCLUDED_FIELD_REPS, type PlanTierSize, type PlanTrack } from "@/lib/pricing-rules";

const CYCLE_LABEL: Record<BillingCycle, string> = { monthly: "شهري", quarterly: "ربع سنوي", yearly: "سنوي (10 شهور بدل 12)" };
const TRACK_LABEL: Record<PlanTrack, string> = { attendance: "حضور فقط", full: "حضور ومرتبات وطلبات" };
const egp = (n: number) => `${n.toLocaleString("ar-EG", { maximumFractionDigits: 2 })} ج.م`;

export function ContractDialog({ open, onOpenChange, companyName = "" }: { open: boolean; onOpenChange: (v: boolean) => void; companyName?: string }) {
  const [f, setF] = useState({ company: companyName, rep: "", address: "", cr: "", track: "full" as PlanTrack, tier: 50 as PlanTierSize, fieldReps: 0, discount: DEFAULT_CONTRACT_DISCOUNT, cycle: "quarterly" as BillingCycle, setup: 0, start: new Date().toISOString().slice(0, 10) });
  const [lastCompany, setLastCompany] = useState(companyName);
  if (companyName !== lastCompany) { setLastCompany(companyName); setF(s => ({ ...s, company: companyName })); }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(s => ({ ...s, [k]: e.target.type === "number" ? Number(e.target.value) : e.target.value }));
  const r = computeContract({ track: f.track, tier: f.tier, fieldReps: f.fieldReps, discountPct: f.discount, cycle: f.cycle, setupFee: f.setup });
  const rows = [
    { name: `باقة ${TRACK_LABEL[f.track]} (حتى ${f.tier} موظف)`, qty: "1 شركة", unit: r.baseMonthly, total: r.baseMonthly },
    ...(r.billableFieldReps > 0 ? [{ name: `مناديب ميدان إضافيون (بعد أول ${INCLUDED_FIELD_REPS} داخل الباقة)`, qty: `${r.billableFieldReps.toLocaleString("ar-EG")} مندوب`, unit: FIELD_REP_PRICE, total: r.fieldMonthly }] : []),
  ];
  const ready = f.company.trim().length >= 2 && r.monthlyGross > 0;

  return <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>عقد اشتراك وعرض سعر</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="اسم الشركة"><Input value={f.company} onChange={set("company")} /></Field>
          <Field label="الممثل القانوني"><Input value={f.rep} onChange={set("rep")} /></Field>
          <Field label="العنوان"><Input value={f.address} onChange={set("address")} /></Field>
          <Field label="السجل التجاري / البطاقة الضريبية"><Input value={f.cr} onChange={set("cr")} /></Field>
          <Field label="الباقة"><Select value={f.track} onValueChange={v => setF(s => ({ ...s, track: v as PlanTrack }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(TRACK_LABEL) as PlanTrack[]).map(k => <SelectItem key={k} value={k}>{TRACK_LABEL[k]}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="شريحة الموظفين"><Select value={String(f.tier)} onValueChange={v => setF(s => ({ ...s, tier: Number(v) as PlanTierSize }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{([20, 50, 150] as const).map(n => <SelectItem key={n} value={String(n)}>حتى {n} موظف</SelectItem>)}</SelectContent></Select></Field>
          <Field label={`مناديب الميدان (أول ${INCLUDED_FIELD_REPS} داخل الباقة، +${FIELD_REP_PRICE} ج)`}><Input type="number" min={0} value={f.fieldReps} onChange={set("fieldReps")} /></Field>
          <Field label="نسبة الخصم %"><Input type="number" min={0} max={100} value={f.discount} onChange={set("discount")} /></Field>
          <Field label="دورة السداد"><Select value={f.cycle} onValueChange={v => setF(s => ({ ...s, cycle: v as BillingCycle }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(CYCLE_LABEL) as BillingCycle[]).map(c => <SelectItem key={c} value={c}>{CYCLE_LABEL[c]}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="رسوم التهيئة (مرة واحدة)"><Input type="number" min={0} value={f.setup} onChange={set("setup")} /></Field>
          <Field label="تاريخ بداية التعاقد"><Input type="date" value={f.start} onChange={set("start")} /></Field>
        </div>
        <div className="rounded-xl border bg-muted/40 p-4 text-sm space-y-1">
          <p>الشهري قبل الخصم: <b>{egp(r.monthlyGross)}</b> · بعد خصم {r.pct}%: <b className="text-primary">{egp(r.monthlyNet)}</b></p>
          <p>قيمة الدفعة ({CYCLE_LABEL[f.cycle]}): <b>{egp(r.periodNet)}</b> · أول دفعة شاملة التهيئة: <b>{egp(r.firstPayment)}</b></p>
        </div>
        <Button disabled={!ready} onClick={() => window.print()}><Printer />طباعة العقد / حفظ PDF</Button>
      </DialogContent>
    </Dialog>
    {open && createPortal(<div className="contract-print" dir="rtl">
      <section className="contract-page contract-cover">
        <p className="contract-brand">نواة · Nawah HR</p>
        <h1>عقد اشتراك في منصة نواة السحابية</h1>
        <h2>{f.company}</h2>
        <p>للموارد البشرية والحضور والرواتب — متوافق مع قانون العمل 14/2025 وقانون التأمينات 148/2019</p>
        <p>تاريخ الإصدار: {new Date().toLocaleDateString("ar-EG")}</p>
      </section>
      <section className="contract-page">
        <h3>أولًا: الأطراف</h3>
        <p><b>الطرف الأول:</b> منصة نواة (مقدم الخدمة) — البريد الرسمي: <span dir="ltr">info@storhup.com</span>.</p>
        <p><b>الطرف الثاني:</b> {f.company}{f.rep && ` — ويمثلها ${f.rep}`}{f.address && ` — العنوان: ${f.address}`}{f.cr && ` — سجل/بطاقة ضريبية: ${f.cr}`}.</p>
        <h3>ثانيًا: الباقات والأسعار</h3>
        <table><thead><tr><th>البند</th><th>الكمية</th><th>السعر الشهري</th><th>الإجمالي الشهري</th></tr></thead>
          <tbody>{rows.map(x => <tr key={x.name}><td>{x.name}</td><td>{x.qty}</td><td>{egp(x.unit)}</td><td>{egp(x.total)}</td></tr>)}</tbody></table>
        <table><tbody>
          <tr><td>الإجمالي الشهري قبل الخصم</td><td>{egp(r.monthlyGross)}</td></tr>
          <tr><td>قيمة الدفعة ({CYCLE_LABEL[f.cycle]}) قبل الخصم</td><td>{egp(r.periodGross)}</td></tr>
          <tr><td>الخصم {r.pct}%</td><td>({egp(r.periodDiscount)})</td></tr>
          <tr><td><b>قيمة الدفعة بعد الخصم</b></td><td><b>{egp(r.periodNet)}</b></td></tr>
          {r.setupFee > 0 && <tr><td>رسوم التهيئة والتشغيل (مرة واحدة)</td><td>{egp(r.setupFee)}</td></tr>}
          <tr><td><b>القيمة السنوية بعد الخصم (10 شهور بدل 12)</b></td><td><b>{egp(r.yearlyNet)}</b></td></tr>
        </tbody></table>
        <p>الأسعار بالجنيه المصري شهريًا للشركة (أول 5 مناديب ميدان داخل الباقة) ولا تشمل ضريبة القيمة المضافة إن وجدت.</p>
      </section>
      <section className="contract-page">
        <h3>ثالثًا: التهيئة والتدريب</h3>
        <ul><li>إعداد الشركة ومواقعها وورديّاتها وقواعد الحضور والرواتب عبر معالج التهيئة.</li><li>استيراد بيانات الموظفين من Excel مع مراجعة قبل الاعتماد.</li><li>جلسة تدريب أونلاين لمسؤولي الموارد البشرية وجلسة للمديرين.</li></ul>
        <h3>رابعًا: مستوى الخدمة والدعم</h3>
        <table><thead><tr><th>الأولوية</th><th>الاستجابة</th><th>الحل المستهدف</th></tr></thead><tbody>
          <tr><td>عاجل — توقف النظام أو الرواتب</td><td>ساعة عمل</td><td>4 ساعات عمل</td></tr>
          <tr><td>مرتفع — وظيفة أساسية لمجموعة مستخدمين</td><td>4 ساعات عمل</td><td>يوم عمل</td></tr>
          <tr><td>عادي — تقرير أو خلل بسيط</td><td>يوم عمل</td><td>3 أيام عمل</td></tr>
          <tr><td>منخفض — استفسار أو اقتراح</td><td>يوم عمل</td><td>5 أيام عمل</td></tr>
        </tbody></table>
        <p>ساعات الدعم: الأحد إلى الخميس، 9 صباحًا – 5 مساءً بتوقيت القاهرة.</p>
        <p>التواصل الرسمي والدعم: <span dir="ltr">info@storhup.com</span>.</p>
      </section>
      <section className="contract-page">
        <h3>خامسًا: الشروط والأحكام</h3>
        <ol>
          <li>مدة العقد سنة ميلادية تبدأ من {new Date(f.start).toLocaleDateString("ar-EG")}، وتتجدد باتفاق الطرفين.</li>
          <li>يسدد الطرف الثاني الاشتراك بنظام {CYCLE_LABEL[f.cycle]} مقدمًا.</li>
          <li>زيادة عدد الموظفين خلال المدة تُحسب بنفس السعر بعد الخصم وبشكل تناسبي، ولا يجوز التخفيض خلال السنة.</li>
          <li>بيانات الطرف الثاني ملك له، معزولة عن الشركات الأخرى، ولا تُستخدم لأي غرض آخر.</li>
          <li>طرق الدفع: تحويل بنكي، إنستاباي، فودافون كاش.</li>
        </ol>
        <div className="contract-signs"><div><p>عن الطرف الأول</p><p>الاسم: ............</p><p>التوقيع: ............</p></div><div><p>عن الطرف الثاني</p><p>الاسم: {f.rep || "............"}</p><p>التوقيع والختم: ............</p></div></div>
      </section>
    </div>, document.body)}
  </>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
