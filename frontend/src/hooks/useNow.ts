import { useEffect, useState } from "react";

/**
 * The current time, re-rendering every `intervalMs` (live clocks, "current
 * period" highlights, countdowns). Paused while the tab is hidden (catches up
 * when it's shown again); the interval is cleared on unmount.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: number | undefined;
    const start = () => {
      if (id !== undefined) return;
      setNow(new Date());
      id = window.setInterval(() => setNow(new Date()), intervalMs);
    };
    const stop = () => {
      if (id !== undefined) window.clearInterval(id);
      id = undefined;
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
  return now;
}
