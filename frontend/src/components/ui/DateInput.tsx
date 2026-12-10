import * as React from "react";
import { CalendarDays, ChevronDown } from "lucide-react";

import { CalendarPopover } from "@/components/ui/CalendarPopover";
import { fieldControlClass } from "@/components/ui/input";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";

/** Sets a native input's value the way typing would, so React and form libraries see the change. */
function setNativeValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Date field: a styled native date input (typing and mobile pickers for free)
 * with a calendar button that opens the app's calendar popover. Value is ISO
 * (YYYY-MM-DD); works controlled or with a form library's register().
 */
export const DateInput = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & { /** Calendar month to open on when empty. */ openTo?: string }>(
  ({ className, openTo, ...props }, forwardedRef) => {
    const innerRef = React.useRef<HTMLInputElement>(null);
    const wrap = React.useRef<HTMLDivElement>(null);
    const button = React.useRef<HTMLButtonElement>(null);
    const [open, setOpen] = React.useState(false);
    React.useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement);
    const close = React.useCallback((refocus?: boolean) => {
      setOpen(false);
      if (refocus) innerRef.current?.focus();
    }, []);
    return (
      <div ref={wrap} className={cn("relative", className)}>
        <input
          ref={innerRef}
          type="date"
          className={cn(
            fieldControlClass,
            "h-11 px-3.5 pr-11 [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none",
          )}
          {...props}
        />
        <button
          ref={button}
          type="button"
          tabIndex={-1}
          aria-hidden
          disabled={props.disabled || props.readOnly}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-pill text-fg-muted transition-colors duration-fast hover:bg-surface-muted hover:text-fg",
            open && "bg-primary-soft text-primary",
          )}
        >
          <CalendarDays className="h-[1.125rem] w-[1.125rem]" />
        </button>
        <CalendarPopover
          anchor={wrap}
          open={open}
          onClose={close}
          value={innerRef.current?.value || (typeof props.value === "string" ? props.value : undefined)}
          min={typeof props.min === "string" ? props.min : undefined}
          max={typeof props.max === "string" ? props.max : undefined}
          openTo={openTo}
          onSelect={(iso) => innerRef.current && setNativeValue(innerRef.current, iso)}
        />
      </div>
    );
  },
);
DateInput.displayName = "DateInput";

/**
 * A date as a pill button (page headers, toolbars): "Mon, 7 Dec 2026" that
 * opens the calendar popover. Value is ISO (YYYY-MM-DD).
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  label = "Date",
  tone = "outline",
  className,
}: {
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  label?: string;
  tone?: "outline" | "soft";
  className?: string;
}) {
  const format = useFormat();
  const trigger = React.useRef<HTMLButtonElement>(null);
  const [open, setOpen] = React.useState(false);
  const close = React.useCallback((refocus?: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);
  return (
    <div className={cn("relative", className)}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${format.date(value, { style: "full", compact: true })}. Change date.`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-11 w-full items-center gap-2.5 rounded-pill border px-4 text-sm font-medium text-fg transition-[border-color,box-shadow,background-color] duration-fast ease-out",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15",
          tone === "soft" ? "border-transparent bg-surface-muted hover:bg-primary-soft" : "border-border bg-surface hover:bg-surface-muted",
          open && "border-primary ring-4 ring-primary/15",
        )}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
        <span className="flex-1 truncate text-left tabular">{format.date(value, { style: "weekdayDate", compact: true })}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-muted transition-transform duration-normal", open && "rotate-180")} aria-hidden />
      </button>
      <CalendarPopover anchor={trigger} open={open} onClose={close} value={value} min={min} max={max} label={`Choose ${label.toLowerCase()}`} onSelect={onChange} />
    </div>
  );
}
