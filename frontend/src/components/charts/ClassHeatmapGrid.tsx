import type { CSSProperties, ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";

import { bandLegend, DEFAULT_PCT_THRESHOLDS, pctBand, type PctBand, type PctThresholds } from "@/components/charts/heat";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { tileColor } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ChartEmpty } from "./ChartEmpty";

export interface HeatTile {
  id: string;
  /** Short name on the tile ("8A"). */
  label: string;
  /** null = no data yet (not marked): hatched tile. */
  pct: number | null;
  /** Tooltip body ("Class 8 · A · Ms. Shova Sharma · Completed"). */
  hint?: ReactNode;
  /** Accessible name when it differs from the label ("Class 8 · Section A"). */
  name?: string;
  /** Click target (e.g. the register). */
  to?: string;
}

const BAND_BG: Record<PctBand, string> = {
  good: "bg-attendance-present-soft",
  watch: "bg-attendance-late-soft",
  low: "bg-attendance-absent-soft",
};
const BAND_TEXT: Record<PctBand, string> = {
  good: "text-fg",
  watch: "text-attendance-late",
  low: "text-attendance-absent",
};
const BAND_DOT: Record<PctBand, string> = {
  good: "bg-attendance-present",
  watch: "bg-attendance-late",
  low: "bg-attendance-absent",
};

/**
 * Tiles coloured by a percentage band (class attendance today): ≥ good,
 * watch, low (thresholds configurable) with a legend. Tiles wave in on load,
 * cross-fade their colour when a value changes, show a tooltip on hover or
 * focus and link to `to`.
 */
export function ClassHeatmapGrid({
  tiles,
  title,
  thresholds = DEFAULT_PCT_THRESHOLDS,
  className,
  gridClassName = "grid-cols-3 sm:grid-cols-6",
}: {
  tiles: HeatTile[];
  title: string;
  thresholds?: PctThresholds;
  className?: string;
  gridClassName?: string;
}) {
  if (!tiles.length) return <ChartEmpty title={title} />;
  return (
    <figure className={className} aria-label={title}>
      <TooltipProvider delayDuration={200}>
        <ul className={cn("grid gap-2", gridClassName)}>
          {tiles.map((t, i) => {
            const band = t.pct === null ? null : pctBand(t.pct, thresholds);
            const body = (
              <>
                <AnimatePresence initial={false}>
                  <motion.span
                    key={band ?? "none"}
                    aria-hidden
                    variants={tileColor}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                    className={cn("absolute inset-0 -z-10 rounded-tile", band ? BAND_BG[band] : "bg-surface-muted bg-hatch")}
                  />
                </AnimatePresence>
                <span className="text-body font-semibold leading-tight text-fg">{t.label}</span>
                <span className={cn("text-body font-semibold leading-tight tabular", band ? BAND_TEXT[band] : "text-fg-muted")}>{t.pct === null ? "—" : `${Math.round(t.pct)}%`}</span>
              </>
            );
            const tileClass =
              "relative isolate flex h-14 flex-col items-center justify-center rounded-tile transition-transform duration-fast hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";
            const name = `${t.name ?? t.label}: ${t.pct === null ? "not marked" : `${Math.round(t.pct)}%`}`;
            return (
              // The wave-in animation sits on the <li> so it doesn't fight the tile's hover transform.
              <li key={t.id} className="animate-wave-in" style={{ "--wave-delay": `${Math.min(i * 30, 600)}ms` } as CSSProperties}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    {t.to ? (
                      <Link to={t.to} aria-label={name} className={tileClass}>
                        {body}
                      </Link>
                    ) : (
                      <span tabIndex={0} aria-label={name} className={tileClass}>
                        {body}
                      </span>
                    )}
                  </TooltipTrigger>
                  {t.hint && (
                    <TooltipContent side="top" className="t-tooltip t-menu-surface text-foreground">
                      {t.hint}
                    </TooltipContent>
                  )}
                </Tooltip>
              </li>
            );
          })}
        </ul>
      </TooltipProvider>
      <figcaption className="mt-3 flex flex-wrap justify-end gap-x-4 gap-y-1">
        {bandLegend(thresholds).map((l) => (
          <span key={l.band} className="flex items-center gap-1.5 text-xs text-fg-muted">
            <span aria-hidden className={cn("h-2 w-2 rounded-pill", BAND_DOT[l.band])} />
            {l.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
