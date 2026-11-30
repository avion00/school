/** Development: makes the current page fail once, to see the error page. */
import { useSyncExternalStore } from "react";

import { subscribeThrow, throwRequested, thrown } from "./throwStore";

export function ThrowOnDemand() {
  const wanted = useSyncExternalStore(subscribeThrow, throwRequested);
  if (wanted) {
    // Cleared first, so "Try again" shows the page.
    thrown();
    throw new Error("Test error thrown from the development panel");
  }
  return null;
}
