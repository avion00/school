import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Gentle start and landing, with a steady glide between. */
const EASE = "cubic-bezier(0.45, 0.05, 0.25, 1)";
/** Longer trips take longer, so the highlight keeps a similar, unhurried pace. */
const durationFor = (distance: number) => Math.round(Math.min(750, 420 + distance * 0.5));

/**
 * The background behind the current item of a menu or tab row. Render it inside
 * whichever item is current: it glides there from where it was before, passing
 * everything in between.
 *
 * The glide is a browser (Web Animations) transform, so it runs off the main
 * thread: drawing a heavy page can't make it skip or stutter, and it only starts
 * counting once the browser can show it. Give the list `isolate` and this
 * `-z-10` so it passes under the labels.
 */
export function SlidingHighlight({ group, className, children }: { group: string; className?: string; children?: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  // Read during the first render, while the previous highlight is still on screen.
  const [from] = useState(() => document.querySelector(`[data-highlight="${group}"]`)?.getBoundingClientRect() ?? null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate || !from?.width || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = el.getBoundingClientRect();
    if (!to.width) return;
    const x = from.left - to.left;
    const y = from.top - to.top;
    const glide = el.animate(
      [{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transform: "none" }],
      { duration: durationFor(Math.hypot(x, y)), easing: EASE },
    );
    return () => glide.cancel();
  }, [from]);

  return (
    <span ref={ref} data-highlight={group} aria-hidden className={cn("pointer-events-none absolute inset-0 origin-top-left", className)}>
      {children}
    </span>
  );
}
