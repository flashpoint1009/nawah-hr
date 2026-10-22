import { useEffect, useRef, useState } from "react";
import { Bell, Smartphone, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { disablePush, enablePush, readPushState, type PushState } from "@/lib/push-client";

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

export function NotificationBell() {
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [pushState, setPushState] = useState<PushState>("off");

  useEffect(() => {
    const m = localStorage.getItem("nawah-notif-muted") === "1";
    setMuted(m);
    mutedRef.current = m;
    const load = async () => {
      const { data } = await supabase
        .from("hr_notifications")
        .select("id,title,body,is_read,created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      setItems((data as Notif[]) ?? []);
    };
    load();
    const ch = supabase
      .channel("hr-notifs")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "hr_notifications" }, (p) => {
        const n = p.new as Notif;
        setItems((cur) => [n, ...cur.filter((x) => x.id !== n.id)].slice(0, 30));
        if (!mutedRef.current) playChime();
        toast(n.title, { description: n.body ?? undefined });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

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
    setItems((cur) => cur.map((n) => ({ ...n, is_read: true })));
    await supabase.from("hr_notifications").update({ is_read: true }).in("id", ids);
  };

  const togglePush = async () => {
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
  };

  return (
    <div className="fixed bottom-20 left-3 z-50 md:bottom-auto md:top-3" dir="rtl">
      <button
        aria-label="الإشعارات"
        onClick={() => setOpen((o) => !o)}
        className="relative grid h-10 w-10 place-items-center rounded-full border bg-card shadow-card hover:border-gold"
      >
        <Bell className="h-5 w-5 text-gold" />
        {unread > 0 && (
          <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute bottom-12 left-0 w-80 md:bottom-auto md:top-12 max-w-[90vw] overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <span className="font-display font-bold">الإشعارات</span>
            <div className="flex items-center gap-3 text-xs">
              <button onClick={toggleMute} className="flex items-center gap-1 text-muted-foreground hover:text-foreground" aria-label="الصوت">
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-gold" />}
                {muted ? "صامت" : "بصوت"}
              </button>
              <button
                onClick={togglePush}
                aria-label="تنبيهات الموبايل"
                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <Smartphone className={`h-4 w-4 ${pushState === "on" ? "text-gold" : ""}`} />
                {pushState === "on" ? "تنبيهات الموبايل مفعّلة" : pushState === "blocked" ? "أذن بالإشعارات من المتصفح" : "فعّل تنبيهات الموبايل"}
              </button>
              <button onClick={markAll} className="text-gold hover:underline">تعليم الكل كمقروء</button>
            </div>
          </div>
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">لا توجد إشعارات.</li>}
            {items.map((n) => (
              <li key={n.id} className={`px-4 py-3 text-sm ${n.is_read ? "opacity-60" : "bg-accent/40"}`}>
                <div className="font-medium">{n.title}</div>
                {n.body && <div className="mt-0.5 text-xs text-muted-foreground">{n.body}</div>}
                <div className="num mt-1 text-[11px] text-muted-foreground">
                  {new Date(n.created_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "short" })}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
