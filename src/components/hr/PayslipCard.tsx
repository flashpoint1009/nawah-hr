import type { ReactNode } from "react";
import { AlertTriangle, CalendarCheck, CalendarX, Clock, Plane, Timer, Briefcase } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { SecretPayField } from "@/components/hr/PayLock";
import { DED_COLS, sheetRow, type SheetEntry } from "@/lib/payroll-sheet";
import { payslipExplain } from "@/lib/payslip-explain";
import { cairoToday, rangeDays } from "@/lib/date-range";
import { daysLeftInCycle } from "@/lib/payroll-cycle";

export type SlipEntry = SheetEntry & {
  paid_days?: number | string | null;
  overtime_minutes?: number | null;
  created_at?: string | null;
};
export type SlipEmployee = {
  full_name?: string | null; employee_code?: string | null; job_title?: string | null;
  department_name?: string | null; bank_account?: string | null; insurance_number?: string | null;
} | null | undefined;

const STATUS: Record<string, string> = { draft: "مسودة", finalized: "معتمد", paid: "تم الصرف" };
const num = (v: unknown) => Number(v ?? 0) || 0;
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("ar-EG", { month: "long", year: "numeric", timeZone: "UTC" });

/** One employee payslip, same lines as the payroll sheet. Used on the payslip page and inside payroll. */
export function PayslipCard({ entry, emp, department, period, status }: {
  entry: SlipEntry; emp: SlipEmployee; department?: string | null | undefined; period: { from: string; to: string }; status?: string | null | undefined;
}) {
  const c = sheetRow(entry);
  const explainSteps = payslipExplain(entry);
  const earnings: [string, number][] = [["الأجر", c.basic], ["العمل الإضافي", c.extra], ["مكافآت وبدلات", c.bonus]];
  const deductions = DED_COLS.map(([l, k]) => [l, c[k]] as [string, number]).filter(([, v]) => v !== 0);
  const info: [string, ReactNode][] = [
    ["الكود", <span dir="ltr" className="num">{emp?.employee_code ?? "—"}</span>],
    ["الوظيفة", emp?.job_title || "—"],
    ["الإدارة", department || emp?.department_name || "—"],
    ["الرقم التأميني", <span dir="ltr" className="num">{emp?.insurance_number || "—"}</span>],
    ["الحساب البنكي", emp?.bank_account ? <span dir="ltr" className="num">•••• {emp.bank_account.slice(-4)}</span> : "نقدي"],
  ];
  const stats: [string, number, typeof Clock, string][] = [
    ["أيام العمل", num(entry.worked_days), Briefcase, "text-primary"],
    ["أيام مدفوعة", num(entry.paid_days), CalendarCheck, "text-success"],
    ["بلا تسجيل", num(entry.unpaid_days), CalendarX, num(entry.unpaid_days) ? "text-destructive" : "text-muted-foreground"],
    ["إجازات", num(entry.leave_days), Plane, "text-primary"],
    ["تأخير وانصراف (د)", num(entry.late_minutes) + num(entry.early_leave_minutes), Clock, "text-gold"],
    ["إضافي (د)", num(entry.overtime_minutes), Timer, "text-primary"],
  ];
  // Rule: days after the generation date are not judged yet — a draft made early shows them as pending, not paid or deducted.
  const generatedOn = entry.created_at ? cairoToday(new Date(entry.created_at)) : null;
  const isDraft = !status || status === "draft";
  const pendingDates = isDraft && generatedOn && period.from && period.to ? rangeDays(period).filter((d) => d > generatedOn) : [];
  const pending = pendingDates.length ? daysLeftInCycle(period, generatedOn!) : 0;

  return (
    <article className="overflow-hidden rounded-3xl border bg-card shadow-card print:rounded-none print:border-0 print:shadow-none">
      <header className="bg-hero px-6 py-5 text-primary-foreground">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-card px-2 py-1"><img src={logo} alt="شعار نواة" width={240} height={100} className="h-8 w-20 object-contain" /></span>
            <div>
              <div className="text-xs opacity-80">قسيمة راتب</div>
              <div className="text-lg font-bold">{monthLabel(period.to)}</div>
            </div>
          </div>
          <div className="text-end text-xs opacity-90">
            <div>الفترة من <span className="num" dir="ltr">{period.from}</span> إلى <span className="num" dir="ltr">{period.to}</span></div>
            {status && <span className="mt-1 inline-block rounded-full bg-card/15 px-2.5 py-0.5 font-semibold">{STATUS[status] ?? status}</span>}
          </div>
        </div>
        <div className="mt-4 text-2xl font-bold">{emp?.full_name ?? "—"}</div>
      </header>

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b bg-muted/30 px-6 py-4 text-sm sm:grid-cols-5">
        {info.map(([l, v]) => (
          <div key={l}><div className="text-[11px] text-muted-foreground">{l}</div><div className="mt-0.5 font-medium">{v}</div></div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 px-6 pt-5 sm:grid-cols-6">
        {stats.map(([l, v, Icon, cls]) => (
          <div key={l} className="rounded-2xl border bg-background p-2.5 text-center">
            <Icon className={`mx-auto h-4 w-4 ${cls}`} />
            <div className="num mt-1 text-lg font-bold">{v.toLocaleString("ar-EG")}</div>
            <div className="text-[11px] text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>

      {pending > 0 && (
        <div role="status" className="mx-6 mt-4 flex items-start gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
          <p>
            <b>قسيمة مبدئية.</b> اتعملت يوم <span className="num" dir="ltr">{generatedOn}</span>، وفاضل {pending.toLocaleString("ar-EG")} يوم في الدورة
            {" "}(<span className="num" dir="ltr">{pendingDates.length === 1 ? pendingDates[0] : `${pendingDates[0]} → ${pendingDates[pendingDates.length - 1]}`}</span>)
            {" "}لسه ما اتحسبش — لا مدفوع ولا مخصوم، فالأجر ظاهر كامل مؤقتًا. بعد نهاية الدورة اضغط «إعادة توليد» علشان يتحسب حضوره الفعلي.
          </p>
        </div>
      )}

      <div className="grid gap-5 px-6 py-5 md:grid-cols-2">
        <SlipTable title="المستحقات" rows={earnings} total={c.earnings} tone="earn" />
        <SlipTable title="الاستقطاعات" rows={deductions} total={c.deductions} tone="ded" empty="لا توجد استقطاعات" />
      </div>

      {explainSteps.length > 0 && (
        <details className="group mx-6 mb-5 overflow-hidden rounded-2xl border print:open">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/5">
            كيف حُسبت هذه القسيمة؟ <span className="text-xs font-normal text-muted-foreground">— خطوات الحساب بالأرقام</span>
          </summary>
          <dl className="divide-y border-t text-sm">
            {explainSteps.map((s) => (
              <div key={s.label} className="flex items-center justify-between gap-3 px-4 py-2">
                <dt>{s.label}<span className="block text-[11px] text-muted-foreground">{s.formula}</span></dt>
                <dd className="shrink-0"><SecretPayField value={s.value} /></dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <div className="mx-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-5 py-4">
        <div>
          <div className="text-sm font-semibold">صافي الراتب المستحق</div>
          <div className="text-xs text-muted-foreground">إجمالي المستحقات − إجمالي الاستقطاعات</div>
        </div>
        <div className={`text-3xl font-bold ${c.net < 0 ? "text-destructive" : "text-primary"}`}><SecretPayField value={c.net} /></div>
      </div>

      <footer className="px-6 pb-6 pt-4">
        <p className="text-xs text-muted-foreground">
          حصة صاحب العمل في التأمينات: <SecretPayField value={entry.social_insurance_comp} /> — لا تُخصم من الموظف. قيمة اليوم = الأجر ÷ 30.
        </p>
        <div className="mt-10 grid grid-cols-2 gap-10 text-center text-xs text-muted-foreground">
          <div className="border-t pt-2">توقيع الموظف</div>
          <div className="border-t pt-2">اعتماد الموارد البشرية</div>
        </div>
      </footer>
    </article>
  );
}

function SlipTable({ title, rows, total, tone, empty }: { title: string; rows: [string, number][]; total: number; tone: "earn" | "ded"; empty?: string }) {
  const color = tone === "earn" ? "text-primary" : "text-destructive";
  return (
    <section className="overflow-hidden rounded-2xl border">
      <h3 className={`border-b px-4 py-2.5 text-sm font-semibold ${tone === "earn" ? "bg-primary/5" : "bg-destructive/5"} ${color}`}>{title}</h3>
      <dl className="divide-y text-sm">
        {rows.map(([l, v]) => (
          <div key={l} className="flex items-center justify-between px-4 py-2"><dt className="text-muted-foreground">{l}</dt><dd><SecretPayField value={v} /></dd></div>
        ))}
        {!rows.length && <div className="px-4 py-3 text-center text-xs text-muted-foreground">{empty}</div>}
        <div className={`flex items-center justify-between px-4 py-2.5 font-bold ${color}`}><dt>الإجمالي</dt><dd><SecretPayField value={total} /></dd></div>
      </dl>
    </section>
  );
}
