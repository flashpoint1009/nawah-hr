import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, BarChart3, Fingerprint, Inbox, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { useSubscription } from "@/hooks/use-subscription";
import { screenAllowed } from "@/lib/screen-access";
import { HR_PILLARS } from "@/lib/hr-workspace";

const LABELS: Record<string, string> = { "/employees": "دليل الموظفين", "/org-chart": "الهيكل التنظيمي", "/departments": "الأقسام", "/reporting-lines": "التبعية الإدارية", "/attendance": "سجل الحضور", "/attendance-report": "تحليل الحضور", "/attendance-edit": "التعديلات", "/attendance-import": "استيراد البصمة", "/inbox": "مركز الطلبات", "/payroll": "مسيرات الرواتب", "/advances": "السلف والأقساط", "/end-of-service": "نهاية الخدمة", "/reports": "مركز التقارير" };
const ICONS = [Users, Fingerprint, Inbox, Wallet, BarChart3];

export function WorkspaceNav() {
  const path = useRouterState({ select: s => s.location.pathname });
  const { data: me } = useMe();
  const sub = useSubscription();
  const pillar = HR_PILLARS.find(p => p.items.some(to => path === to || path.startsWith(`${to}/`)));
  if (!pillar || !me?.isHr) return null;
  const links = pillar.items.filter(to => screenAllowed(to, me, me.screens, sub.has));
  return <nav aria-label={pillar.title} className="mb-6 border-b pb-3 print:hidden">
    <div className="mb-3 text-xs font-semibold text-primary">{pillar.title}</div>
    <div className="flex flex-wrap gap-1">{links.map(to => <Button asChild key={to} size="sm" variant={path === to || path.startsWith(`${to}/`) ? "default" : "ghost"}><Link to={to}>{LABELS[to]}</Link></Button>)}
      {pillar.id === "people" && screenAllowed("settings:shifts", me, me.screens, sub.has) && <Button asChild size="sm" variant="ghost"><Link to="/settings" search={{ tab: "shifts" }}>المواقع والفروع</Link></Button>}
      {pillar.id === "requests" && screenAllowed("settings:leave", me, me.screens, sub.has) && <Button asChild size="sm" variant="ghost"><Link to="/settings" search={{ tab: "leave" }}>قواعد الإجازات والعطلات</Link></Button>}
      {pillar.id === "time" && screenAllowed("settings:shifts", me, me.screens, sub.has) && <Button asChild size="sm" variant="ghost"><Link to="/settings" search={{ tab: "shifts" }}>الورديات والمواقع</Link></Button>}
      {pillar.id === "reports" && me.isMaster && <Button asChild size="sm" variant="ghost"><Link to="/settings" search={{ tab: "master" }}>سجل الرقابة وتحكم master</Link></Button>}
    </div>
  </nav>;
}

export function WorkspacePillars() {
  const { data: me } = useMe();
  const sub = useSubscription();
  if (!me?.isHr) return null;
  return <section aria-label="أركان الموارد البشرية" className="border-y py-5 print:hidden">
    <h2 className="mb-4 text-base font-semibold">الموارد البشرية</h2>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{HR_PILLARS.map((p, i) => {
      const to = p.items.find(key => screenAllowed(key, me, me.screens, sub.has));
      const Icon = ICONS[i] ?? Users;
      if (!to) return null;
      return <Button asChild key={p.id} variant="outline" className="rise-in lift h-auto min-h-28 min-w-0 flex-col items-start gap-3 whitespace-normal rounded-lg bg-card p-4 text-start"><Link to={to}><span className={`grid h-9 w-9 place-items-center rounded-lg ${i % 2 ? "bg-tint-coral text-gold" : "bg-tint-teal text-primary"}`}><Icon className="h-5 w-5" /></span><span className="flex w-full items-center justify-between gap-2 text-sm leading-relaxed">{p.title}<ArrowLeft className="h-4 w-4 shrink-0 text-muted-foreground" /></span></Link></Button>;
    })}</div>
  </section>;
}