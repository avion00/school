import { cn } from "@/lib/utils";

/**
 * A small friendly robot holding a checked clipboard, for "AI checked this"
 * cards. Decorative; every colour comes from the theme tokens.
 */
export function AiRobot({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 104" aria-hidden className={cn("h-24 w-auto shrink-0", className)}>
      {/* Shadow */}
      <ellipse cx="46" cy="99" rx="32" ry="4" className="fill-ai/15" />
      {/* Antenna */}
      <path d="M46 14V7" strokeWidth="3" strokeLinecap="round" className="stroke-ai" />
      <circle cx="46" cy="5" r="4" className="fill-ai" />
      {/* Head */}
      <rect x="18" y="14" width="56" height="40" rx="18" className="fill-surface stroke-ai/35" strokeWidth="2" />
      <rect x="25" y="22" width="42" height="24" rx="11" className="fill-fg" />
      <circle cx="37" cy="33" r="4" className="fill-info" />
      <circle cx="55" cy="33" r="4" className="fill-info" />
      <path d="M40 40q6 4 12 0" fill="none" strokeWidth="2" strokeLinecap="round" className="stroke-info" />
      <rect x="11" y="26" width="8" height="16" rx="4" className="fill-ai" />
      <rect x="73" y="26" width="8" height="16" rx="4" className="fill-ai" />
      {/* Body */}
      <path d="M26 62q20-9 40 0v22q0 12-20 12t-20-12z" className="fill-surface stroke-ai/35" strokeWidth="2" />
      <circle cx="40" cy="72" r="5" className="fill-ai/60" />
      {/* Clipboard */}
      <g transform="rotate(8 66 78)">
        <rect x="52" y="60" width="30" height="36" rx="5" className="fill-info" />
        <rect x="56" y="66" width="22" height="27" rx="2" className="fill-surface" />
        <rect x="61" y="57" width="12" height="7" rx="2" className="fill-fg" />
        <path d="M61 79l5 5 8-10" fill="none" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-success" />
      </g>
      {/* Sparkle */}
      <path d="M86 12l2.4 6.6L95 21l-6.6 2.4L86 30l-2.4-6.6L77 21l6.6-2.4z" className="fill-ai/50" />
    </svg>
  );
}
