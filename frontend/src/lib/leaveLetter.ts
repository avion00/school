/**
 * Sample leave application letters, used as the file behind mock leave
 * attachments so the preview shows a real-looking letter before uploads are
 * stored. `leaveLetterPdf` builds a one-page PDF; `leaveLetterImage` a
 * "photo" of the same letter (SVG data URL).
 */

export interface LeaveLetter {
  school: string;
  teacher: string;
  /** "sick", "casual"… */
  type: string;
  fromLabel: string;
  toLabel: string;
  days: number;
  reason: string;
  appliedOn: string;
}

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if ((line + " " + word).trim().length > width) {
      out.push(line);
      line = word;
    } else line = `${line} ${word}`.trim();
  }
  if (line) out.push(line);
  return out;
}

/** The letter as lines of text; "" is a blank line. */
export function leaveLetterLines(l: LeaveLetter, width = 78): string[] {
  const span = l.days > 1 ? `from ${l.fromLabel} to ${l.toLabel} (${l.days} days)` : `on ${l.fromLabel} (1 day)`;
  const reason = l.reason.replace(/\.$/, "").toLowerCase();
  return [
    l.appliedOn,
    "",
    "To,",
    "The Principal",
    l.school,
    "",
    `Subject: Application for ${l.type} leave`,
    "",
    "Respected Sir/Madam,",
    "",
    ...wrap(`With due respect, I would like to request ${l.type} leave ${span}, as ${reason}.`, width),
    "",
    ...wrap("I have shared my lesson plans with the department so that my classes continue without disruption. I will be reachable by phone if anything urgent comes up.", width),
    "",
    ...wrap("I kindly request you to grant me leave for the above dates.", width),
    "",
    "Yours faithfully,",
    "",
    l.teacher,
  ];
}

/** A one-page A4 PDF of the letter. */
export function leaveLetterPdf(l: LeaveLetter): Blob {
  const safe = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[^\x20-\x7e]/g, "?");
  const lines = leaveLetterLines(l);
  let y = 770;
  const body = lines
    .map((t) => {
      const bold = t.startsWith("Subject:");
      const cmd = `BT /${bold ? "F2" : "F1"} 11 Tf 72 ${y} Td (${safe(t)}) Tj ET`;
      y -= t ? 17 : 11;
      return cmd;
    })
    .join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

/** The letter as a photographed sheet of paper (SVG data URL). */
export function leaveLetterImage(l: LeaveLetter): string {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = leaveLetterLines(l, 52);
  let y = 90;
  const text = lines
    .map((t) => {
      const el = `<text x="70" y="${y}" font-weight="${t.startsWith("Subject:") ? 700 : 400}">${esc(t)}</text>`;
      y += 30; // one ruled line each, blank lines too
      return el;
    })
    .join("");
  const ruled = Array.from({ length: 30 }, (_, i) => `<line x1="40" x2="760" y1="${96 + i * 30}" y2="${96 + i * 30}" />`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${Math.max(1000, y + 60)}" viewBox="0 0 800 ${Math.max(1000, y + 60)}">
<rect width="100%" height="100%" fill="#d9d4cb"/>
<g transform="rotate(-1.2 400 500)"><rect x="24" y="24" width="752" height="${Math.max(952, y + 12)}" rx="4" fill="#fdfcf8"/>
<g stroke="#d6e2f0" stroke-width="1">${ruled}</g>
<line x1="56" x2="56" y1="24" y2="${Math.max(976, y + 36)}" stroke="#f0b8b8" stroke-width="1.5"/>
<g font-family="'Segoe Print','Bradley Hand','Comic Sans MS',cursive" font-size="19" fill="#1f2a44">${text}</g></g>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
