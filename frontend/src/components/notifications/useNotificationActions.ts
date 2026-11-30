/**
 * Running a notification's buttons: 2-step where needed, progress, the result,
 * and the reason when it fails. Shared by the bell, the page and the toasts.
 */
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { withTwoStep } from "@/components/access/twoStep";
import { loadNotifications } from "@/hooks/notifications/useNotifications";
import type { Notification, NotificationAction } from "@/lib/notifications/types";

export type ActionState = { status: "busy"; actionId: string } | { status: "done"; outcome: string } | { status: "failed"; reason: string };

/** Query roots a decision may change, so open pages redraw. */
const AFFECTED = [["teachers"], ["attendance"], ["finance"], ["exams"], ["timetable"], ["users"], ["dashboard"]];

export function useNotificationActions(onNavigate?: () => void) {
  const [states, setStates] = useState<Record<string, ActionState>>({});
  const navigate = useNavigate();
  const queries = useQueryClient();

  const open = useCallback(
    async (n: Notification) => {
      (await loadNotifications()).markRead([n.id]);
      onNavigate?.();
      if (n.record) navigate(n.record.route);
    },
    [navigate, onNavigate],
  );

  const run = useCallback(
    (n: Notification, action: NotificationAction, reason?: string) => {
      if (action.kind !== "approve" && action.kind !== "reject") return void open(n);
      const go = async () => {
        setStates((s) => ({ ...s, [n.id]: { status: "busy", actionId: action.id } }));
        try {
          const service = await loadNotifications();
          const outcome = await service.perform(n.id, action.id, reason);
          setStates((s) => ({ ...s, [n.id]: { status: "done", outcome } }));
          for (const queryKey of AFFECTED) void queries.invalidateQueries({ queryKey });
        } catch (error) {
          setStates((s) => ({ ...s, [n.id]: { status: "failed", reason: error instanceof Error ? error.message : "That didn't work. Try again." } }));
        }
      };
      if (action.sensitive && action.requiresPermission) withTwoStep(action.requiresPermission, () => void go());
      else void go();
    },
    [open, queries],
  );

  return { states, run, open };
}
