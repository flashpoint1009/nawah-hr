import { STATUS_LABELS, type DeliveryStatus } from "@/lib/delivery-rules";

const TONE: Record<DeliveryStatus, string> = {
  new: "bg-muted text-muted-foreground",
  assigned: "bg-secondary text-primary",
  out_for_delivery: "bg-primary/10 text-primary",
  delivered: "bg-success/10 text-success",
  postponed: "bg-gold-soft text-accent-foreground",
  failed: "bg-destructive/10 text-destructive",
  returned: "bg-muted text-foreground",
  cancelled: "bg-muted text-muted-foreground line-through",
};

export function StatusPill({ status }: { status: string }) {
  const s = (status in TONE ? status : "new") as DeliveryStatus;
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[s]}`}>{STATUS_LABELS[s]}</span>;
}

export const money = (n: number | string | null | undefined) =>
  (Number(n) || 0).toLocaleString("ar-EG", { maximumFractionDigits: 2 });

export const timeAr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "—";
