import { Fragment, useId, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

import { SlidingHighlight } from "@/components/ui/SlidingHighlight";
import { useInstantPick } from "@/hooks/useInstantPick";
import { panelSwap } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface SettingsSection<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
  /** Heading this section sits under (wide screens); sections of a group are listed together. */
  group?: string;
}

/**
 * Settings page frame: a vertical section nav (cards on wide screens, a
 * horizontal scrolling pill row below `lg`) and the active section's content,
 * which fades in when the section changes. The caller keeps the active
 * section (usually in the URL).
 */
export function SettingsLayout<T extends string>({
  sections,
  active,
  onChange,
  label = "Settings sections",
  children,
  footer,
  className,
  horizontal,
  navTop,
  contentKey,
  busy,
}: {
  sections: SettingsSection<T>[];
  active: T;
  onChange: (id: T) => void;
  label?: string;
  children: ReactNode;
  /** Full width under the nav and the section (summaries that belong to the whole page). */
  footer?: ReactNode;
  className?: string;
  /** Pills above the section at every width (a settings panel inside a card). */
  horizontal?: boolean;
  /** Above the section list (a search box). */
  navTop?: ReactNode;
  /** Replays the content's entrance when it changes (default: `active`), so old content can stay while the next section loads. */
  contentKey?: string;
  /** The next section is loading: the current content is dimmed. */
  busy?: boolean;
}) {
  const group = useId();
  const [shown, pick] = useInstantPick(active);
  return (
    <div className={cn("grid items-start gap-grid", !horizontal && "lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]", className)}>
      <nav aria-label={label} className={cn("min-w-0", !horizontal && "lg:sticky lg:top-4")}>
        {navTop && <div className="mb-3">{navTop}</div>}
        <ul className={cn("scrollbar-none relative isolate -mx-1 flex gap-2 overflow-x-auto px-1 pb-1", horizontal && "flex-wrap", !horizontal && navTop !== undefined && "lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto", !horizontal && "lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-x-visible lg:rounded-card lg:border lg:border-border/60 lg:bg-surface lg:p-3 lg:shadow-card")}>
          {sections.map((s, i) => {
            const on = s.id === shown;
            return (
              <Fragment key={s.id}>
                {s.group && s.group !== sections[i - 1]?.group && !horizontal && (
                  <li className={cn("hidden px-3 pb-1 text-2xs font-semibold uppercase tracking-wider text-fg-muted lg:block", i > 0 && "pt-3")}>{s.group}</li>
                )}
                <li className="shrink-0">
                  <button
                    type="button"
                    onClick={() => pick(s.id, () => onChange(s.id))}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "relative flex w-full items-center gap-3 whitespace-nowrap rounded-pill border px-4 py-2 text-sm font-medium transition-colors duration-fast",
                      !horizontal && "lg:rounded-tile lg:border-0",
                      !horizontal && (s.group ? "lg:whitespace-normal lg:py-2 lg:text-left" : "lg:py-3"),
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                      on ? "border-transparent text-primary" : cn("border-border bg-surface text-fg hover:bg-surface-muted", !horizontal && "lg:bg-transparent"),
                    )}
                  >
                    {on && (
                      <SlidingHighlight group={group} className={cn("-inset-px -z-10 rounded-pill border border-primary/40 bg-primary-soft", !horizontal && "lg:inset-0 lg:rounded-tile lg:border-0")}>
                        {!horizontal && <span className="absolute inset-y-2 left-0 hidden w-1 rounded-pill bg-primary lg:block" />}
                      </SlidingHighlight>
                    )}
                    <s.icon className={cn("shrink-0", horizontal || s.group ? "h-4 w-4" : "h-5 w-5", on ? "text-primary" : "text-fg-muted")} aria-hidden />
                    {s.label}
                  </button>
                </li>
              </Fragment>
            );
          })}
        </ul>
      </nav>
      {/* Enter only: waiting for an exit never finished when the section held a sliding SegmentedControl, freezing the switch. */}
      <motion.div
        key={contentKey ?? active}
        variants={panelSwap}
        initial="hidden"
        animate="show"
        aria-busy={busy || undefined}
        className={cn("min-w-0 space-y-grid transition-opacity duration-fast", busy && "opacity-60")}
      >
        {children}
      </motion.div>
      {footer && <div className={cn("min-w-0 space-y-grid", !horizontal && "lg:col-span-2")}>{footer}</div>}
    </div>
  );
}
