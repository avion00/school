import { ChevronLeft, ChevronRight } from "lucide-react";

import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Page numbers to show around the current one, with gaps ("…") collapsed. */
export function pageWindow(page: number, pageCount: number, span = 1): (number | "gap")[] {
  const pages = new Set([1, pageCount, ...Array.from({ length: span * 2 + 1 }, (_, i) => page - span + i)]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

/**
 * "Showing 1–8 of 1,245 · 10 / page · ‹ 1 2 3 4 5 ›". Pages are 1-based.
 * Omit `onPageSizeChange` to hide the rows-per-page select.
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizes = [10, 20, 50],
  itemLabel,
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizes?: number[];
  /** "students" → "Showing 1–10 of 60 students". */
  itemLabel?: string;
  className?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn =
    "flex h-9 min-w-9 items-center justify-center rounded-pill px-2 text-body font-medium tabular transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:pointer-events-none disabled:opacity-40";

  return (
    <nav aria-label="Pagination" className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <p className="text-body text-fg-muted" aria-live="polite">
        Showing {formatCount(from)}–{formatCount(to)} of {formatCount(total)}
        {itemLabel ? ` ${itemLabel}` : ""}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange && (
          <PremiumSelect
            value={String(pageSize)}
            onChange={(v) => onPageSizeChange(Number(v))}
            options={pageSizes.map((n) => ({ value: String(n), label: `${n} / page` }))}
            size="pill"
            aria-label="Rows per page"
            className="w-32"
          />
        )}
        <div className="flex items-center gap-1">
          <button type="button" className={cn(btn, "border border-border bg-surface hover:bg-surface-muted")} disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          {pageWindow(page, pageCount).map((p, i) =>
            p === "gap" ? (
              <span key={`gap-${i}`} aria-hidden className="px-1 text-fg-muted">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? "page" : undefined}
                aria-label={`Page ${p}`}
                className={cn(btn, p === page ? "bg-primary text-primary-foreground" : "text-fg hover:bg-surface-muted")}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" className={cn(btn, "border border-border bg-surface hover:bg-surface-muted")} disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} aria-label="Next page">
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </nav>
  );
}
