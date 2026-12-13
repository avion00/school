/**
 * Student app › one homework (`/student/homework/:id`).
 *
 * Not yet checked (image 2): Instructions beside Your Submission (by type:
 * photos with crop and order, a file, a written answer, or "Mark as done"),
 * then the Submission rules. Checked (image 3): your pages as the teacher
 * marked them, Marks, Teacher's feedback, Practice next and this term's marks
 * in the subject.
 */
import { useState } from "react";
import { AlertTriangle, ArrowLeft, BookMarked, CheckCircle2, CloudUpload, Info, Lock, MessageSquare, Pencil, RotateCcw, Undo2, WifiOff } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { Breadcrumbs, type Crumb } from "@/components/layout/Breadcrumbs";
import { PageHeader } from "@/components/layout/PageHeader";
import { HomeworkComposer, SubmitSuccess } from "@/components/student/HomeworkSubmit";
import { AttachmentRow, CheckedSubmissionCard, FeedbackCard, HomeworkMetaChips, InstructionsCard, MarksCard, PracticeNextCard, SubjectMarksCard, SubmissionRules } from "@/components/student/homework/HomeworkDetailParts";
import { PageStrip } from "@/components/student/homework/PhotoPages";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { STUDENT_TILES } from "@/config/studentApp";
import { useHomeworkComposer, type SendOutcome } from "@/hooks/student/useHomeworkComposer";
import { useStudentContext } from "@/hooks/student/useStudentApp";
import { useHomework, useMyHomework, useUnsubmitHomework } from "@/hooks/student/useStudentHomework";
import { useFormat } from "@/hooks/useFormat";
import { useOnline } from "@/hooks/useOnline";
import { useSchoolNow } from "@/hooks/useSchoolNow";
import { getPracticeNext, getSubjectHomeworkMarks } from "@/lib/student/homework";
import { isImage } from "@/lib/student/uploads";
import { cn } from "@/lib/utils";
import type { MyHomework } from "@/types/homework";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/** Phones and tablets open the full-screen camera flow for "Take photo". */
const touchFirst = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading homework" className="space-y-6 pt-1">
      <Skeleton className="h-5 w-64" />
      <Skeleton className="h-11 w-3/4" />
      <Skeleton className="h-7 w-full max-w-2xl" />
      <div className="grid gap-grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Skeleton className="h-96 rounded-card" />
        <Skeleton className="h-96 rounded-card" />
      </div>
    </div>
  );
}

export function StudentHomeworkDetailPage() {
  const { id = "" } = useParams();
  const q = useHomework(id);
  const item = q.data ?? null;

  if (q.isLoading && !item) return <DetailSkeleton />;
  if (!item)
    return (
      <div className="space-y-4 pt-2">
        <Trail crumbs={[{ label: "Homework", to: "/student/homework" }, { label: "Not found" }]} />
        <EmptyState icon={BookMarked} title="This homework isn't available" description="It may have been removed by your teacher." />
      </div>
    );
  return <Detail key={item.homework.id} item={item} />;
}

/** ← Homework / … / title */
function Trail({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <div className="flex items-center gap-3">
      <Link to="/student/homework" aria-label="Back to homework" className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-pill text-fg hover:bg-surface-muted", focusRing)}>
        <ArrowLeft className="h-5 w-5" />
      </Link>
      <Breadcrumbs items={crumbs} className="min-w-0 text-base [&_li]:truncate" />
    </div>
  );
}

function Banner({ tone, icon: Icon, children, action }: { tone: "danger" | "warning" | "info" | "neutral"; icon: typeof Lock; children: React.ReactNode; action?: React.ReactNode }) {
  const cls = { danger: "border-danger/30 bg-danger-soft", warning: "border-warning/30 bg-warning-soft", info: "border-info/30 bg-info-soft", neutral: "border-border bg-surface-muted" }[tone];
  return (
    <div role="note" className={cn("flex flex-col gap-3 rounded-card border p-4 text-base text-fg sm:flex-row sm:items-center", cls)}>
      <Icon aria-hidden className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

function Detail({ item }: { item: MyHomework }) {
  const ctx = useStudentContext();
  const now = useSchoolNow(60_000);
  const list = useMyHomework();
  const hw = item.homework;
  const checked = item.state === "checked";
  // "Ask teacher" needs the student Messages page, which isn't built yet.
  const canAsk = ctx.features.messages && !!STUDENT_TILES.find((t) => t.id === "messages")?.built;
  const crumbs: Crumb[] = [{ label: "Homework", to: "/student/homework" }, ...(checked ? [{ label: "Checked", to: "/student/homework?tab=checked" }] : []), { label: hw.title }];

  return (
    <div className={cn("space-y-6 pb-10", ctx.mode === "junior" && "text-base")}>
      <div className="space-y-3">
        <Trail crumbs={crumbs} />
        <PageHeader
          size="display"
          title={hw.title}
          description={<HomeworkMetaChips item={item} now={now} />}
          descriptionBelow
          actions={
            canAsk ? (
              <Button asChild variant="outline" size="lg" className="rounded-pill">
                <Link to={`/student/messages?to=${item.teacher?.id ?? ""}&about=${hw.id}`}>
                  <MessageSquare className="h-5 w-5" /> Ask teacher
                </Link>
              </Button>
            ) : undefined
          }
        />
      </div>
      {checked ? <CheckedView item={item} list={list.data ?? []} /> : <SubmitView item={item} />}
    </div>
  );
}

/* ── Checked (image 3) ────────────────────────────────────────────────── */

function CheckedView({ item, list }: { item: MyHomework; list: MyHomework[] }) {
  const ctx = useStudentContext();
  const junior = ctx.mode === "junior";
  const sub = item.submission;
  const marks = sub?.marks ?? null;
  const max = item.homework.maxMarks;
  const term = getSubjectHomeworkMarks(list, item.subject.id);
  return (
    <>
      <div className="grid grid-cols-1 items-start gap-grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <CheckedSubmissionCard item={item} />
        <div className="space-y-grid">
          {marks !== null && max ? (
            <MarksCard marks={marks} max={max} average={junior ? null : item.classAverage} />
          ) : (
            <Card className="flex items-center gap-3 p-card text-base text-fg">
              <CheckCircle2 aria-hidden className="h-6 w-6 text-success" /> Checked by your teacher
            </Card>
          )}
          <FeedbackCard item={item} />
          <PracticeNextCard items={getPracticeNext(item, list)} />
        </div>
      </div>
      {!junior && <SubjectMarksCard subject={item.subject.name} points={term.points} average={term.average} currentId={item.homework.id} />}
    </>
  );
}

/* ── Not yet checked (image 2) ────────────────────────────────────────── */

function SubmitView({ item }: { item: MyHomework }) {
  const format = useFormat();
  const hw = item.homework;
  const sub = item.submission;
  return (
    <>
      {item.state === "returned" && (
        <Banner
          tone="danger"
          icon={RotateCcw}
          action={
            <Button variant="outline" size="lg" className="rounded-pill" onClick={() => document.getElementById("your-submission")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Resubmit
            </Button>
          }
        >
          <p className="font-semibold">Your teacher sent this back for correction.</p>
          {sub?.feedback && <p className="mt-0.5">“{sub.feedback}”</p>}
        </Banner>
      )}
      {item.state === "late-open" && (
        <Banner tone="warning" icon={AlertTriangle}>
          The due time has passed. You can still send it {hw.lateUntil ? `until ${format.dateTime(hw.lateUntil)}` : "for now"}; it will be marked <b>Late</b>.
        </Banner>
      )}
      <div className="grid grid-cols-1 items-start gap-grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <InstructionsCard item={item} />
        <YourSubmission item={item} />
      </div>
      <SubmissionRules item={item} />
    </>
  );
}

function YourSubmission({ item }: { item: MyHomework }) {
  const format = useFormat();
  const online = useOnline();
  const navigate = useNavigate();
  const ctx = useStudentContext();
  const hw = item.homework;
  const sub = item.submission;
  const composer = useHomeworkComposer(item);
  const unsubmit = useUnsubmitHomework(hw.id);
  const [editing, setEditing] = useState(false);
  const [success, setSuccess] = useState<SendOutcome | null>(null);
  const [confirmUndo, setConfirmUndo] = useState(false);

  const sent = item.state === "submitted" || item.state === "late";
  const closed = item.state === "closed" || item.state === "overdue";
  const composing = !closed && ((item.canSubmit && !sent) || editing);
  const waiting = !!composer.queuedId && !sent;

  const send = () =>
    composer.send((o) => {
      setEditing(false);
      setSuccess(o);
    });

  const helper = item.state === "returned" ? "Your teacher will check it again." : item.state === "late-open" ? "It will be marked Late." : `You can edit until the due time (${format.time(hw.dueAt)}).`;

  return (
    <Card as="section" id="your-submission" title="Your Submission" icon={CloudUpload} iconStyle="tile" className="scroll-mt-24">
      <div className="space-y-5" aria-live="polite">
        {success && <SubmitSuccess late={success.late} queued={success.queued} />}

        {waiting && !success && (
          <p className="flex items-start gap-2 rounded-tile bg-info-soft px-4 py-3 text-sm text-fg">
            <WifiOff aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Saved as draft — will send automatically when you're online.
          </p>
        )}

        {closed && (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <Lock aria-hidden className="h-8 w-8 text-fg-muted" />
            <p className="text-base font-semibold text-fg">Submission closed</p>
            <p className="max-w-xs text-sm text-fg-muted">The late window has ended. Talk to your teacher if you still want to hand this in.</p>
          </div>
        )}

        {sent && !editing && (
          <div className="space-y-4">
            {!success && (
              <p className="flex items-center gap-2 text-base font-semibold text-fg">
                <CheckCircle2 aria-hidden className="h-5 w-5 text-success" />
                {item.state === "late" ? "Submitted late" : "Submitted on time ✓"}
                {sub?.submittedAt && <span className="font-normal text-fg-muted">· {format.dateTime(sub.submittedAt)}</span>}
              </p>
            )}
            <SentPreview item={item} />
            <p className="text-sm text-fg-muted">Waiting for your teacher to check it.</p>
            {(item.canSubmit || item.canUnsubmit) && (
              <div className="flex flex-wrap gap-2">
                {item.canSubmit && (
                  <Button variant="outline" size="lg" className="rounded-pill" onClick={() => (setEditing(true), setSuccess(null))}>
                    <Pencil className="h-4 w-4" /> Edit
                  </Button>
                )}
                {item.canUnsubmit && (
                  <Button variant="ghost" size="lg" className="rounded-pill" onClick={() => setConfirmUndo(true)}>
                    <Undo2 className="h-4 w-4" /> Unsubmit
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {composing && (
          <>
            <HomeworkComposer
              item={item}
              value={composer.value}
              onChange={composer.change}
              savedAt={composer.savedAt}
              onError={(m) => toast.error(m)}
              busy={composer.busy}
              setBusy={composer.setBusy}
              onTakePhoto={touchFirst() ? () => navigate(`/student/homework/${hw.id}/submit`) : undefined}
            />
            <div className="space-y-2">
              <label htmlFor="hw-note" className="text-base font-medium text-fg">
                Add a note for your teacher (optional)
              </label>
              <Input id="hw-note" value={composer.value.note} onChange={(e) => composer.change({ ...composer.value, note: e.target.value })} placeholder="Anything your teacher should know?" className="h-12 text-base" maxLength={300} />
            </div>
            <div className="space-y-2">
              <div className="flex gap-2">
                {editing && (
                  <Button variant="outline" size="xl" className="h-14 rounded-pill" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                )}
                <Button variant="primary" size="xl" className={cn("h-14 flex-1 rounded-pill text-base", ctx.mode === "junior" && "text-lg")} disabled={!composer.ready || composer.sending} onClick={send}>
                  {composer.sending ? "Sending…" : hw.submissionType === "none" ? "Mark as done" : !online ? "Save and send later" : item.state === "returned" ? "Resubmit homework" : "Submit homework"}
                </Button>
              </div>
              <p className="flex items-center justify-center gap-2 text-sm text-fg-muted">
                <Info aria-hidden className="h-4 w-4" /> {online ? helper : "You're offline. It will send by itself when you're back online."}
              </p>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmUndo}
        onOpenChange={setConfirmUndo}
        title="Take this homework back?"
        description="Your teacher won't see it until you send it again. You can do that until the due time."
        confirmLabel="Unsubmit"
        loading={unsubmit.isPending}
        onConfirm={() =>
          unsubmit.mutate(undefined, {
            onSuccess: () => {
              setConfirmUndo(false);
              setSuccess(null);
              toast.success("Taken back. Send it again when it's ready.");
            },
            onError: (e) => toast.error(errorText(e)),
          })
        }
      />
    </Card>
  );
}

/** What was sent: pages (read-only strip), the written answer or the files, and the note. */
function SentPreview({ item }: { item: MyHomework }) {
  const sub = item.submission;
  if (!sub) return null;
  const pages = sub.files.filter(isImage);
  const others = sub.files.filter((f) => !isImage(f));
  return (
    <div className="space-y-3">
      {pages.length > 0 && <PageStrip files={pages} readOnly />}
      {sub.text && <blockquote className="whitespace-pre-wrap rounded-tile bg-surface-muted p-4 text-base leading-relaxed text-fg">{sub.text}</blockquote>}
      {others.length > 0 && (
        <ul className="space-y-2">
          {others.map((f) => (
            <AttachmentRow key={f.id} file={f} />
          ))}
        </ul>
      )}
      {item.homework.submissionType === "none" && <p className="text-base text-fg">Marked as done.</p>}
      {sub.note && <p className="text-sm text-fg-muted">Your note: “{sub.note}”</p>}
    </div>
  );
}
