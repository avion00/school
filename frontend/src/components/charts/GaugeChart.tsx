import { useId } from "react";
import { motion } from "framer-motion";

import { HatchPattern, hatchFill } from "@/components/charts/HatchPattern";
import { DURATION, EASE_OUT } from "@/lib/motion";

export type GaugeSegmentKind = "primary" | "light" | "hatch";

export interface GaugeSegment {
  label: string;
  value: number;
  kind: GaugeSegmentKind;
}

const SIZE = 240;
const STROKE = 30;
const R = (SIZE - STROKE) / 2;
const CX = SIZE / 2;
const CY = SIZE / 2;
/** Angular gap between segments (degrees) — the "surface gap" between fills. */
const GAP_DEG = 3;

const STROKE_CLASS: Record<Exclude<GaugeSegmentKind, "hatch">, string> = {
  primary: "stroke-primary",
  light: "stroke-primary-light",
};

function point(deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + R * Math.cos(rad), y: CY + R * Math.sin(rad) };
}

/** SVG arc from `from`° to `to`° along the top half (180° = left, 360° = right). */
function arc(from: number, to: number) {
  const a = point(from);
  const b = point(to);
  return `M ${a.x} ${a.y} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

/**
 * Semicircle gauge split into segments (e.g. collected / partial / pending),
 * with a centered headline. Pending uses the shared hatch pattern.
 */
export function GaugeChart({
  segments,
  value,
  caption,
  label,
}: {
  segments: GaugeSegment[];
  /** Big centered text, e.g. "78%". */
  value: string;
  caption?: string;
  /** Accessible summary of the whole gauge. */
  label: string;
}) {
  const id = useId();
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  let cursor = 180;
  const arcs = segments.map((seg, i) => {
    const sweep = (seg.value / total) * 180;
    const from = cursor + (i === 0 ? 0 : GAP_DEG / 2);
    const to = cursor + sweep - (i === segments.length - 1 ? 0 : GAP_DEG / 2);
    cursor += sweep;
    return { ...seg, d: to > from ? arc(from, to) : null };
  });

  return (
    <div className="relative mx-auto w-full max-w-[15rem]">
      <svg viewBox={`0 0 ${SIZE} ${SIZE / 2 + STROKE / 2}`} role="img" aria-label={label} className="w-full overflow-visible">
        <defs>
          <HatchPattern id={`${id}-hatch`} />
          <mask id={`${id}-mask`}>
            {arcs.map((a) =>
              a.d && a.kind === "hatch" ? <path key={a.label} d={a.d} stroke="white" strokeWidth={STROKE} strokeLinecap="round" fill="none" /> : null,
            )}
          </mask>
        </defs>
        {/* Hatched segments: a full rect painted with the pattern, masked to the arc shape. */}
        {arcs.some((a) => a.kind === "hatch") && (
          <rect width={SIZE} height={SIZE} fill={hatchFill(`${id}-hatch`)} mask={`url(#${id}-mask)`} />
        )}
        {arcs.map((a, i) =>
          a.d && a.kind !== "hatch" ? (
            <motion.path
              key={a.label}
              d={a.d}
              fill="none"
              strokeWidth={STROKE}
              strokeLinecap="round"
              className={STROKE_CLASS[a.kind]}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: DURATION.slow * 2, ease: EASE_OUT, delay: i * DURATION.fast }}
            />
          ) : null,
        )}
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <span className="text-kpi font-semibold text-fg">{value}</span>
        {caption && <span className="mt-1 text-sm text-fg">{caption}</span>}
      </div>
    </div>
  );
}
