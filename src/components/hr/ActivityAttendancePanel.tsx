import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { todayCairo } from "@/hooks/use-hr-data";

/**
 * Past days with field activity (completed visits, orders, collections) but no punch.
 * Enough activity → paid field day; less → a mission request for the direct manager. The database decides.
 */
export function ActivityAttendancePanel({ nameOf }: { nameOf: (id: string) => string }) {
  const qc = useQueryClient();
  const today = todayCairo();
  const [from, setFrom] = useState(() => { const d = new Date(today); d.setUTCDate(d.getUTCDate() - 30); return d.toISOString().slice(0, 10); });
  const [to, setTo] = useState(today);
  const q = useQuery({
    queryKey: ["activity-days", from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("hr_activity_days", { _from: from, _to: to });
      if (error) throw error;
      return data ?? [];
    },
  });
  const apply = useMutation({
    mutationFn: async (r: { user_id: string; day: string }) => {
      const { data, error } = await supabase.rpc("hr_apply_activity_day", { _user: r.user_id, _day: r.day });
      if (error) throw error;
      return data;
    },
    onSuccess: (r) => { toast.success(r === "attendance" ? "احتُسب اليوم حضورًا ميدانيًا" : "أُرسل طلب مأمورية للمدير المباشر"); qc.invalidateQueries({ queryKey: ["activity-days"] }); },
    onError: (e) => toast.error(e.message),
  });
  const rows = q.data ?? [];
  if (!q.isPending && !q.isError && rows.length === 0) return null;
  return (
    <Card className="mb-4 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><Activity className="h-4 w-4 text-primary" /> أيام بنشاط ميداني بدون بصمة</h2>
        <div className="flex items-center gap-2 text-sm"><Input type="date" className="w-40" value={from} max={to} onChange={e => setFrom(e.target.value)} aria-label="من" /><Input type="date" className="w-40" value={to} min={from} max={today} onChange={e => setTo(e.target.value)} aria-label="إلى" /></div>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">عدد كافٍ من الزيارات والطلبات والتحصيلات = يوم حضور ميداني مدفوع بدون تأخير؛ أقل من ذلك = طلب مأمورية يعتمده المدير المباشر. الحد الأدنى يُضبط من الإعدادات.</p>
      {q.isError && <p role="alert" className="text-sm text-destructive">{q.error.message}</p>}
      <div className="divide-y">
        {rows.map(r => {
          const enough = r.activity >= r.required;
          return (
            <div key={r.user_id + r.day} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span><span className="font-medium">{nameOf(r.user_id)}</span> · <span className="num" dir="ltr">{r.day}</span> · <span className="num">{r.activity}</span> من <span className="num">{r.required}</span> عمليات</span>
              <Button size="sm" variant={enough ? "default" : "outline"} disabled={apply.isPending} onClick={() => apply.mutate(r)}>{enough ? "احتساب حضور" : "طلب مأمورية للمدير"}</Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
