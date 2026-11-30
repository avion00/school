import type { ReactNode } from "react";
import { ArrowRight, Download, FileText, GraduationCap } from "lucide-react";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { useBranding } from "@/hooks/useBranding";
import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { emailDomain } from "@/services/branding";
import { PhonePreview } from "@/components/ui/PhonePreview";
import { RichText } from "@/components/ui/RichTextEditor";
import { StatusChip, type StatusChipTone } from "@/components/ui/StatusChip";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The sender ID parents see on an SMS. */
function SmsSender() {
  return <span className="text-sm font-semibold text-fg">{useSchoolSetting("messaging.smsSenderId")}</span>;
}

function EmailFrom() {
  const sender = useSchoolSetting("messaging.senderName");
  const replyTo = useSchoolSetting("messaging.replyTo");
  return (
    <p className="text-2xs text-fg-muted">
      From: {sender} &lt;{replyTo || `noreply@${emailDomain()}`}&gt;
    </p>
  );
}

function SchoolHeader() {
  const school = useBranding();
  return (
    <div className="flex flex-col items-center gap-1 text-fg">
      {school.logo ? <SchoolEmblem src={school.logo} className="h-8 w-8" /> : <GraduationCap className="h-6 w-6 text-primary" aria-hidden />}
      <span className="text-sm font-semibold">{school.name}</span>
    </div>
  );
}

/** What a parent sees in the app: the notice card with its attachment and action. */
export function AppScreen({
  chip,
  when,
  title,
  body,
  attachment,
  action = "View Details",
  label = "App preview",
  className,
}: {
  chip: { label: string; tone: StatusChipTone };
  when?: string;
  title: string;
  body: string;
  attachment?: { name: string; size: number } | null;
  action?: string;
  label?: string;
  className?: string;
}) {
  return (
    <PhonePreview label={label} title={<SchoolHeader />} className={cn("max-w-[17rem]", className)}>
      <div className="space-y-2 px-1 pb-1">
        <div className="flex items-center justify-between gap-2">
          <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
          {when && <span className="text-2xs text-fg-muted">{when}</span>}
        </div>
        <p className="text-base font-semibold leading-snug text-fg">{title || "Your title"}</p>
        <RichText text={body || "Your message…"} className="text-xs leading-relaxed text-fg/90" />
        {attachment && (
          <div className="flex items-center gap-2 rounded-control border border-border p-2">
            <FileText className="h-6 w-6 shrink-0 text-danger" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium text-fg">{attachment.name}</span>
              <span className="block text-2xs text-fg-muted">{formatBytes(attachment.size)}</span>
            </span>
            <Download className="h-4 w-4 text-fg-muted" aria-hidden />
          </div>
        )}
        <div className="flex items-center justify-center gap-1.5 rounded-pill bg-primary py-2 text-xs font-semibold text-primary-foreground">
          {action} {action === "View Details" && <ArrowRight className="h-3.5 w-3.5" aria-hidden />}
        </div>
      </div>
    </PhonePreview>
  );
}

/** What arrives by SMS. */
export function SmsScreen({ text, meta, className }: { text: string; meta?: ReactNode; className?: string }) {
  return (
    <PhonePreview label="SMS preview" title={<SmsSender />} className={cn("max-w-[17rem]", className)}>
      <div className="space-y-1.5 px-1 pb-1">
        <p className="max-w-[92%] whitespace-pre-line rounded-tile rounded-bl-none bg-surface-muted px-3 py-2 text-xs leading-relaxed text-fg">{text || "Your SMS…"}</p>
        {meta && <p className="text-2xs text-fg-muted">{meta}</p>}
      </div>
    </PhonePreview>
  );
}

/** What arrives by email. */
export function EmailScreen({ subject, body, className }: { subject: string; body: string; className?: string }) {
  return (
    <PhonePreview label="Email preview" title={<span className="text-sm font-semibold text-fg">Inbox</span>} className={cn("max-w-[17rem]", className)}>
      <div className="space-y-2 px-1 pb-1 text-fg">
        <div className="border-b border-border pb-2">
          <EmailFrom />
          <p className="text-sm font-semibold">{subject || "Subject"}</p>
        </div>
        <RichText text={body || "Your message…"} className="text-xs leading-relaxed" />
      </div>
    </PhonePreview>
  );
}
