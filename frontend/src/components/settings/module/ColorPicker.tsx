import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ColorSwatchPicker, type Swatch } from "@/components/ui/ColorSwatchPicker";
import { Input } from "@/components/ui/input";
import { fastTransition } from "@/lib/motion";
import { MIN_CONTRAST, primaryContrast, readableShade, tintsOf } from "@/lib/settings/contrast";
import { HEX_COLOR } from "@/lib/settings/schema";

/**
 * A colour setting: presets, a custom colour (picker or hex), and for colours
 * that carry white text, a contrast check with a readable alternative and the
 * tints the theme will generate.
 */
export function ColorPicker({
  value,
  onChange,
  swatches,
  label,
  checkContrast,
  id,
  "aria-describedby": describedBy,
}: {
  value: string;
  onChange: (hex: string) => void;
  swatches: Swatch[];
  label: string;
  checkContrast?: boolean;
  id?: string;
  "aria-describedby"?: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const valid = HEX_COLOR.test(value);
  const ratio = checkContrast && valid ? primaryContrast(value) : null;
  const bad = ratio !== null && ratio < MIN_CONTRAST;

  return (
    <div id={id} role="group" aria-label={label} aria-describedby={describedBy} className="space-y-3">
      <ColorSwatchPicker swatches={swatches} value={value} onChange={onChange} ariaLabel={`${label}: presets`} />
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="color"
          aria-label={`${label}: pick a custom colour`}
          value={valid ? value : swatches[0]?.hex}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-12 cursor-pointer rounded-control border border-border bg-surface p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        />
        <Input
          aria-label={`${label}: hex code`}
          aria-invalid={!HEX_COLOR.test(text) || undefined}
          value={text}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            const next = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
            setText(next);
            if (HEX_COLOR.test(next)) onChange(next.toLowerCase());
          }}
          onBlur={() => setText(value)}
          className="w-32 font-mono"
        />
        {ratio !== null && !bad && (
          <span className="flex items-center gap-1.5 text-xs text-success">
            <CheckCircle2 aria-hidden className="h-4 w-4" />
            Readable · {ratio.toFixed(1)}:1
          </span>
        )}
      </div>
      <div aria-live="polite">
        <AnimatePresence initial={false}>
          {bad && (
            <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={fastTransition} className="flex flex-wrap items-center gap-3 rounded-tile border border-warning/30 bg-warning-soft p-3 text-sm text-fg">
              <AlertTriangle aria-hidden className="h-5 w-5 shrink-0 text-warning" />
              <span className="min-w-0 flex-1">
                Hard to read: white text on this colour has {ratio!.toFixed(1)}:1 contrast; it needs {MIN_CONTRAST}:1.
              </span>
              <Button size="xs" shape="pill" variant="outline" onClick={() => onChange(readableShade(value))}>
                Use a readable shade
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {checkContrast && valid && (
        <ul aria-label="Tints the theme creates from this colour" className="flex overflow-hidden rounded-control border border-border">
          {tintsOf(value).map((tint) => (
            // The colour itself is the data being shown.
            <li key={tint.name} title={tint.name} className="h-6 flex-1 transition-colors duration-normal" style={{ background: tint.color }}>
              <span className="sr-only">{tint.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
