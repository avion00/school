/**
 * What a notification's buttons do: the owning module's own service, with its
 * permission, approval and 2-step rules. The module then closes the open
 * notifications about the record, wherever the decision was made.
 */
import type { Notification, NotificationAction } from "@/lib/notifications/types";
import { sessionCan } from "@/services/accessSession";

type Runner = (n: Notification, approve: boolean, reason: string) => Promise<unknown>;

const finance: Runner = async (n, approve) => (await import("@/services/financeService")).financeService.decideApproval(n.record!.id, approve);

const RUNNERS: Record<string, Runner> = {
  "teacher-leave-requested": async (n, approve, reason) => {
    const { teacherService } = await import("@/services/teacherService");
    return approve ? teacherService.approveLeave(n.record!.id) : teacherService.rejectLeave(n.record!.id, reason);
  },
  "student-leave-requested": async (n, approve, reason) => {
    const { attendanceService } = await import("@/services/attendanceService");
    return approve ? attendanceService.approveStudentLeave(n.record!.id) : attendanceService.rejectStudentLeave(n.record!.id, reason);
  },
  "refund-requested": finance,
  "void-requested": finance,
  "discount-requested": finance,
  "expense-requested": finance,
  "paper-submitted": async (n) => (await import("@/services/examService")).examService.approvePaper(n.record!.id),
  "access-requested": async (n, approve, reason) => (await import("@/services/accessRequestService")).accessRequestService.decide(n.record!.id, approve, reason),
  "support-access-requested": async (n, approve) => (await import("@/services/platform/supportService")).decideSupport(n.record!.id, approve),
};

export async function runAction(n: Notification, action: NotificationAction, reason: string): Promise<string> {
  if (action.requiresPermission && !sessionCan(action.requiresPermission)) throw new Error("You don't have access to do that.");
  const run = RUNNERS[n.type];
  if (!run || !n.record || (action.kind !== "approve" && action.kind !== "reject")) throw new Error("Open the record to act on it.");
  const approve = action.kind === "approve";
  await run(n, approve, reason);
  return approve ? "Approved" : n.type === "access-requested" || n.type === "support-access-requested" ? "Denied" : "Rejected";
}
