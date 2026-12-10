import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";

import { EASE_OUT } from "@/lib/motion";
import { formatNumber } from "@/lib/format";

const COUNT_DURATION = 0.8;

/**
 * Counts from the previous value to `value` when it changes. On mount it shows
 * the value as is: the card's entrance already brings it in, and a count that
 * starts while the card is still waiting to appear looks like a jump.
 * Writes straight to the DOM node, so it does not re-render React per frame.
 * Screen readers get the final formatted value only.
 */
export function CountUp({
  value,
  format = (n) => formatNumber(Math.round(n)),
  duration = COUNT_DURATION,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  /** Seconds (shorter for totals that follow a click). */
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  const reduce = useReducedMotion();
  // Keep the latest formatter without restarting the animation when callers pass inline functions.
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduce || from.current === value) {
      node.textContent = formatRef.current(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration,
      ease: EASE_OUT,
      onUpdate: (n) => {
        // Where it has got to, so an interrupted count carries on from there.
        from.current = n;
        node.textContent = formatRef.current(n);
      },
    });
    return () => controls.stop();
  }, [value, reduce, duration]);

  return (
    <span className={className}>
      <span ref={ref} aria-hidden>
        {format(reduce ? value : from.current)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
