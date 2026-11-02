import { useEffect, useRef, useState } from "react";
import { Bell, Smartphone, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { disablePush, enablePush, readPushState, type PushState } from "@/lib/push-client";
import { useMe } from "@/hooks/use-me";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Notif = { id: string; title: string; body: string | null; is_read: boolean; created_at: string };

function playChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  } catch {
    /* sound blocked */
  }
}

export function NotificationBell({ className }: { className?: string }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [pushState, setPushState] = useState<PushState>("off");
  const [loadError, setLoadError] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    const m = localStorage.getItem("nawah-notif-muted") === "1";
    setMuted(m);
    mutedRef.current = m;
    if (!me?.user.id) return;
    let active = true;
    let initialized = false;
    const known = new Set<string>();
    setItems([]);
    const announce = (n: Notif) => {
      if (!mutedRef.current) playChime();
      toast(n.title, { description: n.body ?? undefined });
      void qc.invalidateQueries({ queryKey: ["portal"] });
      void qc.invalidateQueries({ queryKey: ["my-payslips"] });
      void qc.invalidateQueries({ queryKey: ["inbox"] });
    };
    const load = async () => {
      const { data, error } = await supabase
        .from("hr_notifications")
        .select("id,title,body,is_read,created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (!active) return;
      setLoadError(!!error);
      if (error) return;
      const rows = (data as Notif[]) ?? [];
      if (initialized) rows.filter(n => !known.has(n.id) && !n.is_read).reverse().forEach(announce);
      rows.forEach(n => known.add(n.id));
      initialized = true;
      setItems(rows);
    };
    load();
    const ch = supabase
      .channel(`hr-notifs-${me.user.id}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "hr_notifications" }, (p) => {
        const n = p.new as Notif;
        if (!active || known.has(n.id)) return;
        known.add(n.id);
        setItems((cur) => [n, ...cur.filter((x) => x.id !== n.id)].slice(0, 30));
        announce(n);
      })
      .subscribe();
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("online", refresh); document.removeEventListener("visibilitychange", refresh); void supabase.removeChannel(ch); };
  }, [me?.user.id, me?.tenantId, qc]);

  useEffect(() => {
    void readPushState().then(setPushState);
  }, []);

  const unread = items.filter((n) => !n.is_read).length;

  const toggleMute = () => {
    const v = !muted;
    setMuted(v);
    mutedRef.current = v;
    localStorage.setItem("nawah-notif-muted", v ? "1" : "0");
    if (!v) playChime();
  };

  const markAll = async () => {
    const ids = items.filter((n) => !n.is_read).map((n) => n.id);
    if (!ids.length) return;
    const { error } = await supabase.from("hr_notifications").update({ is_read: true }).in("id", ids);
    if (error) { toast.error("تعذر تحديث الإشعارات؛ حاول مرة أخرى"); return; }
    setItems((cur) => cur.map((n) => ids.includes(n.id) ? { ...n, is_read: true } : n));
  };

  const togglePush = async () => {
    setPushBusy(true);
    try {
    if (pushState === "on") {
      await disablePush();
      setPushState("off");
      toast("تم إيقاف التنبيهات على الموبايل");
      return;
    }
    const result = await enablePush();
    if (result === "on") {
      setPushState("on");
      toast("التنبيهات توصل حتى والموبايل مقفول");
    } else if (result === "denied") {
      setPushState("blocked");
      toast("السماح بالإشعارات مرفوض من إعدادات المتصفح");
    } else {
      toast("متصفحك لا يدعم التنبيهات على الموبايل");
    }
    } catch { toast.error("تعذر تفعيل تنبيهات الموبايل؛ حاول مرة أخرى"); }
    finally { setPushBusy(false); }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="outline" size="icon"
        aria-label="الإشعارات"
        className={`relative shrink-0 ${className ?? ""}`}
      >
        <Bell className="h-5 w-5 text-gold" />
        {unread > 0 && (
          <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button></PopoverTrigger>
        <PopoverContent align="end" dir="rtl" className="w-80 max-w-[calc(100vw-2rem)] overflow-hidden p-0">
          <div className="border-b px-4 py-2.5">
            <span className="font-display font-bold">الإشعارات</span>
            <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
              <Button variant="ghost" size="icon" onClick={toggleMute} title={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-label="الصوت">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-gold" />}
              </Button>
              <Button variant="ghost" size="sm" disabled={pushBusy}
                onClick={togglePush}
                aria-label="تنبيهات الموبايل"
                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <Smartphone className={`h-4 w-4 ${pushState === "on" ? "text-gold" : ""}`} />
                {pushState === "on" ? "تنبيهات الموبايل مفعّلة" : pushState === "blocked" ? "أذن بالإشعارات من المتصفح" : "فعّل تنبيهات الموبايل"}
              </Button>
              <Button variant="link" size="sm" onClick={markAll} disabled={!unread}>تعليم الكل كمقروء</Button>
            </div>
          </div>
          <ul className="max-h-96 divide-y overflow-y-auto">
            {loadError && <li role="alert" className="p-4 text-sm text-destructive">تعذر تحميل الإشعارات؛ سنعيد المحاولة عند الاتصال.</li>}
            {!loadError && items.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">لا توجد إشعارات.</li>}
            {items.map((n) => (
              <li key={n.id} className={`px-4 py-3 text-sm ${n.is_read ? "opacity-60" : "bg-accent/40"}`}>
                <div className="font-medium">{n.title}</div>
                {n.body && <div className="mt-0.5 break-words text-xs text-muted-foreground">{n.body}</div>}
                <div className="num mt-1 text-[11px] text-muted-foreground">
                  {new Date(n.created_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "short" })}
                </div>
              </li>
            ))}
          </ul>
        </PopoverContent>
    </Popover>
  );
}
