import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useMe } from "@/hooks/use-me";
import { PageHeader } from "./AppShell";

export type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "time" | "select" | "checkbox";
  required?: boolean;
  options?: { value: string; label: string }[];
  render?: (row: Record<string, unknown>) => React.ReactNode;
  hideInTable?: boolean;
};

type Table = "hr_sites" | "hr_departments" | "hr_shifts" | "hr_pay_plans";

export function EntityTable({ table, title, subtitle, fields }: { table: Table; title: string; subtitle?: string; fields: Field[] }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>({});

  const rows = useQuery({
    queryKey: [table],
    queryFn: async () => {
      const { data, error } = await supabase.from(table).select("*").order("created_at");
      if (error) throw error;
      return data as Record<string, unknown>[];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = { tenant_id: me?.profile?.tenant_id };
      for (const f of fields) {
        const v = form[f.key];
        if (v === undefined || v === "") continue;
        payload[f.key] = f.type === "number" ? Number(v) : v;
      }
      const { error } = await supabase.from(table).insert(payload as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت الإضافة");
      setOpen(false);
      setForm({});
      qc.invalidateQueries({ queryKey: [table] });
      qc.invalidateQueries({ queryKey: ["count", table] });
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [table] }),
    onError: (e) => toast.error(e.message),
  });

  const cols = fields.filter((f) => !f.hideInTable);

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          me?.isHr && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="h-4 w-4" /> إضافة</Button>
              </DialogTrigger>
              <DialogContent dir="rtl">
                <DialogHeader><DialogTitle>إضافة — {title}</DialogTitle></DialogHeader>
                <form
                  className="grid gap-4 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    create.mutate();
                  }}
                >
                  {fields.map((f) => (
                    <div key={f.key} className={f.type === "checkbox" ? "flex items-center gap-2 sm:col-span-2" : "space-y-1.5"}>
                      <Label htmlFor={f.key}>{f.label}</Label>
                      {f.type === "select" ? (
                        <select
                          id={f.key}
                          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={(form[f.key] as string) ?? ""}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                        >
                          <option value="">—</option>
                          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : f.type === "checkbox" ? (
                        <input id={f.key} type="checkbox" checked={!!form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} />
                      ) : (
                        <Input
                          id={f.key}
                          type={f.type ?? "text"}
                          step="any"
                          required={f.required}
                          value={(form[f.key] as string) ?? ""}
                          onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                        />
                      )}
                    </div>
                  ))}
                  <Button type="submit" className="sm:col-span-2" disabled={create.isPending}>حفظ</Button>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />
      <div className="overflow-x-auto rounded-lg border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              {cols.map((c) => <th key={c.key} className="px-4 py-3 text-start font-medium">{c.label}</th>)}
              {me?.isHr && <th className="w-12" />}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.data?.map((r) => (
              <tr key={r["id"] as string} className="hover:bg-muted/50">
                {cols.map((c) => (
                  <td key={c.key} className="num px-4 py-3">
                    {c.render ? c.render(r) : c.type === "checkbox" ? (r[c.key] ? "نعم" : "لا") : String(r[c.key] ?? "—")}
                  </td>
                ))}
                {me?.isHr && (
                  <td className="px-2">
                    <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => remove.mutate(r["id"] as string)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
            {rows.data?.length === 0 && (
              <tr><td colSpan={cols.length + 1} className="px-4 py-10 text-center text-muted-foreground">لا توجد بيانات بعد.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
