import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { ar } from "date-fns/locale";
import type { DateRange as DayRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { cairoToday, normalizeRange, rangePresets, type DateRange } from "@/lib/date-range";

const toDate = (s: string) => new Date(`${s}T12:00:00`);
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "من – إلى" picker used on every screen that chooses dates. */
export function DateRangePicker({
  value, onChange, presets = true, placeholder = "اختر الفترة", className, align = "end",
}: {
  value: DateRange | null;
  onChange: (r: DateRange) => void;
  presets?: boolean;
  placeholder?: string;
  className?: string;
  align?: "start" | "end" | "center";
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DayRange | undefined>(undefined);
  const selected: DayRange | undefined = draft ?? (value ? { from: toDate(value.from), to: toDate(value.to) } : undefined);

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setDraft(undefined); }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className={cn("h-9 justify-start gap-2 font-normal", !value && "text-muted-foreground", className)}>
          <CalendarRange className="h-4 w-4 shrink-0" />
          {value ? (
            value.from === value.to ? (
              <span className="truncate"><span className="text-xs text-muted-foreground">يوم </span><span className="num" dir="ltr">{value.from}</span></span>
            ) : (
              <span className="truncate"><span className="text-xs text-muted-foreground">من </span><span className="num" dir="ltr">{value.from}</span><span className="text-xs text-muted-foreground"> إلى </span><span className="num" dir="ltr">{value.to}</span></span>
            )
          ) : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto max-w-[calc(100vw-1.5rem)] p-0" align={align} dir="rtl">
        <div className="flex flex-col sm:flex-row">
          {presets && (
            <div className="flex flex-wrap gap-1 border-b p-2 sm:w-36 sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-l">
              {rangePresets(cairoToday()).map((p) => (
                <Button key={p.key} type="button" variant="ghost" size="sm" className="justify-start text-xs" onClick={() => { onChange(p.range); setDraft(undefined); setOpen(false); }}>
                  {p.label}
                </Button>
              ))}
            </div>
          )}
          <div>
            <Calendar
              mode="range"
              locale={ar}
              dir="rtl"
              numberOfMonths={1}
              selected={selected}
              {...(selected?.from ? { defaultMonth: selected.from } : {})}
              onSelect={(r) => setDraft(r)}
              className="pointer-events-auto p-3"
            />
            <div className="flex items-center justify-between gap-2 border-t p-2 text-xs">
              <span className="num text-muted-foreground" dir="ltr">
                {draft?.from ? `${toIso(draft.from)}${draft.to ? ` → ${toIso(draft.to)}` : ""}` : "اختر يوم البداية ثم يوم النهاية"}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={!draft?.from}
                onClick={() => {
                  if (!draft?.from) return;
                  onChange(normalizeRange(toIso(draft.from), draft.to ? toIso(draft.to) : null));
                  setDraft(undefined);
                  setOpen(false);
                }}
              >
                تطبيق
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
