import { startTransition, useCallback, useState } from "react";

/**
 * Shows a choice the moment it is clicked, before the page behind it has been
 * drawn. The real change runs as a transition; when it lands (or is refused,
 * for example by an unsaved-changes prompt) `value` takes over again.
 *
 * Pass `commit` to make the change here: it waits until the choice is on screen,
 * so drawing a heavy view can't hold the highlight back. Leave it out for links:
 * the router's own update is a transition from the same click.
 */
export function useInstantPick<T>(value: T) {
  const [picked, setPicked] = useState<{ value: T } | null>(null);
  const pick = useCallback((next: T, commit?: () => void) => {
    setPicked({ value: next });
    const land = () =>
      startTransition(() => {
        commit?.();
        setPicked(null);
      });
    // A frame, then a task: by then the browser has painted the new choice.
    if (commit) requestAnimationFrame(() => setTimeout(land));
    else land();
  }, []);
  return [picked ? picked.value : value, pick] as const;
}
