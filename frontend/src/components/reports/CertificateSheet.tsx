/** One certificate or letter on the school's letterhead, for the preview and the printer. */
import { memo, useId } from "react";
import { GraduationCap } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

import { PersonAvatar } from "@/components/ui/avatar";
import { fillTemplate, qrPayload, templateOf } from "@/lib/reports/certificates";
import { cn } from "@/lib/utils";
import type { CertificateOptions, CertificateType, SchoolDocumentProfile } from "@/types/reports";

import { Letterhead, LetterheadFooter } from "./Letterhead";
import { formatDay } from "./meta";

export interface CertificateDoc {
  type: CertificateType;
  serial: string;
  /** ISO date it carries. */
  date: string;
  personName: string;
  photoUrl: string | null;
  fields: Record<string, string>;
  options: CertificateOptions;
  /** A second copy of an issued document. */
  duplicate?: boolean;
}

function Stamp({ top, bottom, image }: { top: string; bottom: string; image?: string | null }) {
  const id = useId();
  if (image) return <img src={image} alt={`School stamp: ${top} ${bottom}`} className="h-20 w-20 -rotate-6 object-contain" />;
  return (
    <svg viewBox="0 0 100 100" className="h-20 w-20 -rotate-6 text-info" role="img" aria-label={`School stamp: ${top} ${bottom}`}>
      <circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="31" fill="none" stroke="currentColor" strokeWidth="1" />
      <path id={`${id}-top`} d="M 12 50 A 38 38 0 0 1 88 50" fill="none" />
      <path id={`${id}-bottom`} d="M 10 52 A 40 40 0 0 0 90 52" fill="none" />
      <text className="fill-current text-[0.625rem] font-semibold">
        <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">
          {top}
        </textPath>
      </text>
      <text className="fill-current text-[0.625rem] font-semibold">
        <textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">
          {bottom}
        </textPath>
      </text>
      <GraduationCap x="35" y="35" width="30" height="30" />
    </svg>
  );
}

export const CertificateSheet = memo(function CertificateSheet({ doc, profile, highlight, className }: { doc: CertificateDoc; profile: SchoolDocumentProfile; highlight?: boolean; className?: string }) {
  const template = templateOf(doc.type);
  const { language } = doc.options;
  const principalSlot = profile.signatures.find((s) => s.role === "Principal");
  const principal = principalSlot?.name || profile.principal;
  const signatureImage = (role: string) => profile.signatures.find((s) => s.role === role)?.imageUrl;
  return (
    <article lang={language} className={cn("relative space-y-5 rounded-control border border-border bg-surface p-7 text-fg print:border-0", className)}>
      {doc.duplicate && (
        <p className="absolute right-7 top-1 rotate-3 rounded-control border-2 border-danger px-3 py-0.5 text-sm font-bold uppercase tracking-widest text-danger">Duplicate</p>
      )}
      <Letterhead profile={profile} layout="stacked" aside={<p>{language === "ne" ? "मिति" : "Date"}: {formatDay(doc.date)}</p>} />
      <div className="flex items-start justify-between gap-4">
        {doc.options.photo && <span className="w-16 shrink-0" aria-hidden />}
        <div className="flex-1 text-center">
          <h2 className="text-2xl font-semibold">{template.title[language]}</h2>
          <p className="text-sm font-semibold tabular">{doc.serial}</p>
        </div>
        {doc.options.photo && <PersonAvatar name={doc.personName} src={doc.photoUrl} size="xl" className="rounded-control" />}
      </div>
      <div className="space-y-3 text-sm leading-relaxed">
        {template.body[language].map((line, i) => (
          <p key={i} className="whitespace-pre-wrap">
            {fillTemplate(line, doc.fields).map((part, j) =>
              part.field ? (
                <span key={j} className={cn("rounded-control font-semibold", highlight && "bg-primary-soft px-1.5 py-0.5 print:bg-transparent print:px-0")}>
                  {part.text}
                </span>
              ) : (
                part.text
              ),
            )}
          </p>
        ))}
      </div>
      <footer className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-primary pb-3 pt-8 text-xs">
        {template.signatures.map((role, i) => (
          <div key={role} className="flex items-end gap-4">
            <div className="min-w-32 text-center">
              {doc.options.signature && signatureImage(role) ? (
                <img src={signatureImage(role)!} alt={`Signature of the ${role}`} className="mx-auto h-10 max-w-32 object-contain" />
              ) : (
                doc.options.signature && role === "Principal" && <p className="font-semibold italic text-info" aria-label={`Digitally signed by ${principal}`}>{principal}</p>
              )}
              <p className="border-t border-fg/40 pt-1">{role}</p>
            </div>
            {/* The stamp sits between the signatures. */}
            {i === 0 && template.signatures.length > 1 && <Stamp {...profile.stamp} image={profile.stampImage} />}
          </div>
        ))}
        {template.signatures.length === 1 && <Stamp {...profile.stamp} image={profile.stampImage} />}
        {doc.options.qr && (
          <div className="flex flex-col items-center gap-1">
            <QRCodeSVG value={qrPayload(profile.website, { serial: doc.serial, personName: doc.personName, issuedOn: doc.date })} size={72} title={`Verification code for ${doc.serial}`} />
            <span className="text-2xs text-fg-muted">Scan to verify</span>
          </div>
        )}
      </footer>
      <LetterheadFooter profile={profile} />
    </article>
  );
});
