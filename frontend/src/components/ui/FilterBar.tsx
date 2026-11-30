import { useEffect, useRef, useState } from "react";
import { ChevronDown, Filter, LayoutGrid, List, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/Dropdown";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { cn } from "@/lib/utils";

const ALL = "__all__";

export interface FilterDef {
  key: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** The "show everything" item, where "All {label}s" would read badly. */
  allLabel?: string;
}

export type ViewMode = "list" | "grid";

/**
 * Search box that reports changes after typing pauses (default 300 ms).
 * Keeps its own text so typing stays instant; syncs when `value` changes
 * from outside (e.g. "clear all").
 */
export function SearchField({
  value,
  onChange,
  placeholder = "Search…",
  label = "Search",
  delay = 300,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  delay?: number;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const debounced = useDebouncedValue(text, delay);
  const last = useRef(value);

  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (debounced !== last.current) {
      last.current = debounced;
      onChange(debounced);
    }
  }, [debounced, onChange]);

  return (
    <div className={cn("relative", className)} role="search">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-fg-muted" aria-hidden />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={cn(
          "h-11 w-full rounded-pill border border-border bg-surface pl-11 pr-10 text-sm text-fg shadow-sm placeholder:text-fg-muted/80",
          "transition-[border-color,box-shadow] duration-fast ease-out focus:border-primary/50 focus:outline-none focus:ring-4 focus:ring-primary/10",
          "[&::-webkit-search-cancel-button]:hidden",
        )}
      />
      {text && (
        <button
          type="button"
          onClick={() => setText("")}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-pill text-fg-muted hover:bg-surface-muted hover:text-fg"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * Filter pills (Class ⌄, Section ⌄, Gender ⌄, Status ⌄), a "Filter" button
 * showing how many are active (click to clear them), and an optional
 * grid/list toggle. State lives with the caller (usually URL params).
 */
export function FilterBar({
  filters,
  onClearAll,
  view,
  onViewChange,
  className,
}: {
  filters: FilterDef[];
  onClearAll: () => void;
  view?: ViewMode;
  onViewChange?: (view: ViewMode) => void;
  className?: string;
}) {
  const active = filters.filter((f) => f.value).length;
  return (
    <div className={cn("flex flex-wrap items-center gap-2 sm:gap-3", className)}>
      {filters.map((f) => {
        const selected = f.options.find((o) => o.value === f.value);
        return (
          <Dropdown
            key={f.key}
            label={f.label}
            value={f.value || ALL}
            onSelect={(v) => f.onChange(v === ALL ? "" : v)}
            items={[{ value: ALL, label: f.allLabel ?? `All ${f.label.toLowerCase()}s` }, ...f.options]}
            align="start"
            trigger={
              <Button variant={f.value ? "soft" : "outline"} shape="pill" size="md" aria-label={`${f.label}: ${selected?.label ?? "All"}`}>
                <span className="max-w-[8rem] truncate">{selected?.label ?? f.label}</span>
                <ChevronDown aria-hidden />
              </Button>
            }
          />
        );
      })}
      <Button
        variant="outline"
        shape="pill"
        size="md"
        onClick={onClearAll}
        disabled={active === 0}
        aria-label={active ? `Clear ${active} filters` : "No filters applied"}
        className="disabled:opacity-100"
      >
        {active ? <X aria-hidden /> : <Filter aria-hidden />}
        {active ? `Clear (${active})` : "Filter"}
      </Button>
      {view && onViewChange && (
        <SegmentedControl<ViewMode>
          options={[
            { value: "grid", label: "Grid view", icon: LayoutGrid },
            { value: "list", label: "List view", icon: List },
          ]}
          value={view}
          onChange={onViewChange}
          semantics="radio"
          iconOnly
          size="md"
          variant="surface"
          ariaLabel="View"
          className="ml-auto"
        />
      )}
    </div>
  );
}
