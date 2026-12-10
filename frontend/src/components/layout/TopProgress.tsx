import { useSyncExternalStore } from "react";

import { chunksWaiting, subscribeChunks } from "@/lib/lazyRoute";

/**
 * A thin bar along the top while a page's code is still downloading. It waits
 * a moment before appearing (CSS), so a quick load never flashes it.
 */
export function TopProgress() {
  const busy = useSyncExternalStore(subscribeChunks, chunksWaiting, chunksWaiting);
  if (!busy) return null;
  return (
    <div role="progressbar" aria-label="Loading" className="top-progress print:hidden">
      <span />
    </div>
  );
}
