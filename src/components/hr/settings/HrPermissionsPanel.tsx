import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ShieldCheck, Search, MapPin, PanelsTopLeft, Eye } from "lucide-react";
import { PageHeader, Card } from "@/components/hr/AppShell";
import { useMe } from "@/hooks/use-me";
import { useSites } from "@/hooks/use-hr-data";
import { listStaffRoles, setUserRole, assignSiteScope } from "@/lib/hr-staff.functions";
import { ASSIGNABLE_ROLES, DELIVERY_ROLES, ROLE_LABELS, canManageRole, type AssignableRole } from "@/lib/role-rules";
import { useSubscription } from "@/hooks/use-subscription";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CredentialImport } from "@/components/hr/CredentialImport";
import { canImportCredentials } from "@/lib/credential-import";
import { canDistributeScreens } from "@/lib/screen-access";
import { StaffScreensDialog, type ScreenStaff } from "./StaffScreensDialog";
import { EmployeePreviewDialog } from "./EmployeePreviewDialog";


export function HrPermissionsPanel() {
  const { data: me, isLoading: meLoading } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: sites } = useSites();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<ScreenStaff | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const canEditAccess = canDistributeScreens(me?.roles ?? [], me?.isMaster);
  const isMasterActor = me?.isMaster === true;
  const subscription = useSubscription();
  // Delivery roles appear only for companies with the delivery module.
  const roleChoices = ASSIGNABLE_ROLES.filter((r) => !DELIVERY_ROLES.includes(r) || subscription.has("courier"));

  const { data: staff, isLoading, isError } = useQuery({
    queryKey: ["staff-roles"],
    queryFn: () => listStaffRoles(),
    enabled: canEditAccess,
  });

  const roleMut = useMutation({
    mutationFn: (v: { userId: string; role: AssignableRole; grant: boolean }) => setUserRole({ data: v }),
    onSuccess: () => {
      toast.success("تم تحديث الصلاحية");
      qc.invalidateQueries({ queryKey: ["staff-roles"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر التحديث"),
  });

  const siteMut = useMutation({
    mutationFn: (v: { userId: string; siteId: string | null }) => assignSiteScope({ data: v }),
    onSuccess: () => {
      toast.success("تم ربط الفرع");
      qc.invalidateQueries({ queryKey: ["staff-roles"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذّر التحديث"),
  });

  if (!meLoading && me && !canEditAccess) {
    navigate({ to: "/dashboard" });
    return null;
  }

  const filtered = (staff ?? []).filter((p) => {
    const t = q.trim();
    if (!t) return true;
    return p.full_name.includes(t) || p.employee_code.includes(t) || p.job_title.includes(t);
  });

  const siteName = (id: string | null) => sites?.find((s) => s.id === id)?.name ?? "كل الفروع";
  const previewStaff = staff?.find((p) => p.id === previewId);

  return (
    <div>
      <PageHeader
        title="صلاحيات الموظفين"
        subtitle="الأدوار والشاشات والتقارير المتاحة"
      />
      {canImportCredentials(me?.roles ?? []) && <div className="mb-4"><CredentialImport /></div>}
      <Card className="mb-4 p-4">
        <div className="relative">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث بالاسم أو الكود أو الوظيفة…"
            className="rounded-xl ps-9"
          />
        </div>
      </Card>

      {isError ? <p role="alert" className="text-sm text-destructive">تعذر تحميل الموظفين. حاول مجددًا.</p> : isLoading ? (
        <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const isSelf = p.id === me?.user.id;
            const isTargetAdmin = p.roles.includes("admin");
            const iAmAdmin = me?.roles.includes("admin") ?? false;
            const locked = isTargetAdmin && !iAmAdmin;
            return (
              <Card key={p.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{p.full_name}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" dir="ltr">
                        {p.employee_code}
                      </span>
                      {!p.is_active && <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] text-destructive">موقوف</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{p.job_title}</div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                    <select
                      value={p.site_id ?? ""}
                      disabled={locked || siteMut.isPending}
                      onChange={(e) => siteMut.mutate({ userId: p.id, siteId: e.target.value || null })}
                      className="rounded-lg border bg-background px-2 py-1.5 text-xs"
                    >
                      <option value="">كل الفروع</option>
                      {(sites ?? []).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {roleChoices.map((role) => {
                    const has = p.roles.includes(role);
                    const disabled =
                      locked ||
                      !isMasterActor ||
                      roleMut.isPending ||
                      !canManageRole(me?.roles ?? [], role) ||
                      (isSelf && role === "admin" && has);
                    return (
                      <Button
                        key={role}
                        size="sm"
                        variant={has ? "default" : "outline"}
                        disabled={disabled}
                        onClick={() => roleMut.mutate({ userId: p.id, role, grant: !has })}
                        className={has ? "rounded-lg bg-primary text-primary-foreground" : "rounded-lg"}
                      >
                        {has && <ShieldCheck className="ms-1 h-3.5 w-3.5" />}
                      {role === "manager" ? "مشرف / مدير مباشر" : role === "hr_clerk" ? "أخصائي موارد بشرية" : ROLE_LABELS[role]}
                      </Button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t pt-3">
                  <Button size="sm" variant="outline" disabled={locked || isSelf} onClick={() => setEditing({ ...p, full_name: p.full_name ?? "موظف" })}><PanelsTopLeft className="h-4 w-4" /> الشاشات والتقارير</Button>
                  <Button size="sm" variant="outline" disabled={!isMasterActor || locked} onClick={() => setPreviewId(p.id)}><Eye className="h-4 w-4" /> المعاينة بعين الموظف</Button>
                  <span className="text-xs text-muted-foreground">{p.screens === null ? "الافتراضي حسب الدور" : `${p.screens.length} اختيار محفوظ`}{isSelf ? " · تعديل حسابك بواسطة مدير آخر" : ""}</span>
                </div>
                {locked && <p className="mt-2 text-[11px] text-muted-foreground">صلاحيات مدير النظام يديرها مدير نظام آخر فقط.</p>}
              </Card>
            );
          })}
          {filtered.length === 0 && <p className="text-sm text-muted-foreground">لا نتائج مطابقة.</p>}
        </div>
      )}
      {editing && <StaffScreensDialog key={editing.id} staff={editing} onClose={() => setEditing(null)} />}
      {previewStaff && <EmployeePreviewDialog staff={previewStaff} onClose={() => setPreviewId(null)} />}
    </div>
  );
}
