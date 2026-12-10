import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ChevronDown, ChevronUp, ChevronsUpDown, type LucideIcon } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useWindowedRows } from "@/hooks/useWindowedRows";
import { DURATION, EASE_OUT, STAGGER } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Return a comparable value to make the column sortable (client-side). */
  sortValue?: (row: T) => string | number;
  /** Sortable by the server (used with the controlled `sort` prop). */
  sortable?: boolean;
  align?: "left" | "right" | "center";
  /** Tailwind width class, e.g. "w-32". */
  width?: string;
  /** Hide below the `md` breakpoint. */
  hideOnMobile?: boolean;
  /**
   * Show only when the table itself is at least this many px wide. Less
   * important columns get higher values: they drop out first when space is
   * short (sidebar open, narrow window) and come back when there is room.
   */
  showFrom?: number;
  /** With `cardsOnPhone`: part of the card's first line, a full-width row, or left out. */
  card?: "title" | "full" | "hidden";
  /** Error message for this cell (outlined in red, message in a tooltip). */
  cellError?: (row: T) => string | undefined;
  /** Inline editing while `editingRow(row)` is true: the cell becomes an input. */
  edit?: { value: (row: T) => string; onCommit: (row: T, value: string) => void; label: string };
}

export type TableSort = { key: string; dir: "asc" | "desc" } | null;

export interface DataTablePagination {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  itemLabel?: string;
}

const ALIGN = { left: "text-left", right: "text-right", center: "text-center" } as const;
const ROW_TONE = { danger: "bg-danger-soft/70 hover:bg-danger-soft", warning: "bg-warning-soft/70 hover:bg-warning-soft" } as const;

function EditCell({ initial, onCommit, label, invalid, ghost, align, fill }: { initial: string; onCommit: (v: string) => void; label: string; invalid: boolean; ghost: boolean; align: keyof typeof ALIGN; fill?: boolean }) {
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  return (
    <input
      value={v}
      aria-label={label}
      aria-invalid={invalid || undefined}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== initial && onCommit(v)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setV(initial);
      }}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "w-full rounded-control border text-body text-fg focus:outline-none focus:ring-2 focus:ring-primary/30",
        ghost ? cn("h-6 min-w-[3rem] bg-transparent px-1 tabular hover:border-border focus:bg-surface", ALIGN[align], invalid ? "border-danger" : "border-transparent") : cn("h-9 bg-surface px-2.5", fill ? "min-w-0" : "min-w-[7rem]", invalid ? "border-danger" : "border-border"),
      )}
    />
  );
}

/**
 * Table in the dashboard style: muted header row, row hover, sortable headers,
 * optional selection, row actions, error rows / cells, inline editing and
 * pagination (client- or server-side). Scrolls horizontally on narrow screens.
 * No card chrome of its own; put it inside a <Card>.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  skeletonRows = 4,
  rowActions,
  onRowClick,
  rowLabel,
  pageSize,
  pagination,
  sort: controlledSort,
  onSortChange,
  selection,
  hiddenColumns = [],
  rowTone,
  editingRow,
  expandedRow,
  dimmed,
  error,
  stickyHeader,
  maxHeight = "max-h-[32rem]",
  density = "default",
  ruled,
  editAppearance = "box",
  minWidth = "min-w-[26rem]",
  cardsOnPhone,
  empty = { title: "No records yet" },
  caption,
  className,
  windowed,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  skeletonRows?: number;
  rowActions?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  /** Accessible name for a clickable row, e.g. "Open Aarav Thapa". */
  rowLabel?: (row: T) => string;
  /** Client-side pagination with this many rows per page. */
  pageSize?: number;
  /** Server-side (controlled) pagination. */
  pagination?: DataTablePagination;
  /** Controlled sort (server-side). Without it, columns with `sortValue` sort on the client. */
  sort?: TableSort;
  onSortChange?: (sort: TableSort) => void;
  /** Row selection: checkbox column + select-all for the visible rows. */
  selection?: { selected: string[]; onChange: (keys: string[]) => void };
  hiddenColumns?: string[];
  /** Tints a whole row (e.g. rows with errors). */
  rowTone?: (row: T) => keyof typeof ROW_TONE | undefined;
  /** Rows in inline-edit mode (columns with `edit` render inputs). */
  editingRow?: (row: T) => boolean;
  /** Content shown in a full-width row under this row (expandable rows); return null when collapsed. */
  expandedRow?: (row: T) => ReactNode;
  /** Fades the rows while new data loads (keeps the old rows visible). */
  dimmed?: boolean;
  error?: { message?: string; onRetry: () => void };
  /** Header stays visible while the table body scrolls (sets a max height). */
  stickyHeader?: boolean;
  /** With `stickyHeader`: the max height class (default `max-h-[32rem]`). */
  maxHeight?: string;
  /** compact: shorter rows · tight: one-line dashboard rows. */
  density?: "default" | "compact" | "tight";
  /** Ruled columns inside a rounded frame. */
  ruled?: boolean;
  /** Edit cells as boxed inputs (default) or plain values that become inputs on hover / focus. */
  editAppearance?: "box" | "ghost";
  /** Minimum table width before it scrolls sideways. */
  minWidth?: string;
  /** Below 640px, show each row as a card (column headers become field labels) instead of a wide table. */
  cardsOnPhone?: boolean;
  /** What to show when there are no rows; give it a next step (`action`) where there is one. */
  empty?: { title: string; description?: ReactNode; icon?: LucideIcon; action?: ReactNode };
  /** Accessible table caption (visually hidden). */
  caption: string;
  className?: string;
  /**
   * Thousands of rows: only those in view are rendered, inside a scrolling
   * body with a sticky header. Every row must be `rowHeight` px tall; give the
   * columns widths so they don't shift while scrolling. A new `resetKey`
   * scrolls back to the top.
   */
  windowed?: { rowHeight: number; resetKey?: string };
}) {
  const reduce = useReducedMotion();
  const phone = useMediaQuery("(max-width: 639px)");
  const asCards = Boolean(cardsOnPhone) && phone;
  const [clientSort, setClientSort] = useState<TableSort>(null);
  const [clientPage, setClientPage] = useState(1);
  const sort = onSortChange ? controlledSort ?? null : clientSort;
  // The table's own width decides which optional columns fit (the window's width doesn't know about the sidebar).
  const frame = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState<number | null>(null);
  const fitsColumns = columns.some((c) => c.showFrom);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!fitsColumns || !el) return;
    setFrameWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setFrameWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitsColumns]);
  const visibleColumns = columns.filter((c) => !hiddenColumns.includes(c.key) && (!c.showFrom || frameWidth === null || frameWidth >= c.showFrom));

  const sorted = useMemo(() => {
    if (onSortChange) return rows;
    const col = clientSort && columns.find((c) => c.key === clientSort.key);
    if (!col?.sortValue || !clientSort) return rows;
    const get = col.sortValue;
    const factor = clientSort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = get(a);
      const vb = get(b);
      return (typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb))) * factor;
    });
  }, [rows, columns, clientSort, onSortChange]);

  const clientPageCount = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const currentClientPage = Math.min(clientPage, clientPageCount);
  const visible = pageSize && !pagination ? sorted.slice((currentClientPage - 1) * pageSize, currentClientPage * pageSize) : sorted;

  const toggleSort = (key: string) => {
    const next: TableSort = sort?.key !== key ? { key, dir: "asc" } : sort.dir === "asc" ? { key, dir: "desc" } : null;
    if (onSortChange) onSortChange(next);
    else setClientSort(next);
  };

  // Long lists render only the rows in view (the table layout; phone cards page instead).
  const scroller = useRef<HTMLDivElement>(null);
  const windowing = Boolean(windowed) && !asCards;
  const range = useWindowedRows(scroller, { count: visible.length, rowHeight: windowed?.rowHeight ?? 0, overscan: 8, enabled: windowing });
  const inView = windowing ? visible.slice(range.start, range.end) : visible;
  const resetKey = windowed?.resetKey;
  useEffect(() => {
    if (scroller.current && resetKey !== undefined) scroller.current.scrollTop = 0;
  }, [resetKey]);
  const spacer = (height: number) =>
    height > 0 ? (
      <tr aria-hidden style={{ height }}>
        <td colSpan={visibleColumns.length + extraColumns} />
      </tr>
    ) : null;
  const extraColumns = (selection ? 1 : 0) + (rowActions ? 1 : 0);

  const selected = new Set(selection?.selected ?? []);
  const pageKeys = visible.map((r) => String(rowKey(r)));
  const allOnPage = pageKeys.length > 0 && pageKeys.every((k) => selected.has(k));
  const someOnPage = pageKeys.some((k) => selected.has(k));
  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selected);
    pageKeys.forEach((k) => (allOnPage ? next.delete(k) : next.add(k)));
    selection.onChange([...next]);
  };
  const toggleRow = (key: string) => {
    if (!selection) return;
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selection.onChange([...next]);
  };

  const cellPad = cn(density === "tight" ? "py-1" : density === "compact" ? "py-2.5" : "py-3.5", "px-3 first:pl-3 last:pr-3", density === "tight" && "px-1.5 first:pl-2 last:pr-2");
  const mobile = (c: DataTableColumn<T>) => c.hideOnMobile && "hidden md:table-cell";
  const headCell = cn("border-b border-border bg-surface-muted/70 text-xs font-medium text-fg-muted first:rounded-l-control last:rounded-r-control", density === "tight" ? "py-1.5 [&]:px-1.5" : "py-2.5");
  const extraCols = (selection ? 1 : 0) + (rowActions ? 1 : 0);

  const onRowKey = (e: KeyboardEvent, row: T) => {
    if (onRowClick && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
      e.preventDefault();
      onRowClick(row);
    }
  };

  /** A cell's content: the value, its inline editor, or the value flagged with its error. */
  const cellContent = (c: DataTableColumn<T>, row: T, key: string, editing: boolean, inCard?: boolean) => {
    const err = c.cellError?.(row);
    if (editing && c.edit) {
      return <EditCell initial={c.edit.value(row)} onCommit={(v) => c.edit!.onCommit(row, v)} label={`${c.edit.label}, row ${rowLabel?.(row) ?? key}`} invalid={!!err} ghost={!inCard && editAppearance === "ghost"} fill={inCard} align={c.align ?? "left"} />;
    }
    const content = c.render(row);
    if (!err) return content;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="-mx-2 -my-1 inline-flex items-center gap-1.5 rounded-control border border-danger bg-surface px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40">
            {content || <span className="text-danger">—</span>}
            <span className="sr-only">Error: {err}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="flex items-center gap-1.5 bg-surface text-fg shadow-pop">
          <AlertCircle className="h-3.5 w-3.5 text-danger" aria-hidden />
          {err}
        </TooltipContent>
      </Tooltip>
    );
  };

  const cardColumns = columns.filter((c) => !hiddenColumns.includes(c.key) && c.card !== "hidden");
  const cards = (
    <ul aria-label={caption} aria-busy={dimmed || loading || undefined} className={cn("relative space-y-2", stickyHeader && cn(maxHeight, "overflow-y-auto"), dimmed && "opacity-60")}>
      {loading
        ? Array.from({ length: skeletonRows }, (_, i) => (
            <li key={`s-${i}`}>
              <Skeleton className="h-20 rounded-tile" />
            </li>
          ))
        : visible.map((row) => {
            const key = String(rowKey(row));
            const tone = rowTone?.(row);
            const editing = editingRow?.(row) ?? false;
            const titles = cardColumns.filter((c) => c.card === "title");
            const fields = cardColumns.filter((c) => c.card !== "title");
            const extra = expandedRow?.(row);
            return (
              <li
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={(e) => onRowKey(e, row)}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick && rowLabel ? rowLabel(row) : undefined}
                className={cn("rounded-tile border border-border/60 p-3 text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50", tone && ROW_TONE[tone], onRowClick && "cursor-pointer")}
              >
                {(titles.length > 0 || selection) && (
                  <div className="flex items-center gap-2">
                    {selection && (
                      <span onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selected.has(key)} onCheckedChange={() => toggleRow(key)} aria-label={`Select row ${rowLabel?.(row) ?? key}`} />
                      </span>
                    )}
                    {titles.map((c, i) => (
                      <div key={c.key} className={cn("min-w-0 text-fg", i > 0 && i === titles.length - 1 && "ml-auto")}>
                        {cellContent(c, row, key, editing, true)}
                      </div>
                    ))}
                  </div>
                )}
                <dl className="mt-2 grid grid-cols-3 gap-x-3 gap-y-2">
                  {fields.map((c) => (
                    <div key={c.key} className={cn("min-w-0", c.card === "full" && "col-span-3")}>
                      <dt className="text-2xs text-fg-muted">{c.header}</dt>
                      <dd className="text-fg">{cellContent(c, row, key, editing, true)}</dd>
                    </div>
                  ))}
                </dl>
                {rowActions && (
                  <div className="mt-2 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {rowActions(row)}
                  </div>
                )}
                {extra && <div className="mt-2">{extra}</div>}
              </li>
            );
          })}
    </ul>
  );

  return (
    <div ref={frame} className={cn("w-full", className)}>
      {asCards ? cards : (
      <div ref={scroller} className={cn("relative", ruled ? "overflow-x-auto rounded-tile border border-border/60" : "-mx-card overflow-x-auto px-card", !windowing && "scrollbar-none", (stickyHeader || windowing) && cn(maxHeight, "overflow-y-auto"))}>
        <table aria-rowcount={windowing ? visible.length + 1 : undefined} className={cn("w-full border-separate border-spacing-0 whitespace-nowrap text-body", ruled && "[&_td]:rounded-none [&_td+td]:border-l [&_th]:rounded-none [&_th+th]:border-l [&_th]:border-border/60", minWidth)}>
          <caption className="sr-only">{caption}</caption>
          <thead className={cn((stickyHeader || windowing) && "sticky top-0 z-10 bg-surface")}>
            <tr>
              {selection && (
                <th scope="col" className={cn(headCell, "w-10 px-3")}>
                  <Checkbox
                    checked={allOnPage ? true : someOnPage ? "indeterminate" : false}
                    onCheckedChange={toggleAll}
                    aria-label="Select all rows on this page"
                    disabled={visible.length === 0}
                  />
                </th>
              )}
              {visibleColumns.map((c) => {
                const active = sort?.key === c.key;
                const sortable = c.sortValue || (c.sortable && onSortChange);
                const SortIcon = active ? (sort?.dir === "asc" ? ChevronUp : ChevronDown) : ChevronsUpDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort?.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn(headCell, "px-3", ALIGN[c.align ?? "left"], c.width, mobile(c))}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className="group inline-flex items-center gap-1 rounded-sm hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                      >
                        {c.header}
                        <SortIcon aria-hidden className={cn("h-3 w-3 transition-opacity duration-fast", active ? "opacity-100" : "opacity-0 group-hover:opacity-100")} />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
              {rowActions && (
                <th scope="col" className={cn(headCell, "px-3 text-left")}>
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className={cn("transition-opacity duration-normal ease-out", dimmed && "opacity-60")} aria-busy={dimmed || loading || undefined}>
            {loading
              ? Array.from({ length: skeletonRows }, (_, i) => (
                  <tr key={`s-${i}`}>
                    {Array.from({ length: visibleColumns.length + extraCols }, (_, c) => (
                      <td key={c} className={cellPad}>
                        <Skeleton className="h-3.5 w-3/4 rounded-pill" />
                      </td>
                    ))}
                  </tr>
                ))
              : (
                <>
                {spacer(range.before)}
                {inView.map((row, i) => {
                  const key = String(rowKey(row));
                  const tone = rowTone?.(row);
                  const isSelected = selected.has(key);
                  const editing = editingRow?.(row) ?? false;
                  const extra = expandedRow?.(row);
                  return (
                    <Fragment key={key}>
                    <motion.tr
                      // Rows scrolling into a windowed list appear at once.
                      initial={reduce || windowing ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: DURATION.normal, ease: EASE_OUT, delay: Math.min(i, 12) * STAGGER }}
                      style={windowing ? { height: windowed!.rowHeight } : undefined}
                      aria-rowindex={windowing ? range.start + i + 2 : undefined}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onKeyDown={(e) => onRowKey(e, row)}
                      tabIndex={onRowClick ? 0 : undefined}
                      aria-label={onRowClick && rowLabel ? rowLabel(row) : undefined}
                      aria-selected={selection ? isSelected : undefined}
                      className={cn(
                        "group transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50",
                        tone ? ROW_TONE[tone] : isSelected ? "bg-primary-soft/40 hover:bg-primary-soft/60" : "hover:bg-surface-muted/60",
                        onRowClick && "cursor-pointer",
                      )}
                    >
                      {selection && (
                        <td className={cn("border-b border-border/60 group-last:border-b-0 first:rounded-l-control", cellPad)} onClick={(e) => e.stopPropagation()}>
                          <Checkbox checked={isSelected} onCheckedChange={() => toggleRow(key)} aria-label={`Select row ${rowLabel?.(row) ?? key}`} />
                        </td>
                      )}
                      {visibleColumns.map((c) => (
                        <td
                          key={c.key}
                          className={cn(
                            "border-b border-border/60 text-fg first:rounded-l-control last:rounded-r-control group-last:border-b-0",
                            cellPad,
                            ALIGN[c.align ?? "left"],
                            mobile(c),
                          )}
                        >
                          {cellContent(c, row, key, editing)}
                        </td>
                      ))}
                      {rowActions && (
                        <td className={cn("border-b border-border/60 group-last:border-b-0 last:rounded-r-control", cellPad)} onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1">{rowActions(row)}</div>
                        </td>
                      )}
                    </motion.tr>
                    {extra && (
                      <tr>
                        <td colSpan={visibleColumns.length + (selection ? 1 : 0) + (rowActions ? 1 : 0)} className={cn("border-b border-border/60 px-3 pb-3", "group-last:border-b-0")}>
                          <motion.div initial={reduce ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: DURATION.normal, ease: EASE_OUT }}>
                            {extra}
                          </motion.div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  );
                })}
                {spacer(range.after)}
                </>
              )}
          </tbody>
        </table>
      </div>
      )}

      {!loading && error && <ErrorState compact description={error.message} onRetry={error.onRetry} />}
      {!loading && !error && rows.length === 0 && <EmptyState compact {...empty} />}

      {pagination && pagination.total > 0 && (
        <Pagination
          className="mt-4 border-t border-border pt-4"
          page={pagination.page}
          pageSize={pagination.pageSize}
          total={pagination.total}
          onPageChange={pagination.onPageChange}
          onPageSizeChange={pagination.onPageSizeChange}
          itemLabel={pagination.itemLabel}
        />
      )}
      {!pagination && pageSize && clientPageCount > 1 && (
        <Pagination className="mt-3" page={currentClientPage} pageSize={pageSize} total={sorted.length} onPageChange={setClientPage} />
      )}
    </div>
  );
}

/** Stand-alone table skeleton (header bar + rows) for cards that load a table. */
export function TableSkeleton({ rows = 4, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      <Skeleton className="h-9 w-full rounded-control" />
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4 px-3">
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} className="h-3.5 flex-1 rounded-pill" />
          ))}
        </div>
      ))}
    </div>
  );
}
