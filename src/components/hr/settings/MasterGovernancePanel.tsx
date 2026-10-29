import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Check, LockKeyhole, Search, ShieldCheck, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/hooks/use-me";
import { getMasterGovernance, masterGovernanceAction } from "@/lib/master-governance.functions";
import { activeEmergency, canReopenPayroll, emergencyLabels, type governanceActionSchema } from "@/lib/master-governance-rules";
import { cairoToday, type DateRange } from "@/lib/date-range";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { StatusBadge } from "@/components/hr/AppShell";

type Action = z.infer<typeof governanceActionSchema>;
const actionLabels: Record<string, string> = { emergency: "منح تصريح يومي", revoke_emergency: "إلغاء تصريح الموقع", device: "تغيير اعتماد جهاز", device_policy: "حماية أجهزة الشركة", reopen: "إعادة المسير للمراجعة", switch_company: "تبديل الشركة", UPDATE: "تعديل", INSERT: "إضافة", DELETE: "حذف" };
export function MasterGovernancePanel() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const fetchData = useServerFn(getMasterGovernance);
  const perform = useServerFn(masterGovernanceAction);
  const today = cairoToday();
  const [range, setRange] = useState<DateRange>({ from: today, to: today });
  const [search, setSearch] = useState("");
  const [employee, setEmployee] = useState("");
  const [kind, setKind] = useState<"location" | "late">("location");
  const [pending, setPending] = useState<Omit<Action, "reason"> | null>(null);
  const [reason, setReason] = useState("");
  const data = useQuery({ queryKey: ["master-governance", me?.tenantId, range], queryFn: () => fetchData({ data: range }), enabled: me?.isMaster === true, refetchInterval: 30_000 });
  const change = useMutation({ mutationFn: async () => { if (!pending) throw new Error("اختر عملية"); return perform({ data: { ...pending, reason } }); }, onSuccess: async () => { setPending(null); setReason(""); toast.success("تم حفظ العملية وتسجيلها في الرقابة"); await qc.invalidateQueries(); }, onError: (e) => toast.error(e.message) });
  const ask = (action: Omit<Action, "reason">) => { setReason(""); setPending(action); };
  if (!me?.isMaster) return null;
  if (data.isPending) return <p className="py-8 text-muted-foreground">جارٍ تحميل مركز التحكم…</p>;
  if (data.isError || !data.data) return <div className="py-8 text-destructive">تعذر تحميل مركز التحكم <Button variant="outline" onClick={() => data.refetch()}>إعادة المحاولة</Button></div>;
  const d = data.data;
  const nameOf = (id: string | null) => d.staff.find((e) => e.id === id)?.full_name ?? (id === me.user.id ? "master" : "—");
  return <section className="space-y-5">
    <div className="flex items-center gap-3 border-b pb-5"><ShieldCheck className="h-9 w-9 text-primary" /><div><h2 className="text-xl font-bold">مركز تحكم master</h2><p className="text-sm text-muted-foreground">{d.staff.length} موظف · {d.devices.filter((x) => x.status === "pending").length} جهاز بانتظار الاعتماد · {d.emergencies.filter((r) => activeEmergency(r, today)).length} تصريح نشط</p></div></div>
    <Tabs defaultValue="emergency" dir="rtl">
      <TabsList className="h-auto flex-wrap gap-1"><TabsTrigger value="emergency"><AlertTriangle className="me-2 h-4 w-4" />الطوارئ</TabsTrigger><TabsTrigger value="phones"><Smartphone className="me-2 h-4 w-4" />الهواتف</TabsTrigger><TabsTrigger value="payroll"><LockKeyhole className="me-2 h-4 w-4" />الرواتب والسياسات</TabsTrigger><TabsTrigger value="audit"><Search className="me-2 h-4 w-4" />سجل الرقابة</TabsTrigger></TabsList>
      <TabsContent value="emergency" className="space-y-5">
        <div className="flex flex-wrap items-end gap-3 border-b py-4">
          <div className="w-full space-y-2 sm:w-64"><Label>الموظف</Label><Select value={employee} onValueChange={setEmployee}><SelectTrigger aria-label="موظف التصريح"><SelectValue placeholder="اختر الموظف" /></SelectTrigger><SelectContent>{d.staff.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name} — {e.employee_code}</SelectItem>)}</SelectContent></Select></div>
          <div className="w-full space-y-2 sm:w-64"><Label>تصريح اليوم</Label><Select value={kind} onValueChange={(v) => setKind(v as "location" | "late")}><SelectTrigger aria-label="نوع التصريح"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(emergencyLabels).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent></Select></div>
          <Button disabled={!employee} onClick={() => ask({ action: "emergency", user_id: employee, kind })}><Check className="h-4 w-4" />منح تصريح</Button>
        </div>
        <div className="divide-y">{d.emergencies.map((e) => <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><b>{nameOf(e.user_id)}</b><p className="text-sm">{emergencyLabels[e.kind as "location" | "late"]} · <span dir="ltr">{e.day}</span></p><p className="text-sm text-muted-foreground">{e.reason}</p></div><div className="flex items-center gap-2"><span className={activeEmergency(e, today) ? "text-primary" : "text-muted-foreground"}>{e.revoked_at ? "ملغى" : activeEmergency(e, today) ? "نشط اليوم" : "منتهي"}</span>{e.kind === "location" && activeEmergency(e, today) && <Button size="sm" variant="outline" onClick={() => ask({ action: "revoke_emergency", id: e.id })}><X className="h-4 w-4" />إلغاء</Button>}</div></div>)}{!d.emergencies.length && <p className="py-8 text-center text-muted-foreground">لا توجد تصاريح يومية.</p>}</div>
      </TabsContent>
      <TabsContent value="phones" className="space-y-5">
        <div className="flex items-center justify-between gap-4 border-b py-4"><Label htmlFor="trusted-phones">اشتراط هاتف معتمد للبصمة</Label><Switch id="trusted-phones" checked={d.deviceRequired} onCheckedChange={(enabled) => ask({ action: "device_policy", enabled })} /></div>
        <div className="overflow-x-auto"><table className="w-full text-start text-sm"><thead><tr className="border-b text-muted-foreground">{["الموظف", "الجهاز", "الحالة", "الاعتماد", ""].map((s) => <th key={s} className="p-3 text-start">{s}</th>)}</tr></thead><tbody>{d.devices.map((device) => <tr key={device.id} className="border-b"><td className="p-3 font-medium">{nameOf(device.user_id)}</td><td className="max-w-52 truncate p-3" title={device.device_model ?? ""}>{device.device_model ?? "هاتف"}</td><td className="p-3"><StatusBadge status={device.status} /></td><td className="p-3">{device.approved_at ? new Date(device.approved_at).toLocaleDateString("ar-EG") : "—"}</td><td className="flex gap-2 p-3">{device.status !== "approved" && <Button size="sm" onClick={() => ask({ action: "device", id: device.id, approved: true })}><Check className="h-4 w-4" />اعتماد</Button>}{device.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => ask({ action: "device", id: device.id, approved: false })}><X className="h-4 w-4" />إلغاء الاعتماد</Button>}</td></tr>)}</tbody></table>{!d.devices.length && <p className="py-8 text-center text-muted-foreground">لا توجد هواتف مسجلة.</p>}</div>
      </TabsContent>
      <TabsContent value="payroll" className="space-y-5">
        <div className="flex flex-wrap gap-2 border-b py-4"><Button variant="outline" asChild><Link to="/settings" search={{ tab: "salary" }}>سياسات الرواتب وخطط الأجور</Link></Button><Button variant="outline" asChild><Link to="/settings" search={{ tab: "attendance" }}>سياسات الحضور والتأخير</Link></Button><Button variant="outline" asChild><Link to="/settings" search={{ tab: "leave" }}>سياسات الإجازات</Link></Button></div>
        {d.runs.map((r) => <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-4"><div><p dir="ltr" className="font-semibold">{r.period_start} — {r.period_end}</p><StatusBadge status={r.status} /></div>{canReopenPayroll(r.status) ? <Button variant="outline" onClick={() => ask({ action: "reopen", id: r.id })}><LockKeyhole className="h-4 w-4" />إعادة للمراجعة</Button> : <span className="text-sm text-muted-foreground">{r.status === "paid" ? "مدفوع — محمي من إعادة الفتح" : "قيد المراجعة"}</span>}</div>)}{!d.runs.length && <p className="py-8 text-center text-muted-foreground">لا توجد مسيرات رواتب.</p>}
      </TabsContent>
      <TabsContent value="audit" className="space-y-4">
        <div className="flex flex-wrap gap-3 py-4"><DateRangePicker value={range} onChange={setRange} /><Input className="max-w-sm" aria-label="بحث سجل الرقابة" placeholder="بحث في العملية أو الموظف" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        {d.audit.filter((e) => `${actionLabels[e.action] ?? e.action} ${e.table_name} ${nameOf(e.actor_id)}`.toLowerCase().includes(search.toLowerCase())).map((e) => <div key={e.id} className="grid gap-2 border-b py-4 sm:grid-cols-[160px_1fr_120px]"><time className="text-sm text-muted-foreground">{new Date(e.created_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</time><div><b>{actionLabels[e.action] ?? e.action}</b><p className="text-xs text-muted-foreground">{e.table_name}</p>{e.new_data && typeof e.new_data === "object" && !Array.isArray(e.new_data) && typeof e.new_data["reason"] === "string" && <p className="text-sm">{e.new_data["reason"]}</p>}</div><span className="text-sm">{nameOf(e.actor_id)}</span></div>)}{!d.audit.length && <p className="py-8 text-center text-muted-foreground">لا توجد عمليات في الفترة المحددة.</p>}
      </TabsContent>
    </Tabs>
    <Dialog open={!!pending} onOpenChange={(open) => { if (!open && !change.isPending) setPending(null); }}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{pending ? actionLabels[pending.action] : "تأكيد العملية"}</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); change.mutate(); }}>{pending?.action === "reopen" && <p className="text-sm text-destructive">ستختفي القسائم من خدماتي وتعود أقساط السلف للمراجعة لحين إعادة الاعتماد.</p>}{pending?.action === "device" && pending.approved && <p className="text-sm text-muted-foreground">اعتماد هذا الهاتف يلغي اعتماد الهواتف الأخرى لهذا الموظف.</p>}<Label htmlFor="governance-reason">سبب العملية</Label><Input id="governance-reason" required minLength={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /><Button type="submit" disabled={change.isPending || reason.trim().length < 3}>{change.isPending ? "جارٍ الحفظ…" : "تأكيد وتسجيل"}</Button></form></DialogContent></Dialog>
  </section>;
}