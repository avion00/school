/**
 * The parents store: every school's guardians, their links to students and
 * the families those links make. It is THE source of parent data — Students,
 * Finance, Communication, Users & Access, Attendance and Reports read it
 * through the helpers at the bottom of this file.
 *
 * Mock data is derived from each school's roster (the admission details on
 * the attendance roster and the full student profiles), deterministically, so
 * every screen agrees and student figures stay the same.
 */
import { currentSchoolId } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { createTenantStore } from "@/lib/tenancy/tenantStore";
import { deriveFamilies, familyName, pickPrimaryPayer } from "@/lib/parents/families";
import { primaryContact } from "@/lib/parents/contacts";
import { normalizeNpPhone } from "@/lib/parents/phone";
import { seedProfile } from "@/mocks/schools";
import { between, createMockStudents, hashSeed, pick, rngFor } from "@/mocks/students";
import { getRosterFacts } from "@/services/attendanceService";
import type { Guardian as StudentGuardian, GuardianRelation as StudentRelation } from "@/types/student";
import type { EngagementStats, Family, Guardian, GuardianAddress, GuardianLink, ParentNote, Relation } from "@/types/parents";

export interface ParentsData {
  guardians: Map<string, Guardian>;
  links: GuardianLink[];
  families: Map<string, Family>;
  notes: ParentNote[];
  engagement: Map<string, EngagementStats>;
  /** Bumped on every change; indexes are rebuilt when it moves. */
  version: number;
  seq: number;
  /** Active guardians when the school was seeded (other seeds scale on it). */
  seeded: number;
}

/* ── Seed proportions (Sunrise: 1,245 students → ≈1,090 families, ≈1,960 guardians) ── */

const FAMILY_RATIO = 1090 / 1245;
const TWO_PARENT_SHARE = 750 / 1090;
const EXTRA_RATIO = 120 / 1245;
const DUPLICATE_RATIO = 35 / 1245;
const UNVERIFIED_RATIO = 60 / 1960;
const PTA_RATIO = 0.021;
const STAFF_PARENT_RATIO = 0.008;
const SCHOLARSHIP_RATIO = 0.03;

const MUNICIPALITIES: [string, string][] = [
  ["Lalitpur", "Lalitpur"], ["Kathmandu", "Kathmandu"], ["Bhaktapur", "Bhaktapur"], ["Kirtipur", "Kathmandu"], ["Madhyapur Thimi", "Bhaktapur"], ["Godawari", "Lalitpur"],
];
const STREETS = ["Jhamsikhel", "Kupondole", "Pulchowk", "Sanepa", "Baluwatar", "Maharajgunj", "Baneshwor", "Koteshwor", "Chabahil", "Boudha", "Kalanki", "Balkhu", "Imadol", "Gwarko", "Satdobato", "Suryabinayak", "Sallaghari", "Panga", "Bode", "Harisiddhi"];
const FATHER_JOBS = ["Business owner", "Civil servant", "Teacher", "Engineer", "Bank officer", "Farmer", "Driver", "Shopkeeper", "Doctor", "Contractor", "IT professional", "Police officer", "Army officer", "Accountant", "Working abroad", "Hotel staff", "Lawyer", "Journalist"];
const MOTHER_JOBS = ["Homemaker", "Teacher", "Nurse", "Business owner", "Civil servant", "Bank officer", "Tailor", "Shopkeeper", "Doctor", "Accountant", "Beautician", "Social worker", "IT professional"];
const ELDER_JOBS = ["Retired", "Retired teacher", "Retired civil servant", "Farmer", "Pensioner"];
const GRANDFATHERS = ["Bishnu", "Tek Bahadur", "Ganesh", "Dil Bahadur", "Narayan", "Hem", "Purna"];
const GRANDMOTHERS = ["Kanchi", "Devi", "Parvati", "Tulasi", "Bhagawati", "Mankumari", "Sabitri"];
const RELATIVES_M = ["Rajan", "Prakash", "Deepak", "Santosh", "Bijay"];
const RELATIVES_F = ["Sabina", "Asmita", "Rojina", "Puja", "Kabita"];
const EDUCATION = ["SEE", "+2", "Bachelor's", "Master's", "Bachelor's", "+2"];
const ORGANISATIONS = ["Nepal Telecom", "Nabil Bank", "Ministry of Education", "Tribhuvan University", "Himalayan Bank", "Patan Hospital", "Own business", "Nepal Police", "Ncell", "Chaudhary Group"];
const CUSTODY_NOTE = "Court order: supervised contact only. Release the child to the primary guardian only.";

/** Writes a name the way it is often re-typed at a second admission (Sita → Seeta, Shrestha → Shresta). */
function variantOf(name: string, salt: number): string {
  const [first, ...rest] = name.split(" ");
  const last = rest.join(" ");
  const swaps: [RegExp, string][] = [[/i/, "ee"], [/u/, "oo"], [/sh/i, "s"], [/a$/, "aa"], [/th/i, "t"]];
  for (let k = 0; k < swaps.length; k++) {
    const [re, to] = swaps[(salt + k) % swaps.length];
    if (re.test(first)) return `${first.replace(re, to)} ${last}`.trim();
    if (re.test(last)) return `${first} ${last.replace(re, to)}`.trim();
  }
  return `${first}${first.slice(-1)} ${last}`.trim();
}

const splitName = (full: string) => {
  const parts = full.trim().split(/\s+/);
  return { firstName: parts.slice(0, -1).join(" ") || parts[0] || "", lastName: parts.length > 1 ? parts[parts.length - 1] : "" };
};

const toRelation = (r: string): Relation => (["father", "mother", "guardian", "grandparent", "sibling", "other"].includes(r.toLowerCase()) ? (r.toLowerCase() as Relation) : "guardian");

/** Ranks ids by a seeded hash and takes the first `n` (exact counts, stable across reloads). */
const takeRanked = (ids: string[], salt: string, n: number) =>
  new Set([...ids].sort((a, b) => hashSeed(`${salt}-${a}`) - hashSeed(`${salt}-${b}`)).slice(0, Math.max(0, n)));

function build(): ParentsData {
  const school = seedProfile();
  const roster = getRosterFacts();
  const profiles = new Map(createMockStudents().map((p) => [p.id, p]));
  const students = roster.students();

  /* ── 1. Families: one guardian phone is one family; some siblings share a surname ── */
  type Group = { ids: string[] };
  const sectionOfStudent = new Map(students.map((s) => [s.id, s.sectionId]));
  const groups: Group[] = [];
  const groupOf = new Map<string, Group>();
  const byPhone = new Map<string, Group>();
  const lastBySurname = new Map<string, Group>();
  for (const st of students) {
    const phone = normalizeNpPhone(st.guardianPhone);
    const surname = st.name.split(" ").slice(-1)[0];
    const sib = lastBySurname.get(surname);
    const same = phone ? byPhone.get(phone) : undefined;
    let g: Group;
    if (same) g = same;
    else if (sib && sib.ids.length < 3 && rngFor(`comm-family-${st.id}`)() < 0.09 && !sib.ids.some((id) => sectionOfStudent.get(id) === st.sectionId)) g = sib;
    else {
      g = { ids: [] };
      groups.push(g);
      lastBySurname.set(surname, g);
      if (phone) byPhone.set(phone, g);
    }
    g.ids.push(st.id);
    groupOf.set(st.id, g);
  }
  // More brothers and sisters (roster-only children) until the school has its share of families.
  const target = Math.round(students.length * FAMILY_RATIO);
  const singles = groups
    .filter((g) => g.ids.length === 1 && !profiles.has(g.ids[0]))
    .sort((a, b) => hashSeed(`sibling-${a.ids[0]}`) - hashSeed(`sibling-${b.ids[0]}`));
  const surnames = new Map(students.map((s) => [s.id, s.name.split(" ").slice(-1)[0]]));
  const surnameOf = (id: string) => surnames.get(id) ?? "";
  const merged = new Set<Group>();
  const bySurname = new Map<string, Group[]>();
  for (const g of groups) bySurname.set(surnameOf(g.ids[0]), [...(bySurname.get(surnameOf(g.ids[0])) ?? []), g]);
  let count = groups.length;
  for (const g of singles) {
    if (count <= target) break;
    if (merged.has(g)) continue;
    const id = g.ids[0];
    const into = (bySurname.get(surnameOf(id)) ?? []).find(
      (h) => h !== g && !merged.has(h) && h.ids.length < 3 && !h.ids.some((x) => sectionOfStudent.get(x) === sectionOfStudent.get(id)) && !h.ids.some((x) => profiles.has(x)),
    );
    if (!into) continue;
    into.ids.push(id);
    merged.add(g);
    count--;
  }
  const families = groups.filter((g) => !merged.has(g));
  const byId = new Map(students.map((s) => [s.id, s]));

  /* ── 2. Guardians and links ── */
  const guardians = new Map<string, Guardian>();
  const links: GuardianLink[] = [];
  const engagement = new Map<string, EngagementStats>();
  const twoParent = takeRanked(
    families.filter((f) => !f.ids.some((id) => profiles.has(id))).map((f) => f.ids[0]),
    "two-parent",
    Math.round(families.length * TWO_PARENT_SHARE) - families.filter((f) => f.ids.some((id) => profiles.has(id))).length,
  );
  for (const f of families) if (f.ids.some((id) => profiles.has(id))) twoParent.add(f.ids[0]);
  const extraFamilies = takeRanked(families.map((f) => f.ids[0]), "extra-guardian", Math.round(students.length * (EXTRA_RATIO - DUPLICATE_RATIO)));
  const dupFamilies = takeRanked(
    families.filter((f) => f.ids.length > 1 && twoParent.has(f.ids[0]) && !f.ids.some((id) => profiles.has(id))).map((f) => f.ids[0]),
    "duplicate",
    Math.round(students.length * DUPLICATE_RATIO),
  );
  const scholarship = takeRanked(families.map((f) => f.ids[0]), "scholarship", Math.round(families.length * SCHOLARSHIP_RATIO));
  const restricted = takeRanked([...twoParent].filter((id) => !profiles.has(id)), "custody", Math.max(1, Math.round(families.length * 0.004)));

  const admissionOf = (id: string) => profiles.get(id)?.admissionDate ?? `20${String(18 + (hashSeed(`adm-${id}`) % 8)).padStart(2, "0")}-04-${String(1 + (hashSeed(`adm-${id}`) % 25)).padStart(2, "0")}`;

  const addGuardian = (g: Omit<Guardian, "schoolId" | "createdBy" | "status" | "tags" | "emailVerified" | "isPrimaryContactDefault"> & Partial<Guardian>) => {
    const full: Guardian = { schoolId: currentSchoolId(), createdBy: "Admission", status: "active", tags: [], emailVerified: false, isPrimaryContactDefault: false, ...g };
    guardians.set(full.id, full);
    return full;
  };
  const link = (guardianId: string, studentId: string, relation: Relation, order: number, over: Partial<GuardianLink> = {}) =>
    links.push({
      id: `lnk-${guardianId}-${studentId}`,
      guardianId,
      studentId,
      relation,
      isPrimaryContact: false,
      isFeePayer: false,
      canPickUp: true,
      hasCustody: true,
      livesWithStudent: true,
      receivesCommunications: true,
      order,
      ...over,
    });

  for (const f of families) {
    const first = f.ids[0];
    const st = byId.get(first)!;
    const p = profiles.get(first);
    const surname = st.name.split(" ").slice(-1)[0];
    const h = hashSeed(`family-${first}`);
    const [municipality, district] = MUNICIPALITIES[h % MUNICIPALITIES.length];
    const address: GuardianAddress = {
      province: "Bagmati",
      district,
      municipality: p?.currentAddress?.split(",")[0] || municipality,
      ward: String(1 + (h % 32)),
      street: STREETS[(h >>> 5) % STREETS.length],
    };
    const created = f.ids.map(admissionOf).sort()[0];
    const tagsFor = () => (scholarship.has(first) ? ["Scholarship family"] : []);

    // The comm directory drew these for the family's contact; kept so delivery and app figures don't move.
    const r = rngFor(`comm-parent-${first}`);
    const firstGiven = (st.guardianName.split(" ")[0] ?? "parent").toLowerCase();
    const email = r() < 0.42 ? `${firstGiven}.${surname.toLowerCase()}${10 + Math.floor(r() * 89)}@gmail.com` : undefined;
    const hasApp = r() < 0.8;
    const nepali = r() < 0.35;
    const optedOut = r() < 0.012;
    const badNumber = r() < 0.014;

    const pg = p?.guardians[0];
    const primaryRelation: Relation = pg ? toRelation(pg.relation) : st.guardianRelation === "Mother" ? "mother" : "father";
    const primaryName = pg?.name ?? st.guardianName;
    const primary = addGuardian({
      id: `par-${first}`,
      ...splitName(primaryName),
      relationDefault: primaryRelation,
      gender: primaryRelation === "mother" ? "female" : "male",
      photo: null,
      phones: [{ number: normalizeNpPhone(pg?.phone ?? st.guardianPhone) ?? "", type: "mobile", isPrimary: true, verified: !badNumber, smsOptOut: optedOut }],
      email: pg?.email || email,
      emailVerified: Boolean(pg?.email || email) && hashSeed(`ev-${first}`) % 5 !== 0,
      address,
      occupation: pg?.occupation || pick(rngFor(`job-${first}`), primaryRelation === "mother" ? MOTHER_JOBS : FATHER_JOBS),
      organisation: hashSeed(`org-${first}`) % 3 === 0 ? ORGANISATIONS[hashSeed(`org-${first}`) % ORGANISATIONS.length] : undefined,
      education: EDUCATION[h % EDUCATION.length],
      incomeBand: (["below-25k", "25k-50k", "50k-100k", "above-100k"] as const)[(h >>> 3) % 4],
      preferredLanguage: nepali ? "ne" : "en",
      preferredChannel: hasApp ? "app" : "sms",
      isPrimaryContactDefault: true,
      tags: tagsFor(),
      createdAt: created,
      source: "admission",
    });

    let second: Guardian | null = null;
    if (twoParent.has(first)) {
      const sg = p?.guardians[1];
      const otherRelation: Relation = primaryRelation === "mother" ? "father" : "mother";
      const pool = otherRelation === "father" ? school.fatherNames : school.motherNames;
      const rs = rngFor(`second-guardian-${first}`);
      const phone = sg?.phone ?? `98${between(rs, 60_000_000, 69_999_999)}`;
      second = addGuardian({
        id: `par2-${first}`,
        ...splitName(sg?.name ?? `${pool[h % pool.length]} ${surname}`),
        relationDefault: otherRelation,
        gender: otherRelation === "mother" ? "female" : "male",
        photo: null,
        phones: [{ number: normalizeNpPhone(phone) ?? "", type: "mobile", isPrimary: true, verified: true, smsOptOut: false }],
        email: sg?.email || undefined,
        address,
        occupation: sg?.occupation || pick(rngFor(`job2-${first}`), otherRelation === "mother" ? MOTHER_JOBS : FATHER_JOBS),
        education: EDUCATION[(h >>> 2) % EDUCATION.length],
        preferredLanguage: hashSeed(`lang2-${first}`) % 100 < 46 ? "ne" : "en",
        preferredChannel: hashSeed(`app2-${first}`) % 100 < 70 ? "app" : "sms",
        tags: tagsFor(),
        createdAt: created,
        source: "admission",
      });
    }

    let extra: Guardian | null = null;
    if (extraFamilies.has(first)) {
      const re = rngFor(`extra-guardian-${first}`);
      const roll = re();
      const relation: Relation = roll < 0.6 ? "grandparent" : roll < 0.82 ? "guardian" : roll < 0.92 ? "sibling" : "other";
      const male = re() < 0.5;
      const given = relation === "grandparent" ? pick(re, male ? GRANDFATHERS : GRANDMOTHERS) : pick(re, male ? RELATIVES_M : RELATIVES_F);
      extra = addGuardian({
        id: `gdn-${first}`,
        firstName: given,
        lastName: surname,
        relationDefault: relation,
        gender: male ? "male" : "female",
        photo: null,
        phones: [{ number: `+97798${between(re, 40_000_000, 59_999_999)}`, type: "mobile", isPrimary: true, verified: true, smsOptOut: false }],
        address,
        occupation: relation === "grandparent" ? pick(re, ELDER_JOBS) : pick(re, male ? FATHER_JOBS : MOTHER_JOBS),
        preferredLanguage: re() < 0.7 ? "ne" : "en",
        preferredChannel: "sms",
        tags: tagsFor(),
        createdAt: created,
        source: re() < 0.2 ? "manual" : "admission",
      });
    }

    // The same parent entered twice: at a younger child's admission, with the name typed differently.
    let dup: Guardian | null = null;
    if (dupFamilies.has(first)) {
      dup = addGuardian({
        ...primary,
        id: `gdn-dup-${f.ids[f.ids.length - 1]}`,
        ...splitName(variantOf(primaryName, h)),
        tags: [],
        email: undefined,
        emailVerified: false,
        isPrimaryContactDefault: false,
        createdAt: admissionOf(f.ids[f.ids.length - 1]),
        source: "import",
        createdBy: "Bulk import",
      });
    }

    f.ids.forEach((sid, i) => {
      const last = i === f.ids.length - 1 && i > 0;
      const useDup = dup && last;
      link(useDup ? dup!.id : primary.id, sid, primaryRelation, 0, { isPrimaryContact: true, isFeePayer: true });
      if (second) {
        const custody = restricted.has(first);
        link(second.id, sid, second.relationDefault, 1, custody ? { hasCustody: "restricted", canPickUp: false, livesWithStudent: false, legalNote: CUSTODY_NOTE } : {});
      }
      if (extra) link(extra.id, sid, extra.relationDefault, 2, { receivesCommunications: false, livesWithStudent: extra.relationDefault === "grandparent" });
    });
  }

  /* ── 3. Who can't be reached, tags ── */
  const all = [...guardians.values()];
  const unverifiedNow = all.filter((g) => g.phones.some((p) => !p.verified)).length;
  const moreUnverified = takeRanked(
    all.filter((g) => g.phones.every((p) => p.verified) && !g.id.startsWith("gdn-dup")).map((g) => g.id),
    "unverified",
    Math.round(all.length * UNVERIFIED_RATIO) - unverifiedNow,
  );
  for (const id of moreUnverified) {
    const g = guardians.get(id)!;
    g.phones = g.phones.map((p) => ({ ...p, verified: false }));
  }
  for (const id of takeRanked(all.filter((g) => g.relationDefault === "father" || g.relationDefault === "mother").map((g) => g.id), "pta", Math.round(all.length * PTA_RATIO))) guardians.get(id)!.tags.push("PTA member");
  for (const id of takeRanked(all.filter((g) => g.id.startsWith("par")).map((g) => g.id), "staff-parent", Math.round(all.length * STAFF_PARENT_RATIO))) guardians.get(id)!.tags.push("Staff parent");

  /* ── 4. Engagement ── */
  for (const g of all) {
    const re = rngFor(`engagement-${g.id}`);
    const keen = re();
    const readRate = Math.min(1, Math.max(0, 0.25 + keen * 0.8 - (g.preferredChannel === "sms" ? 0.15 : 0)));
    const invited = g.relationDefault === "grandparent" || g.relationDefault === "other" ? 0 : 2;
    const attended = Math.min(invited, Math.round(keen * 2.4));
    const sent = invited ? 3 : 0;
    const answered = Math.min(sent, Math.round(keen * 3.5));
    const total = keen > 0.3 ? 1 : 0;
    const base = Math.round(keen * 100);
    engagement.set(g.id, {
      guardianId: g.id,
      appLastActiveDays: null,
      readRate: Math.round(readRate * 100) / 100,
      meetingsAttended: attended,
      meetingsInvited: invited,
      consentsAnswered: answered,
      consentsSent: sent,
      requestsOnTime: total && keen > 0.45 ? 1 : 0,
      requestsTotal: total,
      history: Array.from({ length: 6 }, (_, i) => Math.max(0, Math.min(100, base - 12 + i * 2 + Math.round((re() - 0.5) * 14)))),
    });
  }

  /* ── 5. Families ── */
  const data: ParentsData = { guardians, links, families: new Map(), notes: [], engagement, version: 1, seq: 1, seeded: 0 };
  rebuildFamilies(data);
  for (const fam of data.families.values()) if (scholarship.has(fam.studentIds[0])) fam.notes = "Half-fee scholarship (merit), reviewed each April.";

  /* ── 6. A few notes ── */
  const noted = all.filter((g) => g.id.startsWith("par-")).slice(0, 400).filter((_, i) => i % 97 === 3);
  data.notes = noted.map((g, i) => ({
    id: `pnote-${g.id}`,
    guardianId: g.id,
    authorId: "seed",
    authorName: i % 2 ? school.principal.name : "Class teacher",
    text: i % 2 ? "Prefers a call after 5 pm; works day shifts." : "Asked for fee instalments this term. Agreed two parts.",
    visibility: i % 2 ? "all-staff" : "admins",
    pinned: i === 0,
    createdAt: `2025-0${(i % 8) + 1}-1${i % 9}T10:00:00`,
  }));
  data.seeded = [...guardians.values()].filter((g) => g.status === "active").length;
  return data;
}

/** Re-derives families from the links; families keep their ids and edits where their children overlap. */
export function rebuildFamilies(data: ParentsData) {
  const previous = [...data.families.values()];
  const groups = deriveFamilies(data.links.filter((l) => data.guardians.get(l.guardianId)?.status !== "archived"));
  const next = new Map<string, Family>();
  const used = new Set<string>();
  // Children in roster order, so "first child" (and sibling numbers) follow admission order.
  for (const g of groups) {
    if (!g.studentIds.length) continue;
    const old = previous
      .filter((f) => !used.has(f.id))
      .map((f) => ({ f, overlap: f.studentIds.filter((s) => g.studentIds.includes(s)).length }))
      .sort((a, b) => b.overlap - a.overlap)[0];
    const keep = old && old.overlap > 0 ? old.f : null;
    const studentIds = keep ? [...keep.studentIds.filter((s) => g.studentIds.includes(s)), ...g.studentIds.filter((s) => !keep.studentIds.includes(s))] : orderStudents(g.studentIds);
    const id = keep?.id ?? `fam-${studentIds[0]}`;
    used.add(id);
    const members = g.guardianIds.map((x) => data.guardians.get(x)!).filter(Boolean);
    next.set(id, {
      id,
      schoolId: currentSchoolId(),
      name: keep?.name ?? familyName(members),
      guardianIds: g.guardianIds,
      studentIds,
      primaryPayerGuardianId: keep?.primaryPayerGuardianId && g.guardianIds.includes(keep.primaryPayerGuardianId) ? keep.primaryPayerGuardianId : pickPrimaryPayer(g.guardianIds, data.links),
      siblingDiscountRuleId: keep?.siblingDiscountRuleId ?? (studentIds.length > 1 ? "sibling-discount" : undefined),
      address: keep?.address ?? members[0]?.address ?? { province: "", district: "", municipality: "", ward: "", street: "" },
      notes: keep?.notes,
    });
  }
  data.families = next;
  data.version++;
}

/** Roster order first (the order children joined the school's register), then anyone newer. */
function orderStudents(ids: string[]): string[] {
  const order = new Map(getRosterFacts().students().map((s, i) => [s.id, i]));
  return [...ids].sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9) || a.localeCompare(b));
}

const store = createTenantStore<ParentsData>("parents", () => build());

export const parentsData = () => store.get();
/** Tests and demo reset. */
export const resetParents = () => store.resetAll();

export function touch(data = store.get()) {
  data.version++;
}

export function nextGuardianId(data = store.get()) {
  return `gdn-${idTag(currentSchoolId())}${Date.now().toString(36)}${data.seq++}`;
}

/* ── Indexes (rebuilt when the version moves) ────────────────────────── */

interface Indexes {
  version: number;
  byStudent: Map<string, GuardianLink[]>;
  byGuardian: Map<string, GuardianLink[]>;
  familyOfStudent: Map<string, Family>;
  familyOfGuardian: Map<string, Family>;
  byPhone: Map<string, Guardian[]>;
}
const indexCache = new WeakMap<ParentsData, Indexes>();

export function indexes(data = store.get()): Indexes {
  const cached = indexCache.get(data);
  if (cached && cached.version === data.version) return cached;
  const byStudent = new Map<string, GuardianLink[]>();
  const byGuardian = new Map<string, GuardianLink[]>();
  for (const l of data.links) {
    byStudent.set(l.studentId, [...(byStudent.get(l.studentId) ?? []), l]);
    byGuardian.set(l.guardianId, [...(byGuardian.get(l.guardianId) ?? []), l]);
  }
  for (const list of byStudent.values()) list.sort((a, b) => a.order - b.order);
  const familyOfStudent = new Map<string, Family>();
  const familyOfGuardian = new Map<string, Family>();
  for (const f of data.families.values()) {
    for (const s of f.studentIds) familyOfStudent.set(s, f);
    for (const g of f.guardianIds) familyOfGuardian.set(g, f);
  }
  const byPhone = new Map<string, Guardian[]>();
  for (const g of data.guardians.values()) {
    if (g.status === "archived") continue;
    for (const p of g.phones) if (p.number) byPhone.set(p.number, [...(byPhone.get(p.number) ?? []), g]);
  }
  const next = { version: data.version, byStudent, byGuardian, familyOfStudent, familyOfGuardian, byPhone };
  indexCache.set(data, next);
  return next;
}

/* ── Read helpers for other modules ──────────────────────────────────── */

export const fullName = (g: Pick<Guardian, "firstName" | "lastName">) => `${g.firstName} ${g.lastName}`.trim();
/** "+977 9841000001": how student records have always shown a guardian's number. */
export const displayPhone = (e164: string | undefined | null) => (e164 ? e164.replace(/^\+977/, "+977 ") : "");
export const primaryPhoneOf = (g: Guardian) => (g.phones.find((p) => p.isPrimary) ?? g.phones[0])?.number ?? "";

export function guardianById(id: string): Guardian | null {
  return store.get().guardians.get(id) ?? null;
}

export function linksOfStudent(studentId: string): GuardianLink[] {
  return indexes().byStudent.get(studentId) ?? [];
}

export function linksOfGuardian(guardianId: string): GuardianLink[] {
  return indexes().byGuardian.get(guardianId) ?? [];
}

/** The guardians linked to a student, primary contact first. */
export function guardiansOfStudent(studentId: string): { guardian: Guardian; link: GuardianLink }[] {
  const data = store.get();
  return linksOfStudent(studentId)
    .map((link) => ({ link, guardian: data.guardians.get(link.guardianId)! }))
    .filter((x) => x.guardian && x.guardian.status !== "archived")
    .sort((a, b) => Number(b.link.isPrimaryContact) - Number(a.link.isPrimaryContact) || a.link.order - b.link.order);
}

/** Who the school contacts about a student (lib/parents/contacts rules). */
export function primaryContactOf(studentId: string): Guardian | null {
  const data = store.get();
  return primaryContact(studentId, linksOfStudent(studentId), data.guardians);
}

export function familyOfStudent(studentId: string): Family | null {
  return indexes().familyOfStudent.get(studentId) ?? null;
}

export function familyOfGuardian(guardianId: string): Family | null {
  return indexes().familyOfGuardian.get(guardianId) ?? null;
}

/** Brothers and sisters share this key (the family), for keeping siblings together or apart. */
export function siblingKeyOf(studentId: string): string {
  return familyOfStudent(studentId)?.id ?? `solo-${studentId}`;
}

/** 1 for the family's first child at the school, 2 for the next… (sibling discounts). */
export function childNumberOf(studentId: string): number {
  const f = familyOfStudent(studentId);
  const i = f ? f.studentIds.indexOf(studentId) : -1;
  return i < 0 ? 1 : i + 1;
}

/** A student's guardians as the Student module shows them (form, profile). */
export function studentGuardians(studentId: string): StudentGuardian[] {
  return guardiansOfStudent(studentId).map(({ guardian, link }) => ({
    schoolId: guardian.schoolId,
    relation: (["father", "mother"].includes(link.relation) ? link.relation : link.relation === "guardian" ? "guardian" : "other") as StudentRelation,
    name: fullName(guardian),
    phone: displayPhone(primaryPhoneOf(guardian)),
    email: guardian.email ?? "",
    occupation: guardian.occupation ?? "",
    isPrimary: link.isPrimaryContact,
  }));
}

export interface PrimaryGuardianFact {
  id: string;
  name: string;
  relation: "Father" | "Mother" | "Guardian";
  /** "+977 98…". */
  phone: string;
}

/** The student's primary contact, in the shape rosters and finance lists use. */
export function primaryGuardianFact(studentId: string): PrimaryGuardianFact | null {
  const g = primaryContactOf(studentId);
  if (!g) return null;
  const relation = linksOfStudent(studentId).find((l) => l.guardianId === g.id)?.relation ?? g.relationDefault;
  return { id: g.id, name: fullName(g), relation: relation === "father" ? "Father" : relation === "mother" ? "Mother" : "Guardian", phone: displayPhone(primaryPhoneOf(g)) };
}

/** Father's and mother's names (certificates, reports); null when not on record. */
export function parentNamesOf(studentId: string): { father: string | null; mother: string | null } {
  const list = guardiansOfStudent(studentId);
  const of = (r: Relation) => list.find((x) => x.link.relation === r)?.guardian;
  const father = of("father");
  const mother = of("mother");
  return { father: father ? fullName(father) : null, mother: mother ? fullName(mother) : null };
}

/** One record per family for account provisioning: the family's primary contact and all its children. */
export function familyContacts(): { id: string; name: string; phone: string | null; email: string | null; studentIds: string[] }[] {
  const data = store.get();
  const out: { id: string; name: string; phone: string | null; email: string | null; studentIds: string[] }[] = [];
  for (const f of data.families.values()) {
    const firstPrimary = linksOfStudent(f.studentIds[0]).find((l) => l.isPrimaryContact);
    const g = data.guardians.get(firstPrimary?.guardianId ?? f.guardianIds[0]);
    if (!g) continue;
    out.push({ id: g.id, name: fullName(g), phone: displayPhone(primaryPhoneOf(g)) || null, email: g.email ?? null, studentIds: [...f.studentIds] });
  }
  return out;
}

/* ── Writes from other modules (Students: admission, edit, import) ───── */

/**
 * Makes a student's guardians match what the Student form / import sent:
 * an existing guardian with the same number (a sibling's parent) is reused, so
 * the family forms by itself; everyone else is created. Links that weren't sent
 * are removed (the guardian stays, archived if nothing else links them).
 */
export function syncStudentGuardians(studentId: string, list: StudentGuardian[], source: Guardian["source"] = "admission", by = "Admission") {
  const data = store.get();
  const current = guardiansOfStudent(studentId);
  const keep: GuardianLink[] = [];
  list.forEach((sg, order) => {
    const phone = normalizeNpPhone(sg.phone);
    const relation = toRelation(sg.relation);
    const { firstName, lastName } = splitName(sg.name);
    let g =
      current.find((x) => phone && x.guardian.phones.some((p) => p.number === phone))?.guardian ??
      current.find((x) => x.link.relation === relation && fullName(x.guardian).toLowerCase() === sg.name.trim().toLowerCase())?.guardian ??
      (phone ? (indexes(data).byPhone.get(phone) ?? []).find((x) => fullName(x).toLowerCase() === sg.name.trim().toLowerCase()) ?? (indexes(data).byPhone.get(phone) ?? [])[0] : undefined);
    if (!g) {
      g = {
        id: nextGuardianId(data),
        schoolId: currentSchoolId(),
        firstName,
        lastName,
        relationDefault: relation,
        gender: relation === "mother" ? "female" : relation === "father" ? "male" : undefined,
        photo: null,
        phones: phone ? [{ number: phone, type: "mobile", isPrimary: true, verified: false, smsOptOut: false }] : [],
        email: sg.email || undefined,
        emailVerified: false,
        address: { province: "", district: "", municipality: "", ward: "", street: "" },
        occupation: sg.occupation || undefined,
        preferredLanguage: "en",
        preferredChannel: "sms",
        isPrimaryContactDefault: sg.isPrimary,
        status: "active",
        tags: [],
        createdAt: new Date().toISOString(),
        createdBy: by,
        source,
      };
      data.guardians.set(g.id, g);
    } else {
      if (sg.name.trim() && fullName(g) !== sg.name.trim()) Object.assign(g, { firstName, lastName });
      if (sg.email) g.email = sg.email;
      if (sg.occupation) g.occupation = sg.occupation;
      if (g.status === "archived") g.status = "active";
    }
    const existing = data.links.find((l) => l.guardianId === g!.id && l.studentId === studentId);
    keep.push({
      ...(existing ?? {
        id: `lnk-${g.id}-${studentId}`,
        guardianId: g.id,
        studentId,
        isFeePayer: sg.isPrimary,
        canPickUp: true,
        hasCustody: true as const,
        livesWithStudent: true,
        receivesCommunications: true,
      }),
      relation,
      isPrimaryContact: sg.isPrimary,
      order,
    });
  });
  if (keep.length && !keep.some((l) => l.isPrimaryContact)) keep[0].isPrimaryContact = true;
  const dropped = current.filter((x) => !keep.some((l) => l.guardianId === x.guardian.id));
  data.links = [...data.links.filter((l) => l.studentId !== studentId), ...keep];
  for (const { guardian } of dropped) if (!data.links.some((l) => l.guardianId === guardian.id)) guardian.status = "archived";
  rebuildFamilies(data);
}

/** A student left the school entirely: their links go; guardians with no other child are archived. */
export function removeStudentLinks(studentId: string) {
  const data = store.get();
  const gone = linksOfStudent(studentId).map((l) => l.guardianId);
  data.links = data.links.filter((l) => l.studentId !== studentId);
  for (const id of gone) if (!data.links.some((l) => l.guardianId === id)) data.guardians.get(id)!.status = "archived";
  rebuildFamilies(data);
}
