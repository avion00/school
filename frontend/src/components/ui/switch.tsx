import { cn } from "@/lib/utils";

const SIZE = {
  sm: { track: "h-5 w-9", thumb: "h-4 w-4", on: "translate-x-4" },
  md: { track: "h-6 w-11", thumb: "h-5 w-5", on: "translate-x-5" },
} as const;

/** On/off toggle (role="switch"). The thumb slides with transform only. */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  size = "sm",
  id,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: keyof typeof SIZE;
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex shrink-0 rounded-pill border-2 border-transparent transition-colors duration-normal ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
        SIZE[size].track,
        checked ? "bg-primary" : "bg-border",
        disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer",
        className,
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block rounded-pill bg-surface shadow transition-transform duration-normal ease-out",
          SIZE[size].thumb,
          checked ? SIZE[size].on : "translate-x-0",
        )}
      />
    </button>
  );
}
