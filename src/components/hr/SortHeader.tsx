import { ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";

export type SortState = { key: string; dir: "asc" | "desc" } | null;

/** First click: الأكبر للأصغر (desc) — second: تصاعدي/أبجدي (asc) — third: بلا ترتيب. */
export function nextSort(current: SortState, key: string): SortState {
  if (!current || current.key !== key) return { key, dir: "desc" };
  if (current.dir === "desc") return { key, dir: "asc" };
  return null;
}

export function sortRows<T>(rows: readonly T[], sort: SortState, accessors: Record<string, (row: T) => string | number>): T[] {
  if (!sort) return [...rows];
  const get = accessors[sort.key];
  if (!get) return [...rows];
  const dir = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (typeof va === "number" && typeof vb === "number") {
      if (va === vb) return 0;
      return va < vb ? -dir : dir;
    }
    return String(va).localeCompare(String(vb), "ar") * dir;
  });
}

export function SortTh({ label, sortKey, sort, onSort, className = "" }: {
  label: ReactNode; sortKey: string; sort: SortState; onSort: (s: SortState) => void; className?: string;
}) {
  const active = sort?.key === sortKey;
  const text = typeof label === "string" ? label : sortKey;
  return (
    <th className={`whitespace-nowrap border-x p-2 text-start font-medium ${className}`}>
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, sortKey))}
        className={`inline-flex items-center gap-1 hover:text-primary ${active ? "text-primary" : ""}`}
        title="اضغط للترتيب: من الأكبر للأصغر، ثم تصاعدي/أبجدي، ثم بلا ترتيب"
        aria-label={`ترتيب حسب ${text}`}
        aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"}
      >
        {label}
        <span className="inline-flex flex-col items-center leading-none" aria-hidden="true">
          <ChevronUp className={`h-3 w-3 -mb-0.5 ${active && sort!.dir === "asc" ? "" : "opacity-30"}`} />
          <ChevronDown className={`h-3 w-3 ${active && sort!.dir === "desc" ? "" : "opacity-30"}`} />
        </span>
      </button>
    </th>
  );
}
