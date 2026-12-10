/**
 * The Super Admin's people directory: students, teachers, parents and login
 * accounts of every school in one list, and the actions on them. Each school is
 * read and changed through its own services (inside its partition), acting as
 * "Super Admin: <name>" so the school's audit log says who did it; every change
 * is also written to the platform log.
 */
import { platformCan } from "@/lib/access/platform";
import { NO_LINKS } from "@/lib/access/scope";
import { withTenant } from "@/lib/tenancy/context";
import { setSignedInUser } from "@/services/accessSession";
import { accessService } from "@/services/accessService";
import { parentsService, type GuardianInput } from "@/services/parentsService";
import { ServiceError } from "@/services/source";
import { studentService } from "@/services/student";
import { teacherService } from "@/services/teacherService";
import { getMockSession, identityById, platformUserOf } from "@/services/platform/authSession";
import { platformAudit } from "@/services/platform/platformAudit";
import { requireSchool, schools } from "@/services/platform/platformStore";
import type { School } from "@/types/tenancy";

export type PeopleKind = "students" | "teachers" | "parents" | "users";

export type PersonTone = "success" | "warning" | "danger" | "neutral" | "info";

/** One person in one school, in the shape every directory shares. */
export interface PersonRow {
  /** Unique across schools. */
  key: string;
  id: string;
  kind: PeopleKind;
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  name: string;
  photo: string | null;
  /** Admission no. · employee id · username. */
  reference: string;
  /** "Class 8 · A" · "Science" · "Parent of …" · role. */
  detail: string;
  phone: string;
  email: string;
  status: string;
  statusLabel: string;
  tone: PersonTone;
  /** Where the record lives inside the school, when it has a page. */
  route: string | null;
  editRoute: string | null;
}

export interface Directory {
  rows: PersonRow[];
  /** Schools that couldn't be read, with the reason. */
  failed: { schoolId: string; name: string; reason: string }[];
}

const ALL = 100_000;

const LABEL = (s: string) => s.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());

const TONE: Record<string, PersonTone> = {
  active: "success",
  invited: "info",
  locked: "danger",
  inactive: "neutral",
  deactivated: "neutral",
  suspended: "danger",
  transferred: "neutral",
  graduated: "info",
  left: "neutral",
  archived: "neutral",
};

/** The signed-in Super Admin, or a refusal. */
function admin() {
  const session = getMockSession();
  const user = platformUserOf(session?.identityId);
  const identity = identityById(session?.identityId);
  if (session?.scope !== "platform" || !user || !identity) throw new ServiceError("Only platform staff can do that.");
  if (!platformCan(user.platformRoles, "platform.schools.manage")) throw new ServiceError("Only the Platform Super Admin can manage school records.");
  return { id: identity.id, name: identity.name, role: user.platformRoles[0] };
}

/**
 * Runs `call` in one school as the Super Admin. The school's services capture
 * the school when called, so the promise they return stays in that school.
 */
function inSchool<T>(schoolId: string, call: () => Promise<T>): Promise<T> {
  const by = admin();
  return withTenant(schoolId, () => {
    setSignedInUser({ id: `support-${by.id}`, name: `Super Admin: ${by.name}`, status: "active", roles: [{ roleId: "school-admin", source: "manual" }], twoStepEnabled: true, links: NO_LINKS });
    return call();
  });
}

const base = (school: School, kind: PeopleKind, id: string) => ({ key: `${school.id}:${id}`, id, kind, schoolId: school.id, schoolName: school.name, schoolCode: school.code });

const status = (value: string) => ({ status: value, statusLabel: LABEL(value), tone: TONE[value] ?? "neutral" });

async function readSchool(school: School, kind: PeopleKind): Promise<PersonRow[]> {
  switch (kind) {
    case "students": {
      const page = await inSchool(school.id, () => studentService.getStudents({ page: 1, pageSize: ALL, tab: "all" }));
      return page.rows.map((r) => ({
        ...base(school, kind, r.id),
        name: r.name,
        photo: r.photoUrl,
        reference: r.admissionNo,
        detail: [r.className, r.section && `Section ${r.section}`, r.roll && `Roll ${r.roll}`].filter(Boolean).join(" · "),
        phone: r.guardianPhone || r.phone,
        email: r.email,
        ...status(r.status),
        route: `/students/${r.id}`,
        editRoute: `/students/${r.id}/edit`,
      }));
    }
    case "teachers": {
      const page = await inSchool(school.id, () =>
        teacherService.getTeachers({ q: "", tab: "all", department: "", subject: "", employment: "", status: "", freePeriod: null, sort: "name", dir: "asc", page: 1, pageSize: ALL }),
      );
      return page.rows.map((r) => ({
        ...base(school, kind, r.id),
        name: r.name,
        photo: r.photoUrl,
        reference: r.employeeId,
        detail: [r.departmentName, r.subjects.slice(0, 2).join(", ")].filter(Boolean).join(" · "),
        phone: r.phone,
        email: r.email,
        ...status(r.status),
        route: `/teachers/${r.id}`,
        editRoute: `/teachers/${r.id}/edit`,
      }));
    }
    case "parents": {
      const page = await inSchool(school.id, () =>
        parentsService.getGuardians({ tab: "all", q: "", classId: "", sectionId: "", relation: "", app: "", language: "", tag: "", band: "", sort: "name", dir: "asc", page: 1, pageSize: ALL }),
      );
      return page.rows.map((r) => ({
        ...base(school, kind, r.id),
        name: r.name,
        photo: r.photo,
        reference: LABEL(r.relation),
        detail: r.children.length ? `Parent of ${r.children.map((c) => c.name).join(", ")}` : "No linked children",
        phone: r.phone ?? "",
        email: r.email ?? "",
        ...status(r.status),
        route: `/parents/list?q=${encodeURIComponent(r.name)}`,
        editRoute: null,
      }));
    }
    case "users": {
      const list = await inSchool(school.id, () => accessService.getUsers({ tab: "all" }));
      return list.rows.map((r) => ({
        ...base(school, kind, r.id),
        name: r.name,
        photo: r.avatar,
        reference: r.username,
        detail: [LABEL(r.type), r.linkedLabel].filter(Boolean).join(" · "),
        phone: r.phone ?? "",
        email: r.email ?? "",
        ...status(r.status),
        route: `/users/${r.id}`,
        editRoute: `/users/${r.id}`,
      }));
    }
  }
}

/** Every school's people of one kind (deleted schools are gone already). */
async function directory(kind: PeopleKind, schoolId?: string): Promise<Directory> {
  admin();
  const list = schools().filter((s) => !schoolId || s.id === schoolId);
  const results = await Promise.allSettled(list.map((s) => readSchool(s, kind)));
  const rows: PersonRow[] = [];
  const failed: Directory["failed"] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") rows.push(...r.value);
    else failed.push({ schoolId: list[i].id, name: list[i].name, reason: r.reason instanceof Error ? r.reason.message : "Couldn't be read." });
  });
  return { rows, failed };
}

/** One change in one school, written to the platform log. */
async function change<T>(row: Pick<PersonRow, "schoolId" | "id" | "name">, action: string, item: string, call: () => Promise<T>): Promise<T> {
  const by = admin();
  const school = requireSchool(row.schoolId);
  const result = await inSchool(row.schoolId, call);
  platformAudit.record({ actor: by, action, item: `${item}: ${row.name} · ${school.name}`, targets: [row.schoolId, row.id] });
  return result;
}

export type PersonAction = "deactivate" | "reactivate" | "delete" | "reset-password" | "unlock";

/** What can be done to a person of each kind, from the console. */
export const ACTIONS: Record<PeopleKind, PersonAction[]> = {
  students: ["deactivate", "delete"],
  teachers: ["deactivate", "delete"],
  parents: ["delete"],
  users: ["reset-password", "unlock", "deactivate", "reactivate", "delete"],
};

function act(row: PersonRow, action: PersonAction, reason = ""): Promise<unknown> {
  switch (`${row.kind}:${action}`) {
    case "students:deactivate":
      return change(row, "student-deactivated", "Student deactivated", () => studentService.deactivateStudent(row.id, reason || "By the Platform Super Admin"));
    case "students:delete":
      return change(row, "student-deleted", "Student deleted", () => studentService.deleteStudent(row.id));
    case "teachers:deactivate":
      return change(row, "teacher-deactivated", "Teacher deactivated", () => teacherService.deactivateTeacher(row.id));
    case "teachers:delete":
      return change(row, "teacher-deleted", "Teacher deleted", () => teacherService.deleteTeacher(row.id));
    case "parents:delete":
      return change(row, "parent-archived", "Parent removed", () => parentsService.archive([row.id]));
    case "users:reset-password":
      return change(row, "user-password-reset", "Password reset", () => accessService.resetPassword([row.id]));
    case "users:unlock":
      return change(row, "user-unlocked", "Account unlocked", () => accessService.unlock(row.id));
    case "users:deactivate":
      return change(row, "user-deactivated", "Account deactivated", () => accessService.deactivate([row.id]));
    case "users:reactivate":
      return change(row, "user-reactivated", "Account reactivated", () => accessService.reactivate(row.id));
    case "users:delete":
      return change(row, "user-deleted", "Account deleted", () => accessService.deleteUser(row.id));
    default:
      return Promise.reject(new ServiceError("That can't be done to this record."));
  }
}

/** The editable details of a parent (parents have no edit page in the school). */
export interface ParentEdit {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  occupation: string;
}

async function parentForEdit(row: PersonRow): Promise<ParentEdit | null> {
  const g = await inSchool(row.schoolId, () => parentsService.getGuardian(row.id));
  if (!g) return null;
  return { firstName: g.firstName, lastName: g.lastName, phone: (g.phones.find((p) => p.isPrimary) ?? g.phones[0])?.number ?? "", email: g.email ?? "", occupation: g.occupation ?? "" };
}

function saveParent(row: PersonRow, edit: ParentEdit) {
  if (!edit.firstName.trim()) return Promise.reject(new ServiceError("Enter the first name."));
  if (edit.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(edit.email.trim())) return Promise.reject(new ServiceError("Enter a valid email address."));
  return change(row, "parent-updated", "Parent updated", async () => {
    const g = await parentsService.getGuardian(row.id);
    if (!g) throw new ServiceError("That parent no longer exists.");
    const number = edit.phone.trim();
    const primary = Math.max(0, g.phones.findIndex((p) => p.isPrimary));
    const phones: GuardianInput["phones"] = g.phones.length
      ? g.phones.map((p, i) => (i === primary && number ? { ...p, number } : p))
      : number
        ? [{ number, type: "mobile", isPrimary: true, verified: false, smsOptOut: false }]
        : [];
    const patch: Partial<GuardianInput> = { firstName: edit.firstName.trim(), lastName: edit.lastName.trim(), phones, email: edit.email.trim() || undefined, occupation: edit.occupation.trim() || undefined };
    return parentsService.update(row.id, patch);
  });
}

export const directoryService = {
  list: directory,
  act,
  parentForEdit,
  saveParent,
};
