import { pageHead } from "@/lib/page-head";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { useNameOf, useSites } from "@/hooks/use-hr-data";

export const Route = createFileRoute("/_authenticated/devices")({
  staticData: { sitemap: false },
  head: () => pageHead("الأجهزة | نواة", "اعتماد أجهزة تسجيل الحضور وإدارة أجهزة البصمة بالفروع"),
  component: Devices,
});

function Devices() {
  const [tab, setTab] = useState<"phones" | "biometric">("phones");
  return (
    <>
      <PageHeader title="إدارة الأجهزة" subtitle="اعتماد أجهزة الموظفين وأجهزة البصمة بالفروع" />
      <div className="mb-4 flex gap-1 rounded-lg border bg-card p-1">
        {([["phones", "أجهزة التسجيل"], ["biometric", "أجهزة البصمة"]] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "phones" ? <PhonesTab /> : <BiometricTab />}
    </>
  );
}

function PhonesTab() {
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["devices"],
    queryFn: async () => (await supabase.from("registered_devices").select("*").order("created_at", { ascending: false })).data ?? [],
  });
  const set = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await supabase.from("registered_devices").update({ status, approved_at: status === "approved" ? new Date().toISOString() : null }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم"); qc.invalidateQueries({ queryKey: ["devices"] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted text-muted-foreground"><tr>{["الموظف", "الجهاز", "البصمة", "الحالة", ""].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y">
          {data?.map((d) => (
            <tr key={d.id}>
              <td className="px-4 py-2 font-medium">{nameOf(d.user_id)}</td>
              <td className="px-4 py-2">{d.device_model ?? "—"}</td>
              <td className="px-4 py-2 font-mono text-xs" dir="ltr">{d.device_fingerprint.slice(0, 16)}…</td>
              <td className="px-4 py-2"><StatusBadge status={d.status} /></td>
              <td className="px-4 py-2">
                {d.status !== "approved" && <Button size="sm" onClick={() => set.mutate({ id: d.id, status: "approved" })}>اعتماد</Button>}{" "}
                {d.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => set.mutate({ id: d.id, status: "rejected" })}>رفض</Button>}
              </td>
            </tr>
          ))}
          {data?.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">لا توجد أجهزة مسجلة بعد.</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}

function BiometricTab() {
  const { data: me } = useMe();
  const { data: sites } = useSites();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", serial: "", site_id: "" });

  const { data } = useQuery({
    queryKey: ["hr_devices"],
    queryFn: async () => (await supabase.from("hr_devices").select("*").order("created_at")).data ?? [],
  });

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("hr_devices").insert({
        tenant_id: me!.profile!.tenant_id,
        name: form.name.trim(),
        serial: form.serial.trim(),
        site_id: form.site_id || null,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت إضافة الجهاز");
      setOpen(false);
      setForm({ name: "", serial: "", site_id: "" });
      qc.invalidateQueries({ queryKey: ["hr_devices"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("hr_devices").update({ is_active } as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hr_devices"] }),
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("hr_devices").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hr_devices"] }),
    onError: (e) => toast.error(e.message),
  });

  const siteName = (id: string | null) => sites?.find((s) => s.id === id)?.name ?? "—";

  return (
    <>
      {me?.isHr && (
        <div className="mb-4 flex justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4" /> جهاز بصمة</Button>
            </DialogTrigger>
            <DialogContent dir="rtl">
              <DialogHeader><DialogTitle>إضافة جهاز بصمة</DialogTitle></DialogHeader>
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
                <div className="space-y-1.5">
                  <Label>اسم الجهاز</Label>
                  <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: بصمة البوابة الرئيسية" />
                </div>
                <div className="space-y-1.5">
                  <Label>الرقم المسلسل</Label>
                  <Input required dir="ltr" value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>الفرع / الموقع</Label>
                  <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={form.site_id} onChange={(e) => setForm({ ...form, site_id: e.target.value })}>
                    <option value="">—</option>
                    {sites?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <Button type="submit" className="w-full" disabled={add.isPending}>حفظ</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>{["الجهاز", "المسلسل", "الفرع", "الحالة", ""].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {data?.map((d) => (
              <tr key={d.id} className="hover:bg-muted/40">
                <td className="px-4 py-2 font-medium">{d.name}</td>
                <td className="num px-4 py-2 font-mono text-xs" dir="ltr">{d.serial}</td>
                <td className="px-4 py-2">{siteName(d.site_id)}</td>
                <td className="px-4 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${d.is_active ? "bg-secondary text-success" : "bg-muted text-muted-foreground"}`}>
                    {d.is_active ? "يعمل" : "متوقف"}
                  </span>
                </td>
                {me?.isHr ? (
                  <td className="flex items-center gap-1 px-2 py-2">
                    <Button size="sm" variant="outline" onClick={() => toggle.mutate({ id: d.id, is_active: !d.is_active })}>
                      {d.is_active ? "إيقاف" : "تشغيل"}
                    </Button>
                    <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => remove.mutate(d.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </td>
                ) : <td />}
              </tr>
            ))}
            {data?.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">لا توجد أجهزة بصمة بعد — أضف جهاز كل فرع.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
