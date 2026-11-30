import { useEffect, useState, type RefObject } from "react";

/**
 * Rows to render in a long list of fixed-height rows inside a scroll
 * container: only the visible ones plus `overscan` on each side. Returns the
 * index range and the spacer heights that stand in for the rest. Off (all
 * rows) when `enabled` is false or the row height is unknown.
 */
export function useWindowedRows(
  container: RefObject<HTMLElement | null>,
  { count, rowHeight, overscan = 6, enabled = true, offset = 0 }: { count: number; rowHeight: number; overscan?: number; enabled?: boolean; offset?: number },
) {
  const [view, setView] = useState({ top: 0, height: 800 });

  useEffect(() => {
    const el = container.current;
    if (!el || !enabled) return;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setView({ top: el.scrollTop, height: el.clientHeight || 800 }));
    };
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", read);
      ro?.disconnect();
    };
  }, [container, enabled]);

  if (!enabled || rowHeight <= 0) return { start: 0, end: count, before: 0, after: 0 };
  const start = Math.max(0, Math.floor((view.top - offset) / rowHeight) - overscan);
  const end = Math.min(count, Math.ceil((view.top - offset + view.height) / rowHeight) + overscan);
  return { start, end, before: start * rowHeight, after: Math.max(0, (count - end) * rowHeight) };
}
