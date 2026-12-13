import { formatDate } from "@/lib/format";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { PersonAvatar } from "@/components/ui/avatar";
import { bsYearOf } from "@/lib/communication/bs";
import { parseIsoDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ReportCardData, ReportCardSettings, ReportTemplate } from "@/types/exam";

/** The sheet's design width in rem; the height keeps A4 proportions. */
const SHEET_W_REM = 36;
const SHEET_H_REM = (SHEET_W_REM * 297) / 210;
/** 210 mm in CSS pixels. */
const A4_WIDTH_PX = (210 / 25.4) * 96;

const rootFontPx = () => (typeof document === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

type Display = Pick<ReportCardSettings, "showRank" | "showAttendance" | "showChart" | "showQr">;

const RESULT_LABEL = { pass: "Pass", fail: "Fail", withheld: "Withheld" } as const;
const DOB = { format: (d: Date) => formatDate(d) };

export interface ReportCardProps {
  data: ReportCardData;
  template: ReportTemplate;
  display: Display;
  /** On-screen zoom (transform). */
  scale?: number;
  /** Size the sheet to A4 for `PrintSheet`. */
  print?: boolean;
  /** Shows the "AI draft — edit" chip on AI-written remarks (screen only). */
  onEditRemark?: () => void;
  className?: string;
}

/** One student's report card on an A4 sheet, in three templates. */
export function ReportCard({ data, template, display, scale = 1, print = false, onEditRemark, className }: ReportCardProps) {
  const { student, result: r, exam } = data;
  const subject = (id: string) => data.subjects.find((s) => s.id === id);
  const modern = template === "modern";
  const classic = template === "classic";
  const minimal = template === "minimal";
  const zoom = print ? A4_WIDTH_PX / (SHEET_W_REM * rootFontPx()) : scale;
  const box: CSSProperties = print ? { width: "210mm", height: "296.5mm" } : { width: `${SHEET_W_REM * scale}rem`, height: `${SHEET_H_REM * scale}rem` };
  const sheet: CSSProperties = { width: `${SHEET_W_REM}rem`, height: `${SHEET_H_REM}rem`, transform: zoom === 1 ? undefined : `scale(${zoom})` };
  const title = `Progress Report · ${exam.name.replace(/ Exam$/, " Examination")} ${bsYearOf(exam.startDate)}`;

  const summary: { label: string; value: ReactNode }[] = [
    { label: "GPA", value: r.gpa?.toFixed(1) ?? "—" },
    { label: "Grade", value: r.grade },
    ...(display.showRank ? [{ label: "Rank", value: r.rank ?? "—" }] : []),
    ...(display.showAttendance ? [{ label: "Attendance", value: `${r.attendance}%` }] : []),
    ...(r.result === "pass" ? [] : [{ label: "Result", value: RESULT_LABEL[r.result] }]),
  ];
  const facts: { label: string; value: ReactNode }[] = [
    { label: "Name", value: student.name },
    { label: "Class", value: `${student.className.replace(/^Class\s*/, "")}${student.section}` },
    { label: "Roll No", value: student.roll },
    { label: "DOB", value: student.dob ? DOB.format(parseIsoDay(student.dob)) : "—" },
  ];
  const cell = cn("px-2 py-1", minimal ? "border-b border-border" : "border border-border");

  return (
    <div className={cn("overflow-hidden", !print && "shadow-card", className)} style={box}>
      <article aria-label={`Report card: ${student.name}`} className="flex origin-top-left flex-col bg-surface p-3 text-fg" style={sheet}>
        <div className={cn("flex min-h-0 flex-1 flex-col gap-3 px-5 py-4", modern && "border-2 border-primary/70", classic && "border-4 border-double border-primary/60")}>
          {/* School */}
          <header className={cn("flex items-center justify-center gap-4", classic && "flex-col gap-1 text-center", minimal && "justify-start border-b border-border pb-3")}>
            <SchoolEmblem src={data.school.logoUrl} className={classic ? "w-12" : "w-16"} />
            <div className={cn(!minimal && "text-center")}>
              <p className={cn("text-3xl font-bold tracking-tight", minimal ? "text-fg" : "text-primary-dark")}>{data.school.name}</p>
              <p className="text-sm text-fg">{data.school.motto}</p>
            </div>
          </header>
          <p
            className={cn(
              "text-center text-base font-semibold",
              modern && "rounded-sm bg-primary-dark px-3 py-1.5 text-primary-foreground",
              classic && "border-y border-primary/60 py-1.5 uppercase tracking-wide text-primary-dark",
              minimal && "text-left text-primary",
            )}
          >
            {title}
          </p>

          {/* Student */}
          <section className="flex items-center gap-6 px-2">
            <PersonAvatar name={student.name} src={student.photoUrl} size="2xl" className="h-28 w-28 rounded-control" />
            <dl className="grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              {facts.map((f) => (
                <div key={f.label} className="contents">
                  <dt className="text-fg">{f.label}</dt>
                  <span aria-hidden>:</span>
                  <dd className="font-semibold">{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Marks */}
          <table className="w-full border-collapse text-body">
            <caption className="sr-only">Marks by subject</caption>
            <thead className={cn("font-semibold", modern && "bg-primary-dark text-primary-foreground", classic && "bg-surface-muted", minimal && "text-fg-muted")}>
              <tr>
                {["Subject", "Theory", "Practical", "Total", "Grade", "GP"].map((h, i) => (
                  <th key={h} scope="col" className={cn(cell, i === 0 ? "pl-4 text-left" : "text-center", modern && "border-primary-foreground/30")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.subjects.map((s) => (
                <tr key={s.subjectId} className={cn("text-center", !s.passed && !s.absent && "text-danger")}>
                  <th scope="row" className={cn(cell, "pl-4 text-left font-medium")}>
                    {subject(s.subjectId)?.fullName ?? subject(s.subjectId)?.name ?? s.subjectId}
                  </th>
                  <td className={cn(cell, "tabular")}>{s.absent ? "AB" : (s.theory ?? "—")}</td>
                  <td className={cn(cell, "tabular")}>{s.practical ?? "—"}</td>
                  <td className={cn(cell, "tabular")}>{s.total}</td>
                  <td className={cn(cell, "font-semibold", modern && "bg-primary-soft/60")}>{s.absent ? "AB" : s.grade}</td>
                  <td className={cn(cell, "tabular")}>{s.gradePoint.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Summary */}
          <dl className={cn("flex items-center justify-around rounded-control py-1.5 text-body font-semibold", minimal ? "border-y border-border" : "bg-primary-soft")}>
            {summary.map((x, i) => (
              <div key={x.label} className={cn("flex flex-1 justify-center gap-1", i > 0 && "border-l border-primary/25")}>
                <dt>{x.label}:</dt>
                <dd className="tabular">{x.value}</dd>
              </div>
            ))}
          </dl>

          {/* Chart and remark */}
          <div className={cn("grid gap-4", display.showChart ? "grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "grid-cols-1")}>
            {display.showChart && (
              <figure aria-label="Subject performance (%)">
                <figcaption className="text-body font-semibold">Subject Performance</figcaption>
                <div className="mt-2 flex gap-2">
                  <div aria-hidden className="flex h-24 flex-col justify-between text-2xs tabular text-fg-muted">
                    {[100, 75, 50, 25, 0].map((t) => (
                      <span key={t} className="leading-none">{t}</span>
                    ))}
                  </div>
                  <ul className="flex flex-1 items-end justify-around border-b border-l border-border">
                    {r.subjects.map((s) => (
                      <li key={s.subjectId} className="relative flex h-24 w-7 flex-col justify-end">
                        <span className="text-center text-2xs font-semibold tabular leading-none">{Math.round(s.percentage)}</span>
                        <span aria-hidden className={cn("mt-0.5 block rounded-t-sm", s.passed ? "bg-primary-mid" : "bg-danger")} style={{ height: `${Math.min(100, s.percentage) * 0.84}%` }} />
                        <span className="absolute inset-x-0 -bottom-4 text-center text-2xs">{subject(s.subjectId)?.short}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="h-4" />
              </figure>
            )}
            <section className={cn("flex flex-col rounded-control p-3", minimal ? "border-l-4 border-primary" : "bg-success-soft/70")}>
              <h3 className="text-center text-body font-semibold">Class Teacher's Remark</h3>
              <p className="mt-2 flex-1 text-body leading-relaxed">{data.remark || "—"}</p>
              {!print && onEditRemark && data.remarkSource === "ai" && (
                <button
                  type="button"
                  onClick={onEditRemark}
                  className="mt-1 inline-flex items-center gap-1 self-end rounded-control border border-ai/40 bg-ai-light px-2 py-1 text-2xs font-medium text-ai hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <Sparkles className="h-3 w-3" aria-hidden />
                  AI draft — edit
                </button>
              )}
            </section>
          </div>

          {/* Signatures */}
          <footer className="mt-auto flex items-end justify-between gap-6">
            <Signature label="Class Teacher" name={data.classTeacher} image={data.signatures?.classTeacher} />
            <Signature label="Principal" name={data.principal} image={data.signatures?.principal} />
            {display.showQr ? (
              <span role="img" aria-label={`Verification code ${data.verifyCode}`} className="flex shrink-0 rounded-sm text-fg dark:bg-fg dark:p-1 dark:text-surface" title="Scan to verify">
                <QRCodeSVG aria-hidden="true" value={`${data.school.code}-RC:${data.verifyCode}`} size={64} fgColor="currentColor" bgColor="transparent" level="M" />
              </span>
            ) : (
              <span className="w-16" />
            )}
          </footer>
        </div>
      </article>
    </div>
  );
}

function Signature({ label, name, image }: { label: string; name: string | null; image?: string | null }) {
  return (
    <div className="relative w-40 border-t border-fg-muted pt-1 text-center text-xs">
      {image && <img src={image} alt={`Signature of the ${label}`} className="absolute bottom-full left-1/2 mb-0.5 h-10 max-w-36 -translate-x-1/2 object-contain" />}
      <p className="font-medium">{label}</p>
      <p className="truncate text-fg-muted">{name?.replace(/^(Mr|Ms|Mrs)\.\s+/, "") ?? " "}</p>
    </div>
  );
}

/**
 * The report card scaled to fit its container's width (and, with `maxHeightRem`,
 * its height). `zoom` multiplies the fitted size; the box scrolls past 100%.
 */
export function ReportCardFit({ zoom = 1, maxHeightRem, ...props }: Omit<ReportCardProps, "scale" | "print"> & { zoom?: number; maxHeightRem?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0.6);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const byWidth = el.clientWidth / (SHEET_W_REM * rootFontPx());
      setFit(maxHeightRem ? Math.min(byWidth, maxHeightRem / SHEET_H_REM) : byWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxHeightRem]);
  return (
    <div ref={ref} className="w-full overflow-auto">
      <ReportCard {...props} scale={fit * zoom} className="mx-auto" />
    </div>
  );
}
