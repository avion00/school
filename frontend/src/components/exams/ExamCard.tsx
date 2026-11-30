import { Archive, ArrowRight, CalendarDays, Check, CheckCircle2, Clock, Copy, FileText, Hourglass, Info, Lock, PenLine, Pencil, Trash2, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardMenu, type CardMenuItem } from "@/components/ui/card";
import { IconTile } from "@/components/ui/IconTile";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { Stepper } from "@/components/ui/Stepper";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ExamStatus, ExamSummary, LifecycleStage } from "@/types/exam";

import { classesLabel, countdown, EXAM_STATUS, formatDay, formatRange, stageSteps } from "./meta";

const STATUS_ICON: Record<ExamStatus, LucideIcon> = {
  draft: Clock,
  planned: Clock,
  "in-preparation": Clock,
  "in-progress": Clock,
  marking: PenLine,
  "results-published": CheckCircle2,
  archived: Lock,
};

/** Setup opens on the first of the month before the exam month. */
const setupOpens = (start: string) => {
  const d = parseIsoDay(start);
  return isoDay(new Date(d.getFullYear(), d.getMonth() - 1, 1));
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular text-fg">{value}</dd>
    </div>
  );
}

/**
 * One terminal exam: status, dates, countdown, a lifecycle bar (solid once the
 * results are out, segmented while it is being prepared, empty while planned),
 * the numbers that matter at its stage and the next action. The current exam is
 * emphasised.
 */
export function ExamCard({
  summary,
  stages,
  onEdit,
  onDuplicate,
  onArchive,
  onDelete,
  className,
}: {
  summary: ExamSummary;
  /** Lifecycle for the segmented bar (omit for a plain bar of progress). */
  stages?: LifecycleStage[];
  onEdit?: () => void;
  onDuplicate?: () => void;
  onArchive?: () => void;
  onDelete?: () => void;
  className?: string;
}) {
  const { exam, isCurrent, results, papers } = summary;
  const status = EXAM_STATUS[exam.status];
  const StatusIcon = STATUS_ICON[exam.status];
  const planned = exam.status === "planned" || exam.status === "draft";
  const menu: CardMenuItem[] = [
    ...(onEdit ? [{ label: "Edit", icon: Pencil, onSelect: onEdit }] : []),
    ...(onDuplicate ? [{ label: "Duplicate", icon: Copy, onSelect: onDuplicate }] : []),
    ...(onArchive ? [{ label: "Archive", icon: Archive, onSelect: onArchive }] : []),
    ...(onDelete ? [{ label: "Delete", icon: Trash2, onSelect: onDelete, tone: "danger" as const }] : []),
  ];
  const tone = exam.status === "results-published" ? "info" : isCurrent ? "brand" : "violet";
  const action = results
    ? { to: `/exams/${exam.id}/results`, label: "View Results" }
    : planned
      ? { to: `/exams/${exam.id}/setup`, label: "Set Up" }
      : { to: `/exams/${exam.id}/papers`, label: exam.status === "archived" ? "View" : "Manage" };
  const solid = isCurrent && !results && !planned;

  return (
    <Card interactive className={cn("flex h-full flex-col gap-3 p-card", isCurrent && "border-primary ring-1 ring-primary", className)} aria-current={isCurrent ? "true" : undefined}>
      <div className="flex items-center gap-3">
        <IconTile icon={FileText} tone={tone} size="lg" round />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-title font-semibold tracking-tight text-fg">{exam.name}</h3>
          <StatusChip tone={status.tone} className="mt-1 gap-1.5">
            <StatusIcon className="h-3.5 w-3.5" aria-hidden />
            {status.label}
          </StatusChip>
        </div>
      </div>

      <dl className="space-y-1.5 text-sm">
        <div className="flex items-center gap-2 text-fg">
          <CalendarDays className="h-4 w-4 text-fg-muted" aria-hidden />
          <dt className="sr-only">Dates</dt>
          <dd>{formatRange(exam.startDate, exam.endDate, true)}</dd>
        </div>
        {summary.startsInDays !== null && !planned ? (
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Hourglass className="h-4 w-4" aria-hidden />
            <dt className="sr-only">Countdown</dt>
            <dd className="first-letter:uppercase">{countdown(summary.startsInDays)}</dd>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-fg">
            <Users className="h-4 w-4 text-fg-muted" aria-hidden />
            <dt className="sr-only">Classes</dt>
            <dd>
              {classesLabel(exam.classIds)} · {summary.sections} sections
            </dd>
          </div>
        )}
      </dl>

      <div className="py-1">
        {stages && !results && !planned ? (
          <Stepper variant="compact" steps={stageSteps(stages)} current={0} />
        ) : (
          <ProgressBar value={planned ? 0 : Math.round(summary.progress * 100)} size="xs" label={planned ? `${exam.name}: not started` : `${exam.name}: ${Math.round(summary.progress * 100)}% of its stages done`} />
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-3 border-t border-border pt-3">
        {results ? (
          <dl className="flex divide-x divide-border [&>div+div]:pl-2.5 [&>div]:pr-2.5">
            <Stat label="Pass" value={`${results.passRate}%`} />
            <Stat label="Avg GPA" value={results.avgGpa.toFixed(2)} />
          </dl>
        ) : exam.status === "archived" ? (
          <p className="text-sm text-fg-muted">Kept for reference and copying.</p>
        ) : planned ? (
          <p className="flex items-center gap-1.5 text-sm text-fg">
            Setup opens {formatDay(setupOpens(exam.startDate))}
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="About setup" className="rounded-pill text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <Info className="h-4 w-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>Set up classes, subjects and paper setters about two months before the exam.</TooltipContent>
            </Tooltip>
          </p>
        ) : (
          <dl className="flex items-stretch divide-x divide-border [&>div+div]:pl-2.5 [&>div]:pr-2.5">
            <Stat label="Papers" value={`${papers.ready} / ${papers.total}`} />
            <div className="flex items-end pb-0.5">
              <dt className="sr-only">Routine</dt>
              <dd className="flex items-center gap-1 whitespace-nowrap text-xs font-medium text-fg">
                {exam.routinePublishedAt ? (
                  <>
                    Routine Published <Check className="h-4 w-4 text-success" aria-hidden />
                  </>
                ) : (
                  <span className="text-fg-muted">Routine not published</span>
                )}
              </dd>
            </div>
          </dl>
        )}
        {/* The next step and the ⋮ menu read as one split button. */}
        <div className={cn("ml-auto flex items-center rounded-pill border", solid ? "border-primary bg-primary text-primary-foreground [&>span_button]:text-primary-foreground [&>span_button:hover]:bg-primary-dark" : "border-border bg-surface")}>
          <Button asChild size="sm" variant={solid ? "primary" : "ghost"} shape="pill" className={cn("gap-1.5 px-2.5", menu.length > 0 && "rounded-r-none")}>
            <Link to={action.to}>
              {action.label}
              {solid && <ArrowRight aria-hidden />}
            </Link>
          </Button>
          {menu.length > 0 && (
            <span className={cn("flex items-center border-l px-0.5", solid ? "border-primary-foreground/30" : "border-border")}>
              <CardMenu items={menu} label={`More actions for ${exam.name}`} />
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
