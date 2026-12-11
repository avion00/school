import { useId, useRef, type KeyboardEvent } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import type { LucideIcon } from "lucide-react";

import { SlidingHighlight } from "@/components/ui/SlidingHighlight";
import type { ChipTone } from "@/components/ui/StatusChip";
import { useInstantPick } from "@/hooks/useInstantPick";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  /** Shown after the label: "All (1,245)". */
  count?: number | null;
  /** Fill of this option when active (default brand). */
  tone?: ChipTone;
  /** Accessible name when the visible label is short ("P" → "Present"). */
  srLabel?: string;
  disabled?: boolean;
}

const SIZE = {
  xs: { track: "h-8 p-0.5", item: "h-7 px-3 text-xs gap-1", icon: "h-3.5 w-3.5", gap: "gap-1.5" },
  sm: { track: "h-9 p-1", item: "h-7 px-3.5 text-body gap-1.5", icon: "h-4 w-4", gap: "gap-2" },
  md: { track: "h-11 p-1", item: "h-9 px-3.5 text-sm sm:px-5 gap-1.5", icon: "h-4 w-4", gap: "gap-2" },
  lg: { track: "h-12 p-1", item: "h-11 px-5 text-sm gap-2.5", icon: "h-[1.125rem] w-[1.125rem]", gap: "gap-3" },
} as const;

const ACTIVE: Record<ChipTone, string> = {
  brand: "bg-primary text-primary-foreground border-primary",
  success: "bg-success text-primary-foreground border-success",
  warning: "bg-warning-soft text-warning border-warning/40",
  danger: "bg-danger-soft text-danger border-danger/40",
  info: "bg-info-soft text-info border-info/40",
  neutral: "bg-surface-muted text-fg border-border",
  violet: "bg-accent-violet-soft text-accent-violet border-accent-violet/40",
  orange: "bg-accent-orange-soft text-accent-orange border-accent-orange/40",
  ai: "bg-ai-light text-ai border-ai/40",
  present: "bg-attendance-present text-primary-foreground border-attendance-present",
  late: "bg-attendance-late-soft text-attendance-late border-attendance-late/40",
  absent: "bg-attendance-absent text-primary-foreground border-attendance-absent",
  excused: "bg-attendance-excused-soft text-attendance-excused border-attendance-excused/40",
  holiday: "bg-attendance-holiday-soft text-attendance-holiday border-border",
};

/** Text colour on top of the sliding indicator, per tone. */
const ACTIVE_TEXT: Record<ChipTone, string> = {
  brand: "text-primary-foreground",
  success: "text-primary-foreground",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  neutral: "text-fg",
  violet: "text-accent-violet",
  orange: "text-accent-orange",
  ai: "text-ai",
  present: "text-primary-foreground",
  late: "text-attendance-late",
  absent: "text-primary-foreground",
  excused: "text-attendance-excused",
  holiday: "text-attendance-holiday",
};

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  /** null = nothing chosen yet (radio only): no indicator, first option is the tab stop. */
  value: T | null;
  onChange: (value: T) => void;
  size?: keyof typeof SIZE;
  ariaLabel: string;
  /**
   * muted: grey track (default) · surface: white track on tinted backgrounds ·
   * pills: separate bordered pills (row actions, profile tabs).
   */
  variant?: "muted" | "surface" | "pills";
  /**
   * tabs: a tab list that switches views (Radix Tabs) ·
   * radio: a choice inside a form or table row (radiogroup).
   */
  semantics?: "tabs" | "radio";
  /** Icons only, labels become accessible names. */
  iconOnly?: boolean;
  /** Items share the full width equally. */
  stretch?: boolean;
  /** How counts show: "All (12)" (default) or a small round badge. */
  countStyle?: "text" | "badge";
  disabled?: boolean;
  className?: string;
}

/**
 * Pill segmented control: Week / Month / Year, status tabs with counts,
 * Male / Female / Other, Promote / Retain / Leave, grid / list toggles.
 * The active fill glides between items (SlidingHighlight); arrow keys move
 * between options in both semantics.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "sm",
  ariaLabel,
  variant = "muted",
  semantics = "tabs",
  iconOnly,
  stretch,
  countStyle = "text",
  disabled,
  className,
}: SegmentedControlProps<T>) {
  const group = useId();
  // Tabs: the fill leaves for the clicked option at once and the view follows.
  // A radio choice is a form value, so it changes straight away.
  const [shown, pick] = useInstantPick(value);
  const choose = (next: T) => (semantics === "radio" ? onChange(next) : pick(next, () => onChange(next)));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const s = SIZE[size];
  const pills = variant === "pills";

  const trackClass = cn(
    "items-center",
    stretch ? "flex w-full" : "inline-flex",
    "isolate",
    pills ? cn("flex-wrap", s.gap) : cn("rounded-pill", s.track, variant === "muted" ? "bg-surface-muted" : "bg-surface shadow-card"),
    disabled && "pointer-events-none opacity-60",
    className,
  );

  const itemClass = (opt: SegmentOption<T>, active: boolean) => {
    const tone = opt.tone ?? "brand";
    return cn(
      "relative flex items-center justify-center whitespace-nowrap rounded-pill font-medium",
      "transition-[color,background-color,border-color,transform] duration-slow ease-out active:scale-[0.97]",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
      "disabled:pointer-events-none disabled:opacity-50",
      s.item,
      stretch && "min-w-0 flex-1",
      iconOnly && "aspect-square px-0",
      pills && "border",
      active
        ? cn(ACTIVE_TEXT[tone], pills && "border-transparent")
        : pills
          ? "border-border bg-transparent text-fg hover:bg-surface-muted/70"
          : "text-fg hover:text-primary",
    );
  };

  const content = (opt: SegmentOption<T>, active: boolean) => {
    const Icon = opt.icon;
    const tone = opt.tone ?? "brand";
    return (
      <>
        {active && (
          <SlidingHighlight group={group} className={cn("-z-10 rounded-pill shadow-sm", pills ? cn("-inset-px border", ACTIVE[tone]) : ACTIVE[tone].split(" ")[0])} />
        )}
        {Icon && <Icon className={cn("relative", s.icon, !iconOnly && "hidden sm:block")} aria-hidden />}
        <span className={cn("relative", iconOnly && "sr-only")}>
          {opt.label}
          {opt.count !== undefined && opt.count !== null && countStyle === "text" && <span className="tabular"> ({formatCount(opt.count)})</span>}
        </span>
        {opt.count !== undefined && opt.count !== null && countStyle === "badge" && (
          <span
            className={cn(
              "relative inline-grid h-5 min-w-5 place-items-center rounded-pill px-1.5 text-2xs font-semibold tabular",
              active ? "bg-primary-foreground/20 text-current" : "bg-surface-muted text-fg-muted",
            )}
          >
            {formatCount(opt.count)}
          </span>
        )}
      </>
    );
  };

  if (semantics === "radio") {
    const enabled = options.filter((o) => !o.disabled);
    const onKeyDown = (e: KeyboardEvent, index: number) => {
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const current = enabled.findIndex((o) => o.value === options[index].value);
      const next = enabled[(current + step + enabled.length) % enabled.length];
      choose(next.value);
      refs.current[options.indexOf(next)]?.focus();
    };
    return (
      <div role="radiogroup" aria-label={ariaLabel} className={trackClass}>
        {options.map((opt, i) => {
          const active = opt.value === shown;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={opt.srLabel ?? (iconOnly ? opt.label : undefined)}
              tabIndex={active || (shown === null && i === options.indexOf(enabled[0])) ? 0 : -1}
              disabled={opt.disabled || disabled}
              onClick={() => choose(opt.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={itemClass(opt, active)}
            >
              {content(opt, active)}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <TabsPrimitive.Root value={shown ?? ""} onValueChange={(v) => choose(v as T)} activationMode="automatic">
      <TabsPrimitive.List aria-label={ariaLabel} className={trackClass}>
        {options.map((opt) => {
          const active = opt.value === shown;
          return (
            <TabsPrimitive.Trigger
              key={opt.value}
              value={opt.value}
              disabled={opt.disabled || disabled}
              aria-label={opt.srLabel ?? (iconOnly ? opt.label : undefined)}
              // The switched view is rendered by the caller, so there is no panel id to point at.
              aria-controls={undefined}
              className={itemClass(opt, active)}
            >
              {content(opt, active)}
            </TabsPrimitive.Trigger>
          );
        })}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  );
}
