import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MapPin, Play, Square, PenLine, CalendarDays, FileSignature } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { saveField } from "@/lib/operations.functions";
import { DAY_LABEL, VISIT_OUTCOME, routeForDay, visitMinutes } from "@/lib/field-sales";
import { cairoToday } from "@/lib/date-range";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Customer = { id: string; name: string; rep_id: string; address: string; phone: string; visit_days: number[] | null; lat: number | null; lng: number | null; tenant_id: string };
type Visit = { id: string; customer_id: string; rep_id: string; visit_date: string; started_at: string | null; ended_at: string | null; status: string; outcome: string; notes: string };

function getPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error("الموقع غير متاح على هذا الجهاز"));
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => fail(new Error("اسمح بالوصول للموقع لبدء الزيارة")), { enableHighAccuracy: true, timeout: 15000 });
  });
}

function useField(onDone?: () => void) {
  const qc = useQueryClient(); const save = useServerFn(saveField);
  return useMutation({ mutationFn: (v: Parameters<typeof save>[0]) => save(v), onSuccess: () => { qc.invalidateQueries({ queryKey: ["sales"] }); qc.invalidateQueries({ queryKey: ["inventory"] }); onDone?.(); toast.success("تم الحفظ"); }, onError: e => toast.error(e.message) });
}

/** Rep's route for today: scheduled customers, GPS check-in, check-out with outcome. */
export function TodayRoute({ data }: { data: { customers: Customer[]; visits: Visit[]; userId: string } }) {
  const today = cairoToday(); const [ending, setEnding] = useState<Visit | null>(null); const [outcome, setOutcome] = useState("order"); const [notes, setNotes] = useState(""); const [locating, setLocating] = useState(false);
  const m = useField(() => setEnding(null));
  const stops = routeForDay(data.userId, today, data.customers, data.visits);
  const open = data.visits.find(v => v.rep_id === data.userId && v.started_at && !v.ended_at);
  async function start(customer_id: string) {
    setLocating(true);
    try { const pos = await getPosition(); m.mutate({ data: { action: "checkin", data: { customer_id, ...pos } } }); } catch (e) { toast.error((e as Error).message); } finally { setLocating(false); }
  }
  return <div className="grid gap-3">
    <p className="text-sm text-muted-foreground">خط سير {DAY_LABEL[new Date(today + "T12:00:00Z").getUTCDay()]} · {stops.filter(s => s.state === "done").length} من {stops.length} زيارات</p>
    {!stops.length && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">لا يوجد عملاء على خط سيرك اليوم</p>}
    {stops.map(s => { const c = data.customers.find(x => x.id === s.customer_id); const v = data.visits.find(x => x.customer_id === s.customer_id && x.visit_date === today && x.started_at); if (!c) return null;
      return <article key={s.customer_id} className={`grid gap-2 rounded-xl border bg-card p-4 ${s.state === "in_progress" ? "border-primary" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{c.name}</h3><span className="text-xs text-primary">{s.state === "done" ? "تمت" : s.state === "in_progress" ? "جارية" : "لم تبدأ"}</span></div>
        <p className="break-words text-sm text-muted-foreground">{c.address} {c.phone && `· ${c.phone}`}</p>
        {c.lat != null && c.lng != null && <a className="flex w-fit items-center gap-1 text-sm text-primary underline" href={`https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`} target="_blank" rel="noreferrer"><MapPin className="size-4" />الاتجاهات</a>}
        {s.state === "done" && v && <p className="text-sm">{VISIT_OUTCOME[v.outcome] ?? "مكتملة"} {visitMinutes(v.started_at, v.ended_at) != null && `· ${visitMinutes(v.started_at, v.ended_at)} دقيقة`}</p>}
        {s.state === "pending" && <Button size="sm" className="w-fit" disabled={!!open || m.isPending || locating} onClick={() => start(c.id)}><Play />{locating ? "جارٍ تحديد الموقع…" : "بدء الزيارة"}</Button>}
        {s.state === "in_progress" && v && <Button size="sm" variant="outline" className="w-fit" onClick={() => { setOutcome("order"); setNotes(""); setEnding(v as Visit); }}><Square />إنهاء الزيارة</Button>}
      </article>; })}
    <Dialog open={!!ending} onOpenChange={o => !o && setEnding(null)}><DialogContent dir="rtl"><DialogHeader><DialogTitle>نتيجة الزيارة</DialogTitle></DialogHeader>
      <div className="grid grid-cols-2 gap-2">{Object.entries(VISIT_OUTCOME).map(([k, l]) => <button key={k} type="button" onClick={() => setOutcome(k)} className={`rounded-lg border p-3 text-sm ${outcome === k ? "border-primary bg-primary/10 font-bold" : ""}`}>{l}</button>)}</div>
      <Textarea placeholder="ملاحظات (اختياري)" value={notes} maxLength={2000} onChange={e => setNotes(e.target.value)} />
      <Button disabled={m.isPending} onClick={() => ending && m.mutate({ data: { action: "checkout", data: { id: ending.id, outcome: outcome as "order", notes } } })}>حفظ وإنهاء</Button>
    </DialogContent></Dialog>
  </div>;
}

/** Manager: weekly visit days and map location for a customer. */
export function RouteDaysButton({ customer }: { customer: Customer }) {
  const [open, setOpen] = useState(false); const [days, setDays] = useState<number[]>(customer.visit_days ?? []); const [pos, setPos] = useState<{ lat: number; lng: number } | null>(customer.lat != null && customer.lng != null ? { lat: customer.lat, lng: customer.lng } : null);
  const m = useField(() => setOpen(false));
  return <>
    <Button size="sm" variant="outline" onClick={() => { setDays(customer.visit_days ?? []); setOpen(true); }}><CalendarDays />أيام الزيارة</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir="rtl"><DialogHeader><DialogTitle>خط سير {customer.name}</DialogTitle></DialogHeader>
      <div className="grid grid-cols-4 gap-2">{DAY_LABEL.map((l, i) => <button key={l} type="button" onClick={() => setDays(d => d.includes(i) ? d.filter(x => x !== i) : [...d, i])} className={`rounded-lg border p-2 text-sm ${days.includes(i) ? "border-primary bg-primary/10 font-bold" : ""}`}>{l}</button>)}</div>
      <div className="flex flex-wrap items-center gap-2 text-sm"><Button size="sm" variant="outline" onClick={() => getPosition().then(setPos).catch(e => toast.error(e.message))}><MapPin />موقعي الحالي هو موقع العميل</Button>{pos ? <span className="text-muted-foreground" dir="ltr">{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}</span> : <span className="text-muted-foreground">بدون موقع</span>}{pos && <Button size="sm" variant="ghost" onClick={() => setPos(null)}>مسح</Button>}</div>
      <Button disabled={m.isPending} onClick={() => m.mutate({ data: { action: "route_days", data: { id: customer.id, days, lat: pos?.lat ?? null, lng: pos?.lng ?? null } } })}>حفظ</Button>
    </DialogContent></Dialog>
  </>;
}

/** Delivery with the receiver's signature drawn on screen; stored privately under <tenant>/<order>/. */
export function SignedDeliveryButton({ order, tenantId }: { order: { id: string }; tenantId: string }) {
  const [open, setOpen] = useState(false); const [name, setName] = useState(""); const [drawn, setDrawn] = useState(false); const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null); const drawing = useRef(false);
  const m = useField(() => setOpen(false));
  useEffect(() => { if (!open) return; setDrawn(false); requestAnimationFrame(() => { const c = canvas.current; if (!c) return; c.width = c.offsetWidth * 2; c.height = c.offsetHeight * 2; const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.strokeStyle = "#15384A"; }); }, [open]);
  const point = (e: React.PointerEvent) => { const c = canvas.current!; const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2] as const; };
  async function submit() {
    const c = canvas.current; if (!c || !drawn) { toast.error("اطلب من المستلم التوقيع"); return; }
    setBusy(true);
    try {
      const blob = await new Promise<Blob | null>(r => c.toBlob(r, "image/png")); if (!blob) throw new Error("تعذّر حفظ التوقيع");
      const path = `${tenantId}/${order.id}/signature-${Date.now()}.png`;
      const up = await supabase.storage.from("sales-proofs").upload(path, blob, { contentType: "image/png" }); if (up.error) throw new Error("تعذّر رفع التوقيع");
      m.mutate({ data: { action: "deliver_signed", data: { id: order.id, receiver_name: name, signature_path: path } } });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return <>
    <Button size="sm" onClick={() => { setName(""); setOpen(true); }}><PenLine />تسليم بتوقيع العميل</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir="rtl"><DialogHeader><DialogTitle>إثبات التسليم</DialogTitle></DialogHeader>
      <Input placeholder="اسم المستلم" value={name} maxLength={100} onChange={e => setName(e.target.value)} />
      <canvas ref={canvas} aria-label="مكان التوقيع" className="h-44 w-full touch-none rounded-lg border bg-background"
        onPointerDown={e => { drawing.current = true; const ctx = canvas.current!.getContext("2d")!; const [x, y] = point(e); ctx.beginPath(); ctx.moveTo(x, y); (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={e => { if (!drawing.current) return; const ctx = canvas.current!.getContext("2d")!; const [x, y] = point(e); ctx.lineTo(x, y); ctx.stroke(); setDrawn(true); }}
        onPointerUp={() => { drawing.current = false; }} />
      <div className="flex gap-2"><Button disabled={busy || m.isPending || name.trim().length < 2} onClick={submit}>تأكيد التسليم</Button><Button variant="ghost" onClick={() => setOpen(false)}>إلغاء</Button></div>
    </DialogContent></Dialog>
  </>;
}

export function SignatureLink({ path, receiver }: { path: string; receiver: string }) {
  async function view() { const r = await supabase.storage.from("sales-proofs").createSignedUrl(path, 120); if (r.error) { toast.error("تعذّر فتح التوقيع"); return; } window.open(r.data.signedUrl, "_blank", "noopener"); }
  return <Button size="sm" variant="ghost" onClick={view}><FileSignature />توقيع {receiver}</Button>;
}
