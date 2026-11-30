/**
 * Subject colours: index 1–10 → token classes (theme.css --color-subject-N-bg/fg).
 * Classes are spelled out so Tailwind keeps them.
 */
export const SUBJECT_COLOR_COUNT = 10;

const BG = [
  "bg-subject-1",
  "bg-subject-2",
  "bg-subject-3",
  "bg-subject-4",
  "bg-subject-5",
  "bg-subject-6",
  "bg-subject-7",
  "bg-subject-8",
  "bg-subject-9",
  "bg-subject-10",
] as const;
const FG = [
  "text-subject-1-fg",
  "text-subject-2-fg",
  "text-subject-3-fg",
  "text-subject-4-fg",
  "text-subject-5-fg",
  "text-subject-6-fg",
  "text-subject-7-fg",
  "text-subject-8-fg",
  "text-subject-9-fg",
  "text-subject-10-fg",
] as const;
const DOT = [
  "bg-subject-1-fg",
  "bg-subject-2-fg",
  "bg-subject-3-fg",
  "bg-subject-4-fg",
  "bg-subject-5-fg",
  "bg-subject-6-fg",
  "bg-subject-7-fg",
  "bg-subject-8-fg",
  "bg-subject-9-fg",
  "bg-subject-10-fg",
] as const;
const BORDER = [
  "border-subject-1-fg/25",
  "border-subject-2-fg/25",
  "border-subject-3-fg/25",
  "border-subject-4-fg/25",
  "border-subject-5-fg/25",
  "border-subject-6-fg/25",
  "border-subject-7-fg/25",
  "border-subject-8-fg/25",
  "border-subject-9-fg/25",
  "border-subject-10-fg/25",
] as const;

const SVG_FILL = [
  "fill-subject-1-fg",
  "fill-subject-2-fg",
  "fill-subject-3-fg",
  "fill-subject-4-fg",
  "fill-subject-5-fg",
  "fill-subject-6-fg",
  "fill-subject-7-fg",
  "fill-subject-8-fg",
  "fill-subject-9-fg",
  "fill-subject-10-fg",
] as const;

const at = (i: number) => (Math.max(1, Math.min(SUBJECT_COLOR_COUNT, i)) - 1);

/** Block surface: tinted background + readable text. */
export const subjectSurface = (i: number) => `${BG[at(i)]} ${FG[at(i)]}`;
/** Legend / palette dot. */
export const subjectDot = (i: number) => DOT[at(i)];
export const subjectBorder = (i: number) => BORDER[at(i)];
/** Solid fill for bars (the subject's strong colour). */
export const subjectFillClass = (i: number) => DOT[at(i)];
/** SVG fill class (chart segments). */
export const subjectSvgFill = (i: number) => SVG_FILL[at(i)];
/** CSS colour for charts (SVG fill). */
export const subjectFill = (i: number) => `hsl(var(--color-subject-${at(i) + 1}-fg))`;
export const subjectFillSoft = (i: number) => `hsl(var(--color-subject-${at(i) + 1}-bg))`;

/** Default colour per subject id (Math blue, Science green, English amber, Nepali rose, Social orange, Computer violet, H&PE teal). */
export const DEFAULT_SUBJECT_COLORS: Record<string, number> = {
  math: 1,
  science: 2,
  english: 3,
  nepali: 4,
  social: 5,
  computer: 6,
  hpe: 7,
};
