import { useSyncExternalStore } from "react";

/** Tailwind breakpoints (px) — keep in sync with tailwind's defaults. */
export const BREAKPOINT = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 } as const;

/** Live `window.matchMedia(query).matches`. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", notify);
      return () => mql.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** True at or above the given Tailwind breakpoint. */
export function useBreakpoint(bp: keyof typeof BREAKPOINT): boolean {
  return useMediaQuery(`(min-width: ${BREAKPOINT[bp]}px)`);
}
