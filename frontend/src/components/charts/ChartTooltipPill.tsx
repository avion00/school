import { motion } from "framer-motion";

import { fastTransition } from "@/lib/motion";

/** Approximate glyph width (as a fraction of font size) for sizing the pill around SVG text. */
const GLYPH_RATIO = 0.6;
const PILL = { height: 28, padX: 12, fontSize: 13, gap: 10, pointer: 5 } as const;

/**
 * Dark value pill drawn inside an SVG, centered above (cx, top), with a small
 * pointer, e.g. the "96%" badge over the active attendance bar. It fades in
 * whenever its value or position changes.
 */
export function ChartTooltipPill({
  cx,
  top,
  text,
  tone = "dark",
}: {
  cx: number;
  top: number;
  text: string;
  /** dark: value readout; brand: a badge such as "Top". */
  tone?: "dark" | "brand";
}) {
  const fill = tone === "dark" ? "fill-fg" : "fill-primary-dark";
  const ink = tone === "dark" ? "fill-surface" : "fill-primary-foreground";
  const width = text.length * PILL.fontSize * GLYPH_RATIO + PILL.padX * 2;
  const y = top - PILL.gap - PILL.pointer - PILL.height;
  return (
    <motion.g
      key={`${text}-${cx}`}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={fastTransition}
      pointerEvents="none"
      aria-hidden
    >
      <rect x={cx - width / 2} y={y} width={width} height={PILL.height} rx={PILL.height / 2} className={fill} />
      <path
        d={`M ${cx - PILL.pointer} ${y + PILL.height} L ${cx} ${y + PILL.height + PILL.pointer} L ${cx + PILL.pointer} ${y + PILL.height} Z`}
        className={fill}
      />
      <text
        x={cx}
        y={y + PILL.height / 2}
        textAnchor="middle"
        dominantBaseline="central"
        className={`${ink} text-body font-semibold`}
      >
        {text}
      </text>
    </motion.g>
  );
}

/** Space (px) to reserve above the tallest mark so the pill never clips. */
export const TOOLTIP_PILL_HEADROOM = PILL.height + PILL.gap + PILL.pointer + 4;
