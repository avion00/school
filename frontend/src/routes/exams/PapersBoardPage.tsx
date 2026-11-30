import { useState } from "react";
import { ArrowRight, CheckCircle2, Clock, FileText, Send, Settings, ShieldCheck, Sparkles, X } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { AiRobot } from "@/components/ai/AiRobot";
import { ExamPage } from "@/components/exams/ExamPage";
import { ExamSwitcher } from "@/components/exams/ExamSwitcher";
import { formatDay, formatStamp, PAPER_STATUS } from "@/components/exams/meta";
import { PaperCard } from "@/components/exams/PaperCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { KanbanBoard, type KanbanColumnDef } from "@/components/ui/KanbanBoard";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useApprovePaper, usePaperBoard, useRemindPapers, useReopenPaper, useRequestRedo, useSavePaperSettings, useSimulateSubmission } from "@/hooks/exams/useExamWorkflows";
import { useUrlState } from "@/hooks/useUrlState";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { PaperBoard, PaperCardView, PaperSecurity, PaperStatus } from "@/types/exam";

const dot = (cls: string) => <span aria-hidden className={cn("h-3 w-3 shrink-0 rounded-pill", cls)} />;

const COLUMNS: KanbanColumnDef<PaperStatus>[] = [
  { id: "not-started", title: "Not Started", tone: "exam-draft", icon: dot("bg-fg-muted/60"), headerClassName: "bg-surface-muted", bodyClassName: "bg-surface-muted/40" },
  { id: "drafting", title: "Drafting", tone: "exam-in-progress", icon: dot("bg-info"), headerClassName: "bg-info-soft", bodyClassName: "bg-info-soft/30" },
  { id: "submitted", title: "Submitted — Review", tone: "exam-pending-review", icon: dot("bg-warning"), headerClassName: "bg-warning-soft", bodyClassName: "bg-warning-soft/30" },
  { id: "redo", title: "Redo Requested", tone: "exam-redo", icon: dot("bg-danger"), headerClassName: "bg-danger-soft", bodyClassName: "bg-danger-soft/30" },
  { id: "approved", title: "Approved", tone: "exam-approved", icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />, headerClassName: "bg-success-soft", bodyClassName: "bg-success-soft/30" },
];

/** Progress bar segments and legend, in the order they fill. */
const PROGRESS: { id: PaperStatus; label: string; fill: string }[] = [
  { id: "approved", label: "Approved", fill: "bg-exam-approved" },
  { id: "submitted", label: "In Review", fill: "bg-warning" },
  { id: "redo", label: "Redo", fill: "bg-exam-redo" },
  { id: "drafting", label: "Drafting", fill: "bg-exam-in-progress" },
  { id: "not-started", label: "Not Started", fill: "bg-hatch" },
];

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");

/** Exams › Question Papers (design image 7). */
export function PapersBoardPage() {
  const { examId = "" } = useParams();
  const board = usePaperBoard(examId);
  if (board.isPending) return <PageSkeleton variant="list" />;
  if (board.isError || !board.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void board.refetch()} />
      </Card>
    );
  return <Board board={board.data} />;
}

function Board({ board }: { board: PaperBoard }) {
  const navigate = useNavigate();
  const examId = board.exam.id;
  const [url, setUrl] = useUrlState({ status: "", ids: "" });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pending, setPending] = useState<{ kind: "approve" | "redo" | "reopen"; card: PaperCardView } | null>(null);
  const [note, setNote] = useState("");
  const approve = useApprovePaper();
  const redo = useRequestRedo();
  const reopen = useReopenPaper();
  const remind = useRemindPapers();
  const simulate = useSimulateSubmission();
  const save = useSavePaperSettings();

  const ids = url.ids ? url.ids.split(",") : null;
  const cards = board.cards.filter((c) => (ids ? ids.includes(c.id) : url.status === "overdue" ? c.overdue : url.status ? c.status === url.status : true));
  const total = board.cards.length;
  const filterLabel = ids ? "AI findings" : url.status === "overdue" ? "Overdue" : url.status ? PAPER_STATUS[url.status as PaperStatus]?.label : null;
  const label = (c: PaperCardView) => `${c.subject.name} · ${c.classLabel}`;

  const onMove = (card: PaperCardView, to: PaperStatus) => {
    setNote("");
    if (to === "approved") setPending({ kind: "approve", card });
    else if (to === "redo") setPending({ kind: "redo", card });
    else if (card.status === "approved" && to === "submitted") setPending({ kind: "reopen", card });
  };
  const confirm = () => {
    if (!pending) return;
    const { kind, card } = pending;
    const failed = (e: unknown) => toast.error(errorText(e));
    if (kind === "approve") approve.mutate({ examId, id: card.id }, { onError: failed, onSuccess: () => (setPending(null), toast.success(`${label(card)} approved${board.security.lockApproved ? " and locked" : ""}.`)) });
    if (kind === "redo") redo.mutate({ examId, id: card.id, text: note }, { onError: failed, onSuccess: () => (setPending(null), toast.success(`Redo requested — ${card.setter?.name ?? "the setter"} was notified.`)) });
    if (kind === "reopen") reopen.mutate({ examId, id: card.id, reason: note }, { onError: failed, onSuccess: () => (setPending(null), toast.success("Paper unlocked for review. The change is logged.")) });
  };
  const flagged = [...new Set([...board.ai.totalsMismatch, ...board.ai.repeats])];

  return (
    <ExamPage
      title="Question Papers"
      description="Teachers submit, you verify — nothing reaches students without your approval."
      crumbs={[{ label: "Question Papers" }]}
      actions={
        <>
          <ExamSwitcher examId={examId} className="w-44" />
          <Button permission="exams.approve"
            variant="outline"
            size="lg"
            shape="pill"
            loading={remind.isPending}
            onClick={() => remind.mutate({ examId }, { onSuccess: (r) => toast.success(r.papers ? `Reminders sent to ${r.teachers} ${r.teachers === 1 ? "teacher" : "teachers"} (${r.papers} papers).` : "Every paper is in — no reminders needed."), onError: (e) => toast.error(errorText(e)) })}
          >
            <Send aria-hidden />
            Send Reminders
          </Button>
          <Button size="lg" shape="pill" onClick={() => setSettingsOpen(true)}>
            <Settings aria-hidden />
            Paper Settings
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <StaggerItem>
          <Card className="px-card py-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <p className="flex items-center gap-2.5 text-lg font-semibold text-fg">
                <FileText className="h-7 w-7 text-info" aria-hidden />
                {total} Papers
              </p>
              <span className="hidden h-9 w-px bg-border sm:block" aria-hidden />
              <StatusChip tone={board.daysLeft < 0 ? "danger" : board.daysLeft <= 3 ? "warning" : "neutral"} className="h-9 gap-2 px-4 text-sm">
                <Clock className="h-5 w-5" aria-hidden />
                <span className="text-fg">Deadline</span> {formatDay(board.deadline)} ({board.daysLeft < 0 ? `${-board.daysLeft} days ago` : board.daysLeft === 0 ? "today" : `${board.daysLeft} days left`})
              </StatusChip>
              <span className="hidden h-9 w-px bg-border lg:block" aria-hidden />
              <div className="min-w-[18rem] flex-1">
                <div className="flex h-3 overflow-hidden rounded-pill bg-surface-muted" role="img" aria-label={PROGRESS.map((p) => `${p.label} ${board.counts[p.id]}`).join(", ")}>
                  {PROGRESS.map((p) => (
                    <span key={p.id} className={cn("h-full transition-[flex-grow] duration-slow", p.fill)} style={{ flexGrow: board.counts[p.id], flexBasis: 0 }} />
                  ))}
                </div>
                <div role="group" aria-label="Show papers by status" className="mt-1.5 grid grid-cols-5 divide-x divide-border text-center">
                  {PROGRESS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={url.status === p.id}
                      onClick={() => setUrl({ status: url.status === p.id ? "" : p.id, ids: "" })}
                      className="rounded-sm px-1 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                    >
                      <span className="flex items-center justify-center gap-1.5 whitespace-nowrap text-xs text-fg">
                        <span aria-hidden className={cn("h-2 w-2 rounded-pill", p.id === "not-started" ? "bg-border" : p.fill)} />
                        {p.label}
                      </span>
                      <span className="block text-sm font-semibold tabular text-fg">{board.counts[p.id]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </StaggerItem>

        {filterLabel && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-fg-muted">Showing</span>
            <StatusChip tone="brand" className="gap-1">
              {filterLabel} · {cards.length}
              <button type="button" aria-label="Show all papers" className="rounded-pill hover:opacity-70" onClick={() => setUrl({ status: "", ids: "" })}>
                <X className="h-3 w-3" aria-hidden />
              </button>
            </StatusChip>
          </div>
        )}

        <StaggerItem className="min-w-0">
          {total === 0 ? (
            <Card className="p-card">
              <EmptyState icon={FileText} title="No papers for this exam" description="Papers appear when the exam's classes and subjects are set up." action={<Button shape="pill" onClick={() => navigate(`/exams/${examId}/setup`)}>Set up the exam</Button>} />
            </Card>
          ) : (
            <KanbanBoard
              label="Question papers by status"
              columns={COLUMNS}
              items={cards}
              getId={(c) => c.id}
              statusOf={(c) => c.status}
              itemLabel={label}
              canMove={(c, to) => examService.paperMoveRule(c.status, to)}
              onMove={onMove}
              limit={filterLabel ? 50 : 3}
              columnMin="13rem"
              moreLabel={(n) => `+ View all ${n} papers →`}
              menuExtras={(c) => [
                { label: "Open paper", onSelect: () => navigate(`/exams/${examId}/papers/${c.id}`) },
                ...(import.meta.env.DEV && (c.status === "not-started" || c.status === "drafting" || c.status === "redo")
                  ? [{ label: "Simulate setter submits (dev)", onSelect: () => simulate.mutate({ examId, id: c.id }, { onSuccess: () => toast.success("Simulated: the setter submitted the paper."), onError: (e) => toast.error(errorText(e)) }) }]
                  : []),
              ]}
              renderCard={(c, { dragging }) => (
                <PaperCard card={c} dragging={dragging} to={`/exams/${examId}/papers/${c.id}`} onRemind={() => remind.mutate({ examId, ids: [c.id] }, { onSuccess: () => toast.success(`Reminder sent to ${c.setter?.name ?? "the setter"}.`), onError: (e) => toast.error(errorText(e)) })} />
              )}
            />
          )}
        </StaggerItem>

        <div className="grid gap-grid min-[1360px]:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]">
          <StaggerItem>
            <SecurityCard board={board} onChange={(security) => save.mutate({ examId, deadline: board.deadline, security }, { onError: (e) => toast.error(errorText(e)) })} />
          </StaggerItem>
          <StaggerItem>
            <Card variant="ai" className="h-full p-card">
              <h3 className="flex items-center gap-2.5 text-title font-semibold text-fg">
                <Sparkles className="h-6 w-6 text-ai" aria-hidden />
                AI Check Summary
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-5">
                <AiRobot className="h-28" />
                <div className="min-w-[14rem] flex-1">
                  <p className="text-sm font-semibold text-fg">
                    {board.ai.checked} submitted {board.ai.checked === 1 ? "paper" : "papers"} checked:
                  </p>
                  <ul className="mt-2 space-y-2 text-sm text-fg">
                    {board.ai.totalsMismatch.length > 0 && (
                      <li className="flex items-center gap-2.5">
                        {dot("bg-warning")}
                        {board.ai.totalsMismatch.length} {board.ai.totalsMismatch.length === 1 ? "has a marks total" : "have marks totals"} that don't match full marks
                      </li>
                    )}
                    {board.ai.repeats.length > 0 && (
                      <li className="flex items-center gap-2.5">
                        {dot("bg-ai")}
                        {board.ai.repeats.length} {board.ai.repeats.length === 1 ? "repeats" : "repeat"} questions from past papers
                      </li>
                    )}
                    {!flagged.length && (
                      <li className="flex items-center gap-2.5">
                        {dot("bg-success")}
                        No problems found
                      </li>
                    )}
                  </ul>
                </div>
                {flagged.length > 0 && (
                  <Button variant="ai-outline" size="md" shape="pill" onClick={() => setUrl({ ids: flagged.join(","), status: "" })}>
                    Show papers
                    <ArrowRight aria-hidden />
                  </Button>
                )}
              </div>
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <SettingsDrawer open={settingsOpen} onOpenChange={setSettingsOpen} board={board} saving={save.isPending} onSave={(deadline, security) => save.mutate({ examId, deadline, security }, { onSuccess: () => (setSettingsOpen(false), toast.success("Paper settings saved.")), onError: (e) => toast.error(errorText(e)) })} />

      <ConfirmDialog
        open={pending?.kind === "approve"}
        onOpenChange={(o) => !o && setPending(null)}
        title={`Approve ${pending ? label(pending.card) : ""}?`}
        description={board.security.lockApproved ? "The paper is locked (view only) once approved. You can unlock it later with a reason." : "The setter is notified."}
        confirmLabel="Approve"
        loading={approve.isPending}
        onConfirm={confirm}
      />
      <ConfirmDialog
        open={pending?.kind === "redo" || pending?.kind === "reopen"}
        onOpenChange={(o) => !o && setPending(null)}
        variant={pending?.kind === "reopen" ? "danger" : "default"}
        title={pending?.kind === "reopen" ? "Unlock this approved paper?" : `Request a redo of ${pending ? label(pending.card) : ""}?`}
        description={pending?.kind === "reopen" ? "It goes back to review. The unlock is recorded in the access log." : "The setter gets your comment and a notification."}
        confirmLabel={pending?.kind === "reopen" ? "Unlock" : "Request redo"}
        loading={redo.isPending || reopen.isPending}
        onConfirm={() => {
          if (pending?.kind === "redo" && !note.trim()) {
            toast.error("Say what needs to change.");
            return;
          }
          confirm();
        }}
      >
        <label htmlFor="paper-note" className="text-sm font-medium text-fg">
          {pending?.kind === "reopen" ? "Reason" : "What needs to change? (required)"}
        </label>
        <Textarea id="paper-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={pending?.kind === "reopen" ? "Correct a typo in Q4" : "Q5 is out of the syllabus — replace it with a Chapter 4 question."} />
      </ConfirmDialog>
    </ExamPage>
  );
}

function SecurityCard({ board, onChange }: { board: PaperBoard; onChange: (s: PaperSecurity) => void }) {
  const s = board.security;
  const last = board.accessLog[0];
  return (
    <Card title="Paper Security" icon={ShieldCheck} className="h-full" bodyClassName="mt-1">
      <RuleToggleRow className="py-1.5" title="Lock approved papers (view only)" checked={s.lockApproved} onCheckedChange={(lockApproved) => onChange({ ...s, lockApproved })} />
      <RuleToggleRow className="py-1.5" title="Print only from school office" checked={s.printOnlyOffice} onCheckedChange={(printOnlyOffice) => onChange({ ...s, printOnlyOffice })} />
      <RuleToggleRow className="py-1.5" title="Watermark with school name" checked={s.watermark} onCheckedChange={(watermark) => onChange({ ...s, watermark })} />
      {last && (
        <p className="mt-2 flex items-center gap-2 text-xs text-fg">
          <Clock className="h-4 w-4" aria-hidden />
          Last opened by {last.by} · {formatStamp(last.at)}
        </p>
      )}
    </Card>
  );
}

function SettingsDrawer({ open, onOpenChange, board, saving, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; board: PaperBoard; saving: boolean; onSave: (deadline: string, security: PaperSecurity) => void }) {
  const [deadline, setDeadline] = useState(board.deadline);
  const [security, setSecurity] = useState(board.security);
  // Start from the saved settings every time the drawer opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDeadline(board.deadline);
      setSecurity(board.security);
    }
  }
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Paper Settings"
      description={board.exam.name}
      widthClassName="max-w-md"
      footer={
        <Button permission="exams.approve" className="w-full" shape="pill" loading={saving} onClick={() => onSave(deadline, security)}>
          Save
        </Button>
      }
    >
      <div className="space-y-5 p-5">
        <div className="space-y-1.5">
          <label htmlFor="paper-deadline" className="text-sm font-medium text-fg">
            Papers due
          </label>
          <DateInput id="paper-deadline" value={deadline} max={board.exam.startDate} onChange={(e) => setDeadline(e.target.value)} />
          <p className="text-xs text-fg-muted">Papers still on the old deadline move with it. Setters get reminders 3 days and 1 day before.</p>
        </div>
        <div>
          <p className="text-sm font-medium text-fg">Template</p>
          <p className="text-xs text-fg-muted">School header, exam name, class, subject, full and pass marks, time; groups A–D. Setters write in the structured editor, so every paper follows it.</p>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-fg">Security</p>
          <RuleToggleRow title="Lock approved papers (view only)" checked={security.lockApproved} onCheckedChange={(lockApproved) => setSecurity((s) => ({ ...s, lockApproved }))} />
          <RuleToggleRow title="Print only from school office" checked={security.printOnlyOffice} onCheckedChange={(printOnlyOffice) => setSecurity((s) => ({ ...s, printOnlyOffice }))} />
          <RuleToggleRow title="Watermark with school name" checked={security.watermark} onCheckedChange={(watermark) => setSecurity((s) => ({ ...s, watermark }))} />
        </div>
      </div>
    </Drawer>
  );
}
