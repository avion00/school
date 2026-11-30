/**
 * Mock "ask in plain words": finds the matching report (or describes a custom
 * one) and says which filters it understood. Pure and read-only.
 */
import { describeRule, fieldOf, normaliseSpec, suggestTitle } from "@/lib/reports/builder";
import type { AskResult, BuilderRule, BuilderSpec, FilterValues, ReportMeta, TopicId, UnderstoodPart } from "@/types/reports";

const STOP = new Set(["the", "a", "an", "of", "for", "with", "and", "in", "to", "me", "show", "list", "report", "reports", "all", "need", "i", "get", "please", "give"]);

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    // "students" and "student" are the same word here.
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));

interface Scope {
  filters: FilterValues;
  understood: UnderstoodPart[];
  /** The text without the parts already understood. */
  rest: string;
}

function readScope(text: string): Scope {
  const filters: FilterValues = {};
  const understood: UnderstoodPart[] = [];
  let rest = ` ${text.toLowerCase()} `;
  const take = (re: RegExp, apply: (m: RegExpExecArray) => void) => {
    const m = re.exec(rest);
    if (!m) return;
    apply(m);
    rest = rest.replace(m[0], " ");
  };
  take(/\b(?:class|grade)\s*(10|[1-9])\s*([a-c])?\b|\b(10|[1-9])\s?([a-c])\b/, (m) => {
    const grade = m[1] ?? m[3];
    const section = (m[2] ?? m[4])?.toUpperCase();
    filters.classId = `c${grade}`;
    understood.push({ key: "classId", label: `Class ${grade}` });
    if (section) {
      filters.sectionId = section;
      understood.push({ key: "sectionId", label: `Section ${section}` });
    }
  });
  take(/\b(?:below|under|less than)\s*(\d{1,3})\s*%/, (m) => {
    filters.threshold = m[1];
    understood.push({ key: "threshold", label: `Below ${m[1]}%` });
  });
  take(/\b(first|1st|second|2nd|final)\s+(?:terminal|term|exam)\b/, (m) => {
    filters.exam = m[1] === "first" || m[1] === "1st" ? "ex-t1" : m[1] === "final" ? "ex-final" : "ex-t2";
    understood.push({ key: "exam", label: m[0].trim().replace(/\b\w/g, (c) => c.toUpperCase()) });
  });
  return { filters, understood, rest };
}

/** Phrases that describe a custom list ("… with parent phone numbers"). */
const FIELD_PHRASES: [RegExp, string[]][] = [
  [/parent.*(phone|number|contact)|phone number|contact/, ["parentPhone"]],
  [/parent name|father|mother|guardian name/, ["parentName"]],
  [/attendance/, ["attendancePct", "daysAbsent"]],
  [/absent/, ["daysAbsent"]],
  [/\blate\b/, ["daysLate"]],
  [/gpa|marks|grade point|result/, ["lastGpa"]],
  [/fee|dues?\b|owe/, ["feeDue"]],
  [/birth/, ["birthDate"]],
  [/gender|boys|girls/, ["gender"]],
];

const TOPIC_OF: Record<string, TopicId> = { attendancePct: "attendance", daysAbsent: "attendance", daysLate: "attendance", lastGpa: "exams", lastPercent: "exams", feeDue: "fees", overdueDays: "fees" };

const RULE_PHRASES: [RegExp, (n: string, below: boolean) => Omit<BuilderRule, "id">][] = [
  [/attendance/, (n, below) => ({ field: "attendancePct", op: below ? "lt" : "gt", value: n })],
  [/gpa/, (n, below) => ({ field: "lastGpa", op: below ? "lt" : "gt", value: n })],
  [/fee|due|owe/, (n, below) => ({ field: "feeDue", op: below ? "lt" : "gt", value: n })],
  [/marks|percent/, (n, below) => ({ field: "lastPercent", op: below ? "lt" : "gt", value: n })],
];

/** A sentence → a custom report spec (null when nothing in it describes one). */
export function parseSpec(text: string): { spec: BuilderSpec; understood: UnderstoodPart[] } | null {
  const lower = text.toLowerCase();
  const rules: BuilderRule[] = [];
  const comparison = /(below|under|less than|above|over|more than)\s*(?:rs\.?\s*)?(\d+(?:\.\d+)?)\s*%?/g;
  for (let m = comparison.exec(lower); m; m = comparison.exec(lower)) {
    const below = /below|under|less/.test(m[1]);
    // The subject is the closest one before the comparison, else just after it.
    const before = lower.slice(0, m.index);
    const after = lower.slice(m.index + m[0].length);
    const found = RULE_PHRASES.map(([re, make]) => ({ make, at: Math.max(...[...before.matchAll(new RegExp(re, "g"))].map((x) => x.index ?? -1), -1) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => b.at - a.at)[0] ?? RULE_PHRASES.map(([re, make]) => ({ make, at: re.test(after) ? 0 : -1 })).find((x) => x.at >= 0);
    if (found) rules.push({ id: `r${rules.length + 1}`, ...found.make(m[2], below) });
  }
  const scope = readScope(text);
  if (scope.filters.classId) {
    rules.push({ id: `r${rules.length + 1}`, field: "classSection", op: "contains", value: `${scope.filters.classId.slice(1)}${scope.filters.sectionId ?? ""}` });
  }
  const extra = FIELD_PHRASES.filter(([re]) => re.test(lower)).flatMap(([, fields]) => fields);
  const wantsStaff = /\bteachers?\b|\bstaff\b/.test(lower);
  if (!extra.length && !rules.length && !wantsStaff) return null;
  const fields = wantsStaff ? ["staffName", "department", "staffPhone", "periods"] : [...new Set(["name", "classSection", "roll", ...extra, ...rules.map((r) => r.field)])];
  const topics: TopicId[] = wantsStaff ? ["staff"] : [...new Set<TopicId>(["students", ...fields.map((id) => TOPIC_OF[id]).filter(Boolean)])];
  const draft = normaliseSpec({ title: "", topics, fields, rules: wantsStaff ? [] : rules, layout: "table", chartField: null });
  const understood: UnderstoodPart[] = [
    ...draft.rules.map((r) => ({ key: r.id, label: describeRule(r) })),
    ...draft.fields.filter((id) => !["name", "classSection", "roll", "staffName"].includes(id)).map((id) => ({ key: id, label: `Shows ${fieldOf(id)!.label.toLowerCase()}` })),
  ];
  return { spec: { ...draft, title: suggestTitle(draft) }, understood };
}

function score(query: string[], report: Pick<ReportMeta, "name" | "keywords" | "description">): number {
  const name = new Set(wordsOf(report.name));
  const keys = new Set(report.keywords.flatMap(wordsOf));
  const about = new Set(wordsOf(report.description));
  return query.reduce((n, w) => n + (name.has(w) ? 5 : keys.has(w) ? 3 : about.has(w) ? 1 : 0), 0);
}

type Catalogue = Pick<ReportMeta, "id" | "name" | "keywords" | "description" | "filters">[];

export function ask(text: string, catalogue: Catalogue): AskResult {
  const query = text.trim();
  if (!query) return { kind: "none", query, understood: [] };
  const scope = readScope(query);
  const words = wordsOf(scope.rest);
  const phrase = ` ${words.join(" ")} `;
  const ranked = catalogue
    .map((r) => {
      // A whole keyword phrase ("absent today") is a strong sign.
      const bonus = r.keywords.some((k) => k.includes(" ") && phrase.includes(` ${wordsOf(k).join(" ")} `)) ? 8 : 0;
      return { r, s: score(words, r) + bonus };
    })
    .filter((x) => x.s >= 3)
    .sort((a, b) => b.s - a.s);
  const custom = parseSpec(query);
  const describesList = Boolean(custom) && /\bwith\b|\bwho\b|\bwhose\b|\bwhere\b|below|above|more than|less than/i.test(query);
  // A sentence with conditions that no report covers well is a custom report.
  if (custom && describesList && (ranked[0]?.s ?? 0) < 10) return { kind: "builder", query, spec: custom.spec, understood: custom.understood };
  if (!ranked.length) return custom ? { kind: "builder", query, spec: custom.spec, understood: custom.understood } : { kind: "none", query, understood: scope.understood };
  const best = ranked.filter((x) => x.s >= ranked[0].s * 0.6).slice(0, 6);
  // Keep only the filters the best report has.
  const keys = new Set(best[0].r.filters.map((d) => d.key));
  const filters = Object.fromEntries(Object.entries(scope.filters).filter(([k]) => keys.has(k)));
  return { kind: "reports", query, reportIds: best.map((x) => x.r.id), filters, understood: scope.understood.filter((u) => keys.has(u.key)) };
}
