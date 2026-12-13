import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, X, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { fieldControlClass } from "@/components/ui/input";
import { popIn } from "@/lib/motion";
import { searchSettings, type SearchResult } from "@/lib/settings/search";
import { cn } from "@/lib/utils";

import { SECTION_ICON } from "./sectionIcons";
import { useVisibleSections } from "./useVisibleSections";

/** One search answer: where it is and the page to open. */
export interface SearchHit {
  id: string;
  label: string;
  where: string;
  to: string;
  icon: LucideIcon;
}

/**
 * Finds a setting by name, help text or keyword (a few Nepali words too) and
 * jumps to it. A combobox: arrows move, Enter opens, Esc clears.
 */
export function SettingsSearch({ placeholder = "Search settings…", className }: { placeholder?: string; className?: string }) {
  const { ids, personal } = useVisibleSections();
  const find = useMemo(
    () => (query: string) => searchSettings(query, { sections: ids, personal, limit: 8 }).map((r: SearchResult): SearchHit => ({ id: r.id, label: r.label, where: r.where, to: r.to, icon: SECTION_ICON[r.section] })),
    [ids, personal],
  );
  return <SettingsSearchBox find={find} placeholder={placeholder} className={className} />;
}

/** The search box itself, over any list of settings (the platform console has its own). */
export function SettingsSearchBox({ find, placeholder = "Search settings…", className, size = "md" }: { find: (query: string) => SearchHit[]; placeholder?: string; className?: string; size?: "md" | "lg" }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const listId = useId();
  const results = useMemo(() => find(query), [find, query]);
  const shown = open && query.trim().length > 0;

  const go = (result: SearchHit) => {
    setOpen(false);
    setQuery("");
    navigate(result.to);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setQuery("");
      setOpen(false);
    } else if (shown && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (results.length ? (i + step + results.length) % results.length : 0));
    } else if (shown && e.key === "Enter" && results[active]) {
      e.preventDefault();
      go(results[active]);
    }
  };

  return (
    <div className={cn("relative", className)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
      <input
        type="search"
        role="combobox"
        aria-label="Search settings"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && results[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={query}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={cn(fieldControlClass, "w-full pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden", size === "lg" ? "h-12 text-base" : "h-10")}
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setQuery("")}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-pill p-1 text-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          <X aria-hidden className="h-3.5 w-3.5" />
        </button>
      )}
      <AnimatePresence>
        {shown && (
          <motion.div
            variants={popIn}
            initial="hidden"
            animate="show"
            exit="exit"
            style={{ transformOrigin: "top" }}
            className="absolute left-0 right-0 top-full z-40 mt-2 min-w-[17rem] overflow-hidden rounded-tile border border-border bg-surface p-1.5 shadow-pop"
          >
            <ul id={listId} role="listbox" aria-label="Matching settings" className="max-h-80 overflow-y-auto">
              {results.map((r, i) => {
                const Icon = r.icon;
                return (
                  <li key={r.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(r)}
                      className={cn("flex w-full items-start gap-3 rounded-control px-3 py-2 text-left", i === active && "bg-primary-soft")}
                    >
                      <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-fg">{r.label}</span>
                        <span className="block truncate text-xs text-fg-muted">{r.where}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p role="status" className={cn("px-3 py-2 text-sm text-fg-muted", results.length && "sr-only")}>
              {results.length ? `${results.length} results` : `Nothing matches “${query.trim()}”.`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
