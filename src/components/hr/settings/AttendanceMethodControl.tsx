import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { METHOD_LABELS, attendanceMethodSchema, parseAttendanceConfig, needsGps, needsSelfie, type AttendanceMethod } from "@/lib/mobile-attendance";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function AttendanceMethodControl({ tenantId, master = false, canEdit = false }: { tenantId: string; master?: boolean; canEdit?: boolean }) {
  const qc = useQueryClient();
  const config = useQuery({ queryKey: ["mobile-attendance", tenantId], queryFn: async () => {
    const r = await supabase.rpc("mobile_attendance_config", { _tenant: tenantId }); if (r.error) throw r.error; return parseAttendanceConfig(r.data);
  }});
  const save = useMutation({ mutationFn: async (input: { method?: AttendanceMethod; gps?: boolean; selfie?: boolean }) => {
    const r = master ? await supabase.rpc("master_attendance_capabilities", { _tenant: tenantId, _gps: input.gps ?? config.data?.gps ?? false, _selfie: input.selfie ?? config.data?.selfie ?? false })
      : await supabase.rpc("company_attendance_method", { _method: attendanceMethodSchema.parse(input.method) });
    if (r.error) throw r.error;
  }, onSuccess: () => { toast.success("تم حفظ خيارات الحضور"); qc.invalidateQueries({ queryKey: ["mobile-attendance"] }); }, onError: e => toast.error(e.message) });
  if (config.isPending) return <p className="text-sm text-muted-foreground">جارٍ تحميل طرق الحضور…</p>;
  if (config.isError || !config.data) return <p role="alert" className="text-sm text-destructive">تعذر قراءة طرق الحضور</p>;
  const c = config.data;
  return <div className="space-y-3">
    {master ? <div className="flex flex-wrap gap-5"><label className="flex items-center gap-3 text-sm">إتاحة GPS<Switch aria-label={`إتاحة GPS ${tenantId}`} checked={c.gps} disabled={save.isPending} onCheckedChange={gps => save.mutate({ gps })} /></label><label className="flex items-center gap-3 text-sm">إتاحة السيلفي<Switch aria-label={`إتاحة السيلفي ${tenantId}`} checked={c.selfie} disabled={save.isPending} onCheckedChange={selfie => save.mutate({ selfie })} /></label></div>
    : <Select value={c.method} disabled={!canEdit || save.isPending} onValueChange={v => save.mutate({ method: attendanceMethodSchema.parse(v) })}><SelectTrigger aria-label="طريقة تسجيل الحضور"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(METHOD_LABELS) as AttendanceMethod[]).map(m => <SelectItem key={m} value={m} disabled={(needsGps(m) && !c.gps) || (needsSelfie(m) && !c.selfie)}>{METHOD_LABELS[m]}</SelectItem>)}</SelectContent></Select>}
    <p className="text-xs text-muted-foreground">الطريقة الحالية: {METHOD_LABELS[c.method]}</p>
    {(c.method === "selfie" || c.method === "gps_selfie") && <p className="text-xs text-muted-foreground">سيلفي إثبات بالصورة، وليس تحققًا بيومتريًا من الوجه.</p>}
  </div>;
}