/**
 * One homework (images 2 and 3): the meta chips under the title, the
 * Instructions card, the Submission rules strip, and the checked view
 * (your pages as the teacher marked them, Marks, Teacher's feedback,
 * Practice next, and this term's marks in the subject).
 */
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, Bell, BookOpen, CalendarDays, CheckCircle2, Clock, Download, ExternalLink, FileImage, FileText, ImageDown, MessageSquareText, NotebookPen, Paperclip, PlayCircle, ShieldCheck, Trophy, User } from "lucide-react";
import { Link } from "react-router-dom";

import { PillBarChart } from "@/components/charts/ColumnChart";
import { PersonAvatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { CountUp } from "@/components/ui/CountUp";
import { IconButton } from "@/components/ui/icon-button";
import { ImageViewer } from "@/components/ui/ImageViewer";
import { StatusChip } from "@/components/ui/StatusChip";
import { useFormat } from "@/hooks/useFormat";
import { formatBytes } from "@/lib/format/number";
import { daysUntil, markLabel, type PracticeItem } from "@/lib/student/homework";
import { isImage, openFile } from "@/lib/student/uploads";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { subjectDot } from "@/lib/timetable/subjectColors";
import { cn } from "@/lib/utils";
import type { HomeworkFile, MyHomework } from "@/types/homework";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/* ── Under the title ──────────────────────────────────────────────────── */

/** Subject · teacher · due (or Checked + when it was sent) · when it was set. */
export function HomeworkMetaChips({ item, now }: { item: MyHomework; now: Date }) {
  const format = useFormat();
  const hw = item.homework;
  const sub = item.submission;
  const d = daysUntil(hw.dueAt, now);
  const sent = item.state === "submitted" || item.state === "late" || item.state === "checked";
  const onTime = !!sub?.submittedAt && sub.submittedAt <= hw.dueAt;
  const due =
    item.state === "late-open" ? { text: `Overdue ${Math.max(1, -d)} ${Math.max(1, -d) === 1 ? "day" : "days"}`, tone: "danger" as const }
    : item.state === "closed" || item.state === "overdue" ? { text: "Submission closed", tone: "neutral" as const }
    : d === 0 ? { text: `Due today ${format.time(hw.dueAt)}`, tone: "warning" as const }
    : d === 1 ? { text: `Due tomorrow ${format.time(hw.dueAt)}`, tone: "info" as const }
    : { text: `Due ${format.date(hw.dueAt, { style: "weekdayDay" })}`, tone: "neutral" as const };
  return (
    <span className="flex flex-wrap items-center gap-x-5 gap-y-2 text-base text-fg">
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className={cn("h-3 w-3 rounded-pill", subjectDot(item.subject.colorIndex))} />
        {item.subject.name}
      </span>
      {item.teacher && (
        <span className="inline-flex items-center gap-2">
          <User aria-hidden className="h-4 w-4 text-fg-muted" />
          {item.teacher.name}
        </span>
      )}
      {item.state === "checked" ? (
        <StatusChip tone="success" size="md">
          <CheckCircle2 aria-hidden className="h-4 w-4" /> Checked
        </StatusChip>
      ) : item.state === "returned" ? (
        <StatusChip tone="danger" size="md">Sent back for correction</StatusChip>
      ) : sent ? (
        <StatusChip tone={item.state === "late" ? "orange" : "info"} size="md">Waiting for check</StatusChip>
      ) : (
        <StatusChip tone={due.tone} size="md">
          <Clock aria-hidden className="h-4 w-4" /> {due.text}
        </StatusChip>
      )}
      {sent && sub?.submittedAt ? (
        <span className="inline-flex items-center gap-2">
          <CalendarDays aria-hidden className="h-4 w-4 text-fg-muted" />
          Submitted {onTime ? "on time" : "late"} · {format.date(sub.submittedAt, { style: "weekdayDay" })}
        </span>
      ) : (
        <span className="inline-flex items-center gap-2">
          <CalendarDays aria-hidden className="h-4 w-4 text-fg-muted" />
          Assigned {format.date(hw.assignedAt, { style: "weekdayDay" })}
        </span>
      )}
    </span>
  );
}

/* ── Instructions ─────────────────────────────────────────────────────── */

function fileIcon(f: HomeworkFile) {
  if (isImage(f) || /\.(png|jpe?g|webp)$/i.test(f.name)) return { icon: FileImage, tone: "bg-info-soft text-info" };
  return { icon: FileText, tone: "bg-danger-soft text-danger" };
}

/** A teacher's file: type icon, "name · size", open and download. */
export function AttachmentRow({ file }: { file: HomeworkFile }) {
  const { icon: Icon, tone } = fileIcon(file);
  return (
    <li className="flex items-center gap-3 rounded-tile border border-border/60 bg-surface-muted/60 px-3 py-2.5">
      <span aria-hidden className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-control", tone)}>
        <Icon className="h-5 w-5" />
      </span>
      <button type="button" onClick={() => openFile(file)} className={cn("min-w-0 flex-1 truncate rounded-control text-left text-base text-fg hover:underline", focusRing)}>
        <span className="font-medium">{file.name}</span>
        <span className="text-fg-muted"> · {formatBytes(file.size)}</span>
      </button>
      <IconButton icon={Download} label={`Download ${file.name}`} onClick={() => openFile(file, true)} variant="ghost" />
    </li>
  );
}

export function InstructionsCard({ item }: { item: MyHomework }) {
  const hw = item.homework;
  return (
    <Card as="section" title="Instructions" icon={FileText} iconStyle="tile" className="h-full">
      <div className="space-y-6">
        <p className="whitespace-pre-wrap text-base leading-relaxed text-fg sm:text-lg">{hw.instructions}</p>
        {hw.attachments.length > 0 && (
          <div className="border-t border-border/60 pt-5">
            <h3 className="mb-3 flex items-center gap-2 text-lg font-semibold text-fg">
              <Paperclip aria-hidden className="h-5 w-5" /> Attachments
            </h3>
            <ul className="space-y-2.5">
              {hw.attachments.map((f) => (
                <AttachmentRow key={f.id} file={f} />
              ))}
            </ul>
          </div>
        )}
        {item.chapter && (
          <div className="border-t border-border/60 pt-5">
            <h3 className="mb-3 flex items-center gap-2 text-lg font-semibold text-fg">
              <BookOpen aria-hidden className="h-5 w-5" /> Linked chapter
            </h3>
            <span className="inline-flex items-center gap-3 rounded-tile bg-primary-soft px-4 py-2.5 text-base font-medium text-fg">
              <NotebookPen aria-hidden className="h-5 w-5 text-primary" />
              Chapter {item.chapter.number} · {item.chapter.title}
            </span>
          </div>
        )}
        {hw.maxMarks !== null && (
          <p className="flex items-center gap-3 text-base text-fg">
            <Trophy aria-hidden className="h-5 w-5 text-accent-gold" /> Marks: {hw.maxMarks}
          </p>
        )}
      </div>
    </Card>
  );
}

/* ── Rules ────────────────────────────────────────────────────────────── */

export function SubmissionRules({ item }: { item: MyHomework }) {
  const format = useFormat();
  const hw = item.homework;
  const late = !hw.allowLate ? "No late submissions" : hw.lateUntil ? `Late submission until ${format.date(hw.lateUntil, { style: "weekday" })} with a 'Late' mark` : "Late work is marked 'Late'";
  const rules = [
    ...(hw.submissionType === "photo" ? [{ icon: ImageDown, text: "Photos are compressed automatically" }] : []),
    { icon: Clock, text: late },
    { icon: Bell, text: "Your teacher will be notified" },
  ];
  return (
    <Card className="flex flex-col gap-3 px-card py-4 md:flex-row md:items-center md:gap-0">
      <p className="flex items-center gap-2.5 text-base font-semibold text-fg md:pr-6">
        <ShieldCheck aria-hidden className="h-6 w-6 text-success" /> Submission rules
      </p>
      <ul className="flex flex-col gap-2 md:flex-row md:flex-wrap md:gap-0">
        {rules.map((r) => (
          <li key={r.text} className="flex items-center gap-2.5 text-sm text-fg md:border-l md:border-border/60 md:px-6">
            <r.icon aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" /> {r.text}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── Checked ──────────────────────────────────────────────────────────── */

/** Your pages as the teacher marked them (or as you sent them), with your note. */
export function CheckedSubmissionCard({ item }: { item: MyHomework }) {
  const sub = item.submission;
  const [view, setView] = useState<number | null>(null);
  if (!sub) return null;
  const pages = (sub.annotatedPages?.length ? sub.annotatedPages : sub.files).filter((f) => isImage(f) && f.url);
  const marked = !!sub.annotatedPages?.length;
  const others = sub.files.filter((f) => !isImage(f));
  return (
    <Card as="section" title="Your Submission" icon={CheckCircle2} iconStyle="tile" subtitle={marked ? "Marked by your teacher" : undefined} className="h-full">
      {pages.length > 0 && (
        <>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Your pages">
            {pages.map((f, i) => (
              <li key={f.id}>
                <button type="button" onClick={() => setView(i)} aria-label={`Open page ${i + 1}${marked ? ", marked by your teacher" : ""}`} className={cn("group relative block w-full overflow-hidden rounded-tile border border-border/60 bg-surface-muted shadow-card", focusRing)}>
                  <img src={f.url!} alt="" className="aspect-[4/5] w-full object-cover transition-transform duration-slow group-hover:scale-[1.03]" />
                </button>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => setView(0)} className={cn("mt-3 inline-flex min-h-10 items-center gap-2 rounded-control text-sm font-semibold text-primary hover:underline", focusRing)}>
            <ExternalLink aria-hidden className="h-4 w-4" /> Open full size
          </button>
          <ImageViewer open={view !== null} onOpenChange={(o) => !o && setView(null)} index={view ?? 0} onIndexChange={setView} images={pages.map((f, i) => ({ src: f.url!, alt: `Page ${i + 1}`, caption: `${item.homework.title} · page ${i + 1}` }))} />
        </>
      )}
      {sub.text && <blockquote className="whitespace-pre-wrap rounded-tile bg-surface-muted p-4 text-base leading-relaxed text-fg">{sub.text}</blockquote>}
      {others.length > 0 && (
        <ul className="mt-3 space-y-2">
          {others.map((f) => (
            <AttachmentRow key={f.id} file={f} />
          ))}
        </ul>
      )}
      {sub.note && (
        <div className="mt-5 flex gap-3 border-t border-border/60 pt-5">
          <MessageSquareText aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-fg-muted" />
          <div>
            <p className="text-base font-semibold text-fg">Your note</p>
            <p className="mt-0.5 text-base text-fg">{sub.note}</p>
          </div>
        </div>
      )}
    </Card>
  );
}

/** "9 / 10 · Excellent ✓ · Class average: 7.4" on the brand card. */
export function MarksCard({ marks, max, average }: { marks: number; max: number; average: number | null }) {
  const word = markLabel(marks, max);
  return (
    <Card variant="highlighted" as="section" aria-label="Marks" className="p-card">
      <p className="flex items-center gap-2 text-lg font-medium">
        <Trophy aria-hidden className="h-6 w-6 text-accent-gold" /> Marks
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">
          <CountUp value={marks} /> <span className="text-primary-foreground/80">/ {max}</span>
        </p>
        <span aria-hidden className="hidden h-14 w-px bg-primary-foreground/30 sm:block" />
        <span className="inline-flex items-center gap-2 rounded-pill bg-primary-foreground px-5 py-2 text-base font-semibold text-primary">
          {word.label} {word.tone === "success" && <CheckCircle2 aria-hidden className="h-5 w-5" />}
        </span>
      </div>
      {average !== null && (
        <p className="mt-3 flex items-center gap-2 text-base text-primary-foreground/90">
          <BarChart3 aria-hidden className="h-5 w-5" /> Class average: {average}
        </p>
      )}
    </Card>
  );
}

export function FeedbackCard({ item }: { item: MyHomework }) {
  const format = useFormat();
  const sub = item.submission;
  if (!sub?.feedback) return null;
  const name = sub.checkedBy ?? item.teacher?.name ?? "Your teacher";
  return (
    <Card as="section" title="Teacher's Feedback" icon={MessageSquareText} iconStyle="tile">
      <figure className="flex items-start gap-3">
        <PersonAvatar name={name} src={item.teacher?.photoUrl ?? null} size="lg" />
        <div className="min-w-0 flex-1">
          <figcaption className="text-base font-semibold text-fg">{name}</figcaption>
          <blockquote className="mt-2 rounded-tile rounded-tl-none bg-primary-soft/70 px-4 py-3 text-base leading-relaxed text-fg">{sub.feedback}</blockquote>
          {sub.checkedAt && <p className="mt-2 text-sm text-fg-muted">{format.dateTime(sub.checkedAt)}</p>}
        </div>
      </figure>
    </Card>
  );
}

export function PracticeNextCard({ items }: { items: PracticeItem[] }) {
  if (!items.length) return null;
  return (
    <Card as="section" title="Practice Next" icon={BookOpen} iconStyle="tile">
      <ul className="divide-y divide-border/60">
        {items.map((x) => (
          <li key={x.id} className="flex items-center gap-3 py-2.5">
            <PlayCircle aria-hidden className="h-5 w-5 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 text-base text-fg">{x.label}</span>
            <Link to={x.to} className={cn("inline-flex min-h-9 items-center rounded-pill border border-border px-4 text-sm font-semibold text-fg transition-colors hover:border-primary/40 hover:bg-surface-muted", focusRing)}>
              Open<span className="sr-only">: {x.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The subject's last homework marks (out of 10) with the average line, and the average beside it. */
export function SubjectMarksCard({ subject, points, average, currentId }: { subject: string; points: { id: string; label: string; title: string; value: number }[]; average: number | null; currentId: string }) {
  const reduce = useReducedMotion();
  if (points.length < 2 || average === null) return null;
  const current = points.findIndex((p) => p.id === currentId);
  return (
    <Card as="section" title={`Your ${subject} homework this term`} icon={BarChart3}>
      <div className="flex flex-col gap-4 md:flex-row md:items-stretch">
        <div className="min-w-0 flex-1">
          <PillBarChart
            title={`${subject} homework marks out of 10`}
            data={points.map((p) => ({ label: p.label, value: p.value, fullLabel: p.title }))}
            max={10}
            height={190}
            valueLabels
            reference={{ value: average, label: "Average" }}
            defaultActive={current >= 0 ? current : undefined}
            formatValue={(v) => String(v)}
            tone={(d) => ((d.value ?? 0) >= average ? "primary" : "light")}
          />
        </div>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.normal, ease: EASE_OUT }}
          className="flex shrink-0 flex-row items-center justify-center gap-3 rounded-card bg-primary-soft/70 px-8 py-5 text-center md:w-44 md:flex-col md:gap-1"
        >
          <p className="text-base font-medium text-fg">Average</p>
          <p className="text-4xl font-bold tabular-nums text-primary">{average}</p>
        </motion.div>
      </div>
    </Card>
  );
}
