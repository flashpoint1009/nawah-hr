import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, ChevronLeft, Minus, Plus, Printer } from "lucide-react";
import { Card, PageHeader } from "@/components/hr/AppShell";
import { Button } from "@/components/ui/button";
import { useEmployees, type Profile } from "@/hooks/use-hr-data";

export const Route = createFileRoute("/_authenticated/org-chart")({
  staticData: { sitemap: false },
  head: () => pageHead("الهيكل التنظيمي | نواة", "نواة — الهيكل التنظيمي لإدارة الموارد البشرية والحضور والرواتب داخل الشركة."),
  component: OrgChart,
});

function Node({ p, all, depth }: { p: Profile; all: Profile[]; depth: number }) {
  const kids = all.filter((x) => x.manager_id === p.id);
  const [open, setOpen] = useState(depth < 2);
  return (
    <li className="relative">
      <div className="flex items-center gap-1">
        {kids.length > 0 ? (
          <button onClick={() => setOpen(!open)} className="grid h-5 w-5 place-items-center rounded text-muted-foreground hover:bg-muted print:hidden" aria-label="توسيع">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        ) : <span className="w-5" />}
        <Link to="/employees/$id" params={{ id: p.id }} className="rounded-md border bg-card px-3 py-2 shadow-card hover:border-gold">
          <div className="text-sm font-semibold">{p.full_name}</div>
          <div className="text-xs text-muted-foreground">{p.job_title}{kids.length ? ` · ${kids.length}` : ""}</div>
        </Link>
      </div>
      {open && kids.length > 0 && (
        <ul className="mr-6 mt-2 space-y-2 border-r-2 border-gold/40 pr-4">
          {kids.map((k) => <Node key={k.id} p={k} all={all} depth={depth + 1} />)}
        </ul>
      )}
    </li>
  );
}

function OrgChart() {
  const { data } = useEmployees();
  const [zoom, setZoom] = useState(1);
  const all = (data ?? []).filter((e) => !e.hr_hidden);
  const ids = new Set(all.map((e) => e.id));
  const roots = all.filter((e) => !e.manager_id || !ids.has(e.manager_id));
  return (
    <>
      <PageHeader
        title="الهيكل التنظيمي"
        subtitle="شجرة حسب المدير المباشر"
        action={
          <div className="flex gap-1">
            <Button variant="outline" size="icon" aria-label="تصغير" onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}><Minus className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" aria-label="تكبير" onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}><Plus className="h-4 w-4" /></Button>
            <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> طباعة</Button>
          </div>
        }
      />
      <Card className="overflow-auto p-6">
        <ul className="space-y-3 origin-top-right" style={{ transform: `scale(${zoom})` }}>
          {roots.map((r) => <Node key={r.id} p={r} all={all} depth={0} />)}
        </ul>
      </Card>
    </>
  );
}
