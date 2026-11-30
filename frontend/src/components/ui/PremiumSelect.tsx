import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export interface PremiumSelectOption {
  value: string;
  label: string;
}

type MenuState = "closed" | "open" | "closing";

/**
 * Fully custom single-select dropdown — never a native <select>, so the open
 * menu never falls back to raw OS chrome. Solid surface in both themes,
 * keyboard accessible (arrow keys, Enter, Escape), closes on outside click.
 */
export function PremiumSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  className,
  disabled = false,
  size = "default",
  id,
  invalid,
  icon: Icon,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
}: {
  value: string;
  onChange: (value: string) => void;
  options: PremiumSelectOption[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** "pill" = compact rounded filter pill (FilterBar). */
  size?: "default" | "pill";
  id?: string;
  invalid?: boolean;
  /** Leading icon inside the trigger. */
  icon?: LucideIcon;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const isInvalid = invalid || ariaInvalid;
  const [state, setState] = useState<MenuState>("closed");
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (state !== "closing") return;
    const id = window.setTimeout(() => setState("closed"), 150);
    return () => window.clearTimeout(id);
  }, [state]);

  useEffect(() => {
    if (state === "closed") return;
    function onPointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setState("closing");
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setState("closing");
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlighted((h) => Math.min(h + 1, options.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlighted((h) => Math.max(h - 1, 0));
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const opt = options[highlighted];
        if (opt) {
          onChange(opt.value);
          setState("closing");
          triggerRef.current?.focus();
        }
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [state, highlighted, options, onChange]);

  function toggle() {
    if (disabled) return;
    if (state === "open") {
      setState("closing");
      return;
    }
    const idx = options.findIndex((o) => o.value === value);
    setHighlighted(idx >= 0 ? idx : 0);
    setState("open");
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={state === "open"}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={isInvalid || undefined}
        className={cn(
          "flex w-full items-center justify-between gap-2 font-medium",
          size === "pill" ? "h-10 rounded-pill px-4 text-body" : "h-11 rounded-control px-3.5 text-body",
          "border border-border bg-surface text-fg shadow-sm transition-[border-color,box-shadow,background-color] duration-fast ease-out",
          "hover:bg-surface-muted focus:outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15",
          isInvalid && "border-danger",
          state === "open" && "border-primary ring-4 ring-primary/15",
          disabled && "cursor-not-allowed opacity-40 hover:bg-surface",
        )}
      >
        {Icon && <Icon className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />}
        <span className={cn("flex-1 truncate text-left", !selected && "text-fg-muted")}>{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-fg-muted transition-transform duration-normal ease-out",
            state === "open" && "rotate-180",
          )}
        />
      </button>

      {state !== "closed" && (
        <div
          role="listbox"
          data-origin="top-left"
          className={cn(
            "t-dropdown t-menu-surface absolute left-0 top-[calc(100%+6px)] z-50 max-h-64 w-full min-w-[11rem] overflow-y-auto rounded-xl p-1.5",
            state === "open" && "is-open",
            state === "closing" && "is-closing",
          )}
        >
          {options.map((opt, i) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === value}
              onMouseEnter={() => setHighlighted(i)}
              onClick={() => {
                onChange(opt.value);
                setState("closing");
                triggerRef.current?.focus();
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2 text-left text-body transition-colors duration-fast",
                i === highlighted ? "bg-surface-muted text-fg" : "text-fg/85",
              )}
            >
              <span className="truncate">{opt.label}</span>
              {opt.value === value && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
