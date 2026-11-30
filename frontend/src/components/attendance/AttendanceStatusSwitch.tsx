import { MARK_ORDER, STATUS_META } from "@/components/attendance/meta";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { MarkStatus } from "@/types/attendance";

const OPTIONS = MARK_ORDER.map((s) => ({ value: s, label: STATUS_META[s].short, srLabel: STATUS_META[s].label, tone: STATUS_META[s].tone }));

/**
 * P / L / A / E segmented control coloured by the attendance status tokens.
 * A radio group (arrow keys move and select); the selection pill slides.
 * `null` = not marked yet (nothing selected).
 */
export function AttendanceStatusSwitch({
  value,
  onChange,
  name,
  disabled,
  stretch = true,
  className,
}: {
  value: MarkStatus | null;
  onChange: (status: MarkStatus) => void;
  /** Whose status ("Aarav Thapa") — names the radio group. */
  name: string;
  disabled?: boolean;
  stretch?: boolean;
  className?: string;
}) {
  return (
    <SegmentedControl
      options={OPTIONS}
      value={value}
      onChange={onChange}
      semantics="radio"
      ariaLabel={`Attendance for ${name}`}
      size="sm"
      stretch={stretch}
      disabled={disabled}
      className={className}
    />
  );
}
