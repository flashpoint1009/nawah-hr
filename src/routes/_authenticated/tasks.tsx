import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useSuspenseQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Camera, Play, Check, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { pageHead } from "@/lib/page-head";
import { getTaskWorkspace, saveTask } from "@/lib/operations.functions";
import { OP_STATUS } from "@/lib/operations-rules";
import { cairoToday, type DateRange } from "@/lib/date-range";
import { PageHeader } from "@/components/hr/AppShell";
import { DateRangePicker } from "@/components/hr/DateRangePicker";
import { OpInput, OpSelect, OpEmpty } from "@/components/hr/operations/OperationControls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
const options = queryOptions({ queryKey: ["tasks"], queryFn: () => getTaskWorkspace() });
export const Route = createFileRoute("/_authenticated/tasks")({ staticData: { sitemap: false }, head: () => pageHead("المهام والتكليفات | نواة", "إسناد مهام الموظفين ومتابعة التنفيذ والإثبات والاعتماد داخل الشركة."), loader: ({ context }) => context.queryClient.ensureQueryData(options), component: TasksPage });
function TasksPage() {
 const { data } = useSuspenseQuery(options); const qc = useQueryClient(); const save = useServerFn(saveTask);
 const today = cairoToday(); const [range, setRange] = useState<DateRange>({ from: today, to: today }); const [status, setStatus] = useState("all"); const [open, setOpen] = useState(false); const [proof, setProof] = useState<string | null>(null);
 const [title, setTitle] = useState(""); const [description, setDescription] = useState(""); const [person, setPerson] = useState(""); const [date, setDate] = useState(today); const [required, setRequired] = useState(false); const [priority, setPriority] = useState("normal");
 const [submission, setSubmission] = useState<string | null>(null); const [notes, setNotes] = useState(""); const [file, setFile] = useState<File | null>(null); const [uploading, setUploading] = useState(false);
 const mutation = useMutation({ mutationFn: (v: Parameters<typeof save>[0]) => save(v), onSuccess: () => { qc.invalidateQueries({ queryKey: options.queryKey }); setOpen(false); setSubmission(null); toast.success("تم حفظ المهمة"); }, onError: e => toast.error(e.message) });
 const tasks = data.tasks.filter(t => t.due_date >= range.from && t.due_date <= range.to && (status === "all" || t.status === status));
 const name = (id: string) => data.people.find(p => p.id === id)?.full_name ?? (id === data.userId ? "مهامي" : "موظف الشركة");
 async function submitProof() {
  if (!submission) return; setUploading(true);
  try {
   let path: string | undefined;
   if (file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) throw new Error("اختر صورة لا تتجاوز ٢ ميجابايت");
    const task = data.tasks.find(t => t.id === submission); if (!task) return;
    path = `${task.tenant_id}/${data.userId}/${crypto.randomUUID()}`;
    const r = await supabase.storage.from("task-proofs").upload(path, file); if (r.error) throw new Error("تعذّر رفع صورة الإثبات");
   }
   await mutation.mutateAsync({ data: { action: "submit", data: { id: submission, notes, proof_url: path } } });
  } catch(e) { toast.error(e instanceof Error ? e.message : "تعذّر الحفظ"); } finally { setUploading(false); }
 }
 async function showProof(path: string) { const r = await supabase.storage.from("task-proofs").createSignedUrl(path, 60); if (r.error) toast.error("تعذّر عرض الإثبات"); else setProof(r.data.signedUrl); }
 return <div className="space-y-6"><PageHeader title={data.manager ? "المهام والتكليفات" : "مهامي"} action={data.manager && <Button onClick={() => setOpen(true)}><Plus />إسناد مهمة</Button>} />
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["المهام", tasks.length], ["قيد التنفيذ", tasks.filter(t => t.status === "in_progress").length], ["للمراجعة", tasks.filter(t => t.status === "submitted").length], ["المكتملة", tasks.filter(t => t.status === "completed").length]].map(([label, count]) => <div key={label} className="border-s-4 border-primary bg-muted/40 p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{count}</p></div>)}</div>
 <div className="flex flex-wrap items-center gap-3"><DateRangePicker value={range} onChange={setRange} /><OpSelect label="حالة المهمة" value={status} onChange={setStatus} options={[{ value: "all", label: "كل الحالات" }, ...["assigned", "in_progress", "submitted", "completed", "cancelled"].map(v => ({ value: v, label: OP_STATUS[v] ?? v }))]} /><span className="text-sm text-muted-foreground">المستهدف اليومي: {data.limits?.daily_min ?? 0} · الحد: {data.limits?.daily_max || "بدون حد"}</span></div>
 {!tasks.length && <OpEmpty text="لا توجد مهام في الفترة المختارة" />}
 <div className="grid gap-4 lg:grid-cols-2">{tasks.map(t => <article key={t.id} className="space-y-3 rounded-lg border bg-card p-5"><div className="flex justify-between gap-3"><h2 className="break-words font-semibold">{t.title}</h2><span className="shrink-0 text-sm text-primary">{OP_STATUS[t.status]}</span></div><p className="text-sm text-muted-foreground">{name(t.assignee_id)} · {t.due_date} · {t.priority === "high" ? "أولوية عالية" : "عادية"}</p><p className="whitespace-pre-wrap break-words text-sm">{t.description}</p>{t.notes && <p className="border-s-2 ps-3 text-sm">{t.notes}</p>}<div className="flex flex-wrap gap-2">{t.proof_url && <Button variant="outline" size="sm" onClick={() => showProof(t.proof_url ?? "")}><Camera />عرض الإثبات</Button>}{t.assignee_id === data.userId && t.status === "assigned" && <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate({ data: { action: "start", data: { id: t.id } } })}><Play />بدء التنفيذ</Button>}{t.assignee_id === data.userId && ["assigned", "in_progress"].includes(t.status) && <Button size="sm" onClick={() => { setSubmission(t.id); setNotes(""); setFile(null); }}><Check />تسليم المهمة</Button>}{data.manager && t.status === "submitted" && <><Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate({ data: { action: "approve", data: { id: t.id } } })}><Check />اعتماد الإنجاز</Button><Button variant="outline" size="sm" onClick={() => { const reason = prompt("سبب إعادة المهمة"); if (reason) mutation.mutate({ data: { action: "return", data: { id: t.id, notes: reason } } }); }}><RotateCcw />إعادة</Button></>}{data.manager && !["completed", "cancelled"].includes(t.status) && <Button variant="ghost" size="sm" onClick={() => { const reason = prompt("سبب إلغاء المهمة"); if (reason) mutation.mutate({ data: { action: "cancel", data: { id: t.id, notes: reason } } }); }}><X />إلغاء</Button>}</div></article>)}</div>
 <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>إسناد مهمة</DialogTitle></DialogHeader><form className="space-y-4" onSubmit={e => { e.preventDefault(); mutation.mutate({ data: { action: "create", data: { title, description, assignee_id: person, due_date: date, priority: priority === "high" ? "high" : "normal", proof_required: required } } }); }}><OpInput label="عنوان المهمة" value={title} onChange={e => setTitle(e.target.value)} required /><OpInput label="تفاصيل المهمة" value={description} onChange={e => setDescription(e.target.value)} /><OpSelect label="الموظف المكلف" value={person} onChange={setPerson} options={data.people.map(p => ({ value: p.id ?? "", label: p.full_name ?? "" }))} /><OpInput label="موعد التنفيذ" type="date" value={date} onChange={e => setDate(e.target.value)} required /><OpSelect label="الأولوية" value={priority} onChange={setPriority} options={[{ value: "normal", label: "عادية" }, { value: "high", label: "عالية" }]} /><label className="flex gap-2 text-sm"><Checkbox checked={required} onCheckedChange={v => setRequired(v === true)} />صورة إثبات إلزامية</label><Button type="submit" disabled={mutation.isPending || !person}>حفظ المهمة</Button></form></DialogContent></Dialog>
 <Dialog open={!!submission} onOpenChange={v => { if (!v) setSubmission(null); }}><DialogContent><DialogHeader><DialogTitle>تسليم المهمة للمراجعة</DialogTitle></DialogHeader><OpInput label="ملاحظات الإنجاز" value={notes} onChange={e => setNotes(e.target.value)} /><OpInput label="صورة الإثبات" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} /><Button disabled={uploading || mutation.isPending} onClick={submitProof}>تسليم المهمة</Button></DialogContent></Dialog>
 <Dialog open={!!proof} onOpenChange={() => setProof(null)}><DialogContent><DialogHeader><DialogTitle>إثبات إنجاز المهمة</DialogTitle></DialogHeader>{proof && <img src={proof} alt="إثبات إنجاز المهمة" className="max-h-[65dvh] w-full object-contain" />}</DialogContent></Dialog>
 </div>;
}