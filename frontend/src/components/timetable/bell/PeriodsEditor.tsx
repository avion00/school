/**
 * Bell Schedule › Periods: every row of the day (assembly, periods, breaks,
 * lunch, zero period) with name, start/end, length and type. Rows reorder by
 * drag (or keyboard); changing a time can shift the rows after it.
 */
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowRight, CheckCircle2, Coffee, Plus, Trash2 } from "lucide-react";

import { SortableList } from "@/components/academics/SortableList";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { fromMinutes, toMinutes } from "@/lib/attendance";
import { shiftFollowing, type SlotProblem } from "@/lib/scheduler/bell";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { DEFAULT_NAME, nextClassId, renumber, SLOT_ICON, SLOT_TILE, SLOT_TYPES } from "@/components/timetable/bell/slots";
import type { Slot, SlotType } from "@/types/timetable";

const minutes = (s: Pick<Slot, "start" | "end">) => toMinutes(s.end) - toMinutes(s.start);

export function PeriodsEditor({
  slots,
  onChange,
  problems,
  cascade,
  onCascade,
  onRemove,
  readOnly,
}: {
  slots: Slot[];
  onChange: (slots: Slot[]) => void;
  problems: SlotProblem[];
  cascade: boolean;
  onCascade: (on: boolean) => void;
  /** Asks before removing (lessons may sit in it). */
  onRemove: (index: number) => void;
  readOnly?: boolean;
}) {
  const problemAt = new Map(problems.filter((p) => p.index >= 0).map((p) => [p.index, p.message]));
  const general = problems.filter((p) => p.index < 0);

  const patch = (i: number, p: Partial<Slot>) => {
    let next = slots.map((s) => ({ ...s }));
    const before = next[i];
    const delta = p.end !== undefined ? toMinutes(p.end) - toMinutes(before.end) : p.start !== undefined ? toMinutes(p.start) - toMinutes(before.start) : 0;
    // Moving the start keeps the length; moving the end changes it.
    next[i] = p.start !== undefined ? { ...before, ...p, end: fromMinutes(toMinutes(before.end) + delta) } : { ...before, ...p };
    if (cascade && delta) next = shiftFollowing(next, i, delta);
    onChange(renumber(next));
  };
  const add = (type: SlotType) => {
    const last = slots.at(-1);
    const start = last ? last.end : "09:00";
    const len = type === "class" ? 45 : type === "lunch" ? 30 : 15;
    const id = type === "class" ? nextClassId(slots) : `${type}-${Date.now().toString(36)}`;
    onChange(renumber([...slots, { id, type, name: DEFAULT_NAME[type], start, end: fromMinutes(toMinutes(start) + len), order: slots.length + 1 }]));
  };
  const reorder = (ids: string[]) => {
    // Rows move; the day keeps its start and each row keeps its length.
    const byId = new Map(slots.map((s) => [s.id, s]));
    let at = toMinutes(slots[0]?.start ?? "09:00");
    const next = ids.map((id) => {
      const s = byId.get(id) as Slot;
      const len = minutes(s);
      const row = { ...s, start: fromMinutes(at), end: fromMinutes(at + len) };
      at += len;
      return row;
    });
    onChange(renumber(next));
  };
  const setType = (i: number, type: SlotType) => {
    const s = slots[i];
    const id = type === "class" ? (s.type === "class" ? s.id : nextClassId(slots)) : s.type === "class" ? `${type}-${Date.now().toString(36)}` : s.id;
    const named = Object.values(DEFAULT_NAME).includes(s.name) || /^Period \d+$/.test(s.name);
    patch(i, { type, id, name: named ? DEFAULT_NAME[type] : s.name });
  };

  return (
    <Card
      title="Periods"
      subtitle="Drag to reorder. Times update every timetable."
      actions={
        <label className="flex items-center gap-2 text-xs text-fg-muted">
          <span className="hidden sm:inline">Shift following periods</span>
          <span className="sm:hidden">Shift later</span>
          <Switch checked={cascade} onCheckedChange={onCascade} aria-label="Shift following periods automatically" disabled={readOnly} />
        </label>
      }
      bodyClassName="space-y-4"
    >
      <SortableList
        items={slots}
        labelOf={(s) => s.name}
        onReorder={reorder}
        disabled={readOnly}
        className="-mx-2 divide-y divide-border/60"
        itemClassName="items-center"
        render={(s) => {
          const i = slots.indexOf(s);
          const problem = problemAt.get(i);
          const len = minutes(s);
          const Icon = SLOT_ICON[s.type];
          const typeLabel = SLOT_TYPES.find((t) => t.value === s.type)?.label ?? s.type;
          return (
            <div className={cn("group rounded-tile px-2 py-2 transition-colors duration-fast", problem ? "bg-danger-soft/40" : "hover:bg-surface-muted/50")}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap">
                <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-tile", SLOT_TILE[s.type])}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <input
                    value={s.name}
                    onChange={(e) => patch(i, { name: e.target.value })}
                    aria-label={`Name of row ${i + 1}`}
                    disabled={readOnly}
                    className="-mx-1.5 block w-full min-w-0 rounded-control bg-transparent px-1.5 py-0.5 text-sm font-semibold text-fg outline-none transition-colors hover:bg-surface focus:bg-surface focus:ring-2 focus:ring-primary/30"
                  />
                  <p className="truncate text-xs text-fg-muted">
                    {typeLabel}
                    <span className={cn("tabular", len <= 0 && "text-danger")}> · {len > 0 ? `${len} min` : "no time"}</span>
                  </p>
                </div>
                <div className="flex w-full items-center gap-1 sm:w-auto">
                  <TimeSelect compact aria-label={`${s.name} starts`} className="min-w-0 flex-1 sm:w-[7.75rem] sm:flex-none" value={s.start} onChange={(v) => patch(i, { start: v })} from="05:00" to="20:00" />
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden />
                  <TimeSelect compact aria-label={`${s.name} ends`} className="min-w-0 flex-1 sm:w-[7.75rem] sm:flex-none" value={s.end} onChange={(v) => patch(i, { end: v })} from="05:00" to="20:00" invalid={Boolean(problem)} />
                  {!readOnly && (
                    <CardMenu
                      label={`More for ${s.name}`}
                      items={[
                        ...SLOT_TYPES.filter((t) => t.value !== s.type).map((t) => ({ label: `Make it ${t.value === "class" ? "a class period" : t.value === "zero" ? "a zero period" : t.value === "assembly" ? "assembly" : `a ${t.label.toLowerCase()}`}`, icon: SLOT_ICON[t.value], onSelect: () => setType(i, t.value) })),
                        ...(slots.length > 1 ? [{ label: `Remove ${s.name}`, icon: Trash2, tone: "danger" as const, onSelect: () => onRemove(i) }] : []),
                      ]}
                    />
                  )}
                </div>
              </div>
              <AnimatePresence initial={false}>
                {problem && (
                  <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }} className="flex items-center gap-1.5 overflow-hidden pl-12 pt-1 text-xs text-danger">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                    {problem}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          );
        }}
      />

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        {!readOnly && (
          <>
            <Button variant="outline" shape="pill" size="sm" onClick={() => add("class")}>
              <Plus aria-hidden />
              Add Period
            </Button>
            <Button variant="outline" shape="pill" size="sm" onClick={() => add("break")}>
              <Coffee aria-hidden />
              Add Break
            </Button>
          </>
        )}
        <span className="ml-auto" aria-live="polite">
          {problems.length ? (
            <StatusChip tone="danger" className="gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              {general[0]?.message ?? `${problems.length} ${problems.length === 1 ? "row needs" : "rows need"} fixing`}
            </StatusChip>
          ) : (
            <StatusChip tone="success" className="gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              No overlaps
            </StatusChip>
          )}
        </span>
      </div>
    </Card>
  );
}
