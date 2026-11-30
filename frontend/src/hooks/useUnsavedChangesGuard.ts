import { useCallback, useEffect, useRef } from "react";
import { useBlocker, type Blocker } from "react-router-dom";

/**
 * Stops navigation while a form has unsaved changes.
 * - In-app links / back button: render a ConfirmDialog while
 *   `blocker.state === "blocked"` and call `blocker.proceed()` / `blocker.reset()`.
 * - Tab close / reload: the browser's own "Leave site?" prompt.
 * Call `allowNextNavigation()` right before navigating on purpose (after a
 * save or delete) so that navigation isn't blocked.
 */
export function useUnsavedChangesGuard(dirty: boolean): { blocker: Blocker; allowNextNavigation: () => void } {
  const bypass = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (bypass.current) {
      bypass.current = false;
      return false;
    }
    return dirty && currentLocation.pathname !== nextLocation.pathname;
  });

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const allowNextNavigation = useCallback(() => {
    bypass.current = true;
  }, []);

  return { blocker, allowNextNavigation };
}
