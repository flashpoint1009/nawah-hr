import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader, StatusBadge } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { useNameOf } from "@/hooks/use-hr-data";

export const Route = createFileRoute("/_authenticated/devices")({
  head: () => ({ meta: [{ title: "الأجهزة | نيلكو" }] }),
  component: Devices,
});

function Devices() {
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
    <>
      <PageHeader title="إدارة الأجهزة" subtitle="بوابة اعتماد الأجهزة المستخدمة في تسجيل الحضور" />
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
    </>
  );
}
