/**
 * A platform setting row built from the registry: the control matches the
 * setting's type, with its "Applies to" badge, the edited mark, a way back,
 * its check, and (for rules that reach schools) the impact preview.
 */
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Lock, Plus, X } from "lucide-react";

import { ColorPicker } from "@/components/settings/module/ColorPicker";
import { ImageField } from "@/components/settings/module/ImageField";
import { SecretField } from "@/components/settings/module/SecretField";
import { SettingRow } from "@/components/settings/module/SettingRow";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl, type SegmentOption } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { appliesTo, platformDef, validatePlatform, type PlatformKey, type PlatformOption, type PlatformSettingDef } from "@/lib/settings/platform/schema";
import { cn } from "@/lib/utils";
import { impactFor, setDraft, setPushExisting } from "@/services/platform/platformSettingsService";
import { useTheme } from "@/theme/useTheme";

import { useAfterRender, useCanEditPlatformSection, usePlatformField } from "./usePlatformSettings";

const SCOPE_TONE = { "platform-only": "neutral", "school-default": "info", "school-enforced": "warning", "per-plan": "violet", "per-school": "violet" } as const;

/** "Applies to: New schools" */
export function AppliesToBadge({ def }: { def: PlatformSettingDef }) {
  return (
    <StatusChip tone={def.consoleOnly ? "neutral" : SCOPE_TONE[def.scope]}>
      {def.scope === "school-enforced" && <Lock aria-hidden className="h-3 w-3" />}
      {appliesTo(def)}
    </StatusChip>
  );
}

/** Words typed one at a time, shown as chips (reserved names, IP addresses). */
function ListInput({ value, onChange, disabled, placeholder, label, mono }: { value: string[]; onChange: (next: string[]) => void; disabled?: boolean; placeholder?: string; label: string; mono?: boolean }) {
  const [text, setText] = useState("");
  const add = () => {
    const parts = text.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return;
    onChange([...new Set([...value, ...parts])]);
    setText("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
    } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {value.map((item) => (
            <li key={item} className={cn("inline-flex items-center gap-1 rounded-pill border border-border bg-surface-muted py-0.5 pl-2.5 pr-1 text-xs text-fg", mono && "font-mono")}>
              {item}
              {!disabled && (
                <button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((v) => v !== item))} className="rounded-pill p-0.5 text-fg-muted hover:bg-surface hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <X aria-hidden className="h-3 w-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <div className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} onBlur={add} placeholder={placeholder} aria-label={`Add to ${label}`} className={cn(mono && "font-mono")} />
          <button type="button" onClick={add} aria-label={`Add to ${label}`} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-border text-fg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
            <Plus aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Choices that can all be on: chips with a tick. */
export function ChoiceChips({ options, value, onChange, disabled, label, locked = [] }: { options: readonly PlatformOption[]; value: string[]; onChange: (next: string[]) => void; disabled?: boolean; label: string; locked?: string[] }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value);
        const fixed = locked.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={disabled || fixed}
            onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cn(
              "rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-not-allowed",
              on ? "border-primary/40 bg-primary-soft text-primary" : "border-border bg-surface text-fg-muted hover:text-fg",
              (disabled || fixed) && "opacity-70",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Which schools a pending change reaches, with a few examples. */
export function ImpactNote({ field, before, after, applyToExisting }: { field: PlatformKey; before: unknown; after: unknown; applyToExisting?: boolean }) {
  const impact = useAfterRender(() => impactFor(field, before, after, applyToExisting), JSON.stringify([field, before, after, !!applyToExisting]));
  if (!impact || impact.mode === "none") return null;
  const tone = impact.mode === "conflicting" && impact.affected.length ? "border-warning/40 bg-warning-soft/50" : "border-border bg-surface-muted/60";
  return (
    <div className={cn("mt-3 rounded-tile border px-3 py-2.5 text-xs", tone)} role="note" aria-live="polite">
      <p className="font-medium text-fg">{impact.summary}</p>
      {impact.examples.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-fg-muted">
          {impact.examples.map((e) => (
            <li key={e}>{e}</li>
          ))}
          {impact.affected.length > impact.examples.length && <li>and {impact.affected.length - impact.examples.length} more</li>}
        </ul>
      )}
    </div>
  );
}

export interface PlatformFieldProps {
  field: PlatformKey;
  /** Choices to show instead of the registry's. */
  options?: PlatformOption[];
  as?: "segmented" | "select" | "textarea" | "chips";
  placeholder?: string;
  suffix?: string;
  stacked?: boolean;
  label?: string;
  help?: ReactNode;
  /** Extra content under the control. */
  children?: ReactNode;
  /** List values that can't be removed (English). */
  locked?: string[];
  /** For secrets: the 2-step check. */
  gate?: (title: string, run: () => void) => void;
  mono?: boolean;
}

export function PlatformField({ field, options, as, placeholder, suffix, stacked, label, help, children, locked, gate, mono }: PlatformFieldProps) {
  const def = platformDef(field) as PlatformSettingDef;
  const { value, current, edited, pushExisting } = usePlatformField(field);
  const canEdit = useCanEditPlatformSection(def.section);
  const { presets } = useTheme();
  const disabled = !canEdit || def.readOnly;
  const set = (next: unknown) => setDraft(field, next);
  const problem = edited ? validatePlatform(field, value) : null;
  const name = label ?? def.label;
  const choices = options ?? [...(def.options ?? [])];
  const stricter = def.scope === "school-enforced" && (def.enforce === "min" || def.enforce === "max" || def.enforce === "on");
  const hint = (
    <>
      {help ?? def.help}
      {stricter && <span className="block text-fg-muted/90">Schools can be stricter, not weaker.</span>}
    </>
  );
  const row = {
    settingKey: field,
    label: name,
    help: hint,
    stacked,
    edited,
    error: problem ?? undefined,
    aside: <AppliesToBadge def={def} />,
    onReset: edited ? () => set(current) : undefined,
    resetLabel: "Undo this change",
  };

  const after = (
    <>
      {children}
      {edited && !problem && (def.scope === "school-enforced" || def.scope === "school-default") && <ImpactNote field={field} before={current} after={value} applyToExisting={pushExisting} />}
      {edited && !problem && def.scope === "school-default" && def.schoolKey && (
        <label className="mt-2.5 flex items-center gap-2 text-xs text-fg">
          <Checkbox checked={pushExisting} onCheckedChange={(on) => setPushExisting(field, on === true)} />
          Also change existing schools
        </label>
      )}
    </>
  );

  let control: ReactNode;
  if (def.type === "boolean") {
    const below = children || (edited && (def.scope === "school-enforced" || def.scope === "school-default"));
    return (
      <div className="py-4 first:pt-0 last:pb-0">
        <SettingRow {...row} inline className="py-0">
          <Switch checked={value as boolean} onCheckedChange={set} disabled={disabled} size="md" />
        </SettingRow>
        {below && <div className="max-w-2xl">{after}</div>}
      </div>
    );
  }
  if (def.type === "enum" || (def.type === "string" && as === "select" && choices.length)) {
    const segmented = as ? as === "segmented" : choices.length <= 3;
    control = segmented ? (
      <SegmentedControl semantics="radio" ariaLabel={name} value={value as string} onChange={set} options={choices.map((o) => ({ ...o, disabled })) as SegmentOption<string>[]} size="sm" />
    ) : (
      <PremiumSelect aria-label={name} value={value as string} onChange={set} options={choices} disabled={disabled} className="w-full" />
    );
  } else if (def.type === "time") {
    control = <TimeSelect aria-label={name} value={value as string} onChange={set} from="00:00" to="23:30" step={30} />;
  } else if (def.type === "number") {
    control = <NumberStepper label={name} value={value as number} onChange={set} min={def.min} max={def.max} suffix={suffix ?? def.unit} disabled={disabled} />;
  } else if (def.type === "image") {
    control = <ImageField value={value as string | null} onChange={set} alt={name} dark={field === "brand.logoDark"} maxSize={field === "login.background" ? 1600 : 480} />;
  } else if (def.type === "color") {
    control = <ColorPicker value={value as string} onChange={set} swatches={presets.colors} label={name} checkContrast />;
  } else if (def.type === "secret") {
    control = <SecretField label={name} isSet={!!current} masked="••••••••••••" value={edited ? (value as string) : ""} onChange={set} onReveal={() => Promise.resolve(String(current ? "(stored on the server)" : ""))} gate={gate} />;
  } else if (def.type === "list") {
    control =
      as === "chips" || choices.length ? (
        <ChoiceChips options={choices} value={value as string[]} onChange={set} disabled={disabled} label={name} locked={locked} />
      ) : (
        <ListInput value={value as string[]} onChange={set} disabled={disabled} placeholder={placeholder} label={name} mono={mono} />
      );
  } else if (as === "textarea") {
    control = <Textarea value={value as string} onChange={(e) => set(e.target.value)} placeholder={placeholder} disabled={disabled} rows={3} />;
  } else {
    control = <Input value={value as string} onChange={(e) => set(e.target.value)} placeholder={placeholder} disabled={disabled} className={cn(mono && "font-mono")} />;
  }

  return (
    <SettingRow {...row} group={def.type !== "string" && def.type !== "enum"} stacked={stacked ?? (def.type === "list" || def.type === "image")}>
      <div>
        {control}
        {after}
      </div>
    </SettingRow>
  );
}
