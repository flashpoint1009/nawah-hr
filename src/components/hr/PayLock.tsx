import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Lock, LockOpen } from "lucide-react";
import { toast } from "sonner";
import { verifyPayPin } from "@/lib/hr-staff.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const KEY = "nilco.payUnlockUntil";
type Ctx = { unlocked: boolean; ask: () => void; lock: () => void };
const PayCtx = createContext<Ctx>({ unlocked: false, ask: () => {}, lock: () => {} });

export function PayLockProvider({ children }: { children: ReactNode }) {
  const [until, setUntil] = useState(0);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const verify = useServerFn(verifyPayPin);

  useEffect(() => {
    setUntil(Number(localStorage.getItem(KEY) ?? 0));
    const t = setInterval(() => setUntil(Number(localStorage.getItem(KEY) ?? 0)), 60_000);
    return () => clearInterval(t);
  }, []);

  const unlocked = until > Date.now();
  const lock = () => {
    localStorage.removeItem(KEY);
    setUntil(0);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await verify({ data: { pin } });
    setPin("");
    if (!r.ok) {
      toast.error("رمز غير صحيح أو ليست لديك صلاحية");
      return;
    }
    localStorage.setItem(KEY, String(r.expiresAt));
    setUntil(r.expiresAt);
    setOpen(false);
    toast.success("تم إظهار الرواتب لمدة 8 ساعات");
  }

  return (
    <PayCtx.Provider value={{ unlocked, ask: () => setOpen(true), lock }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-w-xs">
          <DialogHeader><DialogTitle>إظهار الرواتب</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <Input autoFocus type="password" inputMode="numeric" dir="ltr" placeholder="PIN" value={pin} onChange={(e) => setPin(e.target.value)} />
            <Button type="submit" className="w-full">تأكيد</Button>
          </form>
        </DialogContent>
      </Dialog>
    </PayCtx.Provider>
  );
}

export const usePayLock = () => useContext(PayCtx);

const fmt = (n: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(n);

export function SecretPayField({ value, suffix = " ج.م" }: { value: number | string | null | undefined; suffix?: string }) {
  const { unlocked, ask } = usePayLock();
  if (unlocked) return <span className="num">{fmt(Number(value ?? 0))}{suffix}</span>;
  return (
    <span onDoubleClick={ask} title="انقر مرتين للإظهار" className="inline-flex cursor-pointer select-none items-center gap-1 text-muted-foreground">
      <Lock className="h-3 w-3 text-gold" />••••••
    </span>
  );
}

export function PayLockToggle() {
  const { unlocked, ask, lock } = usePayLock();
  return (
    <Button variant="outline" size="sm" onClick={unlocked ? lock : ask}>
      {unlocked ? <LockOpen className="h-4 w-4 text-gold" /> : <Lock className="h-4 w-4" />}
      {unlocked ? "إخفاء الرواتب" : "إظهار الرواتب"}
    </Button>
  );
}
