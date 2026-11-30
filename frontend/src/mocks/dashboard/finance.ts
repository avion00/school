import { shift } from "@/lib/dates";
import { localise, seedProfile } from "@/mocks/schools";
import type { ActivityItem, Approval, TopPerformer } from "@/types/dashboard";

/** Mock data for the Finance & Activity tab (Image 3). */

const ago = (now: Date, minutes: number) => shift(now, { minutes: -minutes }).toISOString();

export const mockApprovals = (now = new Date()): Approval[] =>
  seedProfile().empty
    ? []
    : localise<Approval[]>([
        { id: "ap-leave", kind: "leave", title: "Leave Request", subject: "Ms. Shova Sharma", personName: "Shova Sharma", requestedAt: ago(now, 120) },
        { id: "ap-marks", kind: "marks", title: "Marks Approval", subject: "Class 9 Science", personName: "Bikash Adhikari", requestedAt: ago(now, 180) },
        { id: "ap-admission", kind: "admission", title: "Admission Request", subject: "Aarav Thapa", personName: "Aarav Thapa", requestedAt: ago(now, 240) },
      ]);

export const mockTopPerformers = (): TopPerformer[] =>
  seedProfile().empty
    ? []
    : localise<TopPerformer[]>([
        { id: "tp-aarav", rank: 1, name: "Aarav Sharma", className: "Class 10", scorePct: 98.5 },
        { id: "tp-diya", rank: 2, name: "Diya Thapa", className: "Class 9", scorePct: 96.8 },
        { id: "tp-rohan", rank: 3, name: "Rohan Karki", className: "Class 8", scorePct: 95.2 },
      ]);

/** `payer`: the family on the latest fee receipt (from the finance store). */
export const mockActivity = (now = new Date(), payer?: string): ActivityItem[] =>
  seedProfile().empty
    ? []
    : [
        { id: "ac-att", kind: "attendance", message: "Attendance marked for Class 6A", at: ago(now, 10) },
        ...(payer ? [{ id: "ac-fee", kind: "fee" as const, message: `Fee received from ${payer}`, at: ago(now, 32) }] : []),
        { id: "ac-notice", kind: "notice", message: "Notice published: Winter Break", at: ago(now, 60) },
        { id: "ac-result", kind: "result", message: "Results uploaded for Class 9", at: ago(now, 120) },
      ];

