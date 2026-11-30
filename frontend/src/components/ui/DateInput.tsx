import * as React from "react";
import { CalendarDays } from "lucide-react";

import { fieldControlClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Date field: a styled native date input (keyboard + mobile pickers for free)
 * with a calendar button that opens the browser's picker. Value is ISO
 * (YYYY-MM-DD).
 */
export const DateInput = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">>(
  ({ className, ...props }, forwardedRef) => {
    const innerRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement);
    return (
      <div className={cn("relative", className)}>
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
          type="button"
          tabIndex={-1}
          aria-hidden
          disabled={props.disabled || props.readOnly}
          onClick={() => innerRef.current?.showPicker?.()}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-control text-fg-muted hover:bg-surface-muted hover:text-fg"
        >
          <CalendarDays className="h-[1.125rem] w-[1.125rem]" />
        </button>
      </div>
    );
  },
);
DateInput.displayName = "DateInput";
