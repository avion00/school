/**
 * Modules × actions. A real grid: arrow keys move between boxes, Space ticks,
 * and every box is named in words ("Teachers can edit Attendance"). Sensitive
 * permissions carry a lock; fixed ones on built-in roles can't be changed.
 */
import { Fragment, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Lock } from "lucide-react";

import { MODULE_ICON } from "@/components/access/moduleIcons";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ACTION_LABEL, ACTIONS, MODULE_LABEL, MODULES, PERMISSIONS, SPECIAL_PERMISSIONS, type ActionId, type ModuleId, type PermissionDef } from "@/lib/access/permissions";
import { DURATION } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Permission } from "@/types/access";

interface Row {
  id: string;
  label: string;
  module: ModuleId;
  cells: (PermissionDef | null)[];
  special?: boolean;
}

const ROWS: Row[] = MODULES.flatMap((m) => {
  const main: Row = { id: m, label: MODULE_LABEL[m], module: m, cells: ACTIONS.map((a) => PERMISSIONS.find((p) => p.id === `${m}.${a}`) ?? null) };
  const extras: Row[] = SPECIAL_PERMISSIONS.filter((p) => p.module === m).map((p) => ({ id: p.id, label: p.label, module: m, special: true, cells: ACTIONS.map((a) => (a === p.action ? p : null)) }));
  return [main, ...extras];
});

/** Delay per column while a whole row fills, left to right. */
const WAVE = 0.035;

export function PermissionMatrix({
  value,
  onChange,
  fixed = [],
  subject,
  caption,
  highlight,
  compact,
}: {
  value: readonly Permission[];
  /** Leave out for a read-only matrix. */
  onChange?: (next: Permission[]) => void;
  fixed?: readonly Permission[];
  /** Who the boxes are about, for their names: "Teachers". */
  subject: string;
  caption: string;
  /** Boxes to mark as different (comparing roles). */
  highlight?: ReadonlySet<Permission>;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const granted = useMemo(() => new Set(value), [value]);
  const locked = useMemo(() => new Set(fixed), [fixed]);
  const grid = useRef<HTMLTableElement>(null);
  const [active, setActive] = useState<[number, number]>([0, 0]);
  const [wave, setWave] = useState<string | null>(null);
  const editable = Boolean(onChange);
  const columns = editable ? ACTIONS.length + 1 : ACTIONS.length;

  const set = (permissions: Permission[], on: boolean, row: string | null) => {
    if (!onChange) return;
    const next = new Set(granted);
    for (const p of permissions) {
      if (locked.has(p)) continue;
      if (on) next.add(p);
      else next.delete(p);
    }
    setWave(row);
    onChange([...next]);
  };

  /** Arrow keys, Home and End move to the next box that exists. */
  const onKeyDown = (e: KeyboardEvent, r: number, c: number) => {
    const step: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -columns], End: [0, columns] };
    const move = step[e.key];
    if (!move) return;
    e.preventDefault();
    const find = (row: number, col: number) => grid.current?.querySelector<HTMLElement>(`[data-cell="${row}-${col}"]`);
    let [nr, nc] = [r, c];
    if (e.key === "Home" || e.key === "End") {
      const order = Array.from({ length: columns }, (_, i) => (e.key === "Home" ? i : columns - 1 - i));
      nc = order.find((col) => find(r, col)) ?? c;
    } else {
      do {
        nr += move[0];
        nc += move[1];
      } while (nr >= 0 && nr < ROWS.length && nc >= 0 && nc < columns && !find(nr, nc));
    }
    const target = find(nr, nc);
    if (!target) return;
    setActive([nr, nc]);
    target.focus();
  };

  // The one box in the tab order: the remembered one, or the first that exists.
  const first = ACTIONS.findIndex((_, c) => ROWS[0].cells[c]);
  const tabbable = (r: number, c: number) => {
    const [ar, ac] = active;
    const exists = ac >= ACTIONS.length ? !ROWS[ar]?.special : !!ROWS[ar]?.cells[ac];
    return exists ? r === ar && c === ac : r === 0 && c === first;
  };

  const cellName = (def: PermissionDef, row: Row) => (row.special ? `${subject} can ${def.label.toLowerCase()}` : `${subject} can ${ACTION_LABEL[def.action].toLowerCase()} ${row.label}`);

  const box = (def: PermissionDef, row: Row, r: number, c: number) => {
    const on = granted.has(def.id);
    const isFixed = locked.has(def.id);
    const name = `${cellName(def, row)}${def.sensitive ? " (sensitive)" : ""}${isFixed ? " — fixed for this role" : ""}`;
    const control = (
      <motion.span
        key={String(on)}
        className="inline-flex"
        initial={reduce || !editable ? false : { scale: 0.7, opacity: 0.4 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: DURATION.fast, delay: wave === row.id ? c * WAVE : 0 }}
      >
        <Checkbox
          data-cell={`${r}-${c}`}
          tabIndex={tabbable(r, c) ? 0 : -1}
          checked={on}
          aria-label={name}
          aria-readonly={!editable || isFixed || undefined}
          aria-disabled={isFixed || undefined}
          onFocus={() => setActive([r, c])}
          onKeyDown={(e) => onKeyDown(e, r, c)}
          onCheckedChange={(v) => !isFixed && set([def.id], v === true, null)}
          className={cn("h-5 w-5", (isFixed || !editable) && "cursor-default", isFixed && "opacity-50")}
        />
      </motion.span>
    );
    return (
      <span className="inline-flex items-center gap-1">
        {isFixed && editable ? (
          <Tooltip>
            <TooltipTrigger asChild>{control}</TooltipTrigger>
            <TooltipContent>{on ? "Always on for this role" : "Never allowed for this role"}</TooltipContent>
          </Tooltip>
        ) : (
          control
        )}
        <span className="inline-flex w-3.5">{def.sensitive && <Lock className="h-3.5 w-3.5 text-warning" aria-hidden />}</span>
      </span>
    );
  };

  const head = "border-b border-border bg-surface-muted px-2 py-2 text-xs font-medium text-fg-muted";
  const pad = compact ? "py-1.5" : "py-2.5";

  return (
    <div className="space-y-3">
      <div className="scrollbar-none overflow-x-auto rounded-tile border border-border/60">
        <table ref={grid} role="grid" aria-readonly={!editable || undefined} className={cn("w-full border-separate border-spacing-0 text-body", compact ? "min-w-[32rem]" : "min-w-[36rem]")}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className={cn(head, "sticky left-0 z-10 px-3 text-left")}>
                Area
              </th>
              {ACTIONS.map((a: ActionId) => (
                <th key={a} scope="col" className={cn(head, "text-center", compact ? "w-14 px-1" : "w-16")}>
                  {ACTION_LABEL[a]}
                </th>
              ))}
              {editable && (
                <th scope="col" className={cn(head, "w-14 border-l text-center")}>
                  All
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row, r) => {
              const Icon = MODULE_ICON[row.module];
              const possible = row.cells.filter((c): c is PermissionDef => !!c && !locked.has(c.id));
              const ticked = possible.filter((c) => granted.has(c.id)).length;
              const notes = row.cells.filter((c): c is PermissionDef => !!c?.note);
              return (
                <Fragment key={row.id}>
                  <tr className="transition-colors duration-fast hover:bg-surface-muted/60">
                    <th scope="row" className={cn("sticky left-0 z-10 border-b border-border/60 bg-surface px-3 text-left font-medium text-fg", pad)}>
                      <span className={cn("flex items-center gap-2.5", row.special && "pl-7 text-xs font-normal text-fg-muted")}>
                        {!row.special && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
                        <span>
                          {row.label}
                          {notes.map((n) => (
                            <span key={n.id} className="block text-2xs font-normal text-fg-muted">
                              {ACTION_LABEL[n.action]}: {n.note!.toLowerCase()}
                            </span>
                          ))}
                        </span>
                      </span>
                    </th>
                    {row.cells.map((def, c) => (
                      <td key={ACTIONS[c]} role="gridcell" className={cn("border-b border-border/60 text-center", pad, def && highlight?.has(def.id) && "bg-warning-soft")}>
                        {def ? (
                          box(def, row, r, c)
                        ) : (
                          <span className="text-fg-muted/60">
                            –<span className="sr-only">Not available</span>
                          </span>
                        )}
                        {def && highlight?.has(def.id) && <span className="sr-only">Different between the two roles</span>}
                      </td>
                    ))}
                    {editable && (
                      <td role="gridcell" className={cn("border-b border-l border-border/60 text-center", pad)}>
                        {!row.special && (
                          <Checkbox
                            data-cell={`${r}-${ACTIONS.length}`}
                            tabIndex={tabbable(r, ACTIONS.length) ? 0 : -1}
                            disabled={!possible.length}
                            checked={possible.length > 0 && ticked === possible.length ? true : ticked ? "indeterminate" : false}
                            aria-label={`${subject} can do everything in ${row.label}`}
                            onFocus={() => setActive([r, ACTIONS.length])}
                            onKeyDown={(e) => onKeyDown(e, r, ACTIONS.length)}
                            onCheckedChange={() => set(possible.map((p) => p.id), ticked !== possible.length, row.id)}
                            className="h-5 w-5"
                          />
                        )}
                      </td>
                    )}
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-warning" aria-hidden /> Sensitive permissions require 2-step login
        </span>
        <span>– means the action doesn't exist for that area</span>
        {editable && fixed.length > 0 && <span>Faded boxes are fixed for this role</span>}
      </p>
    </div>
  );
}
