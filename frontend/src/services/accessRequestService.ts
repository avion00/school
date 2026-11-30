/**
 * Asking for access and answering. An approval gives a temporary role through
 * the existing access model, so expiry, the permission matrix and the audit
 * trail all work as for any other role.
 */
import { scopedService } from "@/services/tenantClient";
import { permissionDef, permissionLabel, type ModuleId, type Permission } from "@/lib/access/permissions";
import type { Role } from "@/lib/access/roles";
import { addDays, dayOf } from "@/lib/notifications/time";
import { formatDate } from "@/lib/format";
import { ACCESS_TODAY, accessNow, currentSubject, getSession, sessionCan, setDevUser, setSessionRoles } from "@/services/accessSession";
import { db as accessDb, saveUser, subjectOf } from "@/services/accessStore";
import { auditService } from "@/services/auditService";
import { emitNotification, resolveNotification } from "@/services/notify";
import { ServiceError } from "@/services/source";
import type { AccessRequest, AccessRequestInput } from "@/types/accessRequest";
import { tenantState } from "@/lib/tenancy/tenantStore";

let requests: AccessRequest[] = [];
let seq = 0;
let version = 0;
const listeners = new Set<() => void>();

tenantState("access-requests", {
  init: () => ({ requests: [] as AccessRequest[], seq: 0, version: 0 }),
  save: () => ({ requests, seq, version }),
  load: (s) => ({ requests, seq, version } = s),
});

function publish(next: AccessRequest[]) {
  requests = next;
  version++;
  listeners.forEach((l) => l());
}

/** The role that answers for a module, besides the School Admin. */
const OWNERS: Partial<Record<ModuleId, string>> = { fees: "accountant", exams: "exam-coordinator" };
const ownerOf = (permission: Permission) => OWNERS[permissionDef(permission)?.module ?? "settings"] ?? "principal";

export function mayDecide(permission: Permission, roleIds: string[]): boolean {
  return roleIds.includes("school-admin") || roleIds.includes("principal") || roleIds.includes(ownerOf(permission));
}

/** Who is asked: every School Admin and the people who own the module. */
function approvers(permission: Permission): string[] {
  const owner = ownerOf(permission);
  return accessDb()
    .users.filter((u) => u.status === "active" && u.id !== currentSubject().id && u.roles.some((r) => r.roleId === "school-admin" || r.roleId === owner))
    .map((u) => u.id);
}

export function expiryFor(input: Pick<AccessRequestInput, "duration" | "until">): string | null {
  if (input.duration === "today") return ACCESS_TODAY;
  if (input.duration === "week") return dayOf(addDays(ACCESS_TODAY, 7));
  if (input.duration === "until") return input.until ?? null;
  return null;
}

export const durationText = (r: Pick<AccessRequest, "duration" | "validUntil">) =>
  r.duration === "permanent" ? "No end date" : r.duration === "today" ? "Today only" : r.validUntil ? `Until ${formatDate(r.validUntil)}` : "For a while";

/** A role holding just this permission (and seeing its module). */
function roleFor(permission: Permission): Role {
  const id = `access-${permission.replace(/\./g, "-")}`;
  const existing = getSession().roles.find((r) => r.id === id);
  if (existing) return existing;
  const module = permissionDef(permission)!.module;
  const view = `${module}.view` as Permission;
  const role: Role = {
    id,
    name: `Access: ${permissionLabel(permission)}`,
    plural: "People with this access",
    description: "Given on request through the access request workflow.",
    builtIn: false,
    color: "staff",
    basedOn: null,
    permissions: [...new Set([permission, ...(permissionDef(view) ? [view] : [])])],
    scopes: { [module]: "all" },
    fields: { studentPhones: false, fees: module === "fees" ? "amounts" : "hidden", marks: module === "exams" ? "all" : "own-subjects" },
    fixed: [],
  };
  setSessionRoles([...getSession().roles, role]);
  return role;
}

const find = (id: string) => requests.find((r) => r.id === id);

export const accessRequestService = scopedService({
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  version: () => version,
  /** Newest first; one person's, or everyone's. */
  list: (userId?: string) => requests.filter((r) => !userId || r.userId === userId),
  byId: (id: string) => find(id) ?? null,
  /** The signed-in person's open request for a permission, else their latest answer. */
  latestFor(permission: Permission) {
    const mine = requests.filter((r) => r.userId === currentSubject().id && r.permission === permission);
    return mine.find((r) => r.status === "pending") ?? mine[0] ?? null;
  },

  async request(input: AccessRequestInput): Promise<AccessRequest> {
    if (!sessionCan("access.request")) throw new ServiceError("Your account can't ask for access.");
    const user = currentSubject();
    const open = requests.find((r) => r.userId === user.id && r.permission === input.permission && r.status === "pending");
    if (open) return open;
    const reason = input.reason.trim();
    if (reason.length < 5) throw new ServiceError("Say in a few words why you need it.");
    const validUntil = expiryFor(input);
    if (input.duration === "until" && (!validUntil || validUntil < ACCESS_TODAY)) throw new ServiceError("Choose a date from today onwards.");
    const request: AccessRequest = {
      id: `acr-${++seq}`,
      userId: user.id,
      userName: user.name,
      permission: input.permission,
      what: input.what,
      route: input.route,
      reason,
      duration: input.duration,
      validUntil,
      status: "pending",
      requestedAt: accessNow(),
      decidedBy: null,
      decidedAt: null,
      note: "",
    };
    publish([request, ...requests]);
    auditService.record({
      module: "users",
      area: "access",
      action: "access-requested",
      kind: "access-request",
      item: `${user.name} asked for “${permissionLabel(input.permission)}”`,
      record: { module: "users", type: "access request", id: request.id, label: input.what, route: `/users/${user.id}` },
      reason,
      targets: [user.id],
    });
    emitNotification("access-requested", { id: request.id, to: { userIds: approvers(input.permission) }, data: { person: user.name, what: permissionLabel(input.permission), duration: durationText(request), reason, userId: user.id } });
    return request;
  },

  async decide(id: string, approve: boolean, note = ""): Promise<AccessRequest> {
    const request = find(id);
    if (!request) throw new ServiceError("That request no longer exists.");
    if (request.status !== "pending") throw new ServiceError(`Already handled by ${request.decidedBy}.`);
    const me = currentSubject();
    if (me.id === request.userId) throw new ServiceError("Someone else has to answer your own request.");
    if (!sessionCan("access.approve") || !mayDecide(request.permission, me.roles.map((r) => r.roleId))) throw new ServiceError("You can't answer requests for this module.");

    if (approve) {
      const role = roleFor(request.permission);
      const user = accessDb().users.find((u) => u.id === request.userId);
      if (!user) throw new ServiceError("That account no longer exists.");
      const updated = saveUser(user.id, { roles: [...user.roles.filter((r) => r.roleId !== role.id), { roleId: role.id, source: "manual", validUntil: request.validUntil }] });
      // Someone being acted as picks the new role up at once.
      if (getSession().override === "dev" && getSession().user.id === updated.id) setDevUser(subjectOf(updated));
    }
    const decided: AccessRequest = { ...request, status: approve ? "approved" : "denied", decidedBy: me.name, decidedAt: accessNow(), note: note.trim() };
    publish(requests.map((r) => (r.id === id ? decided : r)));
    auditService.record({
      module: "users",
      area: "access",
      action: approve ? "access-approved" : "access-denied",
      kind: approve ? "access-grant" : "reject",
      item: `${approve ? "Access given to" : "Access refused for"} ${request.userName}: ${permissionLabel(request.permission)}`,
      record: { module: "users", type: "access request", id, label: request.what, route: `/users/${request.userId}` },
      changes: [{ field: "access", label: "Access", before: "Not allowed", after: approve ? `Allowed · ${durationText(request)}` : "Not allowed" }],
      reason: decided.note || null,
      targets: [request.userId],
    });
    resolveNotification({ module: "users", recordId: id, types: ["access-requested"], outcome: approve ? "Approved" : "Denied" });
    emitNotification("access-decided", { id, to: { userIds: [request.userId] }, data: { outcome: approve ? "approved" : "refused", what: permissionLabel(request.permission), by: me.name, note: approve ? durationText(request) : decided.note, route: approve ? request.route : "/settings/profile" } });
    return decided;
  },

  /** Tests. */
  reset() {
    publish([]);
  },
});
