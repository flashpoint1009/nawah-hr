import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { SecretPayField } from "@/components/hr/PayLock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { useNameOf } from "@/hooks/use-hr-data";
import { buildInstallments } from "@/lib/payroll-engine";

export const Route = createFileRoute("/_authenticated/advances")({
  staticData: { sitemap: false },
  head: () => pageHead("السلف والأقساط | نواة", "نواة — السلف والأقساط لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Advances,
});

function Advances() {
  const { data: me } = useMe();
  const nameOf = useNameOf();
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [firstMonth, setFirstMonth] = useState(() => {
    const d = new Date(); d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 7);
  });

  const { data } = useQuery({
    queryKey: ["advances"],
    queryFn: async () => {
      const [a, i] = await Promise.all([
        supabase.from("hr_advances").select("*").order("created_at", { ascending: false }),
        supabase.from("hr_advance_installments").select("*").order("installment_no"),
      ]);
      return { advances: a.data ?? [], inst: i.data ?? [] };
    },
  });

  const disburse = useMutation({
    mutationFn: async (adv: { id: string; total_amount: number; installments_count: number }) => {
      const rows = buildInstallments(Number(adv.total_amount), adv.installments_count, firstMonth + "-01").map((r) => ({ ...r, advance_id: adv.id }));
      const { error } = await supabase.from("hr_advance_installments").insert(rows);
      if (error) throw error;
      const { error: e2 } = await supabase.from("hr_advances").update({ status: "disbursed", disbursed_at: new Date().toISOString().slice(0, 10) }).eq("id", adv.id);
      if (e2) throw e2;
    },
    onSuccess: () => { toast.success("تم الصرف وإنشاء جدول الأقساط"); qc.invalidateQueries({ queryKey: ["advances"] }); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title="السلف والأقساط"
        subtitle="تُخصم الأقساط تلقائياً من مسير الشهر المستحق. لطلب سلفة استخدم صندوق الطلبات."
        pay
        action={me?.isHr && <div className="flex items-center gap-2 text-sm">أول قسط <Input type="month" className="w-40" value={firstMonth} onChange={(e) => setFirstMonth(e.target.value)} /></div>}
      />
      <div className="space-y-3">
        {data?.advances.map((a) => {
          const inst = data.inst.filter((i) => i.advance_id === a.id);
          const paid = inst.filter((i) => i.status === "deducted").reduce((s, i) => s + Number(i.amount), 0);
          return (
            <Card key={a.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{nameOf(a.user_id)}</span>
                  <StatusBadge status={a.status} />
                  <span className="text-sm"><SecretPayField value={a.total_amount} /> · {a.installments_count} أقساط</span>
                  {inst.length > 0 && <span className="text-xs text-muted-foreground">المسدد: <SecretPayField value={paid} /></span>}
                </div>
                <div className="flex gap-2">
                  {me?.isHr && a.status === "approved" && <Button size="sm" onClick={() => disburse.mutate(a)}>صرف وجدولة</Button>}
                  {inst.length > 0 && <Button size="sm" variant="outline" onClick={() => setOpen(open === a.id ? null : a.id)}>جدول الأقساط</Button>}
                </div>
              </div>
              {open === a.id && (
                <table className="mt-3 w-full text-sm">
                  <thead className="text-muted-foreground"><tr><th className="py-1 text-start">#</th><th className="text-start">الشهر</th><th className="text-start">القيمة</th><th className="text-start">الحالة</th></tr></thead>
                  <tbody className="divide-y">
                    {inst.map((i) => (
                      <tr key={i.id}><td className="num py-1">{i.installment_no}</td><td dir="ltr" className="text-start">{i.due_month.slice(0, 7)}</td><td><SecretPayField value={i.amount} /></td><td>{i.status === "deducted" ? "مخصوم" : i.status === "waived" ? "معفى" : "مستحق"}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          );
        })}
        {data?.advances.length === 0 && <p className="text-sm text-muted-foreground">لا توجد سلف.</p>}
      </div>
    </>
  );
}
