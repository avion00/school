import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

/** Reads `defaults`' keys from the query string (missing keys fall back to the default). */
export function readUrlState<T extends Record<string, string>>(params: URLSearchParams, defaults: T): T {
  const out = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T & string)[]) {
    const v = params.get(key);
    if (v !== null) out[key] = v as T[typeof key];
  }
  return out;
}

/** Writes a patch into the params; values equal to the default (or empty) are removed to keep URLs short. */
export function writeUrlState<T extends Record<string, string>>(params: URLSearchParams, defaults: T, patch: Partial<T>): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === "" || value === defaults[key]) next.delete(key);
    else next.set(key, value);
  }
  return next;
}

/**
 * Page state kept in the URL (search, filters, tab, page, sort, view), so it
 * survives reloads, back/forward and shared links. All values are strings.
 * Updates replace the history entry (no back-button spam).
 */
export function useUrlState<T extends Record<string, string>>(defaults: T) {
  const [params, setParams] = useSearchParams();
  // Defaults are a static object per page; stringify keeps the memo stable for inline literals.
  const key = JSON.stringify(defaults);
  const state = useMemo(() => readUrlState(params, JSON.parse(key) as T), [params, key]);
  const update = useCallback(
    (patch: Partial<T>, opts?: { push?: boolean }) => setParams((prev) => writeUrlState(prev, JSON.parse(key) as T, patch), { replace: !opts?.push }),
    [setParams, key],
  );
  const reset = useCallback(
    (keys: (keyof T & string)[]) =>
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        keys.forEach((k) => next.delete(k));
        return next;
      }, { replace: true }),
    [setParams],
  );
  return [state, update, reset] as const;
}
