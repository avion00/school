import { useId } from "react";

import { cn } from "@/lib/utils";

export type PatternVariant = "waves" | "contour";

const VIEW_W = 400;
const VIEW_H = 200;

/** Smooth flowing lines across the lower-right corner (highlighted KPI card). */
function wavePaths(): string[] {
  return Array.from({ length: 6 }, (_, i) => {
    const y = 120 + i * 10;
    return `M 0 ${y} C 110 ${y - 70 + i * 4}, 230 ${y + 70 - i * 6}, ${VIEW_W} ${y - 40 + i * 6}`;
  });
}

/** Topographic contour lines on the right side (dark promo / countdown cards). */
function contourPaths(): string[] {
  return Array.from({ length: 12 }, (_, i) => {
    const y = -30 + i * 22;
    return `M 150 ${y} C 230 ${y + 40}, 290 ${y - 30}, 330 ${y + 20} S ${VIEW_W + 20} ${y + 10}, ${VIEW_W + 40} ${y + 50}`;
  });
}

/**
 * Decorative line pattern for brand / dark cards. Purely visual
 * (aria-hidden, no pointer events); strokes use currentColor, so the parent's
 * text color (e.g. text-primary-foreground) drives it.
 */
export function PatternBackground({ variant = "waves", className }: { variant?: PatternVariant; className?: string }) {
  const id = useId();
  const paths = variant === "waves" ? wavePaths() : contourPaths();
  return (
    <svg
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMaxYMax slice"
      fill="none"
    >
      <defs>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0" />
          <stop offset="0.45" stopColor="currentColor" stopOpacity="0.14" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      {paths.map((d) => (
        <path key={d} d={d} stroke={`url(#${id}-fade)`} strokeWidth={1.2} />
      ))}
    </svg>
  );
}
