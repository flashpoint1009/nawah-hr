import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function SelfieCapture({ open, onClose, onCapture, busy }: { open: boolean; onClose: () => void; onCapture: (jpeg: string) => void; busy: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!open || image) return;
    let stream: MediaStream | null = null; let cancelled = false;
    setError(""); setReady(false);
    void navigator.mediaDevices?.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
      .then(async s => { if (cancelled) { s.getTracks().forEach(t => t.stop()); return; } stream = s; if (video.current) { video.current.srcObject = s; await video.current.play(); setReady(true); } })
      .catch(() => setError("تعذر فتح الكاميرا؛ اسمح باستخدامها وحاول مرة أخرى"));
    if (!navigator.mediaDevices) setError("الكاميرا غير متاحة في هذا المتصفح");
    return () => { cancelled = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [open, image, retry]);
  useEffect(() => { if (!open) { setImage(null); setReady(false); } }, [open]);
  const capture = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = Math.round(v.videoHeight * 640 / v.videoWidth);
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height); setImage(canvas.toDataURL("image/jpeg", 0.8));
  };
  return <Dialog open={open} onOpenChange={v => { if (!v && !busy) onClose(); }}><DialogContent dir="rtl" className="max-w-sm"><DialogHeader><DialogTitle>سيلفي الحضور</DialogTitle></DialogHeader>
    <p className="text-xs text-muted-foreground">إثبات بالصورة فقط — بدون مطابقة الوجه أو التحقق من الحيوية. الصورة خاصة بسجل الحضور.</p>
    <div className="aspect-[4/3] overflow-hidden rounded-lg bg-muted">{image ? <img src={image} alt="سيلفي الحضور قبل الإرسال" className="h-full w-full object-cover" /> : <video ref={video} muted playsInline className="h-full w-full object-cover" />}</div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {image ? <div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={() => setImage(null)}><RefreshCw />إعادة الالتقاط</Button><Button disabled={busy} onClick={() => onCapture(image.split(",")[1] ?? "")}>{busy ? "جارٍ التسجيل…" : "تأكيد الحضور"}</Button></div> : <Button disabled={!ready} onClick={capture}><Camera />التقاط السيلفي</Button>}
    {error && <Button variant="outline" onClick={() => setRetry(v => v+1)}><RefreshCw />إعادة المحاولة</Button>}
  </DialogContent></Dialog>;
}