import { useId } from "react";
import { Monitor, Moon, RotateCcw, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { cn } from "@/lib/utils";
import { useTheme, type ThemeMode } from "@/theme";

const MODES = [
  { value: "light" as const, label: "Light", icon: Sun },
  { value: "dark" as const, label: "Dark", icon: Moon },
  { value: "system" as const, label: "System", icon: Monitor },
];

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-xs font-medium uppercase tracking-wider text-fg-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * Every runtime theme option: mode, brand color (presets + custom), font
 * family and base font size. Changes apply instantly and persist (see
 * ThemeProvider). Used by Settings › Appearance and the dev theme panel.
 */
export function ThemeControls({ compact }: { compact?: boolean }) {
  const theme = useTheme();
  const id = useId();

  return (
    <div className={cn("space-y-5", compact && "space-y-4")}>
      <Field label="Mode">
        <SegmentedControl<ThemeMode> options={MODES} value={theme.mode} onChange={theme.setMode} ariaLabel="Color mode" />
      </Field>

      <Field label="Brand color">
        <ColorSwatchPicker
          swatches={theme.presets.colors}
          value={theme.primaryColor}
          onChange={theme.setPrimaryColor}
          allowCustom
          ariaLabel="Brand color"
        />
      </Field>

      <Field label="AI accent">
        <ColorSwatchPicker
          swatches={theme.presets.aiColors}
          value={theme.aiColor}
          onChange={theme.setAiColor}
          allowCustom
          ariaLabel="AI accent color"
        />
      </Field>

      <Field label="Font" htmlFor={`${id}-font`}>
        <select
          id={`${id}-font`}
          value={theme.fontFamily}
          onChange={(e) => theme.setFontFamily(e.target.value)}
          className="h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-primary/60"
        >
          {theme.presets.fonts.map((f) => (
            <option key={f.id} value={f.id} style={{ fontFamily: f.stack }}>
              {f.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label={`Base font size · ${theme.fontSizeBase}px`} htmlFor={`${id}-size`}>
        <input
          id={`${id}-size`}
          type="range"
          min={theme.presets.fontSize.min}
          max={theme.presets.fontSize.max}
          step={theme.presets.fontSize.step}
          value={theme.fontSizeBase}
          onChange={(e) => theme.setFontSizeBase(Number(e.target.value))}
          className="w-full accent-primary"
        />
        <div className="flex justify-between text-xs text-fg-muted" aria-hidden>
          <span>{theme.presets.fontSize.min}px</span>
          <span>{theme.presets.fontSize.max}px</span>
        </div>
      </Field>

      <Button variant="outline" size="sm" shape="pill" onClick={theme.reset}>
        <RotateCcw aria-hidden />
        Reset to default
      </Button>
    </div>
  );
}
