/** Short commands: "collect fee for Aarav", "mark attendance 8A", "open mark ledger class 10". */
import type { Permission } from "@/lib/access/permissions";

export type IntentId = "collect-fee" | "mark-attendance" | "new-notice" | "mark-ledger" | "add-student" | "add-teacher" | "find-receipt" | "send-message";

export interface Intent {
  id: IntentId;
  /** Whom or what it is about, as typed ("aarav"). */
  subject?: string;
  classNo?: number;
  section?: string;
  receipt?: string;
}

const CLASS = String.raw`(?:(?:for|of)\s+)?(?:class\s+|grade\s+)?(1[0-2]|[1-9])\s*-?\s*([a-e])?`;

const PATTERNS: [RegExp, (m: RegExpMatchArray) => Intent][] = [
  [/^(?:collect|take|receive|add)\s+(?:a\s+)?(?:fees?|payment)(?:\s+(?:for|from|of))?(?:\s+(.+))?$/, (m) => ({ id: "collect-fee", subject: m[1] })],
  [new RegExp(`^(?:mark|take)\\s+(?:the\\s+)?attendance(?:\\s+${CLASS})?$`), (m) => ({ id: "mark-attendance", classNo: m[1] ? Number(m[1]) : undefined, section: m[2]?.toUpperCase() })],
  [new RegExp(`^(?:open\\s+|show\\s+)?mark\\s*ledger(?:\\s+${CLASS})?$`), (m) => ({ id: "mark-ledger", classNo: m[1] ? Number(m[1]) : undefined, section: m[2]?.toUpperCase() })],
  [/^(?:new|create|write|add|publish)\s+(?:a\s+)?notice$/, () => ({ id: "new-notice" })],
  [/^(?:add|new|admit|enrol|enroll)\s+(?:a\s+)?student$/, () => ({ id: "add-student" })],
  [/^(?:add|new)\s+(?:a\s+)?teacher$/, () => ({ id: "add-teacher" })],
  [/^(?:send|compose|new)\s+(?:a\s+)?(?:message|sms)$/, () => ({ id: "send-message" })],
  [/^(?:(?:find|open|show)\s+)?(?:receipt\s+)?(rcp-\d{4}-\d{3,})$/, (m) => ({ id: "find-receipt", receipt: m[1].toUpperCase() })],
];

export function parseIntent(query: string): Intent | null {
  const text = query.trim().toLowerCase().replace(/\s+/g, " ");
  for (const [pattern, build] of PATTERNS) {
    const match = text.match(pattern);
    if (match) return build(match);
  }
  return null;
}

export interface ActionTarget {
  /** A matched person, for actions about one. */
  id: string;
  name: string;
}

export interface QuickAction {
  id: string;
  title: string;
  subtitle?: string;
  route: string;
  permission: Permission;
  level?: "class" | "school";
}

const section = (i: Intent) => (i.classNo ? `${i.classNo}${i.section ?? ""}` : "");

/** What an intent offers; `matches` are the students found for its subject. */
export function actionsFor(intent: Intent, matches: ActionTarget[] = []): QuickAction[] {
  switch (intent.id) {
    case "collect-fee":
      return matches.length
        ? matches.slice(0, 4).map((s) => ({ id: `collect:${s.id}`, title: `Collect fee for ${s.name}`, route: `/finance/collect?student=${s.id}`, permission: "fees.create", level: "school" }))
        : [{ id: "collect", title: "Collect a fee", subtitle: intent.subject ? `No student matches “${intent.subject}”` : undefined, route: "/finance/collect", permission: "fees.create", level: "school" }];
    case "mark-attendance":
      return intent.classNo
        ? (intent.section ? [intent.section] : ["A", "B", "C"]).map((s) => ({ id: `attendance:${intent.classNo}${s}`, title: `Mark attendance ${intent.classNo}${s}`, route: `/attendance/students/c${intent.classNo}/${s}`, permission: "attendance.create" }))
        : [{ id: "attendance", title: "Mark attendance", route: "/attendance/students", permission: "attendance.create", level: "class" }];
    case "mark-ledger":
      return [{ id: `ledger:${section(intent)}`, title: intent.classNo ? `Open mark ledger, class ${section(intent)}` : "Open the mark ledger", route: `/reports/run/mark-ledger${intent.classNo ? `?classId=c${intent.classNo}${intent.section ? `&sectionId=c${intent.classNo}-${intent.section}` : ""}` : ""}`, permission: "reports.view" }];
    case "new-notice":
      return [{ id: "notice", title: "New notice", route: "/communication/compose?type=notice", permission: "communication.create" }];
    case "add-student":
      return [{ id: "student", title: "Add a student", route: "/students/new", permission: "students.create" }];
    case "add-teacher":
      return [{ id: "teacher", title: "Add a teacher", route: "/teachers/new", permission: "teachers.create" }];
    case "send-message":
      return [{ id: "message", title: "Send a message", route: "/communication/compose", permission: "communication.create" }];
    case "find-receipt":
      return [{ id: `receipt:${intent.receipt}`, title: `Find receipt ${intent.receipt}`, route: `/finance/payments?q=${intent.receipt}&from=2000-01-01`, permission: "fees.view", level: "school" }];
  }
}

/** Offered before anything is typed (as each person is allowed). */
export const STARTER_QUERIES = ["collect fee", "mark attendance", "new notice", "add student", "open mark ledger"] as const;
