/**
 * A record changed somewhere else (leave approved on the Leave page): every
 * open notification about it is marked done and loses its buttons.
 */
import { ruleOf } from "./rules";
import type { Notification, NotificationModule } from "./types";

export interface Resolution {
  module: NotificationModule;
  /** The record that was decided. */
  recordId: string;
  /** Only these kinds (default: every open one that can be acted on). */
  types?: string[];
  by: string;
  /** "Approved", "Rejected", "Done"… */
  outcome: string;
  at: string;
}

const actionable = (n: Notification) => n.actions.some((a) => a.kind !== "open") || n.priority === "action" || ruleOf(n.type)?.escalation === "approval-reminder";

export function resolveNotifications(list: Notification[], r: Resolution): { list: Notification[]; changed: Notification[] } {
  const changed: Notification[] = [];
  const next = list.map((n) => {
    if (n.resolvedAt || n.record?.module !== r.module || n.record.id !== r.recordId) return n;
    if (r.types ? !r.types.includes(n.type) : !actionable(n)) return n;
    const done: Notification = {
      ...n,
      priority: "done",
      actions: [],
      resolvedAt: r.at,
      resolvedBy: r.by,
      outcome: r.outcome,
      snoozedUntil: null,
      heldUntil: null,
    };
    changed.push(done);
    return done;
  });
  return { list: changed.length ? next : list, changed };
}
