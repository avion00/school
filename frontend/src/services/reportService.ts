/**
 * The API the Reports screens use: overview, library, running reports, saved /
 * scheduled / shared / downloaded reports, the monthly pack, the custom builder
 * and certificates. Figures come from the module stores (see lib/reports).
 */
import { academicsVersion } from "@/services/academicsStore";
import { reportsInPlan } from "@/services/platform/plan";
import { idTag } from "@/lib/tenancy/ids";
import { resetSequences, seedSequence, peekSequence, setSequence } from "@/lib/tenancy/sequences";
import { captureSchool, currentSchoolId } from "@/lib/tenancy/context";
import { scopedService } from "@/services/tenantClient";
import { seedProfile } from "@/mocks/schools";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";
import { ask, parseSpec } from "@/lib/reports/askParser";
import { columnsOf, normaliseSpec, specProblems, specToDefinition, subjectOf, suggestTitle } from "@/lib/reports/builder";
import { attendanceFacts, directory, examFacts, feeFacts, studentLink } from "@/lib/reports/catalogue/shared";
import { fiscalYearOf, formatSerial, genderWords, LETTER_STARTERS, nextSerials, templateOf, templateProblems } from "@/lib/reports/certificates";
import { auditService } from "@/services/auditService";
import { currentSubject } from "@/services/accessSession";
import { monthRange, monthsBetween, sessionName, shortMonth, termRange, sessionStart } from "@/lib/reports/periods";
import { findReport, REPORTS, reportMeta } from "@/lib/reports/registry";
import { NOT_IN_PLAN_MESSAGE } from "@/lib/tenancy/modules";
import { runReport } from "@/lib/reports/runner";
import { departmentName, DEPARTMENTS } from "@/lib/teachers";
import { downloadSeed, FAVORITE_SEED, ISSUED_COUNTS, packSeed, recentRunSeed, savedSeed, sharedSeed } from "@/mocks/reports";
import { automationRules } from "@/services/automationService";
import { buildOverview } from "@/services/reportOverview";
import { scheduleStore } from "@/services/scheduleStore";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { getStaffReportFacts } from "@/services/teacherService";
import type {
  AskResult, BuilderRecord, BuilderSpec, CertificateOptions, CertificateTemplate, LetterInput, TemplateSummary, CertificateOverview, CertificatePerson, CertificateType, DownloadRecord,
  FilterValues, IssuedCertificate, LibraryData, MonthlyPack, OverviewData, PackEdit, OverviewQuery, ReportClock, ReportDefinition,
  ReportInfo, ReportReference, ReportResult, ReportScheduleEntry, SavedReport, ScheduleInput, SharedReport,
} from "@/types/reports";

const DOWNLOAD_DAYS = 90;
const BUILT_IN_TYPES: CertificateType[] = ["transfer", "character", "bonafide", "fee-clearance", "experience"];
/** Ready-made letters the demo school already uses (id → status). */
const DEMO_TEMPLATES: { starter: string; id: string; status: "active" | "draft" }[] = [
  { starter: "recommendation", id: "tpl-recommendation", status: "active" },
  { starter: "achievement", id: "tpl-achievement", status: "active" },
  { starter: "relieving", id: "tpl-relieving", status: "active" },
  { starter: "salary", id: "tpl-salary", status: "draft" },
];

interface Store {
  favorites: Set<string>;
  recent: Record<string, string>;
  saved: SavedReport[];
  shared: SharedReport[];
  downloads: DownloadRecord[];
  pack: MonthlyPack["sections"];
  packTitle: string;
  packNote: string;
  issued: IssuedCertificate[] | null;
  templates: CertificateTemplate[] | null;
  seq: number;
}

let store: Store | null = null;
const db = (): Store =>
  (store ??= {
    favorites: new Set(FAVORITE_SEED),
    recent: recentRunSeed(),
    saved: savedSeed(),
    shared: sharedSeed(),
    downloads: downloadSeed(),
    pack: packSeed(),
    packTitle: "Monthly School Pack",
    packNote: "",
    issued: null,
    templates: null,
    seq: 1,
  });

/** Tests: start again from the seed. */
export function resetReportStore() {
  store = null;
  resetSequences(currentSchoolId(), "certificate");
  reference = null;
  scheduleStore.reset();
}

const request = <T>(build: () => T, empty: T) => mockRequest(build, empty, QUICK_DELAY);
const nextId = (prefix: string) => `${prefix}-n${idTag(currentSchoolId())}${db().seq++}`;

/**
 * Certificate serials are the school's `certificate:{type}:{FY}` sequence. It
 * follows the register, and numbers are never handed out twice.
 */
function takeSerials(issued: IssuedCertificate[], type: CertificateType, date: string, count: number, commit: boolean): string[] {
  const school = currentSchoolId();
  const fy = fiscalYearOf(date);
  const key = `certificate:${type}:${fy}`;
  const prefix = findTemplate(type).prefix;
  const fromRegister = nextSerials(issued, type, date, 1, prefix)[0];
  seedSequence(school, key, Number(/(\d+)$/.exec(fromRegister)?.[1] ?? 1) - 1);
  const first = peekSequence(school, key) + 1;
  if (commit) setSequence(school, key, first + count - 1);
  return Array.from({ length: count }, (_, i) => formatSerial(prefix, fy, first + i));
}

/* ── Reference (filter choices) ───────────────────────────────────────── */

let reference: ReportReference | null = null;
let referenceVersion = -1;
tenantState("reports", {
  init: () => ({ store: null as Store | null, reference: null as ReportReference | null }),
  save: () => ({ store, reference }),
  load: (s) => ({ store, reference } = s),
});

export function getReportReference(): ReportReference {
  // A class or section added in Academics appears in the filters.
  if (reference && referenceVersion === academicsVersion()) return reference;
  referenceVersion = academicsVersion();
  const att = attendanceFacts();
  const fin = feeFacts();
  const exam = examFacts();
  const classes = [...new Map(att.sections.map((s) => [s.classId, s.className])).entries()].map(([value, label]) => ({ value, label }));
  const sections: ReportReference["sections"] = {};
  for (const s of att.sections) (sections[s.classId] ??= []).push({ value: s.section, label: s.section });
  const day = att.latestSchoolDay();
  const today: Record<ReportClock, string> = { attendance: day, staff: day, fees: fin.today, exams: exam.today };
  const monthsOf = (date: string) =>
    monthsBetween(sessionStart(date), date)
      .reverse()
      .map((m) => ({ value: m, label: `${shortMonth(m)} ${m.slice(0, 4)}` }));
  const exams = exam.exams().map((e) => ({ value: e.id, label: e.name, published: Boolean(e.resultsPublishedAt) }));
  reference = {
    session: sessionName(exam.today),
    classes,
    sections,
    exams,
    departments: DEPARTMENTS.map((d) => ({ value: d.id, label: d.name })),
    months: { attendance: monthsOf(today.attendance), staff: monthsOf(today.staff), fees: monthsOf(today.fees), exams: monthsOf(today.exams) },
    today,
    defaultExam: exam.latestPublished()?.id ?? exams[0]?.value ?? "",
    students: directory()
      .slice()
      .sort((a, b) => a.grade - b.grade || a.section.localeCompare(b.section) || a.roll - b.roll)
      .map((s) => ({ value: s.id, label: `${s.roll}. ${s.name}`, classId: s.classId, sectionId: s.section })),
  };
  return reference;
}

/* ── Definitions: library and custom ──────────────────────────────────── */

/** Every student or teacher with every builder field filled. */
export function builderRecords(subject: "students" | "staff"): BuilderRecord[] {
  const att = attendanceFacts();
  if (subject === "staff") {
    const staff = getStaffReportFacts();
    return staff.active().map((t) => ({
      id: t.id,
      to: `/teachers/${t.id}`,
      values: {
        staffName: `${t.title} ${t.fullName}`,
        department: departmentName(t.department, { short: true }),
        designation: t.designation,
        staffPhone: t.phone,
        qualification: t.qualifications[0]?.degree ?? null,
        periods: staff.workload(t.id).used,
        staffAttendance: staff.attendancePct(t.id),
        leaveDays: staff.leaves().filter((l) => l.teacherId === t.id && l.status === "approved").length,
      },
    }));
  }
  const exam = examFacts();
  const fin = feeFacts();
  const latest = exam.latestPublished();
  const results = new Map((latest ? exam.results(latest.id) : []).map((r) => [r.studentId, r]));
  const { from, to } = termRange("t2", att.today);
  const stats = att.periodStats(from, to);
  const due = new Map<string, { amount: number; oldest: string }>();
  for (const l of fin.dues) {
    const d = due.get(l.studentId) ?? { amount: 0, oldest: l.dueDate };
    due.set(l.studentId, { amount: d.amount + l.open, oldest: l.dueDate < d.oldest ? l.dueDate : d.oldest });
  }
  return directory().map((s) => {
    const r = results.get(s.id);
    const a = stats.get(s.id);
    const d = due.get(s.id);
    return {
      id: s.id,
      to: studentLink(s.id),
      values: {
        name: s.name,
        classSection: s.label,
        roll: s.roll,
        gender: s.gender,
        birthDate: s.dateOfBirth,
        parentName: s.guardianName,
        parentPhone: s.guardianPhone,
        attendancePct: a?.pct ?? null,
        daysAbsent: a?.absent ?? 0,
        daysLate: a?.late ?? 0,
        lastGpa: r?.gpa ?? null,
        lastPercent: r?.percentage ?? null,
        lastResult: r ? (r.result === "pass" ? "Pass" : r.result === "fail" ? "Re-exam" : "Withheld") : null,
        feeDue: d?.amount ?? 0,
        overdueDays: d ? Math.max(0, Math.round((Date.parse(fin.today) - Date.parse(d.oldest)) / 86_400_000)) : 0,
      },
    };
  });
}

/** A library report, or a saved custom report ("custom-<saved id>"). */
export function resolveDefinition(reportId: string): ReportDefinition | null {
  const library = findReport(reportId);
  if (library) return library;
  if (!reportId.startsWith("custom-")) return null;
  const saved = db().saved.find((s) => s.reportId === reportId);
  return saved?.spec ? specToDefinition(reportId, saved.spec, builderRecords) : null;
}

function run(reportId: string, filters: FilterValues): ReportResult {
  const def = resolveDefinition(reportId);
  if (!def) throw new ServiceError("That report no longer exists.");
  if (!reportsInPlan([def]).length) throw new ServiceError(NOT_IN_PLAN_MESSAGE);
  const saved = db().saved.find((s) => s.reportId === reportId && s.spec);
  const result = runReport(def, filters, getReportReference());
  db().recent[reportId] = result.generatedAt;
  if (saved) saved.lastRunAt = result.generatedAt;
  return result;
}

/* ── Monthly pack ─────────────────────────────────────────────────────── */

function pack(): MonthlyPack {
  const schedule = scheduleStore.get("reports-pack");
  const month = attendanceFacts().today.slice(0, 7);
  return {
    title: db().packTitle,
    note: db().packNote,
    monthLabel: formatMonth(month, { style: "monthYearLong", compact: true }),
    sections: db().pack.map((s) => ({ ...s })),
    scheduleId: schedule?.id ?? null,
    scheduleLabel: schedule?.scheduleLabel ?? "Not scheduled",
    recipients: schedule?.recipients ?? [],
  };
}

/** The summary page followed by each included section's report. */
function packReports(month?: string): ReportResult[] {
  const ref = getReportReference();
  const chosen = month ?? ref.today.attendance.slice(0, 7);
  const { to } = monthRange(chosen);
  const date = to < ref.today.attendance ? to : ref.today.attendance;
  const filters: FilterValues = { month: chosen, date };
  return [run("monthly-school-pack", filters), ...db().pack.filter((s) => s.included && s.reportId).map((s) => run(s.reportId!, filters))];
}

/* ── Certificates ─────────────────────────────────────────────────────── */

const documentDate = () => feeFacts().today;
const LONG_DATE = { format: (d: Date) => formatDate(d) };
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return y ? LONG_DATE.format(new Date(y, m - 1, d)) : iso;
};

const dueByStudent = () => {
  const out = new Map<string, number>();
  for (const l of feeFacts().dues) out.set(l.studentId, (out.get(l.studentId) ?? 0) + l.open);
  return out;
};

function studentPeople(classId: string): CertificatePerson[] {
  const dues = dueByStudent();
  const session = getReportReference().session;
  return directory()
    .filter((s) => classId === "all" || s.classId === classId)
    .sort((a, b) => Number(b.hasProfile) - Number(a.hasProfile) || a.grade - b.grade || a.section.localeCompare(b.section) || a.roll - b.roll)
    .map((s) => {
      const due = dues.get(s.id) ?? 0;
      return {
        id: s.id,
        kind: "student" as const,
        name: s.name,
        detail: `Class ${s.label} · Roll ${s.roll}`,
        classId: s.classId,
        photoUrl: s.photoUrl,
        feesDue: due,
        fields: {
          name: s.name,
          father: s.fatherName,
          mother: s.motherName,
          dob: longDate(s.dateOfBirth),
          admitted: longDate(s.admissionDate),
          class: `${s.className} ${s.section}`,
          roll: String(s.roll),
          session,
          due: formatMoney(due),
          feeStatus: due ? "Fees due" : "All fees cleared",
          ...genderWords(s.gender, "student"),
        },
      };
    });
}

function staffPeople(): CertificatePerson[] {
  return getStaffReportFacts()
    .teachers()
    .map((t) => ({
      id: t.id,
      kind: "staff" as const,
      name: `${t.title} ${t.fullName}`,
      detail: `${t.designation} · ${departmentName(t.department, { short: true })}`,
      classId: null,
      photoUrl: t.photoUrl,
      feesDue: null,
      fields: { name: `${t.title} ${t.fullName}`, designation: t.designation, department: departmentName(t.department), joined: longDate(t.joinedOn.slice(0, 10)), ...genderWords(t.gender, "staff"), title: t.title },
    }));
}

const peopleOf = (who: CertificateTemplate["who"], classId: string) => (who === "staff" ? staffPeople() : studentPeople(classId));
const peopleFor = (type: CertificateType, classId: string) => peopleOf(findTemplate(type).who, classId);

/* ── Templates ────────────────────────────────────────────────────────── */

const builtInCopy = (type: CertificateType): CertificateTemplate => {
  const t = templateOf(type);
  return { ...structuredClone(t), status: "active", inputs: [], defaults: { photo: true, qr: true, signature: true } };
};

function templates(): CertificateTemplate[] {
  const s = db();
  if (s.templates) return s.templates;
  const seededOn = `${documentDate()}T09:00:00`;
  const by = seedProfile().principal.name;
  s.templates = [
    ...BUILT_IN_TYPES.map(builtInCopy),
    ...DEMO_TEMPLATES.map(({ starter, id, status }) => {
      const from = LETTER_STARTERS.find((x) => x.id === starter)!.template;
      return { ...structuredClone(from), type: id, status, updatedAt: seededOn, updatedBy: by };
    }),
  ];
  return s.templates;
}

/** A template by id; built-ins fall back to their default wording. */
function findTemplate(type: CertificateType): CertificateTemplate {
  return templates().find((t) => t.type === type) ?? templateOf(type);
}

const sameWording = (a: CertificateTemplate, b: CertificateTemplate) => JSON.stringify([a.title, a.body, a.signatures, a.prefix, a.label]) === JSON.stringify([b.title, b.body, b.signatures, b.prefix, b.label]);

function templateSummaries(): TemplateSummary[] {
  const all = register();
  const today = documentDate();
  const fy = fiscalYearOf(today);
  return templates().map((template) => {
    const mine = all.filter((c) => c.type === template.type && c.fiscalYear === fy);
    return {
      template: structuredClone(template),
      issued: mine.length,
      lastIssued: mine.reduce<string | null>((max, c) => (!max || c.issuedOn > max ? c.issuedOn : max), null),
      nextSerial: takeSerials(all, template.type, today, 1, false)[0],
      edited: Boolean(template.builtIn) && !sameWording(template, builtInCopy(template.type)),
    };
  });
}

const TEMPLATE_ROUTE = (id: string) => `/reports/templates/${id}`;
function logTemplate(action: string, t: CertificateTemplate, item: string) {
  auditService.record({ module: "reports", area: "templates", action, item, record: { module: "reports", type: "letter-template", id: t.type, label: t.label, route: TEMPLATE_ROUTE(t.type) }, targets: [t.type] });
}

function cleanTemplate(input: CertificateTemplate): CertificateTemplate {
  const lines = (l: string[]) => l.map((x) => x.trimEnd()).filter((x) => x.trim());
  return {
    ...input,
    label: input.label.trim().slice(0, 60),
    description: input.description?.trim().slice(0, 120) ?? "",
    prefix: input.prefix.trim().toUpperCase(),
    title: { en: input.title.en.trim(), ne: input.title.ne.trim() },
    body: { en: lines(input.body.en), ne: lines(input.body.ne) },
    inputs: (input.inputs ?? []).map((i) => ({ ...i, label: i.label.trim(), choices: i.kind === "choice" ? (i.choices ?? []).map((c) => c.trim()).filter(Boolean) : undefined })),
  };
}

function saveTemplate(input: CertificateTemplate): CertificateTemplate {
  const list = templates();
  const isNew = !list.some((t) => t.type === input.type);
  const t = cleanTemplate({ ...input, type: isNew ? nextId("tpl") : input.type });
  const existing = list.find((x) => x.type === t.type);
  if (existing?.builtIn) {
    // Built-ins keep who they are for: their details come from the school's records.
    t.builtIn = true;
    t.who = existing.who;
  }
  const problems = templateProblems(t, list);
  if (problems.length) throw new ServiceError(problems[0]);
  t.updatedAt = new Date().toISOString();
  t.updatedBy = currentSubject().name;
  if (existing) Object.assign(existing, t);
  else list.push(t);
  logTemplate(isNew ? "created" : "updated", t, `${isNew ? "Template created" : "Template updated"}: ${t.label}`);
  return structuredClone(t);
}

function uniquePrefix(base: string): string {
  const taken = new Set(templates().map((t) => t.prefix));
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (!taken.has(base)) return base;
  for (const l of letters) if (!taken.has(`${base.slice(0, 3)}${l}`)) return `${base.slice(0, 3)}${l}`;
  return base;
}

function duplicateTemplate(id: string): CertificateTemplate {
  const from = findTemplate(id);
  const copy: CertificateTemplate = { ...structuredClone(from), type: nextId("tpl"), builtIn: false, label: `${from.label} (copy)`.slice(0, 60), prefix: uniquePrefix(from.prefix), status: "draft", updatedAt: new Date().toISOString(), updatedBy: currentSubject().name };
  templates().push(copy);
  logTemplate("created", copy, `Template copied from ${from.label}: ${copy.label}`);
  return structuredClone(copy);
}

function setTemplateStatus(id: string, status: "active" | "draft"): CertificateTemplate {
  const t = templates().find((x) => x.type === id);
  if (!t) throw new ServiceError("Template not found.");
  if (t.builtIn && status === "draft") throw new ServiceError("Built-in documents are always available.");
  t.status = status;
  t.updatedAt = new Date().toISOString();
  t.updatedBy = currentSubject().name;
  logTemplate("updated", t, `${t.label} ${status === "active" ? "made ready to issue" : "moved to drafts"}`);
  return structuredClone(t);
}

function deleteTemplate(id: string): void {
  const list = templates();
  const i = list.findIndex((x) => x.type === id);
  if (i < 0) throw new ServiceError("Template not found.");
  if (list[i].builtIn) throw new ServiceError("Built-in documents can't be deleted. Restore the default wording instead.");
  const [gone] = list.splice(i, 1);
  // Documents already issued keep the wording they were printed with.
  logTemplate("deleted", gone, `Template deleted: ${gone.label}`);
}

function restoreTemplate(id: string): CertificateTemplate {
  const t = templates().find((x) => x.type === id);
  if (!t?.builtIn) throw new ServiceError("Only built-in documents have a default to restore.");
  Object.assign(t, builtInCopy(id), { updatedAt: new Date().toISOString(), updatedBy: currentSubject().name });
  logTemplate("updated", t, `Default wording restored: ${t.label}`);
  return structuredClone(t);
}

const DEFAULT_CERT_OPTIONS: CertificateOptions = { language: "en", photo: true, qr: true, signature: true, conduct: "Good", reason: "Completed studies at this level", allowDues: false };

/** The documents already issued this fiscal year (seeded once). */
/** A believable answer for a seeded document. */
function sampleAnswer(i: LetterInput, today: string): string {
  if (i.kind === "choice") return i.choices?.[0] ?? "";
  if (i.kind === "date") return longDate(today);
  return i.hint?.replace(/^e\.g\.\s*/, "") ?? i.label;
}

function register(): IssuedCertificate[] {
  const s = db();
  if (s.issued) return s.issued;
  const today = documentDate();
  const fy = fiscalYearOf(today);
  const dues = dueByStudent();
  const students = studentPeople("all").filter((p) => !(dues.get(p.id) ?? 0));
  const staff = staffPeople();
  const out: IssuedCertificate[] = [];
  templates()
    .filter((x) => x.status === "active")
    .forEach((template, t) => {
    const { type, who, prefix } = template;
    const people = who === "staff" ? staff : students;
    const serials = nextSerials([], type, today, ISSUED_COUNTS[type] ?? 0, prefix);
    const answers = Object.fromEntries((template.inputs ?? []).map((i) => [i.key, sampleAnswer(i, today)]));
    serials.forEach((serial, i) => {
      const person = people[(i * 13 + t * 5) % people.length];
      // Oldest first: spread from the start of the fiscal year to last week.
      const span = Math.round((Date.parse(today) - Date.parse(`${fy - 57}-07-17`)) / 86_400_000) - 7;
      const issuedOn = new Date(Date.parse(`${fy - 57}-07-17`) + Math.round((span * (i + 1)) / serials.length) * 86_400_000).toISOString().slice(0, 10);
      out.push({ id: `cert-${type}-${i + 1}`, serial, type, fiscalYear: fy, personId: person.id, personName: person.name, detail: person.detail, issuedOn, issuedBy: seedProfile().principal.name, fields: { ...person.fields, ...answers, conduct: "Good", reason: DEFAULT_CERT_OPTIONS.reason, date: longDate(issuedOn) }, options: { ...DEFAULT_CERT_OPTIONS, inputs: answers }, reprints: 0, ...(!template.builtIn && { template: structuredClone(template) }) });
    });
  });
  s.issued = out;
  return out;
}

function certificateOverview(): CertificateOverview {
  const all = register();
  const today = documentDate();
  const fy = fiscalYearOf(today);
  const types = templates().map((t) => t.type);
  const counts = Object.fromEntries(types.map((t) => [t, all.filter((c) => c.type === t && c.fiscalYear === fy).length])) as CertificateOverview["counts"];
  const next = Object.fromEntries(types.map((t) => [t, takeSerials(all, t, today, 1, false)[0]])) as CertificateOverview["nextSerial"];
  return { counts, today, nextSerial: next };
}

function issue(type: CertificateType, personIds: string[], options: CertificateOptions): IssuedCertificate[] {
  if (!personIds.length) throw new ServiceError("Choose at least one person.");
  const template = findTemplate(type);
  if (template.status === "draft") throw new ServiceError(`${template.label} is a draft. Make it ready to issue first.`);
  const answers = Object.fromEntries((template.inputs ?? []).map((i) => [i.key, options.inputs?.[i.key]?.trim() ?? ""]));
  const missing = (template.inputs ?? []).find((i) => i.required && !answers[i.key]);
  if (missing) throw new ServiceError(`Fill in "${missing.label}".`);
  // Dates are picked as ISO and printed long.
  const printed = Object.fromEntries((template.inputs ?? []).map((i) => [i.key, i.kind === "date" && answers[i.key] ? longDate(answers[i.key]) : answers[i.key]]));
  const byId = new Map(peopleFor(type, "all").map((p) => [p.id, p]));
  const chosen = personIds.map((id) => byId.get(id)).filter((p): p is CertificatePerson => Boolean(p));
  if (type === "transfer" && !options.allowDues && chosen.some((p) => (p.feesDue ?? 0) > 0)) {
    throw new ServiceError("A selected student still owes fees. Clear the dues, or choose to issue anyway.");
  }
  const all = register();
  const today = documentDate();
  const serials = takeSerials(all, type, today, chosen.length, true);
  const made = chosen.map((p, i) => ({
    id: nextId("cert"),
    schoolId: currentSchoolId(),
    serial: serials[i],
    type: template.type,
    fiscalYear: fiscalYearOf(today),
    personId: p.id,
    personName: p.name,
    detail: p.detail,
    issuedOn: today,
    issuedBy: seedProfile().principal.name,
    fields: { ...p.fields, ...printed, conduct: options.conduct, reason: options.reason, date: longDate(today) },
    options: { ...options, inputs: answers },
    reprints: 0,
    template: structuredClone(template),
  }));
  all.push(...made);
  return made;
}

/* ── Schedules ────────────────────────────────────────────────────────── */

const FREQUENCY_LABEL = { daily: "Every day · 5:00 PM", weekly: "Every Monday · 8:00 AM", monthly: "1st of month · 7:00 AM", term: "End of each term" } as const;

/** Every schedule in the school, the Communication weekly summary included. */
async function allSchedules(): Promise<ReportScheduleEntry[]> {
  const here = captureSchool();
  const rules = await automationRules.list({ source: "attendance" }).catch(() => []);
  const weekly = rules.find((r) => r.id === "auto-weekly");
  const own = await here(() => request(() => scheduleStore.list(), []));
  if (!weekly) return own;
  return [
    ...own,
    {
      id: "communication-auto-weekly", name: weekly.name, module: "communication", reportId: "term-attendance", filters: {}, frequency: "weekly",
      scheduleLabel: weekly.triggerDetail, recipients: [weekly.audienceLabel], formats: ["pdf"], icon: "mail", enabled: weekly.enabled,
      lastRunAt: weekly.lastRun ?? null, lastStatus: weekly.lastRun ? "sent" : null,
    },
  ];
}

function saveSchedule(input: ScheduleInput): ReportScheduleEntry {
  if (!input.name.trim()) throw new ServiceError("Give the schedule a name.");
  if (!input.recipients.length) throw new ServiceError("Choose who receives it.");
  if (!input.formats.length) throw new ServiceError("Choose a file type.");
  const patch = { name: input.name.trim(), reportId: input.reportId, filters: input.filters, frequency: input.frequency, scheduleLabel: FREQUENCY_LABEL[input.frequency], recipients: input.recipients, formats: input.formats };
  if (input.id) {
    const known = scheduleStore.get(input.id);
    if (!known) throw new ServiceError("That schedule no longer exists.");
    // Keep the module's own wording unless the frequency changes.
    return scheduleStore.update(input.id, { ...patch, scheduleLabel: known.frequency === input.frequency ? known.scheduleLabel : patch.scheduleLabel })!;
  }
  return scheduleStore.add({ ...patch, module: "reports", icon: "file", enabled: true, lastRunAt: null, lastStatus: null });
}

/* ── Public API ───────────────────────────────────────────────────────── */

export const reportService = scopedService({
  getReference: () => request<ReportReference | null>(getReportReference, null),
  getOverview: (q: OverviewQuery) => request<OverviewData | null>(() => buildOverview(q, db().recent), null),

  /* Library */
  getLibrary: () =>
    request<LibraryData>(() => ({ reports: reportsInPlan(REPORTS).map((r) => ({ ...reportMeta(r), lastRunAt: db().recent[r.id] ?? null, favorite: db().favorites.has(r.id) })) }), { reports: [] }),
  toggleFavorite: (id: string) =>
    request(() => {
      const f = db().favorites;
      if (f.has(id)) f.delete(id);
      else f.add(id);
      return f.has(id);
    }, false),
  ask: (text: string) => request<AskResult>(() => ask(text, reportsInPlan(REPORTS)), { kind: "none", query: text, understood: [] }),

  /** A report's name and filters (library or a saved custom one). */
  getDefinition: (reportId: string) =>
    request<ReportInfo | null>(() => {
      const def = resolveDefinition(reportId);
      return def ? { ...reportMeta(def), layout: def.layout, custom: !findReport(reportId) } : null;
    }, null),

  /* Run */
  run: (reportId: string, filters: FilterValues) => request<ReportResult | null>(() => run(reportId, filters), null),
  /* Monthly pack */
  getPack: () => request<MonthlyPack | null>(pack, null),
  /** Pass the included ids, or the whole edit (name, cover note, order and parts). */
  savePack: (input: string[] | PackEdit) =>
    request(() => {
      const edit: PackEdit = Array.isArray(input) ? { title: db().packTitle, note: db().packNote, order: db().pack.map((s) => s.id), included: input } : input;
      const title = edit.title.trim();
      if (!title) throw new ServiceError("Give the pack a name.");
      if (!edit.included.length) throw new ServiceError("Keep at least one part in the pack.");
      const byId = new Map(db().pack.map((s) => [s.id as string, s]));
      const ordered = [...edit.order.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])), ...db().pack.filter((s) => !edit.order.includes(s.id))];
      for (const s of ordered) s.included = edit.included.includes(s.id);
      db().pack = ordered;
      db().packTitle = title.slice(0, 80);
      db().packNote = edit.note.trim().slice(0, 400);
      return pack();
    }, null),
  buildPack: (month?: string) => request<ReportResult[]>(() => packReports(month), []),

  /* Saved */
  getSaved: () => request(() => db().saved.map((s) => ({ ...s })), [] as SavedReport[]),
  getSavedById: (id: string) => request<SavedReport | null>(() => db().saved.find((s) => s.id === id) ?? null, null),
  saveReport: (input: { id?: string; name: string; reportId: string; filters: FilterValues; spec: BuilderSpec | null }) =>
    request(() => {
      const spec = input.spec ? normaliseSpec(input.spec) : null;
      if (spec) {
        const problems = specProblems(spec);
        if (problems.length) throw new ServiceError(problems[0]);
      }
      const name = input.name.trim() || (spec ? suggestTitle(spec) : findReport(input.reportId)?.name) || "Saved report";
      const s = db();
      const known = input.id ? s.saved.find((x) => x.id === input.id) : undefined;
      if (known) {
        Object.assign(known, { name, filters: input.filters, spec: spec ? { ...spec, title: name } : null });
        return { ...known };
      }
      const id = nextId("sv");
      const saved: SavedReport = { id, name, reportId: spec ? `custom-${id}` : input.reportId, filters: input.filters, spec: spec ? { ...spec, title: name } : null, createdAt: new Date().toISOString(), lastRunAt: null };
      s.saved.unshift(saved);
      return { ...saved };
    }, null),
  deleteSaved: (id: string) =>
    request(() => {
      const s = db();
      const gone = s.saved.find((x) => x.id === id);
      s.saved = s.saved.filter((x) => x.id !== id);
      // A custom report's schedules go with it.
      if (gone?.spec) for (const e of scheduleStore.list("reports")) if (e.reportId === gone.reportId) scheduleStore.remove(e.id);
    }, undefined),

  /* Custom builder */
  /** "students below 80% attendance with parent phones" → the builder's choices. */
  describe: (text: string) => request(() => parseSpec(text), null),
  previewBuilder: (spec: BuilderSpec) =>
    request(() => {
      const clean = normaliseSpec(spec);
      if (!clean.topics.length || !clean.fields.length) return null;
      const def = specToDefinition("custom-preview", clean, builderRecords);
      const rows = def.run({});
      return { title: def.name, columns: columnsOf(clean), rows: rows.slice(0, 6), total: rows.length, chart: def.chart?.(rows, {}) ?? null, subject: subjectOf(clean) };
    }, null),

  /* Schedules */
  getSchedules: allSchedules,
  saveSchedule: (input: ScheduleInput) => request(() => saveSchedule(input), null),
  toggleSchedule: async (id: string, enabled: boolean) => {
    if (id === "communication-auto-weekly") {
      await automationRules.toggle("auto-weekly", enabled);
      return;
    }
    // Nothing is awaited before this, so it is still the caller's school.
    await request(() => {
      scheduleStore.update(id, { enabled });
    }, undefined);
  },
  runSchedule: (id: string) =>
    request(() => {
      if (!scheduleStore.run(id)) throw new ServiceError("This one is sent from Communication › Automations.");
    }, undefined),
  deleteSchedule: (id: string) =>
    request(() => {
      if (!scheduleStore.remove(id)) throw new ServiceError("This one is managed in Communication › Automations.");
    }, undefined),

  /* Shares and downloads */
  getShares: () => request(() => db().shared.map((s) => ({ ...s })), [] as SharedReport[]),
  share: (input: Pick<SharedReport, "name" | "reportId" | "filters" | "sharedWith">) =>
    request(() => {
      if (!input.sharedWith.length) throw new ServiceError("Choose who to share it with.");
      const shared: SharedReport = { ...input, id: nextId("sh"), sharedBy: "You", sharedByRole: "Principal", sharedAt: new Date().toISOString() };
      db().shared.unshift(shared);
      return shared;
    }, null),
  getDownloads: () =>
    request(() => {
      const oldest = Date.now() - DOWNLOAD_DAYS * 86_400_000;
      return db().downloads.filter((d) => Date.parse(d.at) >= oldest).sort((a, b) => b.at.localeCompare(a.at));
    }, [] as DownloadRecord[]),
  recordDownload: (input: Omit<DownloadRecord, "id" | "at">) =>
    request(() => {
      const record = { ...input, id: nextId("dl"), at: new Date().toISOString() };
      db().downloads.unshift(record);
      return record;
    }, null),

  /* Certificates */
  getCertificateOverview: () => request<CertificateOverview | null>(certificateOverview, null),
  getCertificatePeople: (type: CertificateType, classId: string) => request<CertificatePerson[]>(() => peopleFor(type, classId), []),
  issueCertificates: (type: CertificateType, personIds: string[], options: CertificateOptions) => request(() => issue(type, personIds, options), []),
  /* Letter templates */
  getTemplates: () => request<TemplateSummary[]>(templateSummaries, []),
  getTemplate: (id: string) => request<CertificateTemplate | null>(() => structuredClone(templates().find((t) => t.type === id) ?? null), null),
  getTemplatePeople: ({ who, classId }: { who: CertificateTemplate["who"]; classId: string }) => request<CertificatePerson[]>(() => peopleOf(who, classId).slice(0, 60), []),
  saveTemplate: (t: CertificateTemplate) => request(() => saveTemplate(t), null as CertificateTemplate | null),
  duplicateTemplate: (id: string) => request(() => duplicateTemplate(id), null as CertificateTemplate | null),
  setTemplateStatus: ({ id, status }: { id: string; status: "active" | "draft" }) => request(() => setTemplateStatus(id, status), null as CertificateTemplate | null),
  deleteTemplate: (id: string) => request(() => deleteTemplate(id), undefined),
  restoreTemplate: (id: string) => request(() => restoreTemplate(id), null as CertificateTemplate | null),
  getRegister: () => request(() => [...register()].sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || b.serial.localeCompare(a.serial)), [] as IssuedCertificate[]),
  /** A copy is marked "Duplicate" when printed. */
  reprint: (id: string) =>
    request(() => {
      const c = register().find((x) => x.id === id);
      if (!c) throw new ServiceError("Certificate not found.");
      c.reprints++;
      return { ...c };
    }, null),
}, ["run"]);

/** Backup and restore (Settings › Data & Backup). */
export const reportSnapshot = {
  read: () => db(),
  write(data: unknown) {
    store = data as Store;
    reference = null;
  },
};
