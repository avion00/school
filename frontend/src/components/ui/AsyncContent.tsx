import { useRef, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";

import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/utils";

export interface AsyncContentProps<T> {
  query: Pick<UseQueryResult<T>, "data" | "isPending" | "isError" | "refetch" | "isRefetching" | "isPlaceholderData">;
  /** Shown while there is no data yet. Size it like the content (no layout shift). */
  skeleton: ReactNode;
  /** Receives the loaded, non-empty data. */
  children: (data: NonNullable<T>) => ReactNode;
  /** Decides when loaded data counts as empty. Defaults to null or an empty array. */
  isEmpty?: (data: T) => boolean;
  empty?: { title: string; description?: ReactNode; icon?: LucideIcon; action?: ReactNode };
  /** Smaller empty/error states for small cards. */
  compact?: boolean;
  /** Light-on-dark empty/error states (brand or dark cards). */
  inverse?: boolean;
  /**
   * Wraps the empty/error states, for widgets whose whole card comes from the
   * data (e.g. a KPI row): `frame={(n) => <Card className="h-full p-card">{n}</Card>}`.
   */
  frame?: (node: ReactNode) => ReactNode;
  className?: string;
}

const defaultIsEmpty = (data: unknown) => data === null || (Array.isArray(data) && data.length === 0);

/**
 * Renders the right state for a query inside the same box:
 * skeleton → content | error with retry | empty state.
 * The skeleton only appears if loading takes noticeable time, and content fades
 * in only after a wait: cached or quick data simply appears.
 * Data stays visible during background refetches; while a new range loads
 * (placeholder data) the previous render is dimmed instead of flashing a skeleton.
 */
export function AsyncContent<T>({
  query,
  skeleton,
  children,
  isEmpty = defaultIsEmpty,
  empty = { title: "Nothing to show yet" },
  compact,
  inverse,
  frame = (node) => node,
  className,
}: AsyncContentProps<T>) {
  const { data, isPending, isError, refetch, isRefetching, isPlaceholderData } = query;

  const waited = useRef(false);
  let state: "loading" | "error" | "empty" | "ready";
  if (data !== undefined) state = isEmpty(data) ? "empty" : "ready";
  else if (isError) state = "error";
  else state = isPending ? "loading" : "empty";

  if (state === "loading") {
    waited.current = true;
    return (
      <div className={cn("skeleton-delay h-full", className)} aria-busy="true" aria-live="polite">
        <span className="sr-only">Loading…</span>
        {skeleton}
      </div>
    );
  }

  return (
    <div key={state} className={cn("h-full", waited.current && "content-enter", className)}>
      <div
        className={cn("h-full transition-opacity duration-normal ease-out", isPlaceholderData && "opacity-60")}
        aria-busy={isPlaceholderData || undefined}
      >
        {state === "error" && frame(<ErrorState compact={compact} inverse={inverse} onRetry={() => void refetch()} retrying={isRefetching} />)}
        {state === "empty" && frame(<EmptyState compact={compact} inverse={inverse} {...empty} />)}
        {state === "ready" && children(data as NonNullable<T>)}
      </div>
    </div>
  );
}
