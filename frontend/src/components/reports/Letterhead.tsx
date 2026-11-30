import type { ReactNode } from "react";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { cn } from "@/lib/utils";
import type { SchoolDocumentProfile } from "@/types/reports";

/** The school's footer line under a printed document (nothing when none is set). */
export function LetterheadFooter({ profile, className }: { profile: SchoolDocumentProfile; className?: string }) {
  return profile.footer ? <p className={cn("border-t border-border pt-2 text-center text-2xs text-fg-muted", className)}>{profile.footer}</p> : null;
}

/**
 * The head of every printed report and certificate: logo, school name, address
 * and contact from the school profile, with the document's title.
 */
export function Letterhead({
  profile,
  title,
  subtitle,
  aside,
  layout = "centered",
  className,
}: {
  profile: SchoolDocumentProfile;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Right-hand corner (date, "Duplicate"). */
  aside?: ReactNode;
  /** centered: school left, title in the middle · stacked: school across the top, title below a rule. */
  layout?: "centered" | "stacked";
  className?: string;
}) {
  // Settings › School Profile can centre the logo above the name on every document.
  const centred = profile.headerLayout === "logo-centre";
  const school = (
    <div className={cn("flex items-center gap-2.5", (layout === "centered" || centred) && "flex-col gap-0.5 text-center")}>
      <SchoolEmblem src={profile.logoUrl} className={profile.logoUrl ? "h-12 w-12" : "w-10"} />
      <div>
        <p className="text-base font-semibold leading-tight text-fg">{profile.name}</p>
        {profile.nameNe && <p lang="ne" className="text-sm leading-tight text-fg">{profile.nameNe}</p>}
        {profile.motto && <p className="text-2xs italic text-fg-muted">{profile.motto}</p>}
        <p className="text-2xs text-fg-muted">{profile.contactLine ?? [profile.address, profile.phone, profile.email].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
  );
  const heading = title && (
    <div className="text-center">
      <h2 className="text-lg font-semibold leading-snug text-fg">{title}</h2>
      {subtitle && <p className="text-sm text-fg">{subtitle}</p>}
    </div>
  );
  if (layout === "stacked") {
    return (
      <header className={cn("space-y-3", className)}>
        <div className={cn("flex items-start justify-between gap-4 border-b-2 border-primary pb-3", centred && "relative justify-center")}>
          {school}
          {aside && <div className={cn("text-right text-xs text-fg", centred && "absolute right-0 top-0")}>{aside}</div>}
        </div>
        {heading}
      </header>
    );
  }
  return (
    <header className={cn("grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] print:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]", className)}>
      {school}
      {heading}
      <div className="text-right text-xs text-fg-muted">{aside}</div>
    </header>
  );
}
