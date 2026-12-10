import { AlertTriangle, Archive, ListOrdered, Pencil, Plus, Scale } from "lucide-react";
import { Link } from "react-router-dom";

import { CapacityBar } from "@/components/academics/shared";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardMenu } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFormat } from "@/hooks/useFormat";
import { levelGroupLabel } from "@/lib/academics/levels";
import type { ClassView } from "@/services/academicsService";

export interface ClassActions {
  onAddSection: (cls: ClassView) => void;
  onEdit: (cls: ClassView) => void;
  onBalance: (cls: ClassView) => void;
  onRenumber: (cls: ClassView) => void;
  onArchive: (cls: ClassView) => void;
}

const SHOWN = 3;

/** One class: head counts, each section with its class teacher and seats, and what still needs setting up. */
export function ClassCard({ cls, canEdit, issues, actions }: { cls: ClassView; canEdit: boolean; issues: string[]; actions: ClassActions }) {
  const format = useFormat();
  const seats = cls.sections.reduce((n, s) => n + s.capacity, 0);
  const pct = seats ? Math.round((cls.students / seats) * 100) : 0;
  const more = cls.sections.length - SHOWN;

  return (
    <Card interactive as="article" className="flex h-full flex-col gap-4 p-card">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-title font-semibold tracking-tight text-fg">
            <Link to={`/academics/classes/${cls.id}`} className="truncate hover:text-primary">
              {cls.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-body text-fg-muted">{levelGroupLabel(cls.levelGroup)}</p>
        </div>
        {issues.length > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`${issues.length} setup ${issues.length === 1 ? "issue" : "issues"}: ${issues.join(". ")}`} className="rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <StatusChip tone="warning" className="gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                  {format.number(issues.length)} to fix
                </StatusChip>
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              {issues.slice(0, 4).map((text) => (
                <p key={text}>{text}</p>
              ))}
              {issues.length > 4 && <p>and {format.number(issues.length - 4)} more</p>}
            </TooltipContent>
          </Tooltip>
        )}
        {canEdit && (
          <CardMenu
            label={`Actions for ${cls.name}`}
            items={[
              { label: "Edit", icon: Pencil, onSelect: () => actions.onEdit(cls) },
              { label: "Balance sections", icon: Scale, onSelect: () => actions.onBalance(cls) },
              { label: "Renumber rolls", icon: ListOrdered, onSelect: () => actions.onRenumber(cls) },
              { label: "Archive", icon: Archive, tone: "danger", onSelect: () => actions.onArchive(cls) },
            ]}
          />
        )}
      </div>

      <dl className="grid grid-cols-3 divide-x divide-border/60 rounded-tile bg-surface-muted py-3">
        {[
          { label: "Students", value: format.number(cls.students) },
          { label: "Sections", value: format.number(cls.sections.length) },
          { label: "Seats used", value: seats ? `${pct}%` : "—" },
        ].map((s) => (
          <div key={s.label} className="px-3 text-center">
            <dt className="text-xs text-fg-muted">{s.label}</dt>
            <dd className="text-lg font-semibold tabular text-fg">{s.value}</dd>
          </div>
        ))}
      </dl>

      {cls.streams.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {cls.streams.map((s) => (
            <StatusChip key={s.id} tone="info" size="sm">
              {s.name}
            </StatusChip>
          ))}
        </div>
      )}

      {cls.sections.length ? (
        <ul className="space-y-1" aria-label={`Sections of ${cls.name}`}>
          {cls.sections.slice(0, SHOWN).map((s) => (
            <li key={s.id}>
              <Link
                to={`/academics/classes/${s.classId}/sections/${s.id}`}
                className="flex items-center gap-3 rounded-control px-2 py-1.5 transition-colors duration-fast hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-sm font-semibold text-primary-dark dark:text-fg">{s.name}</span>
                <span className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                  {s.classTeacher ? (
                    <>
                      <PersonAvatar name={s.classTeacher.name} src={s.classTeacher.photoUrl ?? undefined} size="xs" />
                      <span className="truncate text-fg">{s.classTeacher.name}</span>
                    </>
                  ) : (
                    <span className="text-warning">No class teacher</span>
                  )}
                </span>
                <span className="w-20 shrink-0">
                  <span className="block text-right text-xs tabular text-fg-muted">
                    {format.number(s.students)}/{format.number(s.capacity)}
                  </span>
                  <CapacityBar students={s.students} capacity={s.capacity} size="xs" className="mt-1" />
                </span>
              </Link>
            </li>
          ))}
          {more > 0 && (
            <li>
              <Link to={`/academics/classes/${cls.id}`} className="block px-2 py-1 text-xs font-medium text-primary hover:underline">
                +{format.number(more)} more {more === 1 ? "section" : "sections"}
              </Link>
            </li>
          )}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">No sections yet.</p>
      )}

      <div className="mt-auto flex items-center justify-end gap-2 border-t border-border/60 pt-4">
        <Button asChild variant="outline" size="sm" shape="pill">
          <Link to={`/academics/classes/${cls.id}`}>Open</Link>
        </Button>
        {canEdit && (
          <Button variant="soft" size="sm" shape="pill" onClick={() => actions.onAddSection(cls)}>
            <Plus aria-hidden /> Section
          </Button>
        )}
      </div>
    </Card>
  );
}
