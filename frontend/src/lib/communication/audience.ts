/**
 * Resolves an audience (static ids or dynamic rules) to the people it reaches,
 * from directory facts the stores provide. Parents with several children are
 * counted once; people who opted out of every requested channel are left out.
 */
import type { Audience, AudienceRule, Channel, Contact } from "@/types/communication";

export interface DirectoryStudent {
  id: string;
  sectionId: string;
  grade: number;
  hasDues: boolean;
  absentToday: boolean;
  route: string | null;
}

export interface Directory {
  /** Parents, teachers, students and staff. Parents carry their children in `studentIds`. */
  contacts: Contact[];
  students: DirectoryStudent[];
  /** Department per teacher contact id. */
  departments?: Record<string, string>;
}

function studentTest(rule: AudienceRule): ((s: DirectoryStudent) => boolean) | null {
  switch (rule.kind) {
    case "class":
      return (s) => s.grade === rule.grade;
    case "section":
      return (s) => s.sectionId === rule.sectionId;
    case "has-dues":
      return (s) => s.hasDues;
    case "absent-today":
      return (s) => s.absentToday;
    case "transport":
      return (s) => s.route === rule.route;
    default:
      return null;
  }
}

/** Dues, absences and transport rules reach parents. */
const roleOf = (rule: AudienceRule) => ("role" in rule ? rule.role : "parents");

/** How many of this contact's children (or themself) a rule matches; 0 = not in it. */
function matchCount(rule: AudienceRule, contact: Contact, students: Map<string, DirectoryStudent>, departments: Record<string, string>): number {
  switch (rule.kind) {
    case "people":
      return rule.ids.includes(contact.id) ? 1 : 0;
    case "role":
      return contact.role === rule.role ? 1 : 0;
    case "department":
      return contact.role === "teachers" && departments[contact.id] === rule.department ? 1 : 0;
    default: {
      if (contact.role !== roleOf(rule)) return 0;
      const test = studentTest(rule);
      if (!test) return 0;
      return contact.studentIds.filter((id) => {
        const s = students.get(id);
        return !!s && test(s);
      }).length;
    }
  }
}

export interface ResolvedAudience {
  contacts: Contact[];
  /** Matches before de-duplication (a parent of two matching children counts twice). */
  matched: number;
  duplicates: number;
  optedOut: number;
}

export function resolveAudience(audience: Pick<Audience, "rules">, dir: Directory, channels: Channel[] = []): ResolvedAudience {
  const students = new Map(dir.students.map((s) => [s.id, s]));
  const departments = dir.departments ?? {};
  const byId = new Map<string, Contact>();
  let matched = 0;
  for (const rule of audience.rules) {
    for (const c of dir.contacts) {
      const n = matchCount(rule, c, students, departments);
      if (!n) continue;
      matched += n;
      byId.set(c.id, c);
    }
  }
  let optedOut = 0;
  const contacts: Contact[] = [];
  for (const c of byId.values()) {
    if (channels.length && channels.every((ch) => c.optedOut.includes(ch))) optedOut++;
    else contacts.push(c);
  }
  return { contacts, matched, duplicates: matched - byId.size, optedOut };
}

const cap = (r: string) => r[0].toUpperCase() + r.slice(1);

/** Readable label for a rule ("Parents · Class 8"). */
export function ruleLabel(rule: AudienceRule, sectionLabel: (id: string) => string = (id) => id): string {
  switch (rule.kind) {
    case "role":
      return `All ${cap(rule.role)}`;
    case "class":
      return `${cap(rule.role)} · Class ${rule.grade}`;
    case "section":
      return `${cap(rule.role)} · ${sectionLabel(rule.sectionId)}`;
    case "department":
      return `Teachers · ${rule.department}`;
    case "has-dues":
      return "Parents with fee dues";
    case "absent-today":
      return "Absent today's parents";
    case "transport":
      return `Transport · ${rule.route}`;
    case "people":
      return rule.ids.length === 1 ? "1 person" : `${rule.ids.length} people`;
  }
}

export const audienceLabel = (rules: AudienceRule[], sectionLabel?: (id: string) => string) => rules.map((r) => ruleLabel(r, sectionLabel)).join(", ");

/** Stable key for a rule (chip ids, de-duplicating picks). */
export const ruleKey = (rule: AudienceRule) => JSON.stringify(rule);
