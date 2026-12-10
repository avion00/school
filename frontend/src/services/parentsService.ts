/**
 * Parents & guardians service (tenant-scoped). Reads and writes the parents
 * store; every write is audited (module "parents"), so RecordHistory shows it.
 * What a user sees follows their scope (a class teacher: their class's parents)
 * and permissions (full numbers need parents.contacts.view, custody and income
 * need parents.sensitive.view).
 */
import { parentToolsCounts } from "@/services/parentToolsService";
import { maskPhone } from "@/lib/access/evaluate";
import { scoreDuplicates } from "@/lib/parents/duplicates";
import { engagementScore, ENGAGEMENT_HELP } from "@/lib/parents/engagement";
import { formatNpPhone, normalizeNpPhone, phoneProblem } from "@/lib/parents/phone";
import { captureSchool, currentSchoolId } from "@/lib/tenancy/context";
import { ACCESS_TODAY, assertCan, sessionCan, studentFilter } from "@/services/accessSession";
import { db as accessDb, issuedFrom, linkGuardian, recordShownOnce } from "@/services/accessStore";
import { auditService } from "@/services/auditService";
import { offerCredentials } from "@/services/auth/issued";
import { db as commDb } from "@/services/commStore";
import { getFinanceFacts } from "@/services/financeStore";
import {
  familyOfGuardian,
  fullName,
  indexes,
  linksOfGuardian,
  nextGuardianId,
  parentsData,
  primaryPhoneOf,
  rebuildFamilies,
  touch,
} from "@/services/parentsStore";
import { getStudentDirectory } from "@/services/student/directory";
import { mockRequest, ServiceError } from "@/services/source";
import { scopedService } from "@/services/tenantClient";
import { hashSeed } from "@/mocks/students";
import type { AuditFieldChange } from "@/types/access";
import type {
  AppStatus,
  ChildChip,
  Family,
  FamilyTile,
  Guardian,
  GuardianDetail,
  GuardianLink,
  GuardianRow,
  NoteVisibility,
  ParentNote,
  ParentsListQuery,
  ParentsOverview,
  ParentsPage,
  ParentTab,
  Relation,
} from "@/types/parents";

export { ENGAGEMENT_HELP };

const DAY = 86_400_000;
const TABS: ParentTab[] = ["all", "fathers", "mothers", "others", "not-on-app", "missing-contact", "with-dues", "pta"];
export const PARENT_TAGS = ["PTA member", "Staff parent", "Scholarship family"];

/* ── Facts other modules own ──────────────────────────────────────────── */

const children = () => new Map(getStudentDirectory(ACCESS_TODAY).map((s) => [s.id, s]));

function chipOf(studentId: string, dir = children()): ChildChip {
  const s = dir.get(studentId);
  const name = s?.name ?? "Student";
  return {
    id: studentId,
    name,
    firstName: name.split(" ")[0],
    className: s?.className ?? "",
    section: s?.section ?? null,
    label: s?.label ?? "",
    admissionNo: s?.admissionNo ?? "",
  };
}

/** Parent accounts by guardian id (Users & Access). */
function accounts() {
  const byGuardian = new Map<string, { id: string; lastLoginAt: string | null; status: string }>();
  for (const u of accessDb().users) if (u.type === "parent" && u.linkedRecord?.id) byGuardian.set(u.linkedRecord.id, { id: u.id, lastLoginAt: u.lastLoginAt ?? null, status: u.status });
  return byGuardian;
}

function appOf(account: { lastLoginAt: string | null; status: string } | undefined): { app: AppStatus; days: number | null } {
  if (!account) return { app: "not-invited", days: null };
  if (account.status === "invited" || !account.lastLoginAt) return { app: "invited", days: null };
  return { app: "active", days: Math.max(0, Math.round((new Date(`${ACCESS_TODAY}T12:00:00`).getTime() - new Date(account.lastLoginAt).getTime()) / DAY)) };
}

/** Family dues (rupees) from Finance; overdue when any child's fees are past due. */
function duesByFamily() {
  const finance = getFinanceFacts();
  const due = new Map(finance.defaulters().map((d) => [d.student.id, d.due / 100]));
  const out = new Map<string, { amount: number; overdue: boolean }>();
  for (const f of parentsData().families.values()) {
    let amount = 0;
    let overdue = false;
    for (const s of f.studentIds) {
      amount += due.get(s) ?? 0;
      overdue ||= finance.hasDues(s);
    }
    if (amount > 0) out.set(f.id, { amount: Math.round(amount), overdue });
  }
  return out;
}

/* ── Scope and masking ───────────────────────────────────────────────── */

function visibleGuardians(): Guardian[] {
  const data = parentsData();
  const allowed = studentFilter("parents");
  const dir = allowed ? children() : null;
  return [...data.guardians.values()].filter((g) => {
    if (g.status === "archived") return false;
    if (!allowed) return true;
    return linksOfGuardian(g.id).some((l) => allowed({ studentId: l.studentId, sectionId: dir!.get(l.studentId)?.sectionId ?? null }));
  });
}

function requireVisible(id: string): Guardian {
  const g = visibleGuardians().find((x) => x.id === id) ?? null;
  if (!g) throw new ServiceError("Parent not found");
  return g;
}

const canSeePhones = () => sessionCan("parents.contacts.view");
const canSeeSensitive = () => sessionCan("parents.sensitive.view");
const shownPhone = (e164: string) => (canSeePhones() ? formatNpPhone(e164) : maskPhone(e164.replace(/^\+977/, "")));

/* ── Rows ────────────────────────────────────────────────────────────── */

interface Context {
  dir: ReturnType<typeof children>;
  accounts: ReturnType<typeof accounts>;
  dues: ReturnType<typeof duesByFamily>;
}
const context = (): Context => ({ dir: children(), accounts: accounts(), dues: duesByFamily() });

function scoreOf(g: Guardian, days: number | null) {
  const stats = parentsData().engagement.get(g.id);
  if (!stats) return { score: 0, band: "low" as const, explanation: [], history: [] as number[] };
  const r = engagementScore({ ...stats, appLastActiveDays: days });
  const history = [...stats.history.slice(0, 5), r.score];
  return { ...r, history };
}

function mainRelation(g: Guardian): Relation {
  return linksOfGuardian(g.id)[0]?.relation ?? g.relationDefault;
}

function toRow(g: Guardian, ctx: Context): GuardianRow {
  const links = linksOfGuardian(g.id);
  const phone = g.phones.find((p) => p.isPrimary) ?? g.phones[0];
  const account = ctx.accounts.get(g.id);
  const { app, days } = appOf(account);
  const score = scoreOf(g, days);
  const family = familyOfGuardian(g.id);
  const dues = family ? ctx.dues.get(family.id) : undefined;
  return {
    id: g.id,
    name: fullName(g),
    firstName: g.firstName,
    lastName: g.lastName,
    photo: g.photo ?? null,
    relation: mainRelation(g),
    children: links.map((l) => chipOf(l.studentId, ctx.dir)),
    familyId: family?.id ?? null,
    phone: phone?.number ? shownPhone(phone.number) : null,
    phoneMasked: !canSeePhones(),
    phoneVerified: Boolean(phone?.verified),
    smsOptOut: Boolean(phone?.smsOptOut),
    email: g.email ?? null,
    app,
    appLastActiveDays: days,
    accountId: account?.id ?? null,
    language: g.preferredLanguage,
    engagement: score.score,
    engagementBand: score.band,
    engagementHistory: score.history,
    familyDues: dues?.amount ?? 0,
    duesOverdue: Boolean(dues?.overdue),
    tags: [...g.tags],
    status: g.status,
  };
}

function inTab(r: GuardianRow, tab: ParentTab): boolean {
  switch (tab) {
    case "fathers": return r.relation === "father";
    case "mothers": return r.relation === "mother";
    case "others": return r.relation !== "father" && r.relation !== "mother";
    case "not-on-app": return r.app === "not-invited";
    case "missing-contact": return !r.phoneVerified;
    case "with-dues": return r.familyDues > 0;
    case "pta": return r.tags.includes("PTA member");
    default: return true;
  }
}

function listRows(q: Partial<ParentsListQuery>): { rows: GuardianRow[]; counts: Record<ParentTab, number> } {
  const ctx = context();
  const term = q.q?.trim().toLowerCase() ?? "";
  const digits = term.replace(/\D/g, "");
  const phones = canSeePhones();
  const base = visibleGuardians()
    .filter((g) => {
      const links = linksOfGuardian(g.id);
      if (q.classId || q.sectionId) {
        if (!links.some((l) => {
          const s = ctx.dir.get(l.studentId);
          return s && (!q.classId || s.classId === q.classId) && (!q.sectionId || s.sectionId === q.sectionId);
        })) return false;
      }
      if (q.language && g.preferredLanguage !== q.language) return false;
      if (q.tag && !g.tags.includes(q.tag)) return false;
      if (!term) return true;
      if (fullName(g).toLowerCase().includes(term) || (g.email ?? "").toLowerCase().includes(term)) return true;
      if (phones && digits.length >= 4 && g.phones.some((p) => p.number.includes(digits))) return true;
      return links.some((l) => {
        const s = ctx.dir.get(l.studentId);
        return s && (s.name.toLowerCase().includes(term) || s.admissionNo.toLowerCase().includes(term));
      });
    })
    .map((g) => toRow(g, ctx))
    .filter((r) => (!q.relation || r.relation === q.relation) && (!q.app || r.app === q.app) && (!q.band || r.engagementBand === q.band));
  const counts = Object.fromEntries(TABS.map((t) => [t, base.filter((r) => inTab(r, t)).length])) as Record<ParentTab, number>;
  return { rows: base.filter((r) => inTab(r, q.tab ?? "all")), counts };
}

const SORTS: Record<string, (a: GuardianRow, b: GuardianRow) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  engagement: (a, b) => a.engagement - b.engagement,
  dues: (a, b) => a.familyDues - b.familyDues,
  children: (a, b) => (a.children[0]?.label ?? "").localeCompare(b.children[0]?.label ?? "", undefined, { numeric: true }),
};

function page(q: ParentsListQuery): ParentsPage {
  const { rows, counts } = listRows(q);
  const sort = SORTS[q.sort] ?? SORTS.children;
  const sorted = [...rows].sort((a, b) => (q.dir === "desc" ? -1 : 1) * sort(a, b) || a.name.localeCompare(b.name));
  const start = (q.page - 1) * q.pageSize;
  const allowed = studentFilter("parents");
  const students = allowed ? [...children().values()].filter((s) => allowed({ studentId: s.id, sectionId: s.sectionId ?? null })).length : children().size;
  return { rows: sorted.slice(start, start + q.pageSize), total: rows.length, students, counts, tags: PARENT_TAGS };
}

/* ── One parent ──────────────────────────────────────────────────────── */

function detail(id: string): GuardianDetail {
  const g = requireVisible(id);
  const ctx = context();
  const row = toRow(g, ctx);
  const family = familyOfGuardian(g.id);
  const sensitive = canSeeSensitive();
  const staffNotes = parentsData().notes.filter((n) => n.guardianId === id && (n.visibility !== "admins" || sessionCan("parents.edit")));
  auditService.logView({ key: `parent-${id}`, module: "parents", what: `Parent record opened: ${row.name}`, record: recordRef(g) });
  return {
    ...row,
    phones: g.phones.map((p) => ({ ...p, number: shownPhone(p.number) })),
    address: g.address,
    occupation: g.occupation ?? null,
    organisation: g.organisation ?? null,
    preferredChannel: g.preferredChannel,
    incomeBand: sensitive ? g.incomeBand ?? null : null,
    links: linksOfGuardian(g.id).map((l) => ({
      ...l,
      legalNote: sensitive ? l.legalNote : undefined,
      hasCustody: sensitive || l.hasCustody !== "restricted" ? l.hasCustody : true,
      child: chipOf(l.studentId, ctx.dir),
    })),
    family: family ? { id: family.id, name: family.name, studentCount: family.studentIds.length, guardianCount: family.guardianIds.length } : null,
    notes: [...staffNotes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)),
    engagementExplanation: scoreOf(g, row.appLastActiveDays).explanation,
    createdAt: g.createdAt,
    source: g.source,
  };
}

/* ── Overview ────────────────────────────────────────────────────────── */

const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];

function familyTiles(ctx: Context, scores: Map<string, number>): FamilyTile[] {
  const data = parentsData();
  return [...data.families.values()]
    .filter((f) => f.guardianIds.some((id) => scores.has(id)))
    .map((f) => {
      const ids = f.guardianIds.filter((id) => scores.has(id));
      const score = Math.round(ids.reduce((n, id) => n + scores.get(id)!, 0) / ids.length);
      const main = data.guardians.get(f.primaryPayerGuardianId ?? f.guardianIds[0])!;
      return { id: f.id, name: f.name, children: f.studentIds.map((s) => chipOf(s, ctx.dir)), score, guardianIds: f.guardianIds, photo: main?.photo ?? null, guardianName: main ? fullName(main) : f.name };
    });
}

function overview(): ParentsOverview {
  const ctx = context();
  const guardians = visibleGuardians();
  const rows = guardians.map((g) => toRow(g, ctx));
  const total = rows.length;
  const onApp = rows.filter((r) => r.accountId).length;
  const unreachable = rows.filter((r) => !r.phoneVerified).length;
  const visibleIds = new Set(guardians.map((g) => g.id));
  const families = [...parentsData().families.values()].filter((f) => f.guardianIds.some((id) => visibleIds.has(id)));

  // Engagement over six months; last year's line sits a little lower (the app was newer).
  const months = MONTHS.map((month, i) => {
    const active = Math.round((rows.filter((r) => r.app === "active").length / Math.max(1, total)) * 100 - (5 - i) * 2.2);
    const read = Math.round(rows.reduce((n, r) => n + (parentsData().engagement.get(r.id)?.readRate ?? 0), 0) / Math.max(1, total) * 100 - (5 - i) * 1.4);
    return { month, active, read, prevActive: Math.max(0, active - 14 + (i % 2)), prevRead: Math.max(0, read - 9 - (i % 3)) };
  });

  const scores = new Map(rows.map((r) => [r.id, r.engagement]));
  const tiles = familyTiles(ctx, scores).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const dupCount = scoreDuplicates(guardians, parentsData().links).length;
  const pending = pendingCounts();
  const unanswered = commDb().conversations.filter((c) => c.unread && c.status !== "resolved").length;

  const adoption = new Map<string, { label: string; grade: number; total: number; app: number }>();
  for (const r of rows) {
    for (const c of r.children) {
      const s = ctx.dir.get(c.id);
      if (!s) continue;
      const row = adoption.get(s.classId) ?? { label: s.className.replace("Class ", "Class "), grade: s.grade, total: 0, app: 0 };
      row.total++;
      if (r.accountId) row.app++;
      adoption.set(s.classId, row);
    }
  }

  return {
    guardians: total,
    families: families.length,
    app: { accounts: onApp, pct: Math.round((onApp / Math.max(1, total)) * 1000) / 10 },
    reachable: { pct: Math.round(((total - unreachable) / Math.max(1, total)) * 1000) / 10, unreachable },
    familiesWithDues: families.filter((f) => ctx.dues.has(f.id)).length,
    engagement: months,
    attention: [
      { id: "duplicates", text: "Possible duplicate parent records to review", count: dupCount, tone: "warning", to: "/parents/links?tab=duplicates" },
      { id: "link-requests", text: "Parents asking to be linked to a child", count: pending.linkRequests, tone: "info", to: "/parents/links?tab=requests" },
      { id: "unreachable", text: "Parents without a verified phone number", count: unreachable, tone: "danger", to: "/parents/list?tab=missing-contact" },
      { id: "messages", text: "Parent messages waiting for a reply", count: unanswered, tone: "warning", to: "/communication/inbox?tab=unread" },
      ...toolAttention(),
    ],
    adoptionByClass: [...adoption.entries()]
      .sort((a, b) => a[1].grade - b[1].grade)
      .map(([classId, v]) => ({ classId, label: v.label, pct: Math.round((v.app / Math.max(1, v.total)) * 100) })),
    languages: { en: rows.filter((r) => r.language === "en").length, ne: rows.filter((r) => r.language === "ne").length },
    upcoming: [
      { id: "ptm", title: "Parent-teacher meeting", date: "2025-11-27", detail: "Classes 6–8 · 2:00 PM, auditorium", to: "/parents/meetings" },
    ],
    mostEngaged: tiles.slice(0, 3),
    leastEngaged: tiles.slice(-3).reverse(),
  };
}

/** Visits, volunteers and aid waiting for someone who can act on them. */
function toolAttention(): ParentsOverview["attention"] {
  const c = parentToolsCounts();
  return [
    ...(sessionCan("parents.visits.manage") ? [{ id: "appointments", text: "Appointment requests from parents to confirm", count: c.appointmentRequests, tone: "warning" as const, to: "/parents/visits" }] : []),
    ...(sessionCan("parents.aid.approve") ? [{ id: "aid", text: "Aid applications waiting for your approval", count: c.aidAwaitingApproval, tone: "warning" as const, to: "/parents/aid?tab=review" }] : []),
    ...(sessionCan("parents.volunteers.manage") ? [{ id: "shifts", text: "Volunteer shifts still needing people", count: c.openShifts, tone: "info" as const, to: "/parents/volunteers?tab=shifts" }] : []),
  ];
}

/** Link requests waiting (built with Links & Duplicates): a stable figure per school. */
function pendingCounts() {
  const size = parentsData().guardians.size;
  const scale = (n: number) => Math.max(1, Math.round((n * size) / 1960));
  return { linkRequests: scale(7) };
}

/* ── Writes ──────────────────────────────────────────────────────────── */

const recordRef = (g: Guardian) => ({ module: "parents" as const, type: "guardian", id: g.id, label: fullName(g), route: `/parents/${g.id}` });

function audit(action: string, item: string, g: Guardian | null, extra: { changes?: AuditFieldChange[]; targets?: string[] } = {}) {
  auditService.record({ module: "parents", area: "records", action, item, record: g ? recordRef(g) : null, changes: extra.changes, targets: extra.targets ?? (g ? [g.id] : []) });
}

async function write<T>(fn: () => T): Promise<T> {
  const here = captureSchool();
  await mockRequest(() => null, null);
  return here(fn);
}

export interface GuardianInput {
  firstName: string;
  lastName: string;
  relationDefault: Relation;
  phones: Guardian["phones"];
  email?: string;
  occupation?: string;
  organisation?: string;
  preferredLanguage: Guardian["preferredLanguage"];
  preferredChannel: Guardian["preferredChannel"];
  address: Guardian["address"];
  tags: string[];
}

function validate(input: GuardianInput) {
  if (!input.firstName.trim()) throw new ServiceError("Enter the parent's first name.");
  for (const p of input.phones) {
    const problem = phoneProblem(p.number);
    if (problem) throw new ServiceError(problem);
  }
}

function create(input: GuardianInput): GuardianRow {
  assertCan("parents.create");
  validate(input);
  const data = parentsData();
  const g: Guardian = {
    id: nextGuardianId(data),
    schoolId: currentSchoolId(),
    ...input,
    phones: input.phones.map((p) => ({ ...p, number: normalizeNpPhone(p.number) ?? p.number })),
    emailVerified: false,
    isPrimaryContactDefault: false,
    status: "active",
    createdAt: new Date().toISOString(),
    createdBy: "Office",
    source: "manual",
  };
  data.guardians.set(g.id, g);
  touch(data);
  audit("created", `Parent added: ${fullName(g)}`, g);
  return toRow(g, context());
}

function update(id: string, patch: Partial<GuardianInput>): GuardianRow {
  assertCan("parents.edit");
  const g = requireVisible(id);
  const before = { name: fullName(g), phone: primaryPhoneOf(g), email: g.email ?? "", occupation: g.occupation ?? "" };
  if (patch.phones?.some((p) => p.number.includes("•"))) delete patch.phones;
  if (patch.phones) for (const p of patch.phones) { const problem = phoneProblem(p.number); if (problem) throw new ServiceError(problem); }
  Object.assign(g, patch, patch.phones ? { phones: patch.phones.map((p) => ({ ...p, number: normalizeNpPhone(p.number) ?? p.number })) } : {});
  touch();
  const after = { name: fullName(g), phone: primaryPhoneOf(g), email: g.email ?? "", occupation: g.occupation ?? "" };
  const labels: Record<keyof typeof before, string> = { name: "Name", phone: "Phone", email: "Email", occupation: "Occupation" };
  const changes = (Object.keys(before) as (keyof typeof before)[]).filter((k) => before[k] !== after[k]).map((k) => ({ field: k, label: labels[k], before: k === "phone" ? maskPhone(before[k]) : before[k], after: k === "phone" ? maskPhone(after[k]) : after[k] }));
  audit("updated", `Parent details changed: ${fullName(g)}`, g, { changes });
  return toRow(g, context());
}

/** Archived, never deleted while a child is linked (history stays readable). */
function archive(ids: string[]): number {
  assertCan("parents.delete");
  let n = 0;
  for (const id of ids) {
    const g = requireVisible(id);
    g.status = "archived";
    n++;
    audit("archived", `Parent archived: ${fullName(g)}`, g);
  }
  rebuildFamilies(parentsData());
  return n;
}

function addLink(guardianId: string, studentId: string, relation: Relation): GuardianLink {
  assertCan("parents.edit");
  const g = requireVisible(guardianId);
  const data = parentsData();
  if (data.links.some((l) => l.guardianId === guardianId && l.studentId === studentId)) throw new ServiceError("This parent is already linked to that child.");
  const link: GuardianLink = {
    id: `lnk-${guardianId}-${studentId}`, guardianId, studentId, relation, isPrimaryContact: false, isFeePayer: false, canPickUp: true, hasCustody: true,
    livesWithStudent: true, receivesCommunications: true, order: data.links.filter((l) => l.studentId === studentId).length,
  };
  data.links.push(link);
  rebuildFamilies(data);
  audit("linked", `${fullName(g)} linked to ${chipOf(studentId).name}`, g, { targets: [g.id, studentId] });
  return link;
}

type LinkPatch = Partial<Pick<GuardianLink, "relation" | "isPrimaryContact" | "isFeePayer" | "canPickUp" | "hasCustody" | "livesWithStudent" | "receivesCommunications" | "legalNote">>;

function updateLink(linkId: string, patch: LinkPatch): GuardianLink {
  assertCan("parents.edit");
  const data = parentsData();
  const link = data.links.find((l) => l.id === linkId);
  if (!link) throw new ServiceError("Link not found");
  const g = requireVisible(link.guardianId);
  if ((patch.legalNote !== undefined || patch.hasCustody === "restricted") && !canSeeSensitive()) throw new ServiceError("You can't change custody details.");
  // One primary contact and one fee payer per child.
  if (patch.isPrimaryContact) for (const l of data.links) if (l.studentId === link.studentId) l.isPrimaryContact = false;
  if (patch.isFeePayer) for (const l of data.links) if (l.studentId === link.studentId) l.isFeePayer = false;
  Object.assign(link, patch);
  rebuildFamilies(data);
  audit("updated", `Link changed: ${fullName(g)} and ${chipOf(link.studentId).name}`, g, { targets: [g.id, link.studentId] });
  return link;
}

function removeLink(linkId: string) {
  assertCan("parents.edit");
  const data = parentsData();
  const link = data.links.find((l) => l.id === linkId);
  if (!link) throw new ServiceError("Link not found");
  const g = requireVisible(link.guardianId);
  if (data.links.filter((l) => l.studentId === link.studentId).length === 1) throw new ServiceError("Every student needs at least one parent or guardian.");
  data.links = data.links.filter((l) => l.id !== linkId);
  if (link.isPrimaryContact) {
    const next = data.links.find((l) => l.studentId === link.studentId);
    if (next) next.isPrimaryContact = true;
  }
  rebuildFamilies(data);
  audit("unlinked", `${fullName(g)} unlinked from ${chipOf(link.studentId).name}`, g, { targets: [g.id, link.studentId] });
}

function addNote(guardianId: string, text: string, visibility: NoteVisibility): ParentNote {
  const g = requireVisible(guardianId);
  if (!sessionCan("parents.edit") && !sessionCan("parents.meetings.manage")) throw new ServiceError("You can't add notes.");
  // Class teachers' notes are for class teachers.
  const vis: NoteVisibility = sessionCan("parents.edit") ? visibility : "class-teachers";
  const note: ParentNote = { id: `pnote-${Date.now().toString(36)}`, guardianId, authorId: "me", authorName: "You", text: text.trim(), visibility: vis, pinned: false, createdAt: new Date().toISOString() };
  if (!note.text) throw new ServiceError("Write the note first.");
  parentsData().notes.unshift(note);
  touch();
  audit("noted", `Note added for ${fullName(g)}`, g);
  return note;
}

function tag(ids: string[], label: string, on = true): number {
  assertCan("parents.edit");
  for (const id of ids) {
    const g = requireVisible(id);
    g.tags = on ? [...new Set([...g.tags, label])] : g.tags.filter((t) => t !== label);
  }
  touch();
  audit("tagged", `${on ? "Tag added" : "Tag removed"}: "${label}" for ${ids.length} ${ids.length === 1 ? "parent" : "parents"}`, null, { targets: ids });
  return ids.length;
}

/** Parent app logins for guardians who don't have one; the passwords are shown once (credential slips). */
function invite(ids: string[]): { invited: number; linked: number; skipped: number } {
  assertCan("users.create");
  const existing = accounts();
  const made = [];
  let linked = 0;
  let skipped = 0;
  for (const id of ids) {
    const g = requireVisible(id);
    const phone = g.phones.find((p) => p.isPrimary) ?? g.phones[0];
    const child = linksOfGuardian(g.id)[0];
    if (existing.has(g.id) || !phone?.number || !child) {
      skipped++;
      continue;
    }
    const result = linkGuardian({ studentId: child.studentId, name: fullName(g), phone: phone.number, send: false });
    if (result.credential) made.push(result.credential);
    else linked++;
  }
  if (made.length) {
    recordShownOnce(made);
    offerCredentials(made.map(issuedFrom));
  }
  touch();
  audit("invited", `${made.length} parents invited to the parent app`, null, { targets: ids });
  return { invited: made.length, linked, skipped };
}

function exportRows(q: Partial<ParentsListQuery>, ids?: string[]) {
  assertCan("parents.export");
  const rows = listRows(q).rows.filter((r) => !ids || ids.includes(r.id));
  auditService.logExport({ module: "parents", what: `Parent list exported (${rows.length} ${rows.length === 1 ? "parent" : "parents"})`, rows: rows.length });
  return rows;
}

/* ── Families ────────────────────────────────────────────────────────── */

function listFamilies(): Family[] {
  const visible = new Set(visibleGuardians().map((g) => g.id));
  return [...parentsData().families.values()].filter((f) => f.guardianIds.some((id) => visible.has(id)));
}

function updateFamily(id: string, patch: Partial<Pick<Family, "name" | "primaryPayerGuardianId" | "notes">>): Family {
  assertCan("parents.edit");
  const f = parentsData().families.get(id);
  if (!f) throw new ServiceError("Family not found");
  Object.assign(f, patch);
  touch();
  audit("updated", `Family changed: ${f.name}`, null, { targets: [id, ...f.guardianIds] });
  return f;
}

/** Merges duplicate records: links move to the record kept; the other is archived. */
function mergeGuardians(keepId: string, dropId: string) {
  assertCan("parents.merge");
  const keep = requireVisible(keepId);
  const drop = requireVisible(dropId);
  const data = parentsData();
  for (const l of data.links.filter((x) => x.guardianId === dropId)) {
    if (data.links.some((x) => x.guardianId === keepId && x.studentId === l.studentId)) data.links = data.links.filter((x) => x !== l);
    else l.guardianId = keepId;
  }
  const phones = new Set(keep.phones.map((p) => p.number));
  keep.phones = [...keep.phones, ...drop.phones.filter((p) => !phones.has(p.number)).map((p) => ({ ...p, isPrimary: false }))];
  keep.tags = [...new Set([...keep.tags, ...drop.tags])];
  drop.status = "archived";
  rebuildFamilies(data);
  audit("merged", `Duplicate records merged: ${fullName(drop)} into ${fullName(keep)}`, keep, { targets: [keepId, dropId] });
}

/** Moves children (and their links) out into a family of their own. */
function splitFamily(familyId: string, studentIds: string[]) {
  assertCan("parents.edit");
  const data = parentsData();
  const f = data.families.get(familyId);
  if (!f) throw new ServiceError("Family not found");
  const moving = new Set(studentIds);
  const shared = data.links.filter((l) => moving.has(l.studentId) && data.links.some((o) => o.guardianId === l.guardianId && !moving.has(o.studentId)));
  if (shared.length) throw new ServiceError("These children share a parent with the rest of the family. Unlink that parent first.");
  rebuildFamilies(data);
  audit("updated", `Family split: ${f.name}`, null, { targets: [familyId, ...studentIds] });
}

/* ── Search (command palette) ────────────────────────────────────────── */

function search(q: string, limit = 8) {
  return listRows({ q }).rows.slice(0, limit).map((r) => ({ id: r.id, name: r.name, detail: [r.relation, ...r.children.map((c) => `${c.firstName} · ${c.label}`)].join(" · ") }));
}

/** Stable figures (tests). */
export function parentsStats() {
  const o = overview();
  return { guardians: o.guardians, families: o.families, accounts: o.app.accounts, unreachable: o.reachable.unreachable };
}

export const parentsService = scopedService({
  getOverview: () => mockRequest(overview, null as ParentsOverview | null),
  getGuardians: (q: ParentsListQuery) => mockRequest(() => page(q), { rows: [], total: 0, students: 0, counts: Object.fromEntries(TABS.map((t) => [t, 0])) as Record<ParentTab, number>, tags: PARENT_TAGS }),
  getGuardian: (id: string) => mockRequest(() => detail(id), null as GuardianDetail | null),
  search: (q: string) => mockRequest(() => search(q), []),
  listFamilies: () => mockRequest(listFamilies, []),
  getFamily: (id: string) => mockRequest(() => listFamilies().find((f) => f.id === id) ?? null, null),
  duplicates: () => mockRequest(() => scoreDuplicates(visibleGuardians(), parentsData().links), []),
  create: (input: GuardianInput) => write(() => create(input)),
  update: (id: string, patch: Partial<GuardianInput>) => write(() => update(id, patch)),
  archive: (ids: string[]) => write(() => archive(ids)),
  addLink: (guardianId: string, studentId: string, relation: Relation) => write(() => addLink(guardianId, studentId, relation)),
  updateLink: (linkId: string, patch: LinkPatch) => write(() => updateLink(linkId, patch)),
  removeLink: (linkId: string) => write(() => removeLink(linkId)),
  updateFamily: (id: string, patch: Partial<Pick<Family, "name" | "primaryPayerGuardianId" | "notes">>) => write(() => updateFamily(id, patch)),
  mergeGuardians: (keepId: string, dropId: string) => write(() => mergeGuardians(keepId, dropId)),
  splitFamily: (familyId: string, studentIds: string[]) => write(() => splitFamily(familyId, studentIds)),
  addNote: (guardianId: string, text: string, visibility: NoteVisibility) => write(() => addNote(guardianId, text, visibility)),
  tag: (ids: string[], label: string, on = true) => write(() => tag(ids, label, on)),
  invite: (ids: string[]) => write(() => invite(ids)),
  exportRows: (q: Partial<ParentsListQuery>, ids?: string[]) => write(() => exportRows(q, ids)),
});

/** Hash kept for stable demo ordering elsewhere. */
export const parentSeed = (id: string) => hashSeed(`parent-${id}`);
export { indexes as parentIndexes };
