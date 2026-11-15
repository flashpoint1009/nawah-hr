import { cn } from "@/lib/utils";

/** «مساعد نواة» — friendly animated robot in brand colours: floats, blinks and waves. */
export function AssistantOrb({ state = "idle", wave = true, className }: { state?: "idle" | "thinking"; wave?: boolean; className?: string }) {
  return (
    <span aria-hidden data-state={state} className={cn("nawah-bot", className)}>
      <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible">
        <line x1="32" y1="9" x2="32" y2="15" className="nb-stroke" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="32" cy="7" r="3.2" className="nb-antenna" />
        <g className={wave ? "nb-arm nb-wave" : "nb-arm"}>
          <rect x="49" y="30" width="6" height="15" rx="3" className="nb-body" />
          <circle cx="52" cy="29" r="4" className="nb-body" />
        </g>
        <rect x="9" y="33" width="6" height="12" rx="3" className="nb-body" />
        <rect x="14" y="14" width="36" height="30" rx="12" className="nb-head" />
        <rect x="19" y="20" width="26" height="16" rx="8" className="nb-screen" />
        <g className="nb-eyes">
          <circle cx="27" cy="28" r="2.8" className="nb-eye" />
          <circle cx="37" cy="28" r="2.8" className="nb-eye" />
        </g>
        <path d="M28.5 33 Q32 35.4 35.5 33" className="nb-smile" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <rect x="20" y="46" width="24" height="12" rx="6" className="nb-body" />
        <circle cx="32" cy="52" r="2.2" className="nb-antenna" />
      </svg>
    </span>
  );
}
