import { useEffect, useState } from "react";

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** True once the target time has passed. */
  done: boolean;
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Splits the time left until `target` into whole units (never negative). */
export function countdownParts(target: Date | number | string, now: number = Date.now()): CountdownParts {
  const left = Math.max(0, new Date(target).getTime() - now);
  return {
    days: Math.floor(left / DAY),
    hours: Math.floor((left % DAY) / HOUR),
    minutes: Math.floor((left % HOUR) / MINUTE),
    seconds: Math.floor((left % MINUTE) / SECOND),
    done: left === 0,
  };
}

/** Live countdown that re-renders every `tickMs` (default 1s) until the target. */
export function useCountdown(target: Date | number | string | undefined, tickMs = SECOND): CountdownParts | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (target === undefined) return;
    const id = window.setInterval(() => setNow(Date.now()), tickMs);
    return () => window.clearInterval(id);
  }, [target, tickMs]);

  return target === undefined ? null : countdownParts(target, now);
}
