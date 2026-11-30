import { cn } from "@/lib/utils";

/** Hairline separator. Vertical dividers stretch to the parent's height. */
export function Divider({
  orientation = "horizontal",
  inverse,
  className,
}: {
  orientation?: "horizontal" | "vertical";
  inverse?: boolean;
  className?: string;
}) {
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      className={cn(
        "shrink-0",
        inverse ? "bg-primary-foreground/20" : "bg-border",
        orientation === "horizontal" ? "h-px w-full" : "w-px self-stretch",
        className,
      )}
    />
  );
}
