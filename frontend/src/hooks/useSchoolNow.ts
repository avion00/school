import { useEffect, useState } from "react";

import { useNow } from "@/hooks/useNow";
import { schoolNow, subscribeDevClock } from "@/services/clock";

/**
 * The school clock (services/clock.ts), ticking every `intervalMs`: 1 s for
 * clocks and the Now line, 30 s for derived state (current period, presence).
 * Re-renders at once when dev time travel changes; pauses while the tab is hidden.
 */
export function useSchoolNow(intervalMs = 30_000): Date {
  const real = useNow(intervalMs);
  const [, bump] = useState(0);
  useEffect(() => subscribeDevClock(() => bump((n) => n + 1)), []);
  return schoolNow(real);
}
