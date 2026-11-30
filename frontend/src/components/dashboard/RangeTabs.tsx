import { RANGE_OPTIONS } from "@/components/dashboard/meta";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { TimeRange } from "@/types/dashboard";

/** Week / Month / Year switcher used by cards and page headers. */
export function RangeTabs({
  value,
  onChange,
  size = "sm",
  label = "Time range",
}: {
  value: TimeRange;
  onChange: (range: TimeRange) => void;
  size?: "sm" | "md";
  label?: string;
}) {
  return <SegmentedControl options={RANGE_OPTIONS} value={value} onChange={onChange} size={size} ariaLabel={label} />;
}
