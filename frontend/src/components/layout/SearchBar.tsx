import { useEffect, useRef, useState, type FormEvent } from "react";
import { Search } from "lucide-react";

import { cn } from "@/lib/utils";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * Pill search field with a keyboard-shortcut badge. Ctrl/⌘+K focuses it from
 * anywhere (browser find, Ctrl/⌘+F, is left alone).
 */
export function SearchBar({
  placeholder = "Search students, teachers…",
  onSearch,
  onOpen,
  className,
}: {
  placeholder?: string;
  onSearch: (query: string) => void;
  /** The field becomes a button that opens the search palette (which owns Ctrl/⌘+K). */
  onOpen?: () => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (onOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpen]);

  const shortcut = (
    <kbd
      aria-hidden
      className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-control bg-surface-muted px-2 py-1 font-sans text-xs text-fg-muted sm:flex"
    >
      {isMac ? "⌘" : "Ctrl"} K
    </kbd>
  );

  if (onOpen) {
    return (
      <div role="search" className={cn("relative", className)}>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fg" aria-hidden />
        <button
          type="button"
          onClick={onOpen}
          aria-label="Search"
          aria-haspopup="dialog"
          className="h-[var(--search-height)] w-full truncate rounded-pill border border-border/70 bg-surface pl-12 pr-4 text-left text-sm text-fg-muted shadow-card transition-[border-color,box-shadow] duration-fast ease-out hover:border-primary/40 focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10 sm:pr-16"
        >
          {/* Phones have room for the icon only. */}
          <span className="max-sm:sr-only">{placeholder}</span>
        </button>
        {shortcut}
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q) onSearch(q);
  };

  return (
    <form role="search" onSubmit={submit} className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fg" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label="Search"
        className={cn(
          "h-[var(--search-height)] w-full rounded-pill border border-border/70 bg-surface pl-12 pr-16 text-sm text-fg shadow-card",
          "placeholder:text-fg-muted transition-[border-color,box-shadow] duration-fast ease-out",
          "focus:border-primary/50 focus:outline-none focus:ring-4 focus:ring-primary/10",
          "[&::-webkit-search-cancel-button]:hidden",
        )}
      />
      {shortcut}
    </form>
  );
}
