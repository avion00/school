/**
 * Data scopes: which records a role lets someone see, in school terms, plus
 * field visibility (phone numbers, fee amounts, marks).
 */
import type { ModuleId } from "./permissions";

export const SCOPE_KINDS = ["all", "own-classes", "own-class", "own-subjects", "own-record", "own-children"] as const;
export type ScopeKind = (typeof SCOPE_KINDS)[number];

export const SCOPE_LABEL: Record<ScopeKind, string> = {
  all: "All",
  "own-classes": "Only classes they teach",
  "own-class": "Own class",
  "own-subjects": "Own subjects",
  "own-record": "Own record",
  "own-children": "Own children",
};

export const SCOPE_SENTENCE: Record<ScopeKind, string> = {
  all: "everyone in the school",
  "own-classes": "only the classes they teach",
  "own-class": "the class they are class teacher of",
  "own-subjects": "only their own subjects",
  "own-record": "only their own record",
  "own-children": "only their own children",
};

/** Modules whose records can be narrowed; the rest are all-or-nothing. */
export const SCOPED_MODULES: Partial<Record<ModuleId, readonly ScopeKind[]>> = {
  students: ["all", "own-classes", "own-class", "own-record", "own-children"],
  teachers: ["all", "own-record"],
  parents: ["all", "own-classes", "own-class", "own-children"],
  academics: ["all", "own-classes", "own-class"],
  attendance: ["all", "own-classes", "own-class", "own-record", "own-children"],
  timetable: ["all", "own-classes", "own-class", "own-record", "own-children"],
  exams: ["all", "own-classes", "own-class", "own-subjects", "own-record", "own-children"],
  fees: ["all", "own-class", "own-record", "own-children"],
  communication: ["all", "own-classes", "own-class"],
};

export type FeeVisibility = "amounts" | "status" | "hidden";
export type MarksVisibility = "all" | "own-subjects";

export interface FieldRules {
  studentPhones: boolean;
  fees: FeeVisibility;
  marks: MarksVisibility;
}

export const NO_FIELDS: FieldRules = { studentPhones: false, fees: "hidden", marks: "own-subjects" };

const FEE_RANK: Record<FeeVisibility, number> = { hidden: 0, status: 1, amounts: 2 };

/** The most generous of several roles' field rules. */
export function widestFields(list: FieldRules[]): FieldRules {
  return list.reduce<FieldRules>(
    (out, f) => ({
      studentPhones: out.studentPhones || f.studentPhones,
      fees: FEE_RANK[f.fees] > FEE_RANK[out.fees] ? f.fees : out.fees,
      marks: out.marks === "all" || f.marks === "all" ? "all" : "own-subjects",
    }),
    NO_FIELDS,
  );
}

/** The records a user is tied to; scopes resolve against these. */
export interface AccessLinks {
  /** Their own teacher / staff / student / guardian record. */
  recordId: string | null;
  /** Sections they teach ("c8-A"). */
  teachesSectionIds: string[];
  /** Sections they are class teacher of. */
  classTeacherOf: string[];
  subjectIds: string[];
  /** A student account's own student id. */
  studentId: string | null;
  childIds: string[];
  /** The sections of their children (or their own section, for a student). */
  childSectionIds: string[];
}

export const NO_LINKS: AccessLinks = { recordId: null, teachesSectionIds: [], classTeacherOf: [], subjectIds: [], studentId: null, childIds: [], childSectionIds: [] };

/** Anything a scope can be checked against. Leave out what doesn't apply. */
export interface AccessResource {
  sectionId?: string | null;
  subjectId?: string | null;
  studentId?: string | null;
  /** A teacher / staff record id. */
  recordId?: string | null;
}

/** The union of what every applicable role allows in one module. */
export interface Scope {
  all: boolean;
  kinds: ScopeKind[];
}

export const NO_SCOPE: Scope = { all: false, kinds: [] };

export function mergeScopes(kinds: ScopeKind[]): Scope {
  const unique = SCOPE_KINDS.filter((k) => kinds.includes(k));
  return unique.includes("all") ? { all: true, kinds: ["all"] } : { all: false, kinds: unique };
}

const inList = (list: string[], value: string | null | undefined) => !!value && list.includes(value);

function kindAllows(kind: ScopeKind, links: AccessLinks, r: AccessResource): boolean {
  switch (kind) {
    case "all":
      return true;
    case "own-classes":
      return inList(links.teachesSectionIds, r.sectionId);
    case "own-class":
      return inList(links.classTeacherOf, r.sectionId);
    case "own-subjects":
      // A subject they teach, in a class they teach (when the class is known).
      return inList(links.subjectIds, r.subjectId) && (!r.sectionId || links.teachesSectionIds.includes(r.sectionId));
    case "own-record":
      if (r.recordId) return r.recordId === links.recordId;
      if (r.studentId) return r.studentId === links.studentId;
      // Class-wide things (a timetable, an exam routine) of their own section.
      return !!links.studentId && inList(links.childSectionIds, r.sectionId);
    case "own-children":
      if (r.studentId) return links.childIds.includes(r.studentId);
      if (r.recordId) return false;
      return inList(links.childSectionIds, r.sectionId);
  }
}

export const scopeAllows = (scope: Scope, links: AccessLinks, resource: AccessResource) => scope.all || scope.kinds.some((k) => kindAllows(k, links, resource));

/** Sees whole classes (not just single students such as their own children). */
export const isClassLevel = (scope: Scope) => scope.all || scope.kinds.some((k) => k === "own-classes" || k === "own-class" || k === "own-subjects");

/** The sections visible through a class-level scope; null = every section. */
export function visibleSections(scope: Scope, links: AccessLinks): Set<string> | null {
  if (scope.all) return null;
  const out = new Set<string>();
  for (const k of scope.kinds) {
    if (k === "own-classes" || k === "own-subjects") links.teachesSectionIds.forEach((s) => out.add(s));
    else if (k === "own-class") links.classTeacherOf.forEach((s) => out.add(s));
    else links.childSectionIds.forEach((s) => out.add(s));
  }
  return out;
}
