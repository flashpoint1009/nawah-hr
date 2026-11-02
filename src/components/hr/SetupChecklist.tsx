import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, Rocket } from "lucide-react";
import { useDepartments, useEmployees, useShifts, useSites } from "@/hooks/use-hr-data";
import { hrEmployeeProfiles } from "@/lib/hr-employees";
import { setupSteps } from "@/lib/onboarding";
import { Card } from "./AppShell";

export function SetupChecklist() {
  const d = useDepartments(), s = useSites(), sh = useShifts(), e = useEmployees();
  if (!d.data || !s.data || !sh.data || !e.data) return null;
  const steps = setupSteps({ departments: d.data.length, sites: s.data.length, shifts: sh.data.length, employees: hrEmployeeProfiles(e.data).length });
  const done = steps.filter((x) => x.done).length;
  if (done === steps.length) return null;
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center gap-2"><Rocket className="h-5 w-5 text-primary" /><h2 className="font-semibold">تجهيز الشركة</h2><span className="ms-auto text-xs text-muted-foreground">{done} من {steps.length}</span></div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {steps.map((x) => (
          <li key={x.key}>
            <Link to={x.to} className="flex items-center gap-2 rounded-2xl border p-3 text-sm hover:bg-muted">
              {x.done ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
              <span className={x.done ? "text-muted-foreground line-through" : ""}>{x.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
