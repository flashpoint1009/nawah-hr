import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { saveTask } from "@/lib/operations.functions";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import { OpInput } from "../operations/OperationControls";
export function TaskLimitsPanel() {
 const { data: me } = useMe(); const qc = useQueryClient(); const save = useServerFn(saveTask);
 const query = useQuery({ queryKey: ["task-limits"], queryFn: async () => { const r = await supabase.from("op_task_limits").select("*").maybeSingle(); if (r.error) throw r.error; return r.data; } });
 const [min, setMin] = useState(0); const [max, setMax] = useState(0);
 useEffect(() => { setMin(query.data?.daily_min ?? 0); setMax(query.data?.daily_max ?? 0); }, [query.data]);
 const mutation = useMutation({ mutationFn: () => save({ data: { action: "limits", data: { daily_min: min, daily_max: max } } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["task-limits"] }); qc.invalidateQueries({ queryKey: ["tasks"] }); toast.success("تم حفظ حدود المهام"); }, onError: e => toast.error(e.message) });
 if (query.error) return <p className="text-destructive">تعذّر تحميل حدود المهام</p>;
 const editable = !!me?.isHr && !me.isMaster;
 return <section className="space-y-5"><h2 className="text-lg font-semibold">حدود المهام اليومية لكل موظف</h2><div className="grid max-w-xl gap-4 sm:grid-cols-2"><OpInput label="المستهدف اليومي" type="number" min={0} value={min} disabled={!editable} onChange={e => setMin(Number(e.target.value))} /><OpInput label="الحد الأقصى — صفر بدون حد" type="number" min={0} value={max} disabled={!editable} onChange={e => setMax(Number(e.target.value))} /></div>{editable && <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}><Save />حفظ حدود المهام</Button>}</section>;
}