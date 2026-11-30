import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StatusChip } from "@/components/ui/StatusChip";
import { cn } from "@/lib/utils";
import type { LessonView } from "@/types/timetable";

import { SubjectDot } from "./LessonBlock";

export interface LessonAction {
  id: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  /** Separator above. */
  separated?: boolean;
}

/**
 * A menu anchored to any element (a grid cell): keyboard navigable, Esc
 * closes and focus returns to the anchor (Radix menu).
 */
export function AnchoredMenu({ anchor, open, onClose, children, className }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  const rect = anchor?.getBoundingClientRect();
  return (
    <DropdownMenu open={open && Boolean(anchor)} onOpenChange={(o) => !o && onClose()} modal={false}>
      <DropdownMenuTrigger asChild>
        {/* A stand-in trigger over the anchor, so the menu opens there. */}
        <span aria-hidden className="pointer-events-none fixed" style={rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : { left: 0, top: 0 }} />
      </DropdownMenuTrigger>
      {open && (
        <DropdownMenuContent
          align="start"
          side="bottom"
          className={cn("w-64", className)}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            anchor?.focus();
          }}
        >
          {children}
        </DropdownMenuContent>
      )}
    </DropdownMenu>
  );
}

export function MenuActions({ actions }: { actions: LessonAction[] }) {
  return (
    <>
      {actions.map((a) => (
        <div key={a.id}>
          {a.separated && <DropdownMenuSeparator />}
          <DropdownMenuItem disabled={a.disabled} onSelect={a.onSelect} className={cn(a.tone === "danger" && "text-danger focus:text-danger")}>
            <a.icon aria-hidden />
            {a.label}
          </DropdownMenuItem>
        </div>
      ))}
    </>
  );
}

/** Lesson details + actions (Edit, Swap, Move, Lock, Remove…) opened from a grid cell. */
export function LessonPopover({
  lesson,
  anchor,
  when,
  actions,
  onClose,
}: {
  lesson: LessonView | null;
  anchor: HTMLElement | null;
  /** "Monday · P2 · 10:00 – 10:45 AM" */
  when?: string;
  actions: LessonAction[];
  onClose: () => void;
}) {
  const sub = lesson?.adjustment?.type === "substitution";
  return (
    <AnchoredMenu anchor={anchor} open={Boolean(lesson)} onClose={onClose}>
      {lesson && (
        <>
          <div className="space-y-1.5 px-2 pb-2 pt-1">
            <p className="flex items-center gap-2 text-sm font-semibold text-fg">
              <SubjectDot colorIndex={lesson.subject.colorIndex} />
              {lesson.subject.name}
              <span className="font-normal text-fg-muted">· {lesson.section.short}</span>
            </p>
            {when && <p className="text-xs text-fg-muted">{when}</p>}
            <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
              <dt className="text-fg-muted">Teacher</dt>
              <dd className="truncate text-fg">{lesson.teacher?.name ?? "Not assigned"}</dd>
              <dt className="text-fg-muted">Room</dt>
              <dd className="truncate text-fg">{lesson.room?.name ?? "—"}</dd>
            </dl>
            {(sub || lesson.locked || lesson.conflict) && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {sub && <StatusChip tone="info" size="sm">Substitute today</StatusChip>}
                {lesson.locked && <StatusChip tone="neutral" size="sm">Locked</StatusChip>}
                {lesson.conflict && <StatusChip tone="danger" size="sm">{lesson.conflict}</StatusChip>}
              </div>
            )}
          </div>
          {actions.length > 0 && <DropdownMenuSeparator />}
          <MenuActions actions={actions} />
        </>
      )}
    </AnchoredMenu>
  );
}
