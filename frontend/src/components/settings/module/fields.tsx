/**
 * Rows built from the registry: the control matches the setting's type, so a
 * section only lists the keys it shows.
 */
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl, type SegmentOption } from "@/components/ui/SegmentedControl";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { NumberStepper } from "@/components/ui/NumberStepper";
import type { SettingsDraft } from "@/hooks/settings/useSettings";
import { settingDef, type SettingKey, type SettingValue } from "@/lib/settings/schema";

import { ImageField } from "./ImageField";
import { SettingRow } from "./SettingRow";

export interface FieldProps<K extends SettingKey> {
  draft: SettingsDraft<K>;
  field: K;
  disabled?: boolean;
  /** Choices to offer (default: all of the setting's options). */
  options?: { value: string; label: string }[];
  /** enum: pills, or a dropdown for long lists. */
  as?: "segmented" | "select" | "textarea";
  placeholder?: string;
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  stacked?: boolean;
  label?: string;
  help?: string;
}

export function SettingField<K extends SettingKey>({ draft, field, disabled, options, as, placeholder, type, min = 0, max = 100, step = 1, suffix, stacked, label, help }: FieldProps<K>) {
  const def = settingDef(field);
  const value = draft.values[field] as unknown;
  const set = (next: unknown) => draft.set(field, next as SettingValue<K>);
  const issue = draft.issueFor(field);
  const row = {
    settingKey: field,
    label,
    help,
    stacked,
    edited: field in draft.patch,
    error: issue?.severity === "error" ? issue.message : undefined,
    warning: issue?.severity === "warning" ? issue.message : undefined,
  };
  const choices = options ?? [...(def.options ?? [])];

  if (def.type === "boolean") {
    return (
      <SettingRow {...row}>
        <Switch checked={value as boolean} onCheckedChange={set} disabled={disabled} size="md" className="md:ml-auto md:flex" />
      </SettingRow>
    );
  }
  if (def.type === "enum") {
    const segmented = as ? as === "segmented" : choices.length <= 3;
    return (
      <SettingRow {...row} group>
        {segmented ? (
          <SegmentedControl semantics="radio" ariaLabel={label ?? def.label} value={value as string} onChange={set} options={choices.map((o) => ({ ...o, disabled })) as SegmentOption<string>[]} size="sm" />
        ) : (
          <PremiumSelect aria-label={label ?? def.label} value={value as string} onChange={set} options={choices} disabled={disabled} className="w-full" />
        )}
      </SettingRow>
    );
  }
  if (def.type === "time") {
    return (
      <SettingRow {...row} group>
        <TimeSelect aria-label={label ?? def.label} value={value as string} onChange={set} from="00:00" to="23:30" step={30} />
      </SettingRow>
    );
  }
  if (def.type === "number") {
    return (
      <SettingRow {...row} group>
        {max - min <= 200 && !disabled ? (
          <NumberStepper label={label ?? def.label} value={value as number} onChange={set} min={min} max={max} step={step} suffix={suffix} />
        ) : (
          <Input type="number" aria-label={label ?? def.label} value={Number.isNaN(value as number) ? "" : (value as number)} min={min} max={max} step={step} disabled={disabled} onChange={(e) => set(e.target.value === "" ? Number.NaN : Number(e.target.value))} />
        )}
      </SettingRow>
    );
  }
  if (def.type === "image") {
    return (
      <SettingRow {...row} group>
        <ImageField value={value as string | null} onChange={set} alt={label ?? def.label} dark={field === "school.logoDark"} maxSize={field === "appearance.loginBackground" ? 1600 : 480} />
      </SettingRow>
    );
  }
  return (
    <SettingRow {...row}>
      {as === "textarea" ? (
        <Textarea value={value as string} onChange={(e) => set(e.target.value)} placeholder={placeholder} disabled={disabled} rows={3} />
      ) : (
        <Input type={type} value={value as string} onChange={(e) => set(e.target.value)} placeholder={placeholder} disabled={disabled} />
      )}
    </SettingRow>
  );
}
