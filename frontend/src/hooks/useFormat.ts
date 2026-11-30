import { useMemo, useSyncExternalStore } from "react";

import { createFormatter, getFormatConfig, getFormatVersion, subscribeFormat } from "@/lib/format";

/** Formatters bound to the current regional settings; re-renders when they change. */
export function useFormat() {
  const config = useSyncExternalStore(subscribeFormat, getFormatConfig, getFormatConfig);
  return useMemo(() => createFormatter(config), [config]);
}

/** Changes whenever the display formats do: a `key` for subtrees that format outside React state. */
export const useFormatVersion = () => useSyncExternalStore(subscribeFormat, getFormatVersion, getFormatVersion);
