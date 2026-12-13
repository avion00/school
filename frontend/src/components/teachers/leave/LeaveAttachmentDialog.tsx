import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, FileText, ImageIcon } from "lucide-react";

import { LEAVE_TYPE, formatLeaveRange } from "@/components/teachers/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatBytes, formatDate } from "@/lib/format";
import { leaveLetterImage, leaveLetterPdf, type LeaveLetter } from "@/lib/leaveLetter";
import { schoolName } from "@/services/branding";
import type { LeaveRequest } from "@/types/teacher";

const longDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

function letterOf(leave: LeaveRequest): LeaveLetter {
  return {
    school: schoolName(),
    teacher: leave.teacherName,
    type: LEAVE_TYPE[leave.type].label.toLowerCase(),
    fromLabel: longDate(leave.from),
    toLabel: longDate(leave.to),
    days: leave.days,
    reason: leave.reason,
    appliedOn: longDate(leave.appliedAt),
  };
}

/**
 * The leave application a teacher attached, shown full size: the PDF in a
 * viewer or the photo of the letter. Download / open it, and decide on the
 * request without going back to the list.
 */
export function LeaveAttachmentDialog({
  leave,
  onOpenChange,
  onApprove,
  onReject,
  approving,
}: {
  leave: LeaveRequest | null;
  onOpenChange: (open: boolean) => void;
  onApprove?: (leave: LeaveRequest) => void;
  onReject?: (leave: LeaveRequest) => void;
  approving?: boolean;
}) {
  // Keep the last leave while the dialog animates out.
  const [shown, setShown] = useState<LeaveRequest | null>(leave);
  useEffect(() => {
    if (leave) setShown(leave);
  }, [leave]);
  const att = shown?.attachment;

  // Uploaded files carry their own URL; mock ones get a generated letter.
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!shown || !att || att.url || att.kind !== "pdf") return setPdfUrl(null);
    const u = URL.createObjectURL(leaveLetterPdf(letterOf(shown)));
    setPdfUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [shown, att]);
  const imageUrl = useMemo(() => (shown && att?.kind === "image" ? (att.url ?? leaveLetterImage(letterOf(shown))) : null), [shown, att]);
  const url = att?.url ?? (att?.kind === "pdf" ? pdfUrl : imageUrl);

  const pending = shown?.status === "pending";
  const type = shown ? LEAVE_TYPE[shown.type] : null;
  const Icon = att?.kind === "image" ? ImageIcon : FileText;

  return (
    <Dialog open={Boolean(leave)} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-card border-border bg-surface p-0">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-border px-5 py-4 pr-14">
          {shown && <PersonAvatar name={shown.teacherName} src={shown.photoUrl} size="lg" />}
          <div className="min-w-0 flex-1">
            <DialogTitle className="flex flex-wrap items-center gap-2 text-base font-semibold text-fg">
              <span className="truncate">{shown?.teacherName ?? "Leave application"}</span>
              {type && <StatusChip tone={type.tone}>{type.label}</StatusChip>}
            </DialogTitle>
            <DialogDescription className="truncate text-xs text-fg-muted">
              {shown ? `${formatLeaveRange(shown.from, shown.to, shown.days)} · applied ${formatDate(shown.appliedAt)}` : ""}
            </DialogDescription>
          </div>
        </div>

        {/* File bar */}
        {att && (
          <div className="flex items-center gap-3 border-b border-border bg-surface-muted/50 px-5 py-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-surface text-fg-muted ring-1 ring-border">
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-fg">{att.name}</p>
              <p className="text-xs text-fg-muted">
                {att.kind === "pdf" ? "PDF document" : "Photo"} · {formatBytes(att.size)}
              </p>
            </div>
            {url && (
              <div className="flex shrink-0 items-center gap-1">
                <Button asChild variant="ghost" size="sm" shape="pill">
                  <a href={url} target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden />
                    <span className="hidden sm:inline">Open</span>
                  </a>
                </Button>
                <Button asChild variant="ghost" size="sm" shape="pill">
                  <a href={url} download={att.kind === "image" && !att.url ? att.name.replace(/\.\w+$/, ".svg") : att.name}>
                    <Download aria-hidden />
                    <span className="hidden sm:inline">Download</span>
                  </a>
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Preview */}
        <div className="min-h-0 flex-1 overflow-auto bg-surface-muted/40 p-4">
          {!att ? (
            <div className="flex h-72 flex-col items-center justify-center gap-2 text-center text-fg-muted">
              <FileText className="h-10 w-10" aria-hidden />
              <p className="text-sm">No leave application was attached to this request.</p>
            </div>
          ) : !url ? (
            <Skeleton className="h-[60vh] w-full" />
          ) : att.kind === "pdf" ? (
            <iframe title={att.name} src={url} className="h-[60vh] w-full rounded-tile border border-border bg-surface" />
          ) : (
            <img src={url} alt={`Leave application from ${shown?.teacherName ?? "the teacher"}`} className="mx-auto max-h-[60vh] w-auto rounded-tile object-contain shadow-card" />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
          {shown?.reason && <p className="min-w-0 flex-1 truncate text-sm text-fg-muted">“{shown.reason}”</p>}
          <div className="ml-auto flex items-center gap-2">
            {pending && shown && onReject && (
              <Button permission="teachers.approve" variant="outline-primary" shape="pill" onClick={() => onReject(shown)}>
                Reject
              </Button>
            )}
            {pending && shown && onApprove ? (
              <Button permission="teachers.approve" shape="pill" loading={approving} onClick={() => onApprove(shown)}>
                Approve
              </Button>
            ) : (
              <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
