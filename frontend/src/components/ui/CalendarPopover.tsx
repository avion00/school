import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { useFormat } from "@/hooks/useFormat";
import { adMonthName, toNepaliDigits, weekdayNames } from "@/lib/format";
import { cn } from "@/lib/utils";

const GAP = 8;
/** w-[18.5rem] and the panel's usual height, for placement. */
const PANEL_W = 296;
const PANEL_H = 360;

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (iso: string, n: number) => {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
};
const addMonths = (iso: string, n: number) => {
  const d = fromIso(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return toIso(d);
};
const isIso = (v?: string): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
/** Years shown per page in the year picker. */
const YEAR_PAGE = 12;
/** The same day in another month / year, clamped to the month's length. */
const withYearMonth = (iso: string, y: number, m: number) => {
  const day = Math.min(Number(iso.slice(8)), new Date(y, m + 1, 0).getDate());
  return `${y}-${pad(m + 1)}-${pad(day)}`;
};

function place(anchor: HTMLElement): { style: CSSProperties; up: boolean; right: boolean } {
  const r = anchor.getBoundingClientRect();
  const up = window.innerHeight - r.bottom - GAP < PANEL_H && r.top - GAP > window.innerHeight - r.bottom;
  // Line up with the anchor's right edge when there's no room to the right.
  const right = r.left + PANEL_W > window.innerWidth - 8;
  return {
    up,
    right,
    style: {
      position: "fixed",
      ...(right ? { right: Math.max(8, window.innerWidth - r.right) } : { left: r.left }),
      ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
    },
  };
}

/**
 * Month calendar in a popover under `anchor`. Arrow keys move a day or a week,
 * Page Up / Down a month, Home / End to the week's ends; Enter picks, Esc
 * closes. Days outside `min`/`max` can't be picked. Over the page it is drawn
 * above everything; inside a dialog it stays in the dialog's layer.
 */
export function CalendarPopover({
  anchor,
  open,
  onClose,
  value,
  onSelect,
  min,
  max,
  label = "Choose a date",
  openTo,
}: {
  anchor: RefObject<HTMLElement>;
  open: boolean;
  onClose: (refocus?: boolean) => void;
  value?: string;
  onSelect: (iso: string) => void;
  min?: string;
  max?: string;
  label?: string;
  /** Month to show when nothing is chosen yet (e.g. ~10 years back for a date of birth). */
  openTo?: string;
}) {
  const format = useFormat();
  const num = (n: number) => (format.config.digits === "ne" ? toNepaliDigits(String(n)) : String(n));
  const today = toIso(new Date());
  const allowed = (iso: string) => (!isIso(min) || iso >= min) && (!isIso(max) || iso <= max);
  const start = isIso(value) ? value : isIso(openTo) ? openTo : allowed(today) ? today : isIso(max) ? max : today;

  const [focused, setFocused] = useState(start);
  /** days → pick a day · months / years → jump without clicking month by month. */
  const [mode, setMode] = useState<"days" | "months" | "years">("days");
  const [shown, setShown] = useState(false);
  const [placement, setPlacement] = useState<ReturnType<typeof place> | null>(null);
  // Decided before the first paint, so the panel mounts once, in its final layer (focus stays in it).
  const [layer, setLayer] = useState<"page" | "dialog" | null>(null);
  // Inside a dialog: open upwards when there's no room below (e.g. a composer at the bottom).
  const [dialogUp, setDialogUp] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Each opening starts on the chosen day.
  useEffect(() => {
    if (open) {
      setFocused(start);
      setMode("days");
    }
    moved.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      setShown(false);
      return;
    }
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, [open]);

  useLayoutEffect(() => {
    const el = anchor.current;
    if (!open || !el) {
      setLayer(null);
      return;
    }
    const host = el.closest("[role='dialog'], [aria-modal='true']");
    if (host) {
      const r = el.getBoundingClientRect();
      const bottom = Math.min(window.innerHeight, host.getBoundingClientRect().bottom);
      const top = Math.max(0, host.getBoundingClientRect().top);
      setDialogUp(bottom - r.bottom - GAP < PANEL_H && r.top - top > bottom - r.bottom);
      setPlacement(null);
      setLayer("dialog");
      return;
    }
    setLayer("page");
    const update = () => setPlacement(place(el));
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, anchor]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, onClose, anchor]);

  // Keyboard focus follows the focused day once the user starts moving.
  useEffect(() => {
    if (!open) return;
    const btn = grid.current?.querySelector<HTMLButtonElement>(`[data-iso="${focused}"]`);
    if (btn && (moved.current || !panel.current?.contains(document.activeElement))) btn.focus({ preventScroll: true });
  }, [focused, open, layer]);

  const startDay = format.config.weekStartsOn;
  const weekdays = useMemo(() => {
    const names = weekdayNames(format.config.language, true);
    // English: two letters ("Mo"); Nepali names are already short.
    return [...names.slice(startDay), ...names.slice(0, startDay)].map((d) => (format.config.language === "ne" ? d : d.slice(0, 2)));
  }, [format.config.language, startDay]);

  const first = fromIso(`${focused.slice(0, 7)}-01`);
  const lead = (first.getDay() - startDay + 7) % 7;
  const gridStart = toIso(new Date(first.getFullYear(), first.getMonth(), 1 - lead));
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const month = focused.slice(0, 7);
  const prevMonthEnd = addDays(`${month}-01`, -1);
  const nextMonthStart = addMonths(`${month}-01`, 1);
  const canPrev = !isIso(min) || prevMonthEnd >= min;
  const canNext = !isIso(max) || nextMonthStart <= max;
  const bsSpan = format.config.calendar === "ad" ? null : format.date(`${month}-15`, { style: "monthYearLong", calendar: "bs" });

  const year = Number(month.slice(0, 4));
  const monthIdx = Number(month.slice(5)) - 1;
  const pageStart = year - ((((year - 1) % YEAR_PAGE) + YEAR_PAGE) % YEAR_PAGE);
  const yearOk = (y: number) => (!isIso(min) || y >= Number(min.slice(0, 4))) && (!isIso(max) || y <= Number(max.slice(0, 4)));
  const monthOk = (y: number, m: number) => {
    const key = `${y}-${pad(m + 1)}`;
    return (!isIso(min) || key >= min.slice(0, 7)) && (!isIso(max) || key <= max.slice(0, 7));
  };
  const step = mode === "years" ? YEAR_PAGE * 12 : mode === "months" ? 12 : 1;
  const headPrev = mode === "years" ? yearOk(pageStart - 1) : mode === "months" ? yearOk(year - 1) : canPrev;
  const headNext = mode === "years" ? yearOk(pageStart + YEAR_PAGE) : mode === "months" ? yearOk(year + 1) : canNext;
  const titleText =
    mode === "years"
      ? `${num(pageStart)} – ${num(pageStart + YEAR_PAGE - 1)}`
      : mode === "months"
        ? num(year)
        : `${adMonthName(monthIdx, format.config.language)} ${num(year)}`;

  const go = (iso: string) => {
    moved.current = true;
    setFocused(iso);
  };
  const pick = (iso: string) => {
    if (!allowed(iso)) return;
    onSelect(iso);
    onClose(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, () => string> = {
      ArrowLeft: () => addDays(focused, -1),
      ArrowRight: () => addDays(focused, 1),
      ArrowUp: () => addDays(focused, -7),
      ArrowDown: () => addDays(focused, 7),
      PageUp: () => addMonths(focused, -1),
      PageDown: () => addMonths(focused, 1),
      Home: () => addDays(focused, -((fromIso(focused).getDay() - startDay + 7) % 7)),
      End: () => addDays(focused, 6 - ((fromIso(focused).getDay() - startDay + 7) % 7)),
    };
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    } else if (steps[e.key] && (e.target as HTMLElement).dataset.iso) {
      e.preventDefault();
      go(steps[e.key]());
    }
  };

  if (!open || !layer) return null;

  const node = (
    <div
      ref={panel}
      role="dialog"
      aria-label={label}
      data-origin={placement ? `${placement.up ? "bottom" : "top"}-${placement.right ? "right" : "left"}` : dialogUp ? "bottom-right" : "top-right"}
      style={placement?.style}
      onKeyDown={onKeyDown}
      className={cn(
        "t-dropdown t-menu-surface w-[18.5rem] rounded-xl p-3",
        layer === "page" ? "z-[90]" : cn("absolute right-0 z-50", dialogUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"),
        shown && "is-open",
      )}
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <button
          type="button"
          onClick={() => setMode((m) => (m === "days" ? "years" : m === "months" ? "years" : "days"))}
          aria-label={mode === "days" ? "Choose month and year" : mode === "years" ? "Back to days" : "Choose year"}
          className="group min-w-0 rounded-tile px-1.5 py-1 text-left transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          aria-live="polite"
        >
          <span className="flex items-center gap-1 truncate text-sm font-semibold text-fg">
            {titleText}
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-muted transition-transform duration-fast group-hover:text-fg", mode !== "days" && "rotate-180")} aria-hidden />
          </span>
          {bsSpan && mode === "days" && <span className="block truncate text-xs text-fg-muted">{bsSpan}</span>}
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          {[
            { label: mode === "years" ? "Earlier years" : mode === "months" ? "Previous year" : "Previous month", icon: ChevronLeft, can: headPrev, to: -step },
            { label: mode === "years" ? "Later years" : mode === "months" ? "Next year" : "Next month", icon: ChevronRight, can: headNext, to: step },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              aria-label={b.label}
              disabled={!b.can}
              onClick={() => setFocused((f) => addMonths(f, b.to))}
              className="flex h-8 w-8 items-center justify-center rounded-pill text-fg-muted transition-colors duration-fast hover:bg-surface-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-30"
            >
              <b.icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {mode !== "days" && (
        <div className="grid h-[16.5rem] grid-cols-3 content-start gap-1.5 pt-1" role="listbox" aria-label={mode === "years" ? "Years" : "Months"}>
          {mode === "years"
            ? Array.from({ length: YEAR_PAGE }, (_, i) => pageStart + i).map((y) => (
                <button
                  key={y}
                  type="button"
                  role="option"
                  aria-selected={y === year}
                  disabled={!yearOk(y)}
                  onClick={() => {
                    setFocused((f) => withYearMonth(f, y, Number(f.slice(5, 7)) - 1));
                    setMode("months");
                  }}
                  className={cn(
                    "h-12 rounded-tile text-sm tabular transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-30",
                    y === year ? "bg-primary font-semibold text-primary-foreground" : "text-fg hover:bg-surface-muted",
                    y === Number(today.slice(0, 4)) && y !== year && "font-semibold text-primary",
                  )}
                >
                  {num(y)}
                </button>
              ))
            : Array.from({ length: 12 }, (_, m) => (
                <button
                  key={m}
                  type="button"
                  role="option"
                  aria-selected={m === monthIdx}
                  disabled={!monthOk(year, m)}
                  onClick={() => {
                    setFocused((f) => withYearMonth(f, year, m));
                    setMode("days");
                  }}
                  className={cn(
                    "h-12 rounded-tile text-sm transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-30",
                    m === monthIdx ? "bg-primary font-semibold text-primary-foreground" : "text-fg hover:bg-surface-muted",
                  )}
                >
                  {adMonthName(m, format.config.language).slice(0, format.config.language === "ne" ? undefined : 3)}
                </button>
              ))}
        </div>
      )}

      <div role="grid" ref={grid} className={cn("grid grid-cols-7 gap-y-0.5", mode !== "days" && "hidden")}>
        <div role="row" className="contents">
          {weekdays.map((d) => (
            <span key={d} role="columnheader" className="flex h-8 items-center justify-center text-[0.6875rem] font-medium uppercase tracking-wide text-fg-muted">
              {d}
            </span>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, w) => (
          <div key={w} role="row" className="contents">
            {days.slice(w * 7, w * 7 + 7).map((iso) => {
              const inMonth = iso.startsWith(month);
              const selected = iso === value;
              const isToday = iso === today;
              const ok = allowed(iso);
              return (
                <button
                  key={iso}
                  type="button"
                  role="gridcell"
                  data-iso={iso}
                  tabIndex={iso === focused ? 0 : -1}
                  aria-selected={selected}
                  aria-disabled={!ok || undefined}
                  aria-label={format.date(iso, { style: "full", compact: true })}
                  onClick={() => pick(iso)}
                  onFocus={() => iso !== focused && setFocused(iso)}
                  className={cn(
                    "relative mx-auto flex h-9 w-9 items-center justify-center rounded-pill text-sm tabular transition-colors duration-fast",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                    selected
                      ? "bg-primary font-semibold text-primary-foreground"
                      : ok
                        ? cn("hover:bg-surface-muted", inMonth ? "text-fg" : "text-fg-muted/60", isToday && "font-semibold text-primary")
                        : "cursor-not-allowed text-fg-muted/35",
                  )}
                >
                  {num(Number(iso.slice(8)))}
                  {isToday && !selected && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-pill bg-primary" />}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-border/70 pt-2">
        <span className="pl-1.5 text-xs text-fg-muted">{isIso(value) ? format.date(value, { style: "weekdayDate", compact: true }) : "No date chosen"}</span>
        <button
          type="button"
          disabled={!allowed(today)}
          onClick={() => pick(today)}
          className="rounded-pill px-3 py-1.5 text-xs font-semibold text-primary transition-colors duration-fast hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-40"
        >
          Today
        </button>
      </div>
    </div>
  );
  return layer === "page" ? createPortal(node, document.body) : node;
}
