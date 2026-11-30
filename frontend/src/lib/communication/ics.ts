/** iCalendar (.ics) feed for the school calendar, generated in the browser. */
import type { CalendarEvent } from "@/types/communication";

import { addDays } from "./time";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const day = (iso: string) => iso.replace(/-/g, "");
const dt = (iso: string, hhmm: string) => `${day(iso)}T${hhmm.replace(":", "")}00`;

/** Lines longer than 75 octets are folded (RFC 5545). */
function fold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push((i ? " " : "") + line.slice(i, i + 73));
  return parts.join("\r\n");
}

export function buildIcs(events: Pick<CalendarEvent, "id" | "title" | "start" | "end" | "startTime" | "endTime" | "location" | "description" | "category">[], { name = "School Calendar", stamp = "20251126T000000" }: { name?: string; stamp?: string } = {}): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SchoolOS//Communication//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.id}@schoolos`, `DTSTAMP:${stamp}`);
    if (e.startTime && e.start === e.end) {
      lines.push(`DTSTART:${dt(e.start, e.startTime)}`, `DTEND:${dt(e.end, e.endTime ?? e.startTime)}`);
    } else {
      // All-day: DTEND is exclusive.
      lines.push(`DTSTART;VALUE=DATE:${day(e.start)}`, `DTEND;VALUE=DATE:${day(addDays(e.end, 1))}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`, `CATEGORIES:${e.category.toUpperCase()}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Saves the feed as a file. */
export function downloadIcs(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
