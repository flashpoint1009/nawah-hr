import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useSuspenseQuery, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Building2, Plus, Phone, CalendarClock, Check, Truck, FileText, AtSign } from "lucide-react";
import { ContractDialog } from "@/components/hr/platform/ContractDialog";
import { toast } from "sonner";
import { listCompaniesAndDemos, provisionCompanyAccount, assignCompanyPlan, setCompanyModules } from "@/lib/saas.functions";
import { companyAccountSchema } from "@/lib/saas-rules";
import { ALL_FEATURES, ALL_MODULES, FEATURE_LABELS, MODULE_LABELS, type ModuleKey } from "@/lib/subscription-rules";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-me";
import { PlatformRadar } from "@/components/hr/platform/PlatformRadar";
import { LeadAlertsPanel } from "@/components/hr/platform/LeadAlertsPanel";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AttendanceMethodControl } from "@/components/hr/settings/AttendanceMethodControl";

const options = queryOptions({ queryKey: ["companies-demos"], queryFn: () => listCompaniesAndDemos() });
export const Route = createFileRoute("/_authenticated/companies")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "الشركات وطلبات الديمو | نواة" },
    { name: "description", content: "إدارة الشركات ومسؤوليها ومتابعة طلبات ديمو نواة." },
    { property: "og:title", content: "الشركات وطلبات الديمو | نواة" },
    { property: "og:description", content: "مساحة مدير النظام لإنشاء الشركات ومتابعة طلبات التواصل." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  component: CompaniesPage,
  errorComponent: () => <div className="p-8 text-center"><h1 className="text-xl font-semibold">متاح لمدير النظام فقط</h1><Button asChild variant="outline" className="mt-4"><Link to="/dashboard">مركز القيادة</Link></Button></div>,
});
function CompaniesPage() {
  const { data } = useSuspenseQuery(options);
  const { data: me } = useMe();
  const qc = useQueryClient();
  const provision = useServerFn(provisionCompanyAccount);
  const [open, setOpen] = useState(false);
  const [tenant, setTenant] = useState("new");
  const [role, setRole] = useState<"company_admin" | "hr_manager">("company_admin");
  const [tab, setTab] = useState("radar");
  const [contractFor, setContractFor] = useState<string | null>(null);
  const create = useMutation({ mutationFn: provision, onSuccess: () => {
    setOpen(false); qc.invalidateQueries({queryKey:options.queryKey}); toast.success("تم إنشاء الشركة وحساب المسؤول");
  }, onError: e => toast.error(e instanceof Error ? e.message : "تعذّر الإنشاء") });
  const contacted = useMutation({mutationFn: async (id: string) => {
    const {error} = await supabase.from("demo_requests").update({status:"contacted"}).eq("id",id);
    if(error) throw error;
  }, onSuccess:()=>qc.invalidateQueries({queryKey:options.queryKey}), onError:()=>toast.error("تعذّر تحديث الطلب")});
  const assignPlan = useServerFn(assignCompanyPlan);
  const planMutation = useMutation({ mutationFn: (input: {tenant_id: string; plan_id: string}) => assignPlan({data: input}),
    onSuccess: () => { qc.invalidateQueries({queryKey:options.queryKey}); toast.success("تم ربط الباقة بالشركة"); },
    onError: e => toast.error(e instanceof Error ? e.message : "تعذّر ربط الباقة") });
  const saveModules = useServerFn(setCompanyModules);
  const modulesMutation = useMutation({ mutationFn: (input: {tenant_id: string; modules: ModuleKey[]}) => saveModules({data: input}),
    onSuccess: () => { qc.invalidateQueries({queryKey:options.queryKey}); toast.success("تم تحديث موديولات الشركة"); },
    onError: e => toast.error(e instanceof Error ? e.message : "تعذّر تحديث الموديولات") });
  const suspend = useMutation({ mutationFn: async (v: {tenant: string; on: boolean; reason: string}) => {
    const { error } = await supabase.rpc("master_set_company_suspended", { _tenant: v.tenant, _suspended: v.on, _reason: v.reason });
    if (error) throw new Error(error.message.includes("reason") ? "اكتب سببًا واضحًا للإيقاف" : "تعذّر تغيير حالة الشركة");
  }, onSuccess: (_d, v) => { qc.invalidateQueries({queryKey:options.queryKey}); toast.success(v.on ? "تم إيقاف الشركة وقفل دخول موظفيها" : "تمت إعادة تشغيل الشركة"); },
    onError: e => toast.error(e.message) });
  if (!me?.isMaster) return <p className="text-muted-foreground">متاح لحساب master فقط.</p>;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const parsed = companyAccountSchema.safeParse({
      tenant_id:tenant === "new" ? undefined : tenant,
      company_name: tenant === "new" ? fields.get("company_name") : data.companies.find(c=>c.id===tenant)?.name,
      full_name:fields.get("full_name"), email:fields.get("email"), password:fields.get("password"), role,
    });
    if(!parsed.success) {toast.error("راجع البيانات؛ كلمة المرور ١٢ حرفًا على الأقل وتشمل حرفًا كبيرًا وصغيرًا ورقمًا."); return;}
    create.mutate({data:parsed.data});
  }
  const selectedCompany = data.companies.find((c) => c.id === tenant);
  return <div>
    <PageHeader title="الشركات وطلبات الديمو" action={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>setContractFor("")}><FileText />عقد لشركة جديدة</Button><Button asChild><Link to="/companies/new"><Plus />بناء شركة جديدة</Link></Button></div>} />
    <ContractDialog open={contractFor !== null} onOpenChange={v=>{ if(!v) setContractFor(null); }} companyName={contractFor ?? ""} />
    <LeadAlertsPanel />
    <div className="mb-6 flex flex-wrap gap-2 border-b pb-3">
      <Button variant={tab==="radar"?"default":"ghost"} onClick={()=>setTab("radar")}>رادار المنصة</Button>
      <Button variant={tab==="demos"?"default":"ghost"} onClick={()=>setTab("demos")}>طلبات الديمو ({data.demos.filter(d=>d.status==="pending").length})</Button>
      <Button variant={tab==="companies"?"default":"ghost"} onClick={()=>setTab("companies")}>الشركات ({data.companies.length})</Button>
      <Button variant={tab==="plans"?"default":"ghost"} onClick={()=>setTab("plans")}>الباقات ({data.plans.length})</Button>
    </div>
    {tab === "radar" ? <PlatformRadar /> : tab === "demos" ? <div className="grid gap-4 lg:grid-cols-2">{data.demos.map(d=><article key={d.id} className="rounded-lg border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold">{d.company_name || "طلب تواصل من الإعلان"}</h2><p className="mt-1 text-sm text-muted-foreground">{d.contact_name}{d.job_title ? ` · ${d.job_title}` : ""}{d.contact_only ? "" : ` · ${d.employee_count.toLocaleString("ar-EG")} موظف`}</p></div><StatusBadge status={d.status === "contacted" ? "completed" : "pending"} /></div>
      <a className="mt-4 flex items-center gap-2 text-sm text-primary" href={`tel:${d.phone}`}><Phone className="h-4 w-4"/><span dir="ltr">{d.phone}</span></a>
      <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><CalendarClock className="h-4 w-4 shrink-0"/>{d.contact_only ? "وصل: " : "موعد التواصل: "}{new Date(d.contact_only ? d.created_at : d.callback_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} بتوقيت القاهرة</p>
      {(d.source !== "site" || d.challenge || d.city) && <p className="mt-2 text-sm text-muted-foreground">{d.source === "site" ? "الموقع" : `إعلان · ${d.source}`}{d.challenge ? ` · ${d.challenge}` : ""}{d.city ? ` · ${d.city}` : ""}</p>}
      {d.status==="pending" && <Button variant="outline" size="sm" className="mt-4" disabled={contacted.isPending} onClick={()=>contacted.mutate(d.id)}><Check/>تم التواصل</Button>}
    </article>)}{!data.demos.length && <p className="py-10 text-muted-foreground">لا توجد طلبات ديمو بعد.</p>}</div> : tab === "companies" ? <div className="space-y-4">{data.companies.map(c=><article key={c.id} className="rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold"><Building2 className="h-5 w-5 text-gold"/>{c.name}{c.suspended_at && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">موقوفة</span>}</h2><div className="flex gap-2"><Button variant={c.suspended_at?"default":"destructive"} size="sm" disabled={suspend.isPending} onClick={()=>{
        if (c.suspended_at) { if (confirm(`إعادة تشغيل ${c.name}؟`)) suspend.mutate({tenant:c.id, on:false, reason:""}); return; }
        const reason = prompt(`سبب إيقاف ${c.name} (كل موظفيها هيتقفل دخولهم فورًا):`);
        if (reason) suspend.mutate({tenant:c.id, on:true, reason});
      }}>{c.suspended_at?"إعادة التشغيل":"إيقاف الشركة"}</Button><Button variant="outline" size="sm" onClick={()=>setContractFor(c.name)}><FileText/>طباعة عقد</Button><Button variant="outline" size="sm" onClick={()=>{setTenant(c.id);setOpen(true);}}><Plus/>إضافة مسؤول</Button></div></div>
      {c.email_domain && <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"><AtSign className="h-4 w-4 text-primary" />حسابات الدخول: <span dir="ltr" className="font-mono text-xs">name@{c.email_domain}</span></p>}
      {c.suspended_at && <p className="mt-2 text-sm text-destructive">السبب: {c.suspend_reason}</p>}
      <div className="mt-3 divide-y">{data.administrators.filter(p=>p.tenant_id===c.id).map(p=><div key={p.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{p.full_name}</span><span className="text-muted-foreground">{p.roles.includes("company_admin")?"مدير الشركة":"مدير الموارد"}</span><span dir="ltr" className="text-muted-foreground">{p.personal_email}</span></div>)}</div>
      <div className="mt-4 border-t pt-4"><h3 className="mb-3 text-sm font-semibold">طرق الحضور المتاحة في الاشتراك</h3><AttendanceMethodControl tenantId={c.id} master /></div>
    </article>)}</div> : <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">{data.plans.map(p=><article key={p.id} className="rounded-lg border bg-card p-5 text-center shadow-card">
        <p className="font-display text-3xl font-bold text-gold">{p.max_employees.toLocaleString("ar-EG")}</p>
        <p className="mt-1 font-semibold">{p.name}</p>
        <p className="mt-1 text-xs text-muted-foreground">حتى {p.max_employees.toLocaleString("ar-EG")} موظف نشط</p>
        <ul className="mt-5 space-y-3 border-t pt-4 text-start text-sm">{ALL_FEATURES.map(feature => {
          const included = p.features.includes(feature);
          return <li key={feature} className={`flex items-start gap-2 ${included ? "text-foreground" : "text-muted-foreground"}`}><Check className={`mt-0.5 h-4 w-4 shrink-0 ${included ? "text-success" : "opacity-20"}`} /><span className={included ? "" : "line-through"}>{feature === "notifications" && p.max_employees === 25 ? "إشعارات لمدير الشركة فقط" : FEATURE_LABELS[feature]}</span></li>;
        })}</ul>
      </article>)}</div>
      {data.companies.map(c=>{
        const sub = data.subscriptions.find(s=>s.tenant_id===c.id);
        const count = data.employeeCounts[c.id] ?? 0;
        return <article key={c.id} className="rounded-lg border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold"><Building2 className="h-5 w-5 text-gold"/>{c.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{count.toLocaleString("ar-EG")} موظف نشط{sub ? ` · ${data.plans.find(p=>p.id===sub.plan_id)?.name ?? ""}` : " · بدون باقة"}</p>
            </div>
            <div className="w-56">
              <Select value={sub?.plan_id ?? ""} disabled={planMutation.isPending} onValueChange={v=>planMutation.mutate({tenant_id:c.id, plan_id:v})}>
                <SelectTrigger aria-label={`باقة ${c.name}`}><SelectValue placeholder="اختر الباقة"/></SelectTrigger>
                <SelectContent>{data.plans.map(p=><SelectItem key={p.id} value={p.id} disabled={count > p.max_employees}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="mt-4 border-t pt-4">
            <p className="mb-3 text-xs font-semibold text-muted-foreground">موديولات إضافية للشركة</p>
            <div className="flex flex-wrap gap-3">{ALL_MODULES.map(m => {
              const on = (sub?.modules ?? []).includes(m);
              return <label key={m} className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm ${on ? "border-primary/40 bg-primary/5" : ""}`}>
                <Truck className="h-4 w-4 text-primary" /> {MODULE_LABELS[m]}
                <Switch checked={on} disabled={!sub || modulesMutation.isPending} aria-label={`${MODULE_LABELS[m]} — ${c.name}`}
                  onCheckedChange={v => modulesMutation.mutate({tenant_id:c.id, modules: v ? [...(sub?.modules ?? []).filter((x): x is ModuleKey => (ALL_MODULES as string[]).includes(x)), m] : (sub?.modules ?? []).filter((x): x is ModuleKey => x !== m && (ALL_MODULES as string[]).includes(x))})} />
              </label>;
            })}
            </div>
            {!sub && <p className="mt-2 text-xs text-muted-foreground">اختر الباقة أولًا لتفعيل الموديولات.</p>}
          </div>
        </article>;
      })}
    </div>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{tenant==="new"?"شركة جديدة ومسؤولها":"إضافة مسؤول للشركة"}</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        {tenant==="new" && <div className="space-y-2"><Label htmlFor="company-name">اسم الشركة</Label><Input id="company-name" name="company_name" required minLength={2} maxLength={150}/></div>}
        <div className="space-y-2"><Label htmlFor="admin-name">اسم المسؤول</Label><Input id="admin-name" name="full_name" required minLength={2} maxLength={100}/></div>
        <div className="space-y-2"><Label htmlFor="admin-email">إيميل الدخول (اختياري)</Label><Input id="admin-email" name="email" type="email" dir="ltr" maxLength={255} autoComplete="off" placeholder={selectedCompany?.email_domain ? `admin@${selectedCompany.email_domain}` : "يتولّد تلقائيًا على نطاق الشركة"}/><p className="text-xs text-muted-foreground">اتركه فارغًا ليصبح مثل admin@softrose.com حسب الشركة.</p></div>
        <div className="space-y-2"><Label htmlFor="admin-password">كلمة المرور الأولية</Label><Input id="admin-password" name="password" type="password" dir="ltr" required minLength={12} maxLength={128} autoComplete="new-password"/><p className="text-xs text-muted-foreground">١٢ حرفًا على الأقل، تشمل حرفًا كبيرًا وصغيرًا ورقمًا. سلّمها للمسؤول بطريقة آمنة.</p></div>
        <div className="space-y-2"><Label>صلاحية المسؤول</Label><Select value={role} onValueChange={v=>{if(v==="company_admin"||v==="hr_manager")setRole(v);}}><SelectTrigger aria-label="صلاحية المسؤول"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="company_admin">مدير الشركة</SelectItem><SelectItem value="hr_manager">مدير الموارد البشرية</SelectItem></SelectContent></Select></div>
        <Button className="w-full" disabled={create.isPending} type="submit">{create.isPending?"جارٍ الإنشاء…":"إنشاء الحساب وتفعيل الصلاحية"}</Button>
      </form>
    </DialogContent></Dialog>
  </div>;
}