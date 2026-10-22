import { pageHead } from "@/lib/page-head";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileUp, Link2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { useEmployees } from "@/hooks/use-hr-data";
import {
  buildAttendanceRows, buildCodeMap, buildCorrections, readAttendanceSheet,
  type DayPair,
} from "@/lib/biometric-import";

export const Route = createFileRoute("/_authenticated/attendance-import")({
  staticData: { sitemap: false },
  head: () => pageHead("استيراد البصمة | نواة", "استيراد سجلات أجهزة البصمة من Excel مع مطابقة الأكواد وكشف المكرر"),
  component: ImportPage,
});

type Preview = {
  days: DayPair[];
  errors: string[];
  duplicatesSkipped: number;
  unmatchedCodes: string[];
  alreadyRecorded: number;
  insertable: number;
  pendingDays: number;
  corrections: number;
  format: "punches" | "daily";
};

/** Existing attendance for these days → "user|date" → { id, status } (paged past the 1000-row API limit). */
async function fetchExisting(days: DayPair[], codeMap: Map<string, string>) {
  const out = new Map<string, { id: string; status: string }>();
  const dates = [...new Set(days.map((d) => d.date))];
  const userIds = [...new Set(days.map((d) => codeMap.get(d.code)).filter(Boolean))] as string[];
  if (!dates.length || !userIds.length) return out;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("hr_attendance").select("id, user_id, date, status").in("date", dates).in("user_id", userIds).order("id").range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) out.set(`${r.user_id}|${r.date}`, { id: r.id, status: r.status });
    if (!data || data.length < 1000) break;
  }
  return out;
}

function ImportPage() {
  const { data: me } = useMe();
  const { data: emps } = useEmployees();
  const qc = useQueryClient();
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  const { map: codeMap } = buildCodeMap((emps ?? []).filter((e) => e.is_active));

  const handleFile = async (file: File) => {
    setBusy(true);
    setPreview(null);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer());
      const sheet = wb.SheetNames.length ? wb.Sheets[wb.SheetNames[0]!] : undefined;
      if (!sheet) throw new Error("الملف لا يحتوي أي ورقة عمل");
      const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true });
      const { days, errors, duplicatesSkipped, format } = readAttendanceSheet(raw);
      const found = await fetchExisting(days, codeMap);
      const existing = new Set(found.keys());
      const corrections = buildCorrections(days, codeMap, new Map([...found].map(([k, v]) => [k, v.status])));
      const built = buildAttendanceRows(days, codeMap, me!.profile!.tenant_id, existing);
      setFileName(file.name);
      setPreview({
        days,
        errors,
        duplicatesSkipped,
        unmatchedCodes: built.unmatchedCodes,
        alreadyRecorded: built.alreadyRecorded,
        insertable: built.rows.length,
        pendingDays: built.pending.length,
        corrections: corrections.length,
        format,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر قراءة الملف");
    } finally {
      setBusy(false);
    }
  };

  const doImport = useMutation({
    mutationFn: async () => {
      if (!preview) return;
      const found = await fetchExisting(preview.days, codeMap);
      const existing = new Set(found.keys());
      const corrections = buildCorrections(preview.days, codeMap, new Map([...found].map(([k, v]) => [k, v.status])));
      const built = buildAttendanceRows(preview.days, codeMap, me!.profile!.tenant_id, existing);
      const rows = built.rows;
      const pending = built.pending.filter((d) => d.check_in);
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await supabase.from("hr_attendance").insert(rows.slice(i, i + 500) as never);
        if (error) throw error;
      }
      let kept = 0;
      for (let i = 0; i < pending.length; i += 500) {
        const { data, error } = await supabase.rpc("store_pending_punches", { _rows: pending.slice(i, i + 500) as never, _file: fileName });
        if (error) throw error;
        kept += data ?? 0;
      }
      let corrected = 0;
      for (const c of corrections) {
        const row = found.get(`${c.user_id}|${c.date}`);
        if (!row) continue;
        const { error } = await supabase.from("hr_attendance").update({ status: c.status, edit_reason: c.reason }).eq("id", row.id);
        if (error) throw error;
        corrected++;
      }
      return { imported: rows.length, kept, corrected };
    },
    onSuccess: (r) => {
      toast.success(`تم استيراد ${r?.imported ?? 0} يوم حضور${r?.corrected ? ` وتصحيح ${r.corrected} يوم` : ""}${r?.kept ? ` وحفظ ${r.kept} يوم بانتظار إضافة الموظفين` : ""}`);
      qc.invalidateQueries({ queryKey: ["pending-punches"] });
      setPreview(null);
      setFileName("");
      qc.invalidateQueries({ queryKey: ["attendance"] });
    },
    onError: (e) => toast.error(e.message),
  });

  const pendingQ = useQuery({
    queryKey: ["pending-punches"],
    enabled: !!me?.isHr,
    queryFn: async () => {
      const { data, error } = await supabase.from("hr_pending_punches").select("employee_code, date").order("date");
      if (error) throw error;
      const byCode = new Map<string, { days: number; from: string; to: string }>();
      for (const r of data ?? []) {
        const g = byCode.get(r.employee_code);
        byCode.set(r.employee_code, g ? { days: g.days + 1, from: g.from, to: r.date } : { days: 1, from: r.date, to: r.date });
      }
      return [...byCode.entries()].map(([code, g]) => ({ code, ...g })).sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
    },
  });

  const relink = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("relink_pending_punches");
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: (n) => {
      toast.success(n ? `تم ربط ${n} يوم حضور بحسابات الموظفين` : "لا يوجد موظفون جدد مطابقون للبصمات المحفوظة");
      qc.invalidateQueries({ queryKey: ["pending-punches"] });
      qc.invalidateQueries({ queryKey: ["attendance"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!me?.isHr) {
    return <PageHeader title="استيراد البصمة" subtitle="هذه الصفحة متاحة لمسؤولي الموارد البشرية فقط" />;
  }

  return (
    <>
      <PageHeader title="استيراد البصمة" subtitle="ارفع ملف جهاز البصمة كما هو — أول بصمة في اليوم دخول وآخر بصمة خروج" />

      <Card className="mb-6 p-6">
        <label className="flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center hover:bg-muted/40">
          <FileUp className="h-8 w-8 text-muted-foreground" />
          <span className="text-sm font-medium">{busy ? "جارٍ التحليل…" : "اختر ملف البصمة (.xls أو .xlsx أو .csv)"}</span>
          <span className="text-xs text-muted-foreground">يقبل ملف الجهاز مباشرة، أو شيت المراجعة اليومي (الكود، الاسم، دخول، خروج، ملاحظة مأمورية/إجازة)، أو أعمدة: كود الموظف، التاريخ، الوقت</span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = "";
            }}
          />
        </label>
      </Card>

      {preview && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="أيام مكتشفة" value={preview.days.length} />
            <Stat label="جاهزة للاستيراد" value={preview.insertable} tone="ok" />
            <Stat label="مسجلة مسبقاً (تُتخطى)" value={preview.alreadyRecorded} />
            {preview.corrections > 0 && <Stat label="تصحيح مأمورية/إجازة" value={preview.corrections} tone="ok" />}
            <Stat label="بصمات مكررة (تُتخطى)" value={preview.duplicatesSkipped} />
            <Stat label="أكواد غير معروفة" value={preview.unmatchedCodes.length} tone={preview.unmatchedCodes.length ? "bad" : "ok"} />
          </div>

          {preview.errors.length > 0 && (
            <Card className="mb-4 border-destructive/40 bg-destructive/5 p-4">
              <div className="mb-2 text-sm font-semibold text-destructive">صفوف تعذر قراءتها ({preview.errors.length})</div>
              <ul className="max-h-32 space-y-0.5 overflow-y-auto text-xs text-destructive">
                {preview.errors.map((e) => <li key={e}>• {e}</li>)}
              </ul>
            </Card>
          )}
          {preview.unmatchedCodes.length > 0 && (
            <Card className="mb-4 border-accent/40 bg-gold-soft p-4">
              <div className="mb-1 text-sm font-semibold">أكواد بلا موظف مطابق — {preview.pendingDays} يوم ستُحفظ</div>
              <p className="mb-2 text-xs text-muted-foreground">البصمات دي مش هتضيع: هتتحفظ، وأول ما تضيف موظف بنفس الكود هتتسجل في حضوره تلقائيًا.</p>
              <div className="num text-sm" dir="ltr">{preview.unmatchedCodes.join(", ")}</div>
            </Card>
          )}

          <Card className="mb-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>{["الكود", "الموظف", "التاريخ", "دخول", "خروج", "بصمات", "الحالة"].map((h) => <th key={h} className="px-4 py-3 text-start font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y">
                {preview.days.slice(0, 50).map((d) => {
                  const uid = codeMap.get(d.code);
                  const emp = emps?.find((e) => e.id === uid);
                  return (
                    <tr key={`${d.code}|${d.date}`} className={uid ? "" : "bg-destructive/5"}>
                      <td className="num px-4 py-2" dir="ltr">{d.code}</td>
                      <td className="px-4 py-2">{emp?.full_name ?? <span className="text-destructive">غير معروف</span>}</td>
                      <td className="num px-4 py-2" dir="ltr">{d.date}</td>
                      <td className="num px-4 py-2" dir="ltr">{d.check_in ?? "—"}</td>
                      <td className="num px-4 py-2" dir="ltr">{d.check_out ?? "—"}</td>
                      <td className="num px-4 py-2">{d.punches}</td>
                      <td className="px-4 py-2 text-xs">{d.status === "mission" ? "مأمورية" : d.status === "leave" ? "إجازة" : "حضور"}{d.note ? <span className="block text-muted-foreground">{d.note}</span> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {preview.days.length > 50 && <div className="border-t px-4 py-2 text-center text-xs text-muted-foreground">يعرض أول 50 يوماً من {preview.days.length}</div>}
          </Card>

          <div className="flex items-center gap-3">
            <Button onClick={() => doImport.mutate()} disabled={doImport.isPending || (preview.insertable === 0 && preview.pendingDays === 0 && preview.corrections === 0)}>
              <Upload className="h-4 w-4" /> {doImport.isPending ? "جارٍ الاستيراد…" : `استيراد ${preview.insertable} يوم${preview.corrections ? ` وتصحيح ${preview.corrections}` : ""}${preview.pendingDays ? ` وحفظ ${preview.pendingDays}` : ""}`}
            </Button>
            <Button variant="outline" onClick={() => { setPreview(null); setFileName(""); }}>إلغاء</Button>
          </div>
        </>
      )}

      {(pendingQ.data?.length ?? 0) > 0 && (
        <Card className="mt-6 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold">بصمات محفوظة بانتظار إضافة الموظف</div>
              <p className="text-xs text-muted-foreground">بتتربط تلقائيًا لما تضيف موظف بنفس الكود أو تعدّل كوده.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => relink.mutate()} disabled={relink.isPending}>
              <Link2 className="h-4 w-4" /> {relink.isPending ? "جارٍ الربط…" : "اربط الآن"}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingQ.data!.map((g) => (
              <span key={g.code} className="rounded-full border bg-muted/40 px-3 py-1 text-xs">
                <b className="num" dir="ltr">{g.code}</b> · {g.days} يوم <span className="num text-muted-foreground" dir="ltr">({g.from} → {g.to})</span>
              </span>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "ok" | "bad" }) {
  return (
    <Card className="p-4">
      <div className={`num text-2xl font-bold ${tone === "ok" ? "text-success" : tone === "bad" ? "text-destructive" : ""}`}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{label}</div>
    </Card>
  );
}
