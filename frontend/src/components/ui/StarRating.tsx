import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Five stars for a 0–5 rating (rounded to the nearest half). The number is
 * given to screen readers; `showValue` prints it too.
 */
export function StarRating({
  value,
  size = "sm",
  showValue,
  className,
}: {
  value: number;
  size?: "xs" | "sm" | "md";
  showValue?: boolean;
  className?: string;
}) {
  const rounded = Math.round(value * 2) / 2;
  const box = size === "xs" ? "h-3 w-3" : size === "md" ? "h-5 w-5" : "h-4 w-4";
  return (
    <span className={cn("inline-flex items-center gap-1", className)} role="img" aria-label={`${value.toFixed(1)} out of 5`}>
      <span aria-hidden className="inline-flex gap-0.5">
        {Array.from({ length: 5 }, (_, i) => {
          const fill = rounded >= i + 1 ? 1 : rounded >= i + 0.5 ? 0.5 : 0;
          return (
            <span key={i} className={cn("relative inline-flex", box)}>
              <Star className={cn("absolute inset-0 text-border", box)} />
              {fill > 0 && (
                <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                  <Star className={cn("fill-accent-gold text-accent-gold", box)} />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {showValue && <span aria-hidden className="text-xs font-medium tabular text-fg">{value.toFixed(1)}</span>}
    </span>
  );
}
