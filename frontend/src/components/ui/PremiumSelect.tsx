import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

export interface PremiumSelectOption {
  value: string;
  label: string;
}

type MenuState = "closed" | "open" | "closing";

const GAP = 6;
/** max-h-64 */
const MENU_MAX = 256;

/** Where a menu drawn over the page sits: under the trigger, or above it when there's no room below. */
interface Placement {
  style: CSSProperties;
  up: boolean;
}

function place(trigger: HTMLElement, optionCount: number): Placement {
  const r = trigger.getBoundingClientRect();
  const needed = Math.min(MENU_MAX, optionCount * 40 + 14);
  const below = window.innerHeight - r.bottom - GAP;
  const up = below < needed && r.top - GAP > below;
  return {
    up,
    style: {
      position: "fixed",
      left: r.left,
      minWidth: r.width,
      ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
    },
  };
}

/**
 * Fully custom single-select dropdown — never a native <select>, so the open
 * menu never falls back to raw OS chrome. Solid surface in both themes,
 * keyboard accessible (arrow keys, Enter, Escape), closes on outside click.
 * On a page the open menu is drawn over everything (cards are layers of their
 * own and would cover it); inside a dialog or drawer it stays in place, where
 * the dialog already sits above the page and treats outside clicks as closing.
 */
export function PremiumSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  className,
  disabled = false,
  size = "default",
  tone = "outline",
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
  /** "pill" = compact rounded filter pill (FilterBar); "compact" = short inline control (editable rows). */
  size?: "default" | "pill" | "compact";
  /** "soft" = filled, no border (toolbar controls inside a card header). */
  tone?: "outline" | "soft";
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
  const menuRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (state !== "closing") return;
    const id = window.setTimeout(() => setState("closed"), 150);
    return () => window.clearTimeout(id);
  }, [state]);

  useEffect(() => {
    if (state === "closed") return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setState("closing");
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

  // Over the page: follow the trigger while the page scrolls or resizes.
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    if (state === "closed" || !trigger) return;
    if (trigger.closest("[role='dialog'], [aria-modal='true']")) {
      setPlacement(null);
      return;
    }
    const update = () => setPlacement(place(trigger, options.length));
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [state, options.length]);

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

  const menu = (
    <div
      ref={menuRef}
      role="listbox"
      data-origin={placement?.up ? "bottom-left" : "top-left"}
      style={placement?.style}
      className={cn(
        "t-dropdown t-menu-surface max-h-64 min-w-[11rem] overflow-y-auto rounded-xl p-1.5",
        placement ? "z-[90] max-w-[min(24rem,calc(100vw-2rem))]" : "absolute left-0 top-[calc(100%+6px)] z-50 w-full",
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
  );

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
          size === "pill" ? "h-10 rounded-pill px-4 text-body" : size === "compact" ? "h-9 rounded-control px-2.5 text-sm tabular" : "h-11 rounded-control px-3.5 text-body",
          "border text-fg transition-[border-color,box-shadow,background-color] duration-fast ease-out",
          tone === "soft" ? "border-transparent bg-surface-muted hover:bg-primary-soft" : "border-border bg-surface shadow-sm hover:bg-surface-muted",
          "focus:outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15",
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

      {state !== "closed" && (placement ? createPortal(menu, document.body) : menu)}
    </div>
  );
}
