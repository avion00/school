import { ruleLabel } from "@/lib/communication/audience";
import type { AudienceRule } from "@/types/communication";

/** "c8-A" → "8A" */
const sectionLabel = (id: string) => id.replace(/^c(\d+)-/, "$1");
export const labelOfRule = (r: AudienceRule) => ruleLabel(r, sectionLabel);
export const labelOfRules = (rules: AudienceRule[]) => rules.map(labelOfRule).join(", ");

export const QUICK: { id: string; label: string; rules: AudienceRule[] }[] = [
  { id: "all-parents", label: "All Parents", rules: [{ kind: "role", role: "parents" }] },
  { id: "all-teachers", label: "All Teachers", rules: [{ kind: "role", role: "teachers" }] },
  { id: "all-students", label: "All Students", rules: [{ kind: "role", role: "students" }] },
  { id: "dues", label: "Parents with fee dues", rules: [{ kind: "has-dues" }] },
  { id: "absent", label: "Absent today's parents", rules: [{ kind: "absent-today" }] },
];

const DEPARTMENTS = ["Mathematics", "Science", "English", "Nepali", "Social", "Computer", "Others"];
const ROUTES = ["Route 1", "Route 2", "Route 3", "Route 4", "Route 5", "Route 6"];

export interface Pick {
  value: string;
  label: string;
  rule: AudienceRule;
}

/** The school's own classes, sections, houses, streams and optional subjects. */
export interface AudienceGroups {
  grades: number[];
  sections: { id: string; short: string }[];
  houses: { id: string; name: string }[];
  streams: { id: string; name: string }[];
  optional: { subjectId: string; grade: number; name: string }[];
  /** Skills Parents › Volunteers have listed. */
  volunteerSkills?: string[];
}

const pick = (value: string, rule: AudienceRule): Pick => ({ value, label: labelOfRule(rule), rule });

/** Every rule the picker offers, by value. Aid recipients only for people who review aid. */
export function audiencePicks(groups: AudienceGroups | undefined, opts: { aid?: boolean; volunteers?: boolean } = {}): Pick[] {
  const g = groups ?? { grades: [], sections: [], houses: [], streams: [], optional: [] };
  return [
    pick("pg-appointments", { kind: "parent-group", group: "appointments-tomorrow" }),
    ...(opts.volunteers ? [pick("pg-volunteers", { kind: "parent-group", group: "volunteers" }), ...(g.volunteerSkills ?? []).map((skill) => pick(`pg-vol-${skill}`, { kind: "parent-group", group: "volunteers", skill }))] : []),
    ...(opts.aid ? [pick("pg-aid", { kind: "parent-group", group: "aid-recipients" })] : []),
    ...g.grades.map((grade) => pick(`pc${grade}`, { kind: "class", role: "parents", grade })),
    ...g.grades.map((grade) => pick(`sc${grade}`, { kind: "class", role: "students", grade })),
    ...g.sections.map((s) => pick(`ps-${s.id}`, { kind: "section", role: "parents", sectionId: s.id })),
    ...g.optional.map((o) => pick(`po-${o.grade}-${o.subjectId}`, { kind: "optional", role: "parents", subjectId: o.subjectId, grade: o.grade, name: o.name })),
    ...g.streams.map((s) => pick(`pst-${s.id}`, { kind: "stream", role: "parents", streamId: s.id, name: s.name })),
    ...g.houses.flatMap((h) => (["students", "parents"] as const).map((role) => pick(`h-${role}-${h.id}`, { kind: "house", role, houseId: h.id, name: h.name }))),
    ...DEPARTMENTS.map((d) => pick(`td-${d}`, { kind: "department", department: d })),
    ...ROUTES.map((r) => pick(`tr-${r}`, { kind: "transport", route: r })),
  ];
}
