import { cn } from "@/lib/utils";
import robot from "@/assets/nawah-robot.png";

/** «مساعد نواة» — friendly robot mascot: floats, sways like it is waving, and bounces while thinking. */
export function AssistantOrb({ state = "idle", wave = true, className }: { state?: "idle" | "thinking"; wave?: boolean; className?: string }) {
  return (
    <span aria-hidden data-state={state} data-wave={wave} className={cn("nawah-bot", className)}>
      <img src={robot} alt="" width={816} height={816} draggable={false} className="h-full w-full object-contain" />
    </span>
  );
}
