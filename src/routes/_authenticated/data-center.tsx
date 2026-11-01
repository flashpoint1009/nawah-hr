import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Database, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { listCompaniesAndDemos } from "@/lib/saas.functions";
import { deleteCompanyRow, fixCompanyRow, listCompanyRows } from "@/lib/data-center.functions";
import { DATA_TABLES, findTable, validReason } from "@/lib/data-center";
import { PageHeader } from "@/components/hr/AppShell";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pageHead } from "@/lib/page-head";

const companies = queryOptions({ queryKey: ["companies-demos"], queryFn: () => listCompaniesAndDemos() });

export const Route = createFileRoute("/_authenticated/data-center")({
  staticData: { sitemap: false },
  head: () => pageHead("مركز بيانات الشركات | منصة نواة", "مراجعة وتصحيح وحذف بيانات الشركات المشتركة بسبب مسجل."),
  loader: ({ context }) => context.queryClient.ensureQueryData(companies),
  component: DataCenter,
});

type Action = { kind: "fix" | "delete"; id: string; field?: string; value?: string } | null;

function DataCenter() {
  const { data } = useSuspenseQuery(companies);
  const { data: me } = useMe();
  const [tenant, setTenant] = useState(data.companies[0]?.id ?? "");
  const [table, setTable] = useState(DATA_TABLES[0]!.key);
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState("");
  const list = useServerFn(listCompanyRows);
  const fix = useServerFn(fixCompanyRow);
  const del = useServerFn(deleteCompanyRow);
  const qc = useQueryClient();
  const key = ["data-center", tenant, table];
  const rows = useQuery({ queryKey: key, enabled: !!tenant, queryFn: () => list({ data: { tenant_id: tenant, table } }) });
  const t = findTable(table)!;
  const run = useMutation({
    mutationFn: async () => {
      if (!action) return;
      if (action.kind === "delete") await del({ data: { tenant_id: tenant, table, id: action.id, reason } });
      else await fix({ data: { tenant_id: tenant, table, id: action.id, field: action.field!, value: action.value ?? "", reason } });
    },
    onSuccess: () => { toast.success(action?.kind === "delete" ? "تم الحذف وتسجيل السبب" : "تم التصحيح وتسجيل السبب"); setAction(null); setReason(""); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر التنفيذ"),
  });
  if (!me?.isMaster) return <p className="text-muted-foreground">متاح لمالك المنصة فقط.</p>;

  return <div>
    <PageHeader title="مركز بيانات الشركات" subtitle="كل تصحيح أو حذف يحتاج سببًا مكتوبًا ويُسجَّل في سجل الرقابة." />
    <div className="mb-4 flex flex-wrap gap-3">
      <div className="w-60"><Select value={tenant} onValueChange={setTenant}><SelectTrigger aria-label="الشركة"><SelectValue placeholder="اختر الشركة" /></SelectTrigger>
        <SelectContent>{data.companies.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="flex flex-wrap gap-2">{DATA_TABLES.map(d => <Button key={d.key} size="sm" variant={d.key === table ? "default" : "outline"} onClick={() => setTable(d.key)}>{d.label}</Button>)}</div>
    </div>
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <div className="flex items-center gap-2 border-b p-3 text-sm text-muted-foreground"><Database className="h-4 w-4" /> {t.label} · {(rows.data?.count ?? 0).toLocaleString("ar-EG")} سجل (آخر ٢٠٠)</div>
      {rows.isPending ? <p className="p-6 text-muted-foreground">جارٍ التحميل…</p> : rows.error ? <p className="p-6 text-destructive">{rows.error.message}</p> :
      <table className="w-full text-sm">
        <thead><tr className="bg-muted/50">{t.columns.filter(c => c !== "id").map(c => <th key={c} className="p-2 text-start font-medium">{c}</th>)}<th className="p-2" /></tr></thead>
        <tbody>{rows.data?.rows.map(r => <tr key={String(r["id"])} className="border-t">
          {t.columns.filter(c => c !== "id").map(c => <td key={c} className="p-2">
            {t.editable.includes(c) ? <button className="group inline-flex items-center gap-1 hover:text-primary" onClick={() => setAction({ kind: "fix", id: String(r["id"]), field: c, value: String(r[c] ?? "") })}>{String(r[c] ?? "—")}<Pencil className="h-3 w-3 opacity-0 group-hover:opacity-100" /></button> : String(r[c] ?? "—")}
          </td>)}
          <td className="p-2 text-end">{table !== "profiles" && <Button size="icon" variant="ghost" aria-label="حذف السجل" onClick={() => setAction({ kind: "delete", id: String(r["id"]) })}><Trash2 className="h-4 w-4 text-destructive" /></Button>}</td>
        </tr>)}</tbody>
      </table>}
    </div>
    <Dialog open={!!action} onOpenChange={o => { if (!o) setAction(null); }}>
      <DialogContent dir="rtl"><DialogHeader><DialogTitle>{action?.kind === "delete" ? "حذف سجل" : `تصحيح ${action?.field}`}</DialogTitle></DialogHeader>
        {action?.kind === "fix" && <Input value={action.value} onChange={e => setAction({ ...action, value: e.target.value })} />}
        <Textarea placeholder="السبب (إلزامي، ١٠ أحرف على الأقل)" value={reason} onChange={e => setReason(e.target.value)} />
        <Button variant={action?.kind === "delete" ? "destructive" : "default"} disabled={!validReason(reason) || run.isPending} onClick={() => run.mutate()}>{action?.kind === "delete" ? "تأكيد الحذف" : "حفظ التصحيح"}</Button>
      </DialogContent>
    </Dialog>
  </div>;
}
