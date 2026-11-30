import { Bell, Check, CircleAlert, Clock, Eye, MessageSquare, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { PaperCardView } from "@/types/exam";

import { formatDay } from "./meta";

/**
 * A question paper on the board: subject strip, subject + class, setter with a
 * due / overdue / status chip, pages and the marks-total check, the AI
 * blueprint coverage once submitted, and the redo comment or a Remind button
 * where it applies. The title links to the review page.
 */
export function PaperCard({ card, to, onRemind, dragging, className }: { card: PaperCardView; to: string; onRemind?: () => void; dragging?: boolean; className?: string }) {
  const chip = card.overdue ? (
    <StatusChip tone="danger" className="h-5 gap-1 px-1.5 text-2xs">
      <Clock className="h-3 w-3" aria-hidden />
      <span className="sr-only">Overdue by </span>
      {card.overdueDays} {card.overdueDays === 1 ? "day" : "days"} late
    </StatusChip>
  ) : card.status === "approved" ? (
    <StatusChip tone="exam-approved" className="h-5 gap-1 px-1.5 text-2xs">
      <Check className="h-3 w-3" aria-hidden />
      Approved
    </StatusChip>
  ) : card.status === "submitted" ? (
    <StatusChip tone="violet" className="h-5 gap-1 px-1.5 text-2xs">
      <Eye className="h-3 w-3" aria-hidden />
      In Review
    </StatusChip>
  ) : card.status === "redo" ? null : (
    <StatusChip tone="neutral" className="h-5 px-1.5 text-2xs">
      Due {formatDay(card.deadline)}
    </StatusChip>
  );
  const name = card.setter?.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? "No setter";
  const remind = onRemind && card.overdue && (
    <Button permission="exams.approve" size="xs" variant="ai-outline" shape="pill" className="ml-auto h-5 shrink-0 gap-1 px-2 text-2xs" onPointerDown={(e) => e.stopPropagation()} onClick={onRemind} disabled={Boolean(card.remindedAt)}>
      <Bell className="h-3 w-3" aria-hidden />
      {card.remindedAt ? "Reminded" : "Remind"}
    </Button>
  );
  return (
    <article className={cn("relative overflow-hidden rounded-tile border border-border/60 bg-surface py-2 pl-3 pr-2 shadow-card transition-shadow duration-fast hover:shadow-card-hover", dragging && "opacity-40", className)}>
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", subjectDot(card.subject.colorIndex))} />
      <Link to={to} className="block truncate pr-5 text-body font-semibold text-fg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" onPointerDown={(e) => e.stopPropagation()}>
        {card.subject.fullName ?? card.subject.name} · {card.classLabel}
      </Link>
      <div className="mt-1 flex items-center gap-1.5">
        <PersonAvatar name={name} src={card.setter?.photoUrl} size="sm" />
        <span className={cn("min-w-0 flex-1 truncate text-xs", card.setter ? "text-fg" : "text-danger")} title={name}>
          {name}
        </span>
        {chip}
      </div>
      {card.status === "redo" && card.aiNote && (
        <p className="mt-1 flex items-center gap-1.5 rounded-pill bg-danger-soft px-2 py-0.5 text-2xs font-medium text-danger" title={card.aiNote}>
          <MessageSquare className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{card.aiNote}</span>
        </p>
      )}
      <div className="mt-1 flex min-h-5 items-center gap-1.5 text-xs text-fg">
        {card.pages ? <span className="whitespace-nowrap">{card.pages} pages</span> : <span className="whitespace-nowrap text-fg-muted">Not started</span>}
        {card.marksOk !== null && (
          <span className={cn("flex items-center gap-1 border-l border-border pl-1.5", !card.marksOk && "text-danger")}>
            {card.fullMarks}
            {card.marksOk ? <Check className="h-3 w-3" aria-label="Marks total matches" /> : <CircleAlert className="h-3 w-3" aria-label="Marks total doesn't match" />}
          </span>
        )}
        {remind}
        {card.coverage !== null && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="ml-auto" tabIndex={0}>
                <StatusChip tone="ai" className="h-5 gap-1 px-1.5 text-2xs">
                  <Sparkles className="h-3 w-3" aria-hidden />
                  {card.coverage}%<span className="sr-only"> blueprint coverage</span>
                </StatusChip>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              AI: covers {card.coverage}% of the chapter blueprint{card.aiNote ? ` · ${card.aiNote}` : ""}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </article>
  );
}
