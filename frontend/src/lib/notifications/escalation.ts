/**
 * What nobody acted on: urgent notifications left unread go out by SMS;
 * approvals left waiting remind the approver, then a backup approver.
 */
import { ruleOf } from "./rules";
import { minutesBetween } from "./time";
import type { Notification } from "./types";

export interface EscalationConfig {
  /** Urgent and unread this long → SMS. */
  urgentMinutes: number;
  /** Waiting this long → remind; twice as long → the backup approver. */
  approvalHours: number;
  /** Role asked when the first reminder went unanswered ("" = nobody). */
  backupRole: string;
}

export type EscalationStep = { kind: "sms" | "remind" | "backup"; notification: Notification };

export function dueEscalations(list: Notification[], now: string, config: EscalationConfig): EscalationStep[] {
  const steps: EscalationStep[] = [];
  for (const n of list) {
    if (n.resolvedAt || n.archivedAt || n.heldUntil) continue;
    const kind = ruleOf(n.type)?.escalation;
    if (!kind) continue;
    const age = minutesBetween(n.createdAt, now);
    if (kind === "urgent-sms") {
      if (!n.readAt && n.escalation.level === 0 && age >= config.urgentMinutes) steps.push({ kind: "sms", notification: n });
    } else if (n.escalation.level === 0 && age >= config.approvalHours * 60) {
      steps.push({ kind: "remind", notification: n });
    } else if (n.escalation.level === 1 && config.backupRole && n.escalation.lastAt && minutesBetween(n.escalation.lastAt, now) >= config.approvalHours * 60) {
      steps.push({ kind: "backup", notification: n });
    }
  }
  return steps;
}

/** The notification after a step: a reminder comes back to the top, unread. */
export function afterEscalation(step: EscalationStep, now: string): Notification {
  const n = step.notification;
  const escalation = { level: n.escalation.level + 1, lastAt: now };
  return step.kind === "remind" ? { ...n, escalation, readAt: null, snoozedUntil: null } : { ...n, escalation };
}
