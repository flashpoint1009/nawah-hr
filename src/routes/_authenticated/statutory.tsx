import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { EGYPT_2026_STATUTORY as S, EGYPT_TAX_BRACKETS } from "@/lib/egypt-statutory";

export const Route = createFileRoute("/_authenticated/statutory")({
  staticData: { sitemap: false },
  head: () => pageHead("الشرائح القانونية | نواة", "نواة — الشرائح القانونية لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Statutory,
});

const n = (v: number) => new Intl.NumberFormat("ar-EG").format(v);
const p = (v: number) => `${(v * 100).toLocaleString("ar-EG", { maximumFractionDigits: 3 })}%`;

function Statutory() {
  let prev = 0;
  return (
    <>
      <PageHeader title="الشرائح والإعدادات القانونية" subtitle="قانون الضريبة على الدخل وقانون التأمينات الاجتماعية 148/2019 — 2026" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">التأمينات الاجتماعية</h2>
          <dl className="mt-3 space-y-2 text-sm">
            {[["الحد الأدنى للأجر التأميني", n(S.insuranceMinWage) + " ج.م"], ["الحد الأقصى للأجر التأميني", n(S.insuranceMaxWage) + " ج.م"],
              ["حصة الموظف", p(S.insuranceEmployeeRate)], ["حصة صاحب العمل", p(S.insuranceEmployerRate)],
              ["صندوق الشهداء (من الإجمالي)", p(S.martyrsFundRate)], ["صندوق الطوارئ (من الأساسي)", p(S.emergencyFundRate)],
              ["الإعفاء الشخصي السنوي", n(S.annualPersonalExemption) + " ج.م"]].map(([l, v]) => (
              <div key={l} className="flex justify-between border-b pb-2 last:border-0"><dt>{l}</dt><dd className="num font-medium">{v}</dd></div>
            ))}
          </dl>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">شرائح ضريبة كسب العمل (سنوي)</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-muted-foreground"><tr><th className="py-1 text-start">من</th><th className="text-start">إلى</th><th className="text-start">النسبة</th></tr></thead>
            <tbody className="divide-y">
              {EGYPT_TAX_BRACKETS.map((b) => {
                const row = <tr key={b.max}><td className="num py-2">{n(prev)}</td><td className="num">{b.max === Infinity ? "فأكثر" : n(b.max)}</td><td className="num font-medium">{p(b.rate)}</td></tr>;
                prev = b.max;
                return row;
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  );
}
