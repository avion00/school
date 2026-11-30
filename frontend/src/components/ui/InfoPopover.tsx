import type { ReactNode } from "react";
import { Info } from "lucide-react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * The ⓘ beside a figure: "How is this calculated?" in plain words. Opens on
 * click, Enter or Space; Escape closes it and focus returns to the button.
 */
export function InfoPopover({
  label,
  children,
  title = "How is this calculated?",
  inverse,
  className,
}: {
  /** What the ⓘ explains ("Attendance"), for its accessible name. */
  label: string;
  children: ReactNode;
  title?: string;
  /** On a brand card. */
  inverse?: boolean;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${title} ${label}`}
          className={cn(
            // Above a card-wide link, if there is one.
            "relative z-20 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-pill transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current",
            inverse ? "text-primary-foreground/80 hover:text-primary-foreground" : "text-fg-muted hover:text-primary",
            className,
          )}
        >
          <Info className="h-4 w-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-xs rounded-tile border-border bg-surface p-3 shadow-pop">
        <p className="text-sm font-semibold text-fg">{title}</p>
        <div className="mt-1 text-sm font-normal text-fg-muted">{children}</div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
