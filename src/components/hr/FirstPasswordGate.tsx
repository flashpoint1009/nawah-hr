import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mustChangePassword, newPasswordSchema } from "@/lib/onboarding";
import { completeFirstPassword } from "@/lib/onboarding.functions";

export function FirstPasswordGate() {
  const [needed, setNeeded] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setNeeded(mustChangePassword(data.user?.app_metadata)));
  }, []);
  if (!needed) return null;
  const valid = newPasswordSchema.safeParse({ password: pw }).success && pw === pw2;
  const save = async () => {
    setBusy(true);
    try {
      await completeFirstPassword({ data: { password: pw } });
      await supabase.auth.refreshSession();
      toast.success("تم تغيير كلمة المرور");
      setNeeded(false);
    } catch (e) { toast.error(e instanceof Error ? e.message : "تعذّر الحفظ"); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-background/90 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-labelledby="fpw-title">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border bg-card p-6 shadow-card">
        <KeyRound className="h-8 w-8 text-primary" />
        <h2 id="fpw-title" className="text-lg font-bold">اختر كلمة مرور جديدة</h2>
        <p className="text-sm text-muted-foreground">هذا أول دخول لك بكلمة مرور مؤقتة. 12 حرفًا على الأقل، بها حرف كبير وصغير ورقم.</p>
        <Input type="password" aria-label="كلمة المرور الجديدة" placeholder="كلمة المرور الجديدة" value={pw} onChange={(e) => setPw(e.target.value)} />
        <Input type="password" aria-label="تأكيد كلمة المرور" placeholder="تأكيد كلمة المرور" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {pw2 && pw !== pw2 && <p className="text-xs text-destructive">الكلمتان غير متطابقتين</p>}
        <Button className="w-full" disabled={!valid || busy} onClick={() => void save()}>حفظ والمتابعة</Button>
      </div>
    </div>
  );
}
