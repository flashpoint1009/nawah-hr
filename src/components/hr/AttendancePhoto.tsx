import { useState } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function AttendancePhoto({ path, label }: { path: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const show = async () => {
    setBusy(true);
    const r = await supabase.storage.from("attendance-selfies").createSignedUrl(path, 60);
    setBusy(false);
    if (r.error) { toast.error("تعذر فتح صورة الحضور"); return; }
    setUrl(r.data.signedUrl);
  };
  return <><Button size="icon" variant="ghost" disabled={busy} aria-label={label} title={label} onClick={show}><Camera className="h-4 w-4" /></Button><Dialog open={!!url} onOpenChange={v => { if (!v) setUrl(null); }}><DialogContent dir="rtl" className="max-w-md"><DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>{url && <img src={url} alt={label} className="max-h-[60vh] w-full rounded-lg object-contain" />}</DialogContent></Dialog></>;
}