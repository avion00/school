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
const GRADES = Array.from({ length: 10 }, (_, i) => i + 1);

/** Every rule the picker offers, by value. */
export const PICKS: { value: string; label: string; rule: AudienceRule }[] = [
  ...GRADES.map((g) => ({ value: `pc${g}`, label: `Parents · Class ${g}`, rule: { kind: "class", role: "parents", grade: g } as AudienceRule })),
  ...GRADES.map((g) => ({ value: `sc${g}`, label: `Students · Class ${g}`, rule: { kind: "class", role: "students", grade: g } as AudienceRule })),
  ...DEPARTMENTS.map((d) => ({ value: `td-${d}`, label: `Teachers · ${d}`, rule: { kind: "department", department: d } as AudienceRule })),
  ...ROUTES.map((r) => ({ value: `tr-${r}`, label: `Transport · ${r}`, rule: { kind: "transport", route: r } as AudienceRule })),
];

