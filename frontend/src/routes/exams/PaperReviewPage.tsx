import { useMemo, useState } from "react";
import { Check, Lock, Pencil, RefreshCw, Save, X } from "lucide-react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

import { withTwoStep } from "@/components/access/twoStep";
import { AiRobot } from "@/components/ai/AiRobot";
import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { DocumentViewer, type DocumentPin } from "@/components/exams/DocumentViewer";
import { ExamPage } from "@/components/exams/ExamPage";
import { formatStamp, PAPER_STATUS } from "@/components/exams/meta";
import { PaperEditor } from "@/components/exams/PaperEditor";
import { BlueprintCard, ChecklistCard, CommentThread } from "@/components/exams/PaperPanels";
import { VersionHistoryDrawer, type VersionRow } from "@/components/timetable/VersionHistoryDrawer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useAddComment, useApprovePaper, usePaper, usePaperReview, useReopenPaper, useReplyComment, useRequestRedo, useResolveComment, useUpdatePaper } from "@/hooks/exams/useExamWorkflows";
import { cn } from "@/lib/utils";
import type { AIInsight } from "@/types/ai";
import type { PaperContent, PaperDetail } from "@/types/exam";
import { schoolName } from "@/services/branding";
import { RecordHistory } from "@/components/audit/RecordHistory";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
/** Dot colour of an AI finding. */
const DOT: Record<string, string> = { alert: "bg-warning", lightbulb: "bg-info", chart: "bg-warning", trophy: "bg-success" };

/** Exams › Question Papers › one paper (design image 8). */
export function PaperReviewPage() {
  const { examId = "", paperId = "" } = useParams();
  const q = usePaper(examId, paperId);
  if (q.isPending) return <PageSkeleton variant="detail" />;
  if (q.isError || !q.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void q.refetch()} />
      </Card>
    );
  return <Review key={q.data.paper.id} detail={q.data} />;
}

function Review({ detail }: { detail: PaperDetail }) {
  const { paper, exam } = detail;
  const [editing, setEditing] = useState<PaperContent | null>(null);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [dialog, setDialog] = useState<"redo" | "approve" | "unlock" | null>(null);
  const [note, setNote] = useState("");
  const [redoQ, setRedoQ] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const review = usePaperReview(paper.id, paper.version);
  const approve = useApprovePaper();
  const redo = useRequestRedo();
  const reopen = useReopenPaper();
  const update = useUpdatePaper();
  const addComment = useAddComment();
  const reply = useReplyComment();
  const resolve = useResolveComment();

  const goTo = (id: string) => setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
  const questions = useMemo(() => (paper.content?.sections ?? []).flatMap((s) => s.questions), [paper.content]);
  const numbers = useMemo(() => questions.map((q) => ({ id: q.id, number: q.number })), [questions]);
  /* Margin pins: comments first, then what the checklist failed. */
  const pins = useMemo(() => {
    const m = new Map<string, DocumentPin>();
    const number = (id: string) => questions.find((q) => q.id === id)?.number;
    for (const c of paper.comments) if (c.questionId && !m.has(c.questionId)) m.set(c.questionId, { n: m.size + 1, tone: "comment", label: `Comment on question ${number(c.questionId)}: ${c.text}` });
    for (const i of detail.check?.items ?? []) if (!i.ok && i.questionId && !m.has(i.questionId)) m.set(i.questionId, { n: m.size + 1, tone: "finding", label: i.label });
    return m;
  }, [paper.comments, detail.check, questions]);
  const findings = useMemo(() => new Set([...(detail.check?.outOfSyllabus ?? []).map((x) => x.questionId), ...(detail.check?.similar ?? []).map((x) => x.questionId), ...(detail.check?.items ?? []).flatMap((i) => (i.questionId && !i.ok ? [i.questionId] : []))]), [detail.check]);
  const previous = paper.versions.length > 1 ? paper.versions[paper.versions.length - 2] : null;
  const setter = detail.setter?.name.replace(/^(Mr|Ms|Mrs|Dr)\.\s+/, "") ?? "—";
  const submittedAt = paper.versions.at(-1)?.at;
  const canDecide = paper.status === "submitted";
  const subject = `${detail.subject.fullName ?? detail.subject.name}${paper.isPractical ? " (Practical)" : ""}`;
  const versions: VersionRow[] = [...paper.versions].reverse().map((v) => ({
    id: `v${v.version}`,
    number: v.version,
    status: v.version === paper.version ? (paper.status === "approved" ? "published" : "draft") : "archived",
    createdAt: v.at,
    createdBy: setter,
    publishedAt: v.at,
    note: v.note,
    restorable: false,
  }));

  /* The checklist already lists mark mismatches; the AI card keeps its own findings. */
  const insights = (review.data ?? []).filter((i) => i.id !== "mismatch");
  const target = (i: AIInsight) => i.action?.payload?.questionId ?? (i.id === "diff" ? questions.find((q) => q.difficulty === "hard")?.id : undefined);

  const saveEdit = () => {
    if (!editing) return;
    update.mutate({ id: paper.id, content: editing, note: "Edited in review" }, { onSuccess: () => (setEditing(null), toast.success(`Saved as version ${paper.version + 1}.`)), onError: (e) => toast.error(errorText(e)) });
  };

  return (
    <ExamPage
      title={`${detail.classLabel} · ${subject}`}
      crumbs={[{ label: "Question Papers", to: `/exams/${exam.id}/papers` }, { label: `${detail.classLabel} ${subject}` }]}
      description={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Set by {setter}
            {submittedAt ? ` · submitted ${formatStamp(submittedAt)}` : ` · due ${formatStamp(`${paper.deadline}T17:00:00`)}`}
          </span>
          {paper.version > 0 && (
            <button type="button" onClick={() => setHistoryOpen(true)} className="rounded-sm underline decoration-dotted underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60" title="Version history">
              · Version {paper.version}
            </button>
          )}
          <StatusChip tone={PAPER_STATUS[paper.status].tone} dot>
            {PAPER_STATUS[paper.status].label}
          </StatusChip>
          {paper.locked && (
            <StatusChip tone="exam-locked" className="gap-1">
              <Lock className="h-3 w-3" aria-hidden />
              Locked
            </StatusChip>
          )}
        </span>
      }
      actions={
        editing ? (
          <>
            <Button variant="outline" size="lg" shape="pill" onClick={() => setEditing(null)}>
              <X aria-hidden />
              Cancel
            </Button>
            <Button permission="exams.edit" size="lg" shape="pill" loading={update.isPending} onClick={saveEdit}>
              <Save aria-hidden />
              Save as v{paper.version + 1}
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" size="lg" shape="pill" disabled={!canDecide} onClick={() => (setNote(""), setRedoQ(null), setDialog("redo"))}>
              <RefreshCw aria-hidden />
              Request Redo
            </Button>
            {paper.locked ? (
              <Button permission="exams.edit-after-lock" variant="outline" size="lg" shape="pill" onClick={() => (setNote(""), setDialog("unlock"))}>
                <Lock aria-hidden />
                Unlock
              </Button>
            ) : (
              <Button permission="exams.edit" variant="outline" size="lg" shape="pill" disabled={!paper.content || paper.status === "approved"} onClick={() => paper.content && setEditing(structuredClone(paper.content))}>
                <Pencil aria-hidden />
                Edit
              </Button>
            )}
            <Button permission="exams.approve" size="lg" shape="pill" disabled={!canDecide} onClick={() => setDialog("approve")}>
              <Check aria-hidden />
              Approve Paper
            </Button>
          </>
        )
      }
    >
      {!paper.content ? (
        <Card className="p-card">
          <EmptyState icon={Pencil} title="Not submitted yet" description={`${setter} hasn't started this paper. Send a reminder from the board.`} />
        </Card>
      ) : (
        <Stagger className="grid items-start gap-grid min-[1360px]:grid-cols-[minmax(0,10fr)_minmax(0,9fr)]">
          <StaggerItem className="min-w-0">
            <Card className="min-w-0 p-3">
              {editing ? (
                <PaperEditor content={editing} chapters={detail.chapters} fullMarks={(paper.isPractical ? detail.setup?.practicalFM : detail.setup?.theoryFM) ?? editing.header.fullMarks} onChange={setEditing} />
              ) : (
                <DocumentViewer
                  content={paper.content}
                  compareWith={previous?.content}
                  compareLabel={previous ? `v${previous.version}` : undefined}
                  pins={pins}
                  findings={findings}
                  focus={focus}
                  onPinClick={goTo}
                  watermark={detail.security.watermark ? schoolName() : undefined}
                />
              )}
            </Card>
          </StaggerItem>
          <StaggerItem className="min-w-0 space-y-grid">
            {detail.check && (
              <div className="grid gap-grid md:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]">
                <ChecklistCard check={detail.check} onGoTo={goTo} />
                <BlueprintCard check={detail.check} />
              </div>
            )}
            <AIInsightCard
              title="AI Review"
              headerAction={<span />}
              rowAppearance="plain"
              illustration={<AiRobot />}
              loading={review.isPending}
              error={review.isError ? { onRetry: () => void review.refetch() } : undefined}
              bodyClassName="gap-card-body"
              items={insights.map((i) => {
                const id = target(i);
                return {
                  id: i.id,
                  leading: <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-pill", DOT[i.icon] ?? "bg-ai")} />,
                  text: i.text,
                  actionLabel: id ? "Go to question" : undefined,
                  onAction: id ? () => goTo(id) : undefined,
                  doneLabel: "Shown",
                };
              })}
            />
            <CommentThread
              comments={paper.comments}
              questions={numbers}
              highlight={focus?.id}
              busy={addComment.isPending || reply.isPending}
              onGoTo={goTo}
              onAdd={(text, questionId) => addComment.mutate({ id: paper.id, text, questionId }, { onError: (e) => toast.error(errorText(e)) })}
              onReply={(commentId, text) => reply.mutate({ id: paper.id, commentId, text }, { onError: (e) => toast.error(errorText(e)) })}
              onResolve={(commentId, resolved) => resolve.mutate({ id: paper.id, commentId, resolved }, { onError: (e) => toast.error(errorText(e)) })}
            />
          </StaggerItem>
        </Stagger>
      )}

      <RecordHistory module="exams" ids={[paper.id]} />

      <ConfirmDialog
        open={dialog === "approve"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Approve this paper?"
        description={detail.security.lockApproved ? "It will be locked (view only). Printing stays in the school office." : "The setter is notified."}
        confirmLabel="Approve"
        loading={approve.isPending}
        onConfirm={() => withTwoStep("exams.approve", () => approve.mutate({ examId: exam.id, id: paper.id }, { onSuccess: () => (setDialog(null), toast.success("Paper approved.")), onError: (e) => toast.error(errorText(e)) }))}
      />
      <ConfirmDialog
        open={dialog === "redo" || dialog === "unlock"}
        onOpenChange={(o) => !o && setDialog(null)}
        variant={dialog === "unlock" ? "danger" : "default"}
        title={dialog === "unlock" ? "Unlock this paper?" : "Request a redo"}
        description={dialog === "unlock" ? "It goes back to review and the unlock is recorded in the access log." : `${setter} gets your comment and a notification.`}
        confirmLabel={dialog === "unlock" ? "Unlock" : "Request redo"}
        loading={redo.isPending || reopen.isPending}
        onConfirm={() => {
          if (dialog === "redo") {
            if (!note.trim()) return toast.error("Say what needs to change.");
            redo.mutate({ examId: exam.id, id: paper.id, text: note, questionId: redoQ }, { onSuccess: () => (setDialog(null), toast.success("Redo requested.")), onError: (e) => toast.error(errorText(e)) });
          } else {
            withTwoStep("exams.edit-after-lock", () => reopen.mutate({ examId: exam.id, id: paper.id, reason: note }, { onSuccess: () => (setDialog(null), toast.success("Paper unlocked.")), onError: (e) => toast.error(errorText(e)) }));
          }
        }}
      >
        <label htmlFor="review-note" className="text-sm font-medium text-fg">
          {dialog === "unlock" ? "Reason" : "What needs to change? (required)"}
        </label>
        <Textarea id="review-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        {dialog === "redo" && findings.size > 0 && (
          <p className="text-xs text-fg-muted">
            Pin it to:{" "}
            {[...findings].slice(0, 4).map((id) => (
              <button key={id} type="button" aria-pressed={redoQ === id} className={cn("mr-2 font-medium", redoQ === id ? "text-primary underline" : "text-fg")} onClick={() => setRedoQ(redoQ === id ? null : id)}>
                Q{questions.find((q) => q.id === id)?.number}
              </button>
            ))}
          </p>
        )}
      </ConfirmDialog>
      <VersionHistoryDrawer open={historyOpen} onOpenChange={setHistoryOpen} versions={versions} onRestore={() => undefined} description={`${paper.history.length} ${paper.history.length === 1 ? "event" : "events"} · latest: ${paper.history[0]?.text ?? "—"}`} />
    </ExamPage>
  );
}
