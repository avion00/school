import type { CSSProperties } from "react";
import { BookOpenText, CalendarDays, Droplet, Globe, IdCard as IdCardIcon, MapPin, Phone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

import { PersonAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { buildPalette } from "@/theme";

export type IdCardTemplate = "classic" | "modern" | "bold";
export type IdCardOrientation = "vertical" | "horizontal";
export type IdCardFace = "front" | "back";

export interface IdCardPerson {
  name: string;
  /** "Class 8 · Section A · Roll 12" */
  subtitle: string;
  idNo: string;
  dateOfBirth: string;
  bloodGroup: string;
  phone: string;
  emergencyPhone: string;
  address: string;
  photoUrl: string | null;
  /** Encoded in the QR code. */
  qrValue: string;
}

export interface IdCardSchool {
  name: string;
  /** Uploaded logo and principal's signature (drawn marks otherwise). */
  logoUrl?: string | null;
  signatureUrl?: string | null;
  location: string;
  website: string;
  validTill: string;
}

/** CR80 card (54 × 86 mm) at 5 px per mm. Print uses the mm values directly. */
const ID_CARD_MM = { short: 54, long: 86 } as const;
const PX_PER_MM = 5;
/** Tailwind's rem base, and CSS pixels per printed millimetre. */
const REM_PX = 16;
const CSS_PX_PER_MM = 96 / 25.4;
const rootFontPx = () => (typeof document === "undefined" ? REM_PX : parseFloat(getComputedStyle(document.documentElement).fontSize) || REM_PX);

/**
 * Card colours: the chosen accent run through the theme's palette builder,
 * always in light mode (cards are printed), scoped as CSS variables on the
 * card so every token class inside picks them up.
 */
function cardVars(accent: string): CSSProperties {
  // Legacy aliases (`border-border`) resolve at :root, so re-point them here too.
  return { ...buildPalette(accent, "light"), "--border": "var(--color-border)" } as CSSProperties;
}

function Row({ icon: Icon, label, value }: { icon: typeof Phone; label: string; value: string }) {
  return (
    <div className="grid grid-cols-[1rem_5.25rem_1fr] items-center gap-1.5 text-[0.6875em] leading-tight text-fg">
      <Icon className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
      <span className="text-fg-muted">{label}</span>
      <span className="truncate font-medium">: {value}</span>
    </div>
  );
}

function Signature() {
  return (
    <svg viewBox="0 0 120 32" className="h-7 w-24 text-fg" aria-hidden>
      <path d="M4 22c10-14 18-16 16-6s-6 10 2 2 12-12 14-4-4 10 6 4 16-14 20-8 2 10 10 4 18-10 24-6 6 6 18 2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Header({ template, school, compact }: { template: IdCardTemplate; school: IdCardSchool; compact?: boolean }) {
  const dark = template !== "modern";
  return (
    <div
      className={cn(
        "relative overflow-hidden px-4 text-center",
        compact ? (dark ? "pb-5 pt-2" : "py-2") : "pb-12 pt-5",
        template === "classic" && "bg-gradient-to-br from-primary-dark via-primary to-primary-mid text-primary-foreground",
        template === "bold" && "bg-primary-dark text-primary-foreground",
        template === "modern" && "border-b-4 border-primary bg-surface text-fg",
      )}
    >
      {dark && (
        <svg aria-hidden viewBox="0 0 200 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-8 w-full text-surface">
          <path d="M0 40 C60 10 120 70 200 30 L200 60 L0 60 Z" fill="currentColor" />
        </svg>
      )}
      <div className={cn(compact && "relative flex items-center justify-center gap-2 text-left")}>
        {school.logoUrl ? (
          <img src={school.logoUrl} alt="" className={cn("h-8 w-8 shrink-0 rounded-sm bg-surface object-contain p-0.5", !compact && "mx-auto")} />
        ) : (
          <BookOpenText className={cn("h-6 w-6 shrink-0", !compact && "mx-auto", template === "bold" ? "text-accent-gold" : dark ? "" : "text-primary")} aria-hidden />
        )}
        <div>
          <p className={cn("text-[1.05em] font-bold leading-tight", !compact && "mt-1")}>{school.name}</p>
          <p className={cn("text-[0.6875em]", dark ? "opacity-85" : "text-fg-muted")}>{school.location}</p>
        </div>
      </div>
    </div>
  );
}

function Front({ person, school, template, showBloodGroup, showSignature, horizontal }: {
  person: IdCardPerson;
  school: IdCardSchool;
  template: IdCardTemplate;
  showBloodGroup: boolean;
  showSignature: boolean;
  horizontal: boolean;
}) {
  const rows = [
    { icon: IdCardIcon, label: "ID No.", value: person.idNo },
    { icon: CalendarDays, label: "DOB", value: person.dateOfBirth },
    ...(showBloodGroup ? [{ icon: Droplet, label: "Blood Group", value: person.bloodGroup || "—" }] : []),
    { icon: Phone, label: "Phone", value: person.phone || "—" },
  ];
  const photo = (
    <div className={cn("overflow-hidden rounded-tile border-4 border-surface bg-primary-soft shadow-card", horizontal ? "h-20 w-[4.5rem]" : "mx-auto -mt-10 h-28 w-28")}>
      {person.photoUrl ? (
        <img src={person.photoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <PersonAvatar name={person.name} size="2xl" className="h-full w-full rounded-none" />
      )}
    </div>
  );
  const details = (
    <>
      <p className={cn("font-bold leading-tight text-fg", horizontal ? "text-[1em]" : "mt-2 text-center text-[1.15em]")}>{person.name}</p>
      <p className={cn("text-[0.6875em] font-semibold text-primary", !horizontal && "text-center")}>{person.subtitle}</p>
      <div className={cn("h-px bg-border", horizontal ? "my-1.5" : "my-2")} />
      <div className={horizontal ? "space-y-0.5" : "space-y-1"}>{rows.map((r) => <Row key={r.label} {...r} />)}</div>
    </>
  );
  const signature = showSignature && (
    <div className={cn("flex flex-col items-center", horizontal ? "mt-1" : "pb-1")}>
      <Signature />
      <span className="text-[0.625em] text-fg-muted">Principal</span>
    </div>
  );
  return (
    <div className="flex h-full flex-col bg-surface">
      <Header template={template} school={school} compact={horizontal} />
      {horizontal ? (
        <div className="flex min-h-0 flex-1 gap-3 px-4 pt-2.5">
          <div className="flex shrink-0 flex-col items-center">
            {photo}
            {signature}
          </div>
          <div className="min-w-0 flex-1">{details}</div>
        </div>
      ) : (
        <>
          <div className="flex-1 px-4">
            {photo}
            {details}
          </div>
          {signature}
        </>
      )}
      <div className={cn("py-1.5 text-center text-[0.6875em] font-semibold text-primary-foreground", template === "bold" ? "bg-accent-gold text-fg" : "bg-primary-dark")}>
        Valid till: {school.validTill}
      </div>
    </div>
  );
}

function Back({ person, school, template, showQr, horizontal }: { person: IdCardPerson; school: IdCardSchool; template: IdCardTemplate; showQr: boolean; horizontal: boolean }) {
  const dark = template !== "modern";
  return (
    <div className="flex h-full flex-col bg-surface">
      <div className={cn("relative overflow-hidden", horizontal ? "h-6" : "h-12", template === "modern" ? "border-b-4 border-primary" : template === "bold" ? "bg-primary-dark" : "bg-gradient-to-br from-primary-dark via-primary to-primary-mid")}>
        {dark && (
          <svg aria-hidden viewBox="0 0 200 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-8 w-full text-surface">
            <path d="M0 40 C60 10 120 70 200 30 L200 60 L0 60 Z" fill="currentColor" />
          </svg>
        )}
      </div>
      <div className={cn("flex min-h-0 flex-1 px-5 pt-3", horizontal ? "items-center gap-4" : "flex-col")}>
        {showQr && (
          <div className={cn("shrink-0 text-fg", !horizontal && "mx-auto")}>
            <QRCodeSVG value={person.qrValue} size={horizontal ? 96 : 112} fgColor="currentColor" bgColor="transparent" level="M" />
          </div>
        )}
        <div className={cn("min-w-0", horizontal && showQr && "border-l border-border pl-4")}>
          {!horizontal && <div className="my-3 h-px bg-border" />}
          <p className="text-[0.75em] font-semibold text-fg">Emergency Contact</p>
          <p className="mt-1 flex items-center gap-2 text-[0.75em] text-fg">
            <Phone className="h-3.5 w-3.5 text-fg-muted" aria-hidden />
            {person.emergencyPhone || "—"}
          </p>
          <p className="mt-3 flex items-start gap-2 text-[0.75em] font-semibold text-fg">
            <MapPin className="mt-0.5 h-3.5 w-3.5 text-primary" aria-hidden />
            <span>
              Address
              <span className="block font-normal">{person.address || "—"}</span>
            </span>
          </p>
        </div>
      </div>
      <div className={cn("relative mt-auto overflow-hidden px-4 text-center", horizontal ? "py-2" : "pb-3 pt-6", "text-primary-foreground", template === "modern" ? "bg-primary" : "bg-primary-dark")}>
        <p className="flex items-center justify-center gap-1.5 text-[0.6875em] font-semibold">
          <Globe className="h-3.5 w-3.5" aria-hidden />
          {school.website}
        </p>
        <p className="mt-1 text-[0.625em] italic opacity-85">If found, please return to {school.name}</p>
      </div>
    </div>
  );
}

/**
 * Student ID card, front or back. Everything is driven by props (person,
 * school, template, orientation, accent colour, which fields to show), so
 * the same component renders the preview, the template thumbnails and the
 * printed A4 sheet. `scale` zooms the whole card (transform), `print` sizes it in mm.
 */
export function IdCard({
  person,
  school,
  face,
  template = "classic",
  orientation = "vertical",
  accent,
  showQr = true,
  showBloodGroup = true,
  showSignature = true,
  scale = 1,
  print,
  flat,
  className,
}: {
  person: IdCardPerson;
  school: IdCardSchool;
  face: IdCardFace;
  template?: IdCardTemplate;
  orientation?: IdCardOrientation;
  /** Hex colour for the card; defaults to the current theme primary. */
  accent?: string;
  showQr?: boolean;
  showBloodGroup?: boolean;
  showSignature?: boolean;
  scale?: number;
  /** Print mode: exact millimetre size. */
  print?: boolean;
  /** No drop shadow (thumbnails). */
  flat?: boolean;
  className?: string;
}) {
  const horizontal = orientation === "horizontal";
  const [wMm, hMm] = horizontal ? [ID_CARD_MM.long, ID_CARD_MM.short] : [ID_CARD_MM.short, ID_CARD_MM.long];
  // The card is laid out once at its design size (in rem, so it follows the
  // theme font size) and scaled as a whole with a transform: previews zoom,
  // thumbnails shrink and print lands on exact millimetres without reflowing.
  const [wRem, hRem] = [(wMm * PX_PER_MM) / REM_PX, (hMm * PX_PER_MM) / REM_PX];
  const factor = print ? CSS_PX_PER_MM / PX_PER_MM / (rootFontPx() / REM_PX) : scale;
  const box: CSSProperties = print ? { width: `${wMm}mm`, height: `${hMm}mm` } : { width: `${wRem * scale}rem`, height: `${hRem * scale}rem` };
  return (
    <div className={cn("relative shrink-0", className)} style={box}>
      <div
        role="img"
        aria-label={`${face === "front" ? "Front" : "Back"} of ID card for ${person.name}`}
        className={cn("absolute left-0 top-0 origin-top-left overflow-hidden rounded-card border border-border bg-surface text-[length:var(--text-base)] leading-normal text-fg", !print && !flat && "shadow-card")}
        style={{ ...(accent ? cardVars(accent) : {}), width: `${wRem}rem`, height: `${hRem}rem`, transform: factor === 1 ? undefined : `scale(${factor})` }}
      >
        {face === "front" ? (
          <Front person={person} school={school} template={template} showBloodGroup={showBloodGroup} showSignature={showSignature} horizontal={horizontal} />
        ) : (
          <Back person={person} school={school} template={template} showQr={showQr} horizontal={horizontal} />
        )}
      </div>
    </div>
  );
}
