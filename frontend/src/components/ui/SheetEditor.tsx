/**
 * A small spreadsheet for checking and correcting imported rows before they
 * are saved: click or type to edit, Enter / Tab / arrows to move, paste a
 * block straight from Excel, undo and redo, jump between errors, fill a value
 * down the selected rows, and fix common mistakes in one go.
 *
 * Rows are owned by the caller (`rows` / `onChange`); errors come back from the
 * caller's own validation, so every edit is re-checked straight away. Without
 * `onChange` it is a read-only preview.
 */
import type React from "react";
import { memo, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircle, ArrowDownToLine, CalendarDays, ChevronRight, Plus, Redo2, Search, Trash2, Undo2, Wand2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CalendarPopover } from "@/components/ui/CalendarPopover";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { cn } from "@/lib/utils";

export interface SheetColumn<F extends string> {
  field: F;
  header: string;
  /** Column width in px (default 160). */
  width?: number;
  required?: boolean;
  /** Suggested values, offered while typing ("Male", "Female"…). */
  options?: string[];
  /** Shown greyed in empty cells (e.g. the class chosen for the whole file). */
  placeholder?: string;
  /** A date column: cells get a calendar button; picked dates are written as YYYY-MM-DD. */
  date?: {
    /** Reads a typed value ("14/03/2012") as ISO, so the calendar opens on it. */
    toIso?: (value: string) => string | null;
    min?: string;
    max?: string;
  };
}

export interface SheetRow<F extends string> {
  id: number;
  values: Record<F, string>;
  errors?: { field: F; message: string }[];
}

type Filter = "all" | "errors" | "valid";
interface Cell {
  id: number;
  col: number;
}
interface Editing extends Cell {
  draft: string;
  /** Where the typing happens: in the cell itself or the value bar above. */
  source: "cell" | "bar";
}

const HISTORY = 100;
const colLetter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));

export function SheetEditor<F extends string>({
  columns,
  rows,
  onChange,
  caption,
  autoFix,
  newRow,
  actions,
  rowLabel = "Row",
  className,
}: {
  columns: SheetColumn<F>[];
  rows: SheetRow<F>[];
  /** Omit for a read-only preview. */
  onChange?: (rows: SheetRow<F>[]) => void;
  caption: string;
  /** The safe corrections for one row; adds a "Fix common mistakes" button. */
  autoFix?: (values: Record<F, string>) => Record<F, string>;
  /** Values of a blank row; adds an "Add row" button. */
  newRow?: () => Record<F, string>;
  /** Extra buttons at the right of the toolbar (e.g. download). */
  actions?: ReactNode;
  rowLabel?: string;
  className?: string;
}) {
  const editable = !!onChange;
  const gridRef = useRef<HTMLDivElement>(null);
  const past = useRef<SheetRow<F>[][]>([]);
  const future = useRef<SheetRow<F>[][]>([]);
  const [, bump] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<Cell | null>(null);
  const [editing, setEditingState] = useState<Editing | null>(null);
  // Mirrors `editing` synchronously so a blur right after Enter can't commit twice.
  const editingRef = useRef<Editing | null>(null);
  const setEditing = (next: Editing | null) => {
    editingRef.current = next;
    setEditingState(next);
  };
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [calendar, setCalendar] = useState<Cell | null>(null);
  const calendarAnchor = useRef<HTMLElement | null>(null);

  const errorRows = rows.filter((r) => r.errors?.length).length;
  const errorCells = useMemo(() => {
    const by = new Map<F, number>();
    for (const r of rows) for (const e of r.errors ?? []) by.set(e.field, (by.get(e.field) ?? 0) + 1);
    return by;
  }, [rows]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === "all" || (filter === "errors" ? !!r.errors?.length : !r.errors?.length)) &&
        (!q || columns.some((c) => (r.values[c.field] ?? "").toLowerCase().includes(q)) || String(r.id) === q),
    );
  }, [rows, filter, query, columns]);
  const indexOf = (id: number) => visible.findIndex((r) => r.id === id);
  const activeRow = active ? rows.find((r) => r.id === active.id) : undefined;
  const activeCol = active ? columns[active.col] : undefined;
  const activeError = activeRow && activeCol ? activeRow.errors?.find((e) => e.field === activeCol.field)?.message : undefined;

  /* ── Writing, with undo ── */

  const commitRows = (next: SheetRow<F>[]) => {
    if (!onChange) return;
    past.current = [...past.current.slice(-HISTORY + 1), rows];
    future.current = [];
    onChange(next);
  };
  const setValues = (changes: { id: number; field: F; value: string }[]) => {
    const real = changes.filter((c) => rows.find((r) => r.id === c.id)?.values[c.field] !== c.value);
    if (!real.length) return;
    const byRow = new Map<number, typeof real>();
    for (const c of real) byRow.set(c.id, [...(byRow.get(c.id) ?? []), c]);
    commitRows(rows.map((r) => (byRow.has(r.id) ? { ...r, values: { ...r.values, ...Object.fromEntries(byRow.get(r.id)!.map((c) => [c.field, c.value])) } } : r)));
  };
  const undo = () => {
    const prev = past.current.pop();
    if (!prev || !onChange) return;
    future.current.push(rows);
    onChange(prev);
    bump((n) => n + 1);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next || !onChange) return;
    past.current.push(rows);
    onChange(next);
    bump((n) => n + 1);
  };

  /* ── Moving and editing ── */

  const focusGrid = () => requestAnimationFrame(() => gridRef.current?.focus({ preventScroll: true }));
  const move = (dRow: number, dCol: number, from: Cell | null = active) => {
    if (!visible.length) return;
    const ri = from ? Math.max(0, indexOf(from.id)) : 0;
    const nr = Math.min(visible.length - 1, Math.max(0, ri + dRow));
    const nc = Math.min(columns.length - 1, Math.max(0, (from?.col ?? 0) + dCol));
    setActive({ id: visible[nr].id, col: nc });
  };
  const startEdit = (cell: Cell, draft?: string, source: Editing["source"] = "cell") => {
    if (!editable) return;
    const row = rows.find((r) => r.id === cell.id);
    if (!row) return;
    setActive(cell);
    setEditing({ ...cell, draft: draft ?? row.values[columns[cell.col].field] ?? "", source });
  };
  const finishEdit = (then?: { dRow: number; dCol: number }) => {
    const current = editingRef.current;
    if (!current) return;
    setEditing(null);
    setValues([{ id: current.id, field: columns[current.col].field, value: current.draft.trim() }]);
    if (then) move(then.dRow, then.dCol, current);
    focusGrid();
  };
  const cancelEdit = () => {
    setEditing(null);
    focusGrid();
  };

  // Keep the active cell in view.
  useEffect(() => {
    if (!active) return;
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${active.id}:${active.col}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (editing || e.target !== e.currentTarget) return;
    const mod = e.ctrlKey || e.metaKey;
    const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (step[e.key]) {
      e.preventDefault();
      if (!active) move(0, 0, null);
      else move(...step[e.key]);
      return;
    }
    if (e.key === "Tab" && active) {
      const atEdge = e.shiftKey ? active.col === 0 : active.col === columns.length - 1;
      if (atEdge) return;
      e.preventDefault();
      move(0, e.shiftKey ? -1 : 1);
      return;
    }
    if (!active) return;
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startEdit(active);
    } else if ((e.key === "Delete" || e.key === "Backspace") && editable) {
      e.preventDefault();
      setValues([{ id: active.id, field: columns[active.col].field, value: "" }]);
    } else if (e.key.length === 1 && !mod && !e.altKey && editable) {
      e.preventDefault();
      startEdit(active, e.key);
    }
  };

  // Undo / redo from anywhere in the editor except while typing in a box.
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!editable || !(e.ctrlKey || e.metaKey) || e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    e.preventDefault();
    if (key === "y" || e.shiftKey) redo();
    else undo();
  };

  const onEditorKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      finishEdit({ dRow: e.shiftKey ? -1 : 1, dCol: 0 });
    } else if (e.key === "Tab") {
      e.preventDefault();
      finishEdit({ dRow: 0, dCol: e.shiftKey ? -1 : 1 });
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  };

  // A block copied from Excel or Google Sheets lands from the active cell, right and down.
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    if (!editable || editing || !active) return;
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    e.preventDefault();
    const block = text.replace(/\r?\n$/, "").split(/\r?\n/).map((line) => line.split("\t"));
    const start = indexOf(active.id);
    const changes: { id: number; field: F; value: string }[] = [];
    block.forEach((cells, dr) => {
      const row = visible[start + dr];
      if (!row) return;
      cells.forEach((value, dc) => {
        const col = columns[active.col + dc];
        if (col) changes.push({ id: row.id, field: col.field, value: value.trim() });
      });
    });
    setValues(changes);
    const skipped = Math.max(0, block.length - (visible.length - start));
    toast.success(`Pasted ${changes.length} ${changes.length === 1 ? "cell" : "cells"}${skipped ? ` · ${skipped} lines had no row to go into` : ""}`);
  };
  const onCopy = (e: ClipboardEvent<HTMLDivElement>) => {
    if (editing || !activeRow || !activeCol) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", activeRow.values[activeCol.field] ?? "");
  };

  /* ── Toolbar actions ── */

  const nextError = () => {
    const order = filter === "valid" ? rows : visible;
    const flat = order.flatMap((r) => columns.map((c, col) => ({ id: r.id, col, bad: r.errors?.some((e) => e.field === c.field) })));
    if (filter === "valid") setFilter("all");
    const here = active ? flat.findIndex((x) => x.id === active.id && x.col === active.col) : -1;
    const hit = [...flat.slice(here + 1), ...flat.slice(0, here + 1)].find((x) => x.bad);
    if (hit) {
      setActive({ id: hit.id, col: hit.col });
      focusGrid();
    }
  };
  const firstErrorIn = (col: number) => {
    const row = rows.find((r) => r.errors?.some((e) => e.field === columns[col].field));
    if (!row) return;
    if (filter === "valid") setFilter("all");
    setActive({ id: row.id, col });
    focusGrid();
  };
  const runAutoFix = () => {
    if (!autoFix) return;
    let cells = 0;
    const next = rows.map((r) => {
      const values = autoFix(r.values);
      const changed = columns.filter((c) => values[c.field] !== r.values[c.field]).length;
      cells += changed;
      return changed ? { ...r, values } : r;
    });
    if (!cells) {
      toast("Nothing to fix automatically", { description: "The remaining problems need a person to check them." });
      return;
    }
    commitRows(next);
    toast.success(`Fixed ${cells} ${cells === 1 ? "cell" : "cells"}`, { description: "Spacing, capitals, dates, genders and phone numbers. Undo with Ctrl+Z." });
  };
  const fillDown = () => {
    if (!activeRow || !activeCol) return;
    const value = activeRow.values[activeCol.field] ?? "";
    setValues([...selected].map((id) => ({ id, field: activeCol.field, value })));
  };
  const removeSelected = () => {
    commitRows(rows.filter((r) => !selected.has(r.id)));
    toast.success(`Removed ${selected.size} ${selected.size === 1 ? "row" : "rows"}`, { description: "Undo with Ctrl+Z." });
    setSelected(new Set());
    setActive(null);
  };
  const addRow = () => {
    if (!newRow) return;
    const id = rows.reduce((n, r) => Math.max(n, r.id), 0) + 1;
    commitRows([...rows, { id, values: newRow() }]);
    setFilter("all");
    setQuery("");
    setActive({ id, col: 0 });
    focusGrid();
  };

  // Rows get stable handlers so moving around only re-renders the rows involved.
  const live = useRef({
    cellDown: (_id: number, _col: number) => {},
    cellDouble: (_id: number, _col: number) => {},
    toggle: (_id: number) => {},
    draft: (_draft: string) => {},
    editorKey: (_e: KeyboardEvent<HTMLInputElement>) => {},
    editorBlur: () => {},
    openCalendar: (_id: number, _col: number, _el: HTMLElement) => {},
  });
  live.current = {
    cellDown: (id, col) => {
      gridRef.current?.focus({ preventScroll: true });
      if (active?.id === id && active.col === col) startEdit({ id, col });
      else {
        finishEdit();
        setActive({ id, col });
      }
    },
    cellDouble: (id, col) => startEdit({ id, col }),
    toggle: (id) => toggleRow(id),
    draft: (draft) => editingRef.current && setEditing({ ...editingRef.current, draft }),
    editorKey: (e) => onEditorKey(e),
    editorBlur: () => finishEdit(),
    openCalendar: (id, col, el) => {
      finishEdit();
      setActive({ id, col });
      calendarAnchor.current = el;
      setCalendar({ id, col });
    },
  };
  const handlers = useMemo<RowHandlers>(
    () => ({
      cellDown: (id, col) => live.current.cellDown(id, col),
      cellDouble: (id, col) => live.current.cellDouble(id, col),
      toggle: (id) => live.current.toggle(id),
      draft: (draft) => live.current.draft(draft),
      editorKey: (e) => live.current.editorKey(e),
      editorBlur: () => live.current.editorBlur(),
      openCalendar: (id, col, el) => live.current.openCalendar(id, col, el),
    }),
    [],
  );

  const allVisibleSelected = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allVisibleSelected ? new Set() : new Set(visible.map((r) => r.id)));
  const toggleRow = (id: number) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const width = 76 + columns.reduce((n, c) => n + (c.width ?? 160), 0);

  return (
    <div className={cn("space-y-3", className)} onKeyDown={onRootKey}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1 sm:max-w-xs">
          <span className="sr-only">Search rows</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rows…"
            className="h-9 w-full rounded-pill border border-border bg-surface pl-9 pr-8 text-sm text-fg placeholder:text-fg-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-pill p-1 text-fg-muted hover:text-fg">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
        {editable && (
          <SegmentedControl
            options={[
              { value: "all" as const, label: "All", count: rows.length },
              { value: "errors" as const, label: "Errors", count: errorRows, tone: "danger" as const },
              { value: "valid" as const, label: "Valid", count: rows.length - errorRows },
            ]}
            value={filter}
            onChange={setFilter}
            variant="pills"
            size="sm"
            ariaLabel="Show rows"
          />
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {editable && (
            <>
              <Button variant="ghost" size="sm" shape="pill" onClick={undo} disabled={!past.current.length} aria-label="Undo" title="Undo (Ctrl+Z)">
                <Undo2 aria-hidden />
              </Button>
              <Button variant="ghost" size="sm" shape="pill" onClick={redo} disabled={!future.current.length} aria-label="Redo" title="Redo (Ctrl+Y)">
                <Redo2 aria-hidden />
              </Button>
              {errorRows > 0 && (
                <Button variant="outline" size="sm" shape="pill" onClick={nextError}>
                  <ChevronRight aria-hidden /> Next error
                </Button>
              )}
              {autoFix && (
                <Button variant="soft" size="sm" shape="pill" onClick={runAutoFix}>
                  <Wand2 aria-hidden /> Fix common mistakes
                </Button>
              )}
            </>
          )}
          {actions}
        </div>
      </div>

      {/* Selection bar */}
      {editable && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-tile bg-primary-soft/60 px-3 py-2 text-sm animate-in fade-in-0 slide-in-from-top-1">
          <span className="font-medium text-fg">{selected.size} selected</span>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          {activeRow && activeCol && (
            <Button variant="ghost" size="xs" shape="pill" onClick={fillDown}>
              <ArrowDownToLine aria-hidden /> Set {activeCol.header} to “{activeRow.values[activeCol.field] || "blank"}”
            </Button>
          )}
          <Button variant="ghost" size="xs" shape="pill" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={removeSelected}>
            <Trash2 aria-hidden /> Remove rows
          </Button>
          <Button variant="ghost" size="xs" shape="pill" className="ml-auto" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}

      {/* Value bar: the active cell, editable, with its problem */}
      {editable && (
        <div className="flex min-h-10 items-center gap-2 rounded-tile border border-border bg-surface px-2 py-1">
          <span className="w-14 shrink-0 rounded-control bg-surface-muted px-2 py-1 text-center text-xs font-semibold tabular text-fg-muted">
            {active && activeCol ? `${colLetter(active.col)}${active.id}` : "—"}
          </span>
          <span className="hidden w-28 shrink-0 truncate text-xs font-medium text-fg-muted sm:block">{activeCol?.header ?? "Pick a cell"}</span>
          <input
            aria-label={activeCol ? `Value of ${activeCol.header}, ${rowLabel.toLowerCase()} ${active?.id}` : "Cell value"}
            disabled={!active}
            value={editing?.source === "bar" ? editing.draft : activeRow && activeCol ? (activeRow.values[activeCol.field] ?? "") : ""}
            onFocus={() => active && startEdit(active, undefined, "bar")}
            onChange={(e) => editingRef.current && setEditing({ ...editingRef.current, draft: e.target.value })}
            onBlur={() => editing?.source === "bar" && finishEdit()}
            onKeyDown={onEditorKey}
            placeholder={active ? "Empty" : "Click a cell to see and change its value"}
            className="h-8 min-w-0 flex-1 rounded-control bg-transparent px-2 text-sm text-fg placeholder:text-fg-muted focus-visible:bg-surface-muted/60 focus-visible:outline-none disabled:cursor-default"
          />
          {activeError && (
            <span className="inline-flex max-w-[45%] shrink-0 items-center gap-1.5 truncate rounded-pill bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{activeError}</span>
            </span>
          )}
        </div>
      )}

      {/* Grid */}
      <div
        ref={gridRef}
        role="grid"
        aria-label={caption}
        aria-rowcount={visible.length + 1}
        tabIndex={0}
        onKeyDown={onGridKey}
        onPaste={onPaste}
        onCopy={onCopy}
        onFocus={(e) => e.target === e.currentTarget && !active && visible.length > 0 && setActive({ id: visible[0].id, col: 0 })}
        className="max-h-[34rem] overflow-auto rounded-tile border border-border bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <table className="table-fixed border-separate border-spacing-0 text-sm" style={{ width }}>
          <colgroup>
            <col style={{ width: 76 }} />
            {columns.map((c) => (
              <col key={c.field} style={{ width: c.width ?? 160 }} />
            ))}
          </colgroup>
          <thead>
            <tr role="row">
              <th className="sticky left-0 top-0 z-30 border-b border-r border-border bg-surface-muted px-2 py-2 text-left">
                {editable ? (
                  <span className="flex items-center gap-2">
                    <Checkbox checked={allVisibleSelected} onCheckedChange={toggleAll} aria-label="Select all shown rows" />
                    <span className="text-xs font-medium text-fg-muted">#</span>
                  </span>
                ) : (
                  <span className="text-xs font-medium text-fg-muted">#</span>
                )}
              </th>
              {columns.map((c, col) => {
                const bad = errorCells.get(c.field) ?? 0;
                return (
                  <th
                    key={c.field}
                    role="columnheader"
                    className={cn("sticky top-0 z-20 border-b border-r border-border bg-surface-muted px-3 py-2 text-left font-medium text-fg last:border-r-0", active?.col === col && "bg-primary-soft/70")}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="text-[0.6875rem] font-semibold text-fg-muted/70">{colLetter(col)}</span>
                      <span className="truncate text-xs">
                        {c.header}
                        {c.required && <span className="text-danger"> *</span>}
                      </span>
                      {bad > 0 && (
                        <button
                          type="button"
                          onClick={() => firstErrorIn(col)}
                          title={`${bad} ${bad === 1 ? "problem" : "problems"} in ${c.header}. Go to the first`}
                          className="ml-auto shrink-0 rounded-pill bg-danger-soft px-1.5 text-[0.6875rem] font-semibold tabular text-danger hover:bg-danger hover:text-primary-foreground"
                        >
                          {bad}
                        </button>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <SheetRowView
                key={r.id}
                row={r}
                columns={columns}
                editable={editable}
                selected={selected.has(r.id)}
                activeCol={active?.id === r.id ? active.col : -1}
                editing={editing?.id === r.id && editing.source === "cell" ? editing : null}
                on={handlers}
              />
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <p className="px-4 py-10 text-center text-sm text-fg-muted">{query ? `No rows match “${query}”.` : filter === "errors" ? "No problems left. Every row is ready." : "No rows."}</p>
        )}
      </div>

      {calendar && columns[calendar.col]?.date && (
        <CalendarPopover
          anchor={calendarAnchor as React.RefObject<HTMLElement>}
          open
          label={`Choose ${columns[calendar.col].header.toLowerCase()}`}
          value={(() => {
            const raw = rows.find((r) => r.id === calendar.id)?.values[columns[calendar.col].field] ?? "";
            return columns[calendar.col].date?.toIso?.(raw) ?? raw;
          })()}
          min={columns[calendar.col].date?.min}
          max={columns[calendar.col].date?.max}
          onSelect={(iso) => {
            setValues([{ id: calendar.id, field: columns[calendar.col].field, value: iso }]);
            setCalendar(null);
            focusGrid();
          }}
          onClose={() => {
            setCalendar(null);
            focusGrid();
          }}
        />
      )}

      {/* Footer */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-fg-muted">
        {editable && newRow && (
          <Button variant="outline" size="xs" shape="pill" onClick={addRow}>
            <Plus aria-hidden /> Add row
          </Button>
        )}
        <span className="tabular">
          {visible.length === rows.length ? `${rows.length} rows` : `Showing ${visible.length} of ${rows.length} rows`}
        </span>
        {editable && (
          <span className="hidden md:inline">
            Click a cell, or type, to edit · <Kbd>Enter</Kbd> <Kbd>Tab</Kbd> and arrows to move · <Kbd>Ctrl</Kbd>+<Kbd>V</Kbd> pastes from Excel · <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> undoes
          </span>
        )}
      </div>
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border bg-surface-muted px-1 py-px font-sans text-[0.6875rem] text-fg">{children}</kbd>;
}

interface RowHandlers {
  cellDown: (id: number, col: number) => void;
  cellDouble: (id: number, col: number) => void;
  toggle: (id: number) => void;
  draft: (draft: string) => void;
  editorKey: (e: KeyboardEvent<HTMLInputElement>) => void;
  editorBlur: () => void;
  openCalendar: (id: number, col: number, el: HTMLElement) => void;
}

interface RowViewProps<F extends string> {
  row: SheetRow<F>;
  columns: SheetColumn<F>[];
  editable: boolean;
  selected: boolean;
  activeCol: number;
  editing: Editing | null;
  on: RowHandlers;
}

/** One row; only rows whose state changed re-render while moving around. */
const SheetRowView = memo(
  function SheetRowView<F extends string>({ row, columns, editable, selected, activeCol, editing, on }: RowViewProps<F>) {
    const bad = !!row.errors?.length;
    return (
      <tr role="row" aria-selected={selected || undefined} className={cn("group", selected && "[&>td]:bg-primary-soft/40")}>
        <td className={cn("sticky left-0 z-10 border-b border-r border-border bg-surface px-2 py-0 group-hover:bg-surface-muted", bad && "shadow-[inset_3px_0_0_hsl(var(--danger))]")}>
          <span className="flex h-9 items-center gap-2">
            {editable && <Checkbox checked={selected} onCheckedChange={() => on.toggle(row.id)} aria-label={`Select row ${row.id}`} />}
            <span className={cn("text-xs tabular", bad ? "font-semibold text-danger" : "text-fg-muted")}>{row.id}</span>
          </span>
        </td>
        {columns.map((c, col) => {
          const error = row.errors?.find((e) => e.field === c.field)?.message;
          const isActive = activeCol === col;
          const isEditing = editing?.col === col;
          const value = row.values[c.field] ?? "";
          const listId = c.options ? `sheet-opts-${c.field}` : undefined;
          return (
            <td
              key={c.field}
              role="gridcell"
              data-cell={`${row.id}:${col}`}
              aria-invalid={error ? true : undefined}
              title={error}
              onMouseDown={(e) => {
                if (isEditing) return;
                e.preventDefault();
                on.cellDown(row.id, col);
              }}
              onDoubleClick={() => on.cellDouble(row.id, col)}
              className={cn(
                "group/cell relative h-9 cursor-cell border-b border-r border-border/70 px-3 py-0 last:border-r-0 group-hover:bg-surface-muted/60",
                error && "bg-danger-soft/50 group-hover:bg-danger-soft/70",
                isActive && "z-[5] outline outline-2 -outline-offset-2 outline-primary",
                isEditing && "bg-surface p-0",
              )}
            >
              {isEditing ? (
                <>
                  <input
                    autoFocus
                    value={editing.draft}
                    list={listId}
                    onChange={(e) => on.draft(e.target.value)}
                    onKeyDown={on.editorKey}
                    onBlur={on.editorBlur}
                    onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
                    aria-label={`${c.header}, row ${row.id}`}
                    className="h-9 w-full bg-surface px-3 text-sm text-fg shadow-pop outline-none"
                  />
                  {c.options && (
                    <datalist id={listId}>
                      {c.options.map((o) => (
                        <option key={o} value={o} />
                      ))}
                    </datalist>
                  )}
                </>
              ) : (
                <span className={cn("block truncate", !value && "italic text-fg-muted/70", c.date && "pr-6")}>{value || c.placeholder || ""}</span>
              )}
              {c.date && editable && !isEditing && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Choose ${c.header.toLowerCase()} for row ${row.id} from a calendar`}
                  title="Pick from calendar"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    on.openCalendar(row.id, col, e.currentTarget.parentElement as HTMLElement);
                  }}
                  className={cn(
                    "absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-control text-fg-muted transition-[opacity,background-color,color] duration-fast hover:bg-primary-soft hover:text-primary",
                    isActive ? "opacity-100" : "opacity-0 group-hover/cell:opacity-100",
                  )}
                >
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
              {error && !isEditing && <span aria-hidden className="absolute right-0 top-0 h-0 w-0 border-l-[7px] border-t-[7px] border-l-transparent border-t-danger" />}
            </td>
          );
        })}
      </tr>
    );
  },
  (a, b) => a.row === b.row && a.selected === b.selected && a.activeCol === b.activeCol && a.editing === b.editing && a.columns === b.columns && a.editable === b.editable,
) as <F extends string>(props: RowViewProps<F>) => JSX.Element;
