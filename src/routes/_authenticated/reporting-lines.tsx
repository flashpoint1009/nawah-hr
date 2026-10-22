import { pageHead } from "@/lib/page-head";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { useMe } from "@/hooks/use-me";
import { useEmployees } from "@/hooks/use-hr-data";
import { canAssignManager } from "@/lib/manager-chain";

export const Route = createFileRoute("/_authenticated/reporting-lines")({
  staticData: { sitemap: false },
  head: () => pageHead("من يدير من | نواة", "نواة — من يدير من لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: Lines,
});

function Lines() {
  const { data: me } = useMe();
  const { data } = useEmployees();
  const qc = useQueryClient();
  const all = (data ?? []).filter((e) => !e.hr_hidden);
  const setManager = useMutation({
    mutationFn: async ({ id, manager_id }: { id: string; manager_id: string | null }) => {
      const links = all.map((x) => ({ id: x.id, manager_id: x.manager_id }));
      if (!canAssignManager(links, id, manager_id)) throw new Error("لا يمكن تعيين مرؤوس (مباشر أو غير مباشر) مديراً لرئيسه — هذا يُنشئ تسلسلاً دائرياً");
      const { error } = await supabase.from("profiles").update({ manager_id }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم التحديث"); qc.invalidateQueries({ queryKey: ["employees"] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <PageHeader title="من يدير من" subtitle="خطوط التبعية المباشرة" />
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>{["الموظف", "الوظيفة", "المدير المباشر", "عدد المرؤوسين"].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y">
            {all.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2 font-medium">{e.full_name}</td>
                <td className="px-4 py-2">{e.job_title}</td>
                <td className="px-4 py-2">
                  {me?.isHr ? (
                    <select
                      className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                      value={e.manager_id ?? ""}
                      onChange={(ev) => setManager.mutate({ id: e.id, manager_id: ev.target.value || null })}
                    >
                      <option value="">— بدون —</option>
                      {all.filter((x) => x.id !== e.id).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
                    </select>
                  ) : all.find((x) => x.id === e.manager_id)?.full_name ?? "—"}
                </td>
                <td className="num px-4 py-2">{all.filter((x) => x.manager_id === e.id).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
