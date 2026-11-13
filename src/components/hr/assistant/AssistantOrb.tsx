import { cn } from "@/lib/utils";

/** «نواة النابضة» — the assistant's identity: a breathing glass core in the brand colours. */
export function AssistantOrb({ state = "idle", className }: { state?: "idle" | "thinking"; className?: string }) {
  return <span aria-hidden data-state={state} className={cn("nawah-orb", className)}><span className="nawah-orb-core" /></span>;
}
