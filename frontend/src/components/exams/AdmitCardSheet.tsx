/**
 * One printed admit card (Exams › Seating prints a sheet of them; the student
 * app shows the student's own). `qr` adds a verification code: the same
 * payload on screen and on paper.
 */
import { QRCodeSVG } from "qrcode.react";

import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { formatWeekday } from "@/components/exams/meta";
import { formatTime } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { schoolName } from "@/services/branding";
import type { AdmitCard } from "@/types/exam";

/** What the admit card's QR code holds: school-checkable, no personal details beyond the ids. */
const admitQrPayload = (c: AdmitCard) => `ADMIT|${c.exam.id}|${c.student.id}|${c.student.roll}`;

export function AdmitCardSheet({ card: c, qr = false, className }: { card: AdmitCard; qr?: boolean; className?: string }) {
  return (
    <article className={cn("break-inside-avoid border border-black bg-white p-3 text-xs text-black", className)}>
      <SchoolEmblem className="mx-auto mb-1 h-10 w-10" />
      <p className="text-center text-base font-semibold">{schoolName()}</p>
      <p className="text-center">Admit Card · {c.exam.name}</p>
      <div className="mt-2 flex items-start justify-between gap-3">
        <div>
          <p>
            <b>{c.student.name}</b> · {c.student.sectionShort} · Roll {c.student.roll}
          </p>
          <p>
            {c.room ?? "Room —"} · Seat {c.seat ?? "—"}
          </p>
        </div>
        {qr && <QRCodeSVG value={admitQrPayload(c)} size={64} level="M" aria-label="Admit card verification code" />}
      </div>
      <table className="mt-2 w-full">
        <tbody>
          {c.papers.map((p) => (
            <tr key={`${p.date}-${p.subject}`}>
              <td>{formatWeekday(p.date)}</td>
              <td>{p.subject}</td>
              <td>
                {formatTime(p.start)}–{formatTime(p.end)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-right">Principal ____________</p>
    </article>
  );
}
