import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Building2, Fingerprint, Users, Wallet } from "lucide-react";
import { platformRadar } from "@/lib/saas.functions";

const fmt = (n: number) => n.toLocaleString("ar-EG");

export function PlatformRadar() {
  const fetchRadar = useServerFn(platformRadar);
  const { data, isLoading, error } = useQuery({ queryKey: ["platform-radar"], queryFn: () => fetchRadar(), refetchInterval: 60_000 });
  if (isLoading) return <p className="py-10 text-center text-muted-foreground">جارِ تحميل الرادار…</p>;
  if (error || !data) return <p className="py-10 text-center text-destructive">تعذّر تحميل رادار المنصة</p>;
  const rows = data.rows;
  const total = (k: "employees" | "punchesToday" | "monthlyDue") => rows.reduce((s, r) => s + r[k], 0);
  const alerts = rows.flatMap((r) => r.alerts.map((a) => ({ company: r.name, text: a })));
  const tiles = [
    { icon: Building2, label: "شركات مشتركة", value: fmt(rows.length), sub: `${fmt(rows.filter((r) => r.status === "active").length)} نشطة` },
    { icon: Users, label: "موظفون نشطون", value: fmt(total("employees")) },
    { icon: Fingerprint, label: "بصمات اليوم", value: fmt(total("punchesToday")) },
    { icon: Wallet, label: "إيراد شهري متوقع", value: `${fmt(total("monthlyDue"))} ج` },
  ];
  return <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{tiles.map((t) => <div key={t.label} className="rounded-2xl border bg-card p-5 shadow-card">
      <t.icon className="h-5 w-5 text-primary" />
      <p className="mt-3 font-display text-3xl font-bold">{t.value}</p>
      <p className="text-sm text-muted-foreground">{t.label}{t.sub ? ` · ${t.sub}` : ""}</p>
    </div>)}</div>
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><AlertTriangle className="h-5 w-5 text-accent" />تنبيهات المنصة ({fmt(alerts.length)})</h2>
      {alerts.length ? <ul className="divide-y text-sm">{alerts.map((a, i) => <li key={i} className="flex justify-between gap-2 py-2"><span>{a.company}</span><span className="text-muted-foreground">{a.text}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">كل الشركات تعمل بشكل طبيعي.</p>}
    </section>
    <section className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-muted-foreground"><tr>{["الشركة", "الحالة", "الموظفون", "بصمات اليوم", "المستحق الشهري", "الفاتورة القادمة"].map((h) => <th key={h} className="p-3 text-start font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="border-t">
          <td className="p-3 font-medium">{r.name}</td>
          <td className="p-3">{r.status === "active" ? "نشطة" : r.status === "suspended" ? "موقوفة" : "بدون باقة"}</td>
          <td className="p-3">{fmt(r.employees)}</td>
          <td className="p-3">{fmt(r.punchesToday)}</td>
          <td className="p-3">{fmt(r.monthlyDue)} ج</td>
          <td className="p-3">{r.nextInvoice ? new Date(r.nextInvoice).toLocaleDateString("ar-EG") : "—"}</td>
        </tr>)}</tbody>
      </table>
    </section>
    <p className="text-xs text-muted-foreground">المستحق = عدد الموظفين النشطين × 30 جنيه شهريًا. حالة التحصيل الفعلية تحتاج ربط الدفع.</p>
  </div>;
}
