import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Check, ChevronLeft, ChevronRight, Download, Eye, FileText, Minus, Pencil, Plus, Printer, QrCode, Send, Settings, Sparkles, Trophy, UsersRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { ExamPage } from "@/components/exams/ExamPage";
import { ExamSwitcher } from "@/components/exams/ExamSwitcher";
import { REPORT_TEMPLATES } from "@/components/exams/meta";
import { ReportCard, ReportCardFit } from "@/components/exams/ReportCard";
import { PrintSheet } from "@/components/print/PrintSheet";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { ListSkeleton } from "@/components/ui/ListItem";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { TemplatePicker } from "@/components/ui/TemplatePicker";
import { Textarea } from "@/components/ui/textarea";
import { useExam, useExamReference } from "@/hooks/exams/useExams";
import { useRedraftRemark, useReportCard, useReportCards, useReportSettings, useSaveReportSettings, useSendReportCards, useUpdateRemark } from "@/hooks/exams/useExamWorkflows";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { DURATION, EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { examService } from "@/services/examService";
import type { ReportCardData, ReportCardListItem, ReportCardSettings } from "@/types/exam";

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't do that. Please try again.");
/** Class the page opens on. */
const DEFAULT_SECTION = "c10-A";
const ZOOM = { min: 0.6, max: 1.6, step: 0.2 };

const STATUS: Record<ReportCardListItem["status"], { label: string; className: string }> = {
  generated: { label: "Generated", className: "text-success" },
  "remarks-pending": { label: "Remarks pending", className: "text-warning" },
  sent: { label: "Sent", className: "text-primary" },
};

/** Exams › Report Cards (design image 12). */
export function ReportCardsPage() {
  const { examId = "" } = useParams();
  const ref = useExamReference();
  const exam = useExam(examId);
  const settings = useReportSettings();
  const sections = useMemo(() => (ref.data?.classes ?? []).flatMap((c) => c.sections.map((s) => ({ ...s, classId: c.id }))), [ref.data]);
  const [url, setUrl] = useUrlState({ class: "", student: "" });
  const sectionId = url.class || (sections.some((s) => s.id === DEFAULT_SECTION) ? DEFAULT_SECTION : (sections[sections.length - 1]?.id ?? ""));

  if (ref.isPending || exam.isPending || settings.isPending) return <PageSkeleton />;
  if (ref.isError || exam.isError || !exam.data || !settings.data)
    return (
      <Card className="p-card">
        <ErrorState onRetry={() => void Promise.all([ref.refetch(), exam.refetch(), settings.refetch()])} />
      </Card>
    );
  return (
    <ReportCards
      examId={examId}
      examName={exam.data.exam.name}
      published={Boolean(exam.data.exam.resultsPublishedAt)}
      sections={sections}
      sectionId={sectionId}
      studentId={url.student}
      settings={settings.data}
      onUrl={setUrl}
    />
  );
}

function ReportCards({
  examId,
  examName,
  published,
  sections,
  sectionId,
  studentId,
  settings,
  onUrl,
}: {
  examId: string;
  examName: string;
  published: boolean;
  sections: { id: string; short: string }[];
  sectionId: string;
  studentId: string;
  settings: ReportCardSettings;
  onUrl: (p: Partial<{ class: string; student: string }>) => void;
}) {
  const list = useReportCards(examId, sectionId);
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const index = Math.max(0, rows.findIndex((r) => r.studentId === studentId));
  const current = rows[index]?.studentId ?? "";
  const card = useReportCard(examId, current);
  const save = useSaveReportSettings();
  const send = useSendReportCards();
  const { printing, print } = usePrint();
  const [selected, setSelected] = useState<string[]>([]);
  const [printData, setPrintData] = useState<ReportCardData[]>([]);
  const [confirmSend, setConfirmSend] = useState(false);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [direction, setDirection] = useState(1);

  // Selection and search belong to one class.
  useEffect(() => {
    setSelected([]);
    setQuery("");
  }, [sectionId]);

  const setSetting = (patch: Partial<ReportCardSettings>) => save.mutate({ ...settings, ...patch }, { onError: (e) => toast.error(errorText(e)) });
  const shown = rows.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()));
  const allOn = rows.length > 0 && selected.length === rows.length;
  const targets = selected.length ? selected : rows.map((r) => r.studentId);
  const sectionShort = sections.find((s) => s.id === sectionId)?.short ?? "";
  const generated = rows.filter((r) => r.status !== "remarks-pending").length;

  const open = (i: number) => {
    const next = rows[Math.max(0, Math.min(rows.length - 1, i))];
    if (!next || next.studentId === current) return;
    setDirection(i > index ? 1 : -1);
    onUrl({ student: next.studentId });
  };
  const onPreviewKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") open(index + 1);
    else if (e.key === "ArrowLeft") open(index - 1);
  };

  const printCards = (data: ReportCardData[]) => {
    if (!data.length) return toast.info("No report cards to print.");
    setPrintData(data);
    print();
  };

  return (
    <ExamPage
      title="Report Cards"
      description="Generated for every student — review, print or send to parents."
      crumbs={[{ label: "Report Cards" }]}
      actions={
        <>
          <ExamSwitcher examId={examId} className="w-40" />
          <Button permission="exams.export" variant="outline" size="lg" shape="pill" disabled={!rows.length} onClick={() => void examService.getReportCardsData(examId, targets).then(printCards, (e) => toast.error(errorText(e)))}>
            <Download aria-hidden />
            {selected.length ? `Download ${selected.length} (PDF)` : "Download All (PDF)"}
          </Button>
          <Button permission="exams.approve" size="lg" shape="pill" disabled={!rows.length || !published} onClick={() => setConfirmSend(true)}>
            <Send aria-hidden />
            Send to Parents
          </Button>
        </>
      }
    >
      {!published && (
        <Card className="flex flex-wrap items-center gap-2 border-warning/30 bg-warning-soft p-card text-sm text-fg">
          Results for {examName} aren't published yet — these are previews. Parents get report cards once results are published.
          <Link className="font-medium text-primary hover:underline" to={`/exams/${examId}/results`}>
            Open Results
          </Link>
        </Card>
      )}

      <div className="grid items-start gap-grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] min-[1360px]:grid-cols-[minmax(0,31fr)_minmax(0,60fr)_minmax(0,31fr)]">
        {/* Students */}
        <Card title="Students" icon={UsersRound} bodyClassName="flex flex-col gap-3">
          <div className="flex gap-2">
            <PremiumSelect aria-label="Class" size="pill" className="w-28 shrink-0 [&_button]:px-3" value={sectionId} onChange={(v) => onUrl({ class: v, student: "" })} options={sections.map((s) => ({ value: s.id, label: `Class ${s.short}` }))} />
            <SearchField value={query} onChange={setQuery} placeholder="Search student…" label="Search students" delay={150} className="min-w-0 flex-1 [&_input]:h-10 [&_input]:pl-10 [&_input]:pr-2" />
          </div>
          {list.isPending ? (
            <ListSkeleton rows={8} />
          ) : list.isError ? (
            <ErrorState onRetry={() => void list.refetch()} />
          ) : !rows.length ? (
            <EmptyState icon={FileText} title="No report cards" description="This class has no results in this exam yet." />
          ) : (
            <>
              <ul className="relative -mx-1 max-h-[35rem] space-y-1 overflow-y-auto px-1" aria-label={`Class ${sectionShort} report cards`}>
                {shown.map((r) => {
                  const on = r.studentId === current;
                  const status = STATUS[r.status];
                  return (
                    <li key={r.studentId} className={cn("flex items-center gap-2.5 rounded-tile px-2 py-2 transition-colors duration-fast", on ? "bg-primary-soft" : "hover:bg-surface-muted")}>
                      <Checkbox checked={selected.includes(r.studentId)} onCheckedChange={(c) => setSelected((s) => (c ? [...s, r.studentId] : s.filter((x) => x !== r.studentId)))} aria-label={`Select ${r.name}`} />
                      <button type="button" aria-current={on || undefined} onClick={() => open(rows.indexOf(r))} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                        <PersonAvatar name={r.name} src={r.photoUrl} size="md" />
                        <span className="line-clamp-2 min-w-0 flex-1 break-words text-body font-medium leading-tight text-fg">{r.name}</span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <StatusChip tone={(r.gpa ?? 0) < 2 ? "danger" : r.status === "remarks-pending" ? "warning" : "success"} className="h-5 tabular">
                            <span className="sr-only">GPA </span>
                            {r.gpa?.toFixed(1) ?? "—"}
                          </StatusChip>
                          <span className={cn("flex items-center gap-1 text-2xs font-medium", status.className)}>
                            <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />
                            {status.label}
                            {r.status !== "remarks-pending" && <Check className="h-3 w-3" aria-hidden />}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {!shown.length && <li className="py-6 text-center text-sm text-fg-muted">No student called “{query}”.</li>}
              </ul>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-tile bg-surface-muted py-2.5 text-sm font-medium text-fg">
                <Checkbox checked={allOn ? true : selected.length ? "indeterminate" : false} onCheckedChange={() => setSelected(allOn ? [] : rows.map((r) => r.studentId))} aria-label="Select all students" />
                {selected.length && !allOn ? `${selected.length} selected` : `Select all (${rows.length})`}
              </label>
            </>
          )}
        </Card>

        {/* Preview */}
        <Card className="flex min-w-0 flex-col gap-3 p-card">
          <div className="flex flex-wrap items-center gap-2">
            <Eye className="h-5 w-5 text-primary" aria-hidden />
            <h2 className="mr-auto text-title font-semibold text-fg">Preview</h2>
            <div className="flex items-center rounded-pill bg-surface-muted px-1" role="group" aria-label="Zoom">
              <IconButton icon={Minus} size="xs" label="Zoom out" disabled={zoom <= ZOOM.min} onClick={() => setZoom((z) => Math.round((z - ZOOM.step) * 10) / 10)} />
              <span className="w-11 text-center text-xs tabular text-fg" aria-live="polite">{Math.round(zoom * 100)}%</span>
              <IconButton icon={Plus} size="xs" label="Zoom in" disabled={zoom >= ZOOM.max} onClick={() => setZoom((z) => Math.round((z + ZOOM.step) * 10) / 10)} />
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Student">
              <IconButton icon={ChevronLeft} size="xs" label="Previous report card" disabled={index <= 0} onClick={() => open(index - 1)} />
              <span className="rounded-pill bg-surface-muted px-3 py-1 text-xs tabular text-fg" aria-live="polite">
                {rows.length ? index + 1 : 0} of {rows.length}
              </span>
              <IconButton icon={ChevronRight} size="xs" label="Next report card" disabled={index >= rows.length - 1} onClick={() => open(index + 1)} />
            </div>
            <IconButton icon={Printer} size="sm" variant="outline" label="Print this report card" disabled={!card.data} onClick={() => card.data && printCards([card.data])} />
            <Button permission="exams.edit" variant="ai-outline" size="sm" shape="pill" disabled={!card.data} onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              Edit remark
            </Button>
          </div>
          {!current && !list.isPending ? (
            <EmptyState icon={FileText} title="Pick a student" description="Their report card shows here." />
          ) : card.isError ? (
            <ErrorState onRetry={() => void card.refetch()} />
          ) : !card.data ? (
            <Skeleton className="mx-auto aspect-[210/297] max-h-[45rem] w-full max-w-[31.8rem] rounded-control" />
          ) : (
            <div tabIndex={0} onKeyDown={onPreviewKey} aria-label="Report card preview. Left and right arrow keys change student." className="overflow-hidden rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={card.data.student.id} initial={{ opacity: 0, x: direction * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: direction * -24 }} transition={{ duration: DURATION.fast, ease: EASE_OUT }}>
                  <ReportCardFit data={card.data} template={settings.template} display={settings} zoom={zoom} maxHeightRem={45} onEditRemark={() => setEditing(true)} />
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </Card>

        {/* Settings */}
        <Card title="Settings" icon={Settings} className="xl:col-span-2 min-[1360px]:col-span-1">
          <p className="mb-2 text-sm font-semibold text-fg">Template</p>
          {card.data ? (
            <TemplatePicker
              label="Report card template"
              className="flex-nowrap justify-between gap-1.5"
              options={REPORT_TEMPLATES}
              value={settings.template}
              onChange={(template) => setSetting({ template })}
              showLabels
              renderThumb={(id) => <ReportCard data={card.data as ReportCardData} template={id} display={settings} scale={0.115} className="shadow-none" />}
            />
          ) : (
            <Skeleton className="h-32 rounded-tile" />
          )}
          <div className="mt-3 border-y border-border">
            <RuleToggleRow icon={Trophy} iconTone="warning" title="Show rank" checked={settings.showRank} onCheckedChange={(showRank) => setSetting({ showRank })} divided={false} className="py-2" />
            <RuleToggleRow icon={UsersRound} iconTone="info" title="Show attendance" checked={settings.showAttendance} onCheckedChange={(showAttendance) => setSetting({ showAttendance })} divided={false} className="py-2" />
            <RuleToggleRow icon={BarChart3} title="Show subject chart" checked={settings.showChart} onCheckedChange={(showChart) => setSetting({ showChart })} divided={false} className="py-2" />
            <RuleToggleRow icon={QrCode} iconTone="neutral" title="Show QR verification" checked={settings.showQr} onCheckedChange={(showQr) => setSetting({ showQr })} divided={false} className="py-2" />
          </div>
          <p className="mb-2 mt-3 text-sm font-semibold text-fg">Remarks</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["ai", "AI draft"],
                ["manual", "Manual"],
              ] as const
            ).map(([mode, label]) => {
              const on = settings.remarksMode === mode;
              return (
                <div key={mode} className={cn("flex items-center justify-between gap-2 rounded-pill border px-3 py-1.5", on ? (mode === "ai" ? "border-ai/30 bg-ai-light" : "border-primary/30 bg-primary-soft") : "border-border")}>
                  <span className="text-sm text-fg">{label}</span>
                  <Switch checked={on} onCheckedChange={(next) => setSetting({ remarksMode: next ? mode : mode === "ai" ? "manual" : "ai" })} aria-label={`${label} remarks`} />
                </div>
              );
            })}
          </div>
          <p className="mb-2 mt-3 text-sm font-semibold text-fg">Paper size</p>
          <PremiumSelect aria-label="Paper size" value={settings.paperSize} onChange={(v) => setSetting({ paperSize: v as ReportCardSettings["paperSize"] })} options={[{ value: "A4", label: "A4" }, { value: "Letter", label: "Letter" }]} />
          <div className="mt-4 rounded-tile border border-border p-3 text-center" aria-live="polite">
            <p className={cn("mb-2 flex items-center justify-center gap-1.5 text-sm font-semibold", generated === rows.length ? "text-primary" : "text-warning")}>
              Generated {generated}/{rows.length}
              {generated === rows.length && rows.length > 0 && <Check className="h-4 w-4" aria-hidden />}
            </p>
            <ProgressBar value={generated} max={Math.max(1, rows.length)} label={`${generated} of ${rows.length} report cards generated`} />
          </div>
        </Card>
      </div>

      {card.data && <RemarkDialog key={`${examId}-${current}`} open={editing} onClose={() => setEditing(false)} examId={examId} data={card.data} />}

      <ConfirmDialog
        open={confirmSend}
        onOpenChange={setConfirmSend}
        title={`Send ${targets.length} report ${targets.length === 1 ? "card" : "cards"} to parents?`}
        description={`Class ${sectionShort}${selected.length ? " (selected students)" : ""}. Parents get a notification in the app with the PDF.`}
        confirmLabel="Send"
        loading={send.isPending}
        onConfirm={() =>
          send.mutate(
            { examId, studentIds: targets },
            {
              onSuccess: (n) => {
                setConfirmSend(false);
                setSelected([]);
                toast.success(`Report cards sent to ${n ?? 0} ${n === 1 ? "family" : "families"}.`);
              },
              onError: (e) => (setConfirmSend(false), toast.error(errorText(e))),
            },
          )
        }
      />

      {printing && printData.length > 0 && (
        <PrintSheet title={`${examName} report cards · ${sectionShort}`}>
          {printData.map((d) => (
            <div key={d.student.id} className="break-after-page">
              <ReportCard data={d} template={settings.template} display={settings} print />
            </div>
          ))}
        </PrintSheet>
      )}
    </ExamPage>
  );
}

function RemarkDialog({ open, onClose, examId, data }: { open: boolean; onClose: () => void; examId: string; data: ReportCardData }) {
  const update = useUpdateRemark();
  const redraft = useRedraftRemark();
  const [text, setText] = useState(data.remark);
  // A redraft (or another tab) replaces the text.
  useEffect(() => setText(data.remark), [data.remark]);
  const dirty = text.trim() !== data.remark.trim();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) return;
        setText(data.remark);
        onClose();
      }}
    >
      <DialogContent className="max-w-md bg-surface">
        <DialogHeader>
          <DialogTitle>Remark for {data.student.name}</DialogTitle>
          <DialogDescription>{data.remarkSource === "ai" ? "Drafted by AI — edit freely." : data.remarkSource === "manual" ? "Written by a teacher." : "No remark yet."}</DialogDescription>
        </DialogHeader>
        <Textarea aria-label={`Remark for ${data.student.name}`} rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} />
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ai" shape="pill" loading={redraft.isPending} onClick={() => redraft.mutate({ examId, studentId: data.student.id }, { onError: (e) => toast.error(errorText(e)) })}>
            <Sparkles aria-hidden />
            Redraft with AI
          </Button>
          <Button permission="exams.edit"
            shape="pill"
            disabled={!dirty || !text.trim()}
            loading={update.isPending}
            onClick={() => update.mutate({ examId, studentId: data.student.id, text: text.trim() }, { onSuccess: () => (onClose(), toast.success("Remark saved.")), onError: (e) => toast.error(errorText(e)) })}
          >
            Save remark
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
