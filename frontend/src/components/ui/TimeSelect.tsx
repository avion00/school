import { useMemo } from "react";
import { Clock } from "lucide-react";

import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { useFormatVersion } from "@/hooks/useFormat";
import { formatTime, fromMinutes, toMinutes } from "@/lib/attendance";

/** Time picker in the select style: "9:10 AM" options every `step` minutes between `from` and `to`. Value is "HH:MM". */
export function TimeSelect({
  value,
  onChange,
  from = "06:00",
  to = "18:00",
  step = 5,
  id,
  invalid,
  "aria-label": ariaLabel,
  className,
  compact,
}: {
  value: string;
  onChange: (value: string) => void;
  from?: string;
  to?: string;
  step?: number;
  id?: string;
  invalid?: boolean;
  "aria-label"?: string;
  className?: string;
  /** Short, borderless, no clock icon (inline rows). */
  compact?: boolean;
}) {
  // The labels follow the 12 / 24-hour setting.
  const formats = useFormatVersion();
  const options = useMemo(() => {
    const out: { value: string; label: string }[] = [];
    for (let m = toMinutes(from); m <= toMinutes(to); m += step) out.push({ value: fromMinutes(m), label: formatTime(fromMinutes(m)) });
    // Keep an off-grid saved value selectable.
    if (value && !out.some((o) => o.value === value)) out.push({ value, label: formatTime(value) });
    return out.sort((a, b) => a.value.localeCompare(b.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `formats` stands for the active time format
  }, [from, to, step, value, formats]);
  return <PremiumSelect id={id} value={value} onChange={onChange} options={options} icon={compact ? undefined : Clock} size={compact ? "compact" : "default"} tone={compact ? "soft" : "outline"} invalid={invalid} aria-label={ariaLabel} className={className} />;
}
