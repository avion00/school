import { AnimatePresence, motion } from "framer-motion";

import { listItemIn } from "@/lib/motion";
import type { Notification } from "@/lib/notifications/types";
import { groupByDay } from "@/lib/notifications/view";

import { applyMenuChoice } from "./menuChoices";
import { NotificationItem } from "./NotificationItem";
import { useNotificationActions } from "./useNotificationActions";

/**
 * Notifications under day headings (or Today / Earlier in the bell): a real
 * list whose newest rows slide in at the top.
 */
export function NotificationList({
  items,
  now,
  compact,
  earlier,
  selected,
  onSelectedChange,
  onNavigate,
}: {
  items: Notification[];
  now: string;
  compact?: boolean;
  /** Only two groups: Today and Earlier. */
  earlier?: boolean;
  selected?: ReadonlySet<string>;
  onSelectedChange?: (id: string, selected: boolean) => void;
  /** Called before leaving for a record (closes the bell). */
  onNavigate?: () => void;
}) {
  const { states, run, open } = useNotificationActions(onNavigate);
  let groups: { group: string; items: Notification[] }[] = groupByDay(items, now);
  if (earlier) {
    const today = groups.find((g) => g.group === "Today");
    const rest = groups.filter((g) => g.group !== "Today").flatMap((g) => g.items);
    groups = [...(today ? [today] : []), ...(rest.length ? [{ group: "Earlier", items: rest }] : [])];
  }

  return (
    <div className="space-y-3">
      {groups.map(({ group, items: rows }) => (
        <section key={group} aria-label={group}>
          <h3 className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wider text-fg-muted">{group}</h3>
          <ul className="space-y-1">
            <AnimatePresence initial={false}>
              {rows.map((n) => (
                <motion.li key={n.id} variants={listItemIn} initial="hidden" animate="show" exit={{ opacity: 0 }}>
                  <NotificationItem
                    notification={n}
                    now={now}
                    compact={compact}
                    state={states[n.id]}
                    onAction={(action, reason) => run(n, action, reason)}
                    onOpen={() => void open(n)}
                    onMenu={compact ? undefined : (choice) => void applyMenuChoice(n, choice)}
                    selected={selected?.has(n.id)}
                    onSelectedChange={onSelectedChange ? (v) => onSelectedChange(n.id, v) : undefined}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ))}
    </div>
  );
}
