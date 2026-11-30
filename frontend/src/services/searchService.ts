/**
 * The search index over the school's records, built the first time search is
 * opened and then refreshed group by group when records change. Results are
 * filtered to what the person may open, within their data scope.
 */
import { reportsInPlan, planAllows } from "@/services/platform/plan";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { tenantMap, tenantState } from "@/lib/tenancy/tenantStore";
import { NAV_ITEMS } from "@/config/searchPages";
import { actionsFor, parseIntent, STARTER_QUERIES } from "@/lib/search/intents";
import { scopeFor } from "@/lib/access/evaluate";
import { isClassLevel } from "@/lib/access/scope";
import { mayFind } from "@/lib/search/permissions";
import { buildIndex, normalise, search, updateIndex, type SearchGroupResult, type SearchIndex } from "@/lib/search/rank";
import type { SearchDoc } from "@/lib/search/types";
import { REPORTS } from "@/lib/reports/registry";
import { GROUP_LABEL, sectionInfo, SECTIONS, settingsPath } from "@/lib/settings/sections";
import { isSettingKey, SETTING_KEYS, settingDef } from "@/lib/settings/schema";
import { formatDate, formatMoney } from "@/lib/format";
import { ACCESS_TODAY, currentSubject, getSession } from "@/services/accessSession";

interface Source {
  key: string;
  /** Cheap to compute; the group is rebuilt only when it changes. */
  signature: () => string;
  docs: () => SearchDoc[];
}

const classRoute = (sectionId: string) => sectionId.replace("-", "/");

/** The module stores, loaded together the first time search opens. */
async function sources(): Promise<Source[]> {
  const [student, attendance, teacher, access, finance, exam, comm] = await Promise.all([
    import("@/services/student/mockSource"),
    import("@/services/attendanceService"),
    import("@/services/teacherService"),
    import("@/services/accessStore"),
    import("@/services/financeStore"),
    import("@/services/examService"),
    import("@/services/commStore"),
  ]);
  financeStudents = () => finance.db().students.values();
  const students = () => student.studentSnapshot.read().students;
  const roster = () => [...attendance.attendanceSnapshot.read().students.values()];

  return [
    {
      key: "students",
      signature: () => `${students().length}:${students().reduce((max, s) => (s.updatedAt > max ? s.updatedAt : max), "")}`,
      docs: () =>
        students().map((s) => ({
          id: `student:${s.id}`,
          group: "people",
          kind: "student",
          title: s.name,
          subtitle: `Student · ${s.className}${s.section ? ` ${s.section}` : ""} · ${s.admissionNo}`,
          keywords: [s.admissionNo],
          route: `/students/${s.id}`,
          // A full profile is the better destination of two equal names.
          boost: 3,
          permission: "students.view",
          resource: { studentId: s.id, sectionId: s.sectionId },
        })),
    },
    {
      // The whole roll (attendance registers, accounts): found by name even without a full profile.
      key: "roster",
      signature: () => String(roster().length),
      docs: () => {
        const profiled = new Set(students().map((s) => `${s.name}|${s.sectionId}`));
        return roster()
          .filter((s) => !profiled.has(`${s.name}|${s.sectionId}`))
          .map((s) => ({
            id: `roster:${s.id}`,
            group: "people",
            kind: "student",
            title: s.name,
            subtitle: `Student · Class ${s.sectionId.slice(1).replace("-", "")} · Roll ${s.roll}`,
            route: `/attendance/students/${classRoute(s.sectionId)}`,
            permission: "students.view",
            resource: { studentId: s.id, sectionId: s.sectionId },
          }));
      },
    },
    {
      key: "teachers",
      signature: () => String(teacher.teacherSnapshot.read().teachers.length),
      docs: () =>
        teacher.teacherSnapshot.read().teachers.map((t) => ({
          id: `teacher:${t.id}`,
          group: "people",
          kind: "teacher",
          title: t.fullName,
          subtitle: `Teacher · ${t.designation}`,
          keywords: [t.employeeId],
          route: `/teachers/${t.id}`,
          permission: "teachers.view",
          level: "school",
        })),
    },
    {
      key: "accounts",
      signature: () => String(access.db().users.length),
      docs: () =>
        access
          .db()
          .users.filter((u) => u.type === "staff" || u.type === "parent")
          .map((u) => ({
            id: `account:${u.id}`,
            group: "people",
            kind: u.type === "parent" ? "parent" : "staff",
            title: u.name,
            subtitle: u.type === "parent" ? "Parent" : "Staff",
            route: `/users/${u.id}`,
            permission: "users.view",
          })),
    },
    {
      key: "classes",
      signature: () => String(attendance.attendanceSnapshot.read().sections.length),
      docs: () =>
        attendance.attendanceSnapshot.read().sections.map((s) => ({
          id: `class:${s.sectionId}`,
          group: "classes",
          kind: "class",
          title: `Class ${s.label}`,
          subtitle: "Register and attendance",
          keywords: [s.label, s.sectionId.replace("-", " ")],
          route: `/attendance/students/${classRoute(s.sectionId)}`,
          permission: "attendance.view",
          level: "class",
          resource: { sectionId: s.sectionId },
        })),
    },
    {
      key: "finance",
      signature: () => `${finance.db().receipts.length}:${finance.db().invoices.length}`,
      docs: () => [
        ...finance.db().receipts.map(
          (r): SearchDoc => ({
            id: `receipt:${r.id}`,
            group: "finance",
            kind: "receipt",
            title: r.number,
            subtitle: `Receipt · ${r.studentName} · ${formatMoney(r.amount)}`,
            keywords: [r.studentName],
            route: `/finance/payments?id=${r.id}&q=${r.number}&from=2000-01-01`,
            permission: "fees.view",
            level: "school",
          }),
        ),
        ...finance.db().invoices.map(
          (i): SearchDoc => ({
            id: `invoice:${i.id}`,
            group: "finance",
            kind: "invoice",
            title: i.number,
            subtitle: "Invoice",
            route: `/finance/payments?tab=invoices&id=${i.id}&q=${i.number}&from=2000-01-01`,
            permission: "fees.view",
            level: "school",
          }),
        ),
      ],
    },
    {
      key: "exams",
      signature: () => String(exam.examSnapshot.read().exams.length),
      docs: () =>
        exam.examSnapshot.read().exams.map((e) => ({
          id: `exam:${e.id}`,
          group: "exams",
          kind: "exam",
          title: e.name,
          subtitle: `Exam · ${formatDate(e.startDate)}`,
          route: `/exams/${e.id}/results`,
          permission: "exams.view",
          level: "class",
        })),
    },
    {
      key: "communication",
      signature: () => `${comm.db().notices.length}:${comm.db().events.length}:${comm.db().version}`,
      docs: () => [
        ...comm.db().notices.map(
          (n): SearchDoc => ({ id: `notice:${n.id}`, group: "communication", kind: "notice", title: n.title, subtitle: "Notice", route: `/communication/notices?n=${n.id}`, permission: "communication.view" }),
        ),
        ...comm.db().events.map(
          (e): SearchDoc => ({ id: `event:${e.id}`, group: "communication", kind: "event", title: e.title, subtitle: `Event · ${formatDate(e.start)}`, route: `/communication/events/${e.id}`, permission: "communication.view" }),
        ),
      ],
    },
    {
      key: "reports",
      signature: () => String(reportsInPlan(REPORTS).length),
      docs: () =>
        reportsInPlan(REPORTS).map((r) => ({
          id: `report:${r.id}`,
          group: "reports",
          kind: "report",
          title: r.name,
          subtitle: r.description,
          keywords: r.keywords,
          route: `/reports/run/${r.id}`,
          permission: r.area === "fees" ? "fees.view" : "reports.view",
          level: r.area === "fees" ? "school" : undefined,
        })),
    },
    {
      key: "settings",
      signature: () => String(SETTING_KEYS.length),
      docs: () => [
        ...SECTIONS.map((s): SearchDoc => ({ id: `section:${s.id}`, group: "settings", kind: "setting", title: s.label, subtitle: GROUP_LABEL[s.group], keywords: [...(s.keywords ?? [])], route: settingsPath(s.id), byRoute: true })),
        ...SETTING_KEYS.filter((k) => isSettingKey(k) && !settingDef(k).hidden).map((k): SearchDoc => {
          const def = settingDef(k);
          return { id: `setting:${k}`, group: "settings", kind: "setting", title: def.label, subtitle: `Settings · ${sectionInfo(def.section).label}`, keywords: [...(def.keywords ?? [])], route: settingsPath(def.section, k), byRoute: true };
        }),
      ],
    },
    {
      key: "pages",
      signature: () => String(NAV_ITEMS.length),
      docs: () => NAV_ITEMS.map((p) => ({ id: `page:${p.to}`, group: "pages", kind: "page", title: p.name, subtitle: p.parent, keywords: p.keywords, route: p.to, byRoute: true })),
    },
  ];
}

let loaded: Promise<Source[]> | null = null;
let financeStudents: (() => Iterable<{ id: string; name: string; label: string }>) | null = null;
let index: SearchIndex = buildIndex([]);
const built = tenantMap<string, { signature: string; ids: string[] }>("search-built");
tenantState("search", {
  init: () => ({ loaded: null as Promise<Source[]> | null, financeStudents: null as typeof financeStudents, index: buildIndex([]) }),
  save: () => ({ loaded, financeStudents, index }),
  load: (s) => ({ loaded, financeStudents, index } = s),
});

/** Builds what's missing and replaces what changed. */
async function refresh() {
  const school = currentSchoolId();
  loaded ??= sources();
  const list = await loaded;
  withTenant(school, () => {
    for (const source of list) {
      const signature = source.signature();
      const before = built.get(source.key);
      if (before?.signature === signature) continue;
      const docs = source.docs();
      updateIndex(index, docs, before?.ids);
      built.set(source.key, { signature, ids: docs.map((d) => d.id) });
    }
  });
}

const options = () => ({ roles: getSession().roles, now: ACCESS_TODAY });

const allow = (doc: SearchDoc) => planAllows(doc.route) && mayFind(doc, currentSubject(), options());

export interface Results {
  groups: SearchGroupResult[];
}

export const searchService = {
  refresh,

  /** Grouped results for what this person may open; commands come first. */
  query(text: string, recent: string[] = []): SearchGroupResult[] {
    // Someone who only sees their own children (or record) can't open a class register.
    const ownOnly = !isClassLevel(scopeFor(currentSubject(), "students", options()));
    const groups = search(index, text, { allow, recent, perGroup: 5 }).map((g) => ({
      ...g,
      hits: g.hits.map((h) => (ownOnly && h.doc.id.startsWith("roster:") ? { ...h, doc: { ...h.doc, route: `/students/list?q=${encodeURIComponent(h.doc.title)}` } } : h)),
    }));
    const intent = parseIntent(text);
    if (!intent) return groups;
    // Fees are collected against the students on the finance module's books.
    const words = intent.id === "collect-fee" ? normalise(intent.subject ?? "").split(" ").filter(Boolean) : [];
    const matches = words.length
      ? [...(financeStudents?.() ?? [])]
          .filter((s) => words.every((w) => normalise(s.name).split(" ").some((part) => part.startsWith(w))))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((s) => ({ id: s.id, name: `${s.name} (${s.label})` }))
      : [];
    const actions = actionsFor(intent, matches)
      .map((a): SearchDoc => ({ id: `action:${a.id}`, group: "actions", kind: "action", title: a.title, subtitle: a.subtitle, route: a.route, permission: a.permission, level: a.level }))
      .filter(allow);
    if (!actions.length) return groups;
    return [{ group: "actions", total: actions.length, hits: actions.map((doc) => ({ doc, score: 100 })) }, ...groups];
  },

  /** Commands to offer before anything is typed. */
  starters(): SearchDoc[] {
    return STARTER_QUERIES.flatMap((q) => {
      const intent = parseIntent(q);
      return intent ? actionsFor(intent).slice(0, 1) : [];
    })
      .map((a): SearchDoc => ({ id: `action:${a.id}`, group: "actions", kind: "action", title: a.title, route: a.route, permission: a.permission, level: a.level }))
      .filter(allow);
  },

  /** Tests. */
  reset() {
    loaded = null;
    index = buildIndex([]);
    built.clear();
  },
};
