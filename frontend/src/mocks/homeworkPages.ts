/**
 * Placeholder pictures of exercise-book pages for the homework demo: a
 * student's handwritten page, and the same page as the teacher marked it
 * (ticks, a circled "−1"). They are SVG data URLs, so they work offline and
 * in tests. The colours are part of the picture (paper, ink, red pen), not UI.
 */
import type { HomeworkFile } from "@/types/homework";

export interface SamplePage {
  /** Heading written at the top ("Exercise 4.1"). */
  heading?: string;
  /** One written line each. */
  lines: string[];
  /** Teacher's marks, one per line index: a tick, or a deduction ("-1"). */
  marks?: Record<number, "tick" | string>;
  /** A big tick or deduction in the corner of the page. */
  stamp?: "tick" | string;
}

const W = 600;
const H = 800;
const ROW = 64;
const TOP = 150;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function tick(x: number, y: number, r = 18) {
  return `<path d="M${x - r * 0.55} ${y} l${r * 0.4} ${r * 0.45} l${r * 0.8} -${r * 0.95}" fill="none" stroke="#d63b3b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function circled(x: number, y: number, text: string, r = 26) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#d63b3b" stroke-width="3"/><text x="${x}" y="${y + 9}" font-size="26" text-anchor="middle" fill="#d63b3b" font-family="'Segoe Print','Comic Sans MS',cursive">${esc(text)}</text>`;
}

/** The page as an SVG string. */
export function pageSvg(page: SamplePage, marked = false): string {
  const rules = Array.from({ length: Math.floor((H - 60) / 40) }, (_, i) => `<line x1="0" x2="${W}" y1="${60 + i * 40}" y2="${60 + i * 40}" stroke="#c9d8ee" stroke-width="1.5"/>`).join("");
  const heading = page.heading ? `<text x="${W / 2}" y="${TOP - 50}" font-size="38" text-anchor="middle" fill="#2f3b52" font-family="'Segoe Print','Comic Sans MS',cursive">${esc(page.heading)}</text><line x1="${W / 2 - 120}" x2="${W / 2 + 120}" y1="${TOP - 38}" y2="${TOP - 38}" stroke="#2f3b52" stroke-width="2"/>` : "";
  const body = page.lines
    .map((line, i) => {
      const y = TOP + 30 + i * ROW;
      const mark = marked ? page.marks?.[i] : undefined;
      const m = !mark ? "" : mark === "tick" ? tick(W - 70, y - 10) : circled(W - 70, y - 10, mark, 22);
      return `<text x="70" y="${y}" font-size="32" fill="#2f3b52" font-family="'Segoe Print','Comic Sans MS',cursive">${esc(line)}</text>${m}`;
    })
    .join("");
  const stamp = marked && page.stamp ? (page.stamp === "tick" ? `<circle cx="${W - 90}" cy="${H - 90}" r="40" fill="none" stroke="#d63b3b" stroke-width="3"/>${tick(W - 90, H - 88, 24)}` : circled(W - 90, H - 90, page.stamp, 40)) : "";
  const done = marked ? `<circle cx="${W - 46}" cy="46" r="24" fill="#1f8a52"/>${`<path d="M${W - 58} 46 l9 9 l16 -18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`}` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fbfaf6"/>${rules}<line x1="52" x2="52" y1="0" y2="${H}" stroke="#f0b6b6" stroke-width="2"/>${heading}${body}${stamp}${done}</svg>`;
}

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A page as a homework file (the student's copy, or the teacher's marked copy). */
export function pageFile(id: string, page: SamplePage, marked = false): HomeworkFile {
  const svg = pageSvg(page, marked);
  return { id, name: `${marked ? "marked-" : ""}${id}.svg`, type: "image/svg+xml", size: svg.length * 12, url: dataUrl(svg) };
}

/** Exercise 4.1 (fractions), three pages: the demo's checked maths homework. */
export const FRACTIONS_PAGES: SamplePage[] = [
  { heading: "Exercise 4.1", lines: ["1)  1/2 + 1/4 = 3/4", "2)  3/5 − 1/5 = 2/5", "3)  2/3 + 1/6 = 5/6"], marks: { 0: "tick", 1: "tick", 2: "tick" }, stamp: "tick" },
  { lines: ["4)  7/8 − 1/8 = 6/8 = 3/4", "5)  5/6 + 1/3 = 7/6 = 1 1/6", "6)  3/4 − 1/2 = 1/4"], marks: { 0: "tick", 1: "tick", 2: "tick" }, stamp: "tick" },
  { lines: ["7)  5/7 + 2/7 = 1", "8)  3/9 = 1/3"], marks: { 0: "-1", 1: "tick" }, stamp: "-1" },
];

/** Any photo homework: two generic pages. */
export function genericPages(title: string): SamplePage[] {
  return [
    { heading: title.length > 22 ? `${title.slice(0, 20)}…` : title, lines: ["Q1. Answer written here", "Q2. Answer written here", "Q3. Working shown"], marks: { 0: "tick", 1: "tick", 2: "tick" } },
    { lines: ["Q4. Answer written here", "Q5. Answer written here"], marks: { 0: "tick", 1: "tick" } },
  ];
}
