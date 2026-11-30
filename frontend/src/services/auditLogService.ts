/**
 * Reading the audit log: only the viewer's modules, with secrets (and what
 * their role hides) masked here, before anything reaches the screen or a file.
 */
import { captureSchool } from "@/lib/tenancy/context";
import { scopedService } from "@/services/tenantClient";
import { tenantState } from "@/lib/tenancy/tenantStore";
import { describe } from "@/lib/audit/describe";
import { hashEntry, type ChainCheck } from "@/lib/audit/hashChain";
import { AUDIT_KIND_LABEL, AUDIT_MODULE_LABEL, kindOf, SENSITIVE_KINDS } from "@/lib/audit/kinds";
import { redact } from "@/lib/audit/redact";
import { isArchived } from "@/lib/audit/retention";
import { auditScopeOf, filterByAuditScope, type AuditScope, type AuditViewer } from "@/lib/audit/scope";
import type { ExportTable } from "@/lib/exportTable";
import { formatDateTime } from "@/lib/format";
import { accessNow, assertCan, currentSubject, sessionAccess, sessionCan } from "@/services/accessSession";
import { auditService, type AuditFilter } from "@/services/auditService";
import { mockRequest, QUICK_DELAY, ServiceError } from "@/services/source";
import { schoolSetting } from "@/services/settingsStore";
import type { AuditEntry, AuditKind, AuditModule } from "@/types/access";

export interface AuditRow {
  entry: AuditEntry;
  /** The entry as a sentence. */
  text: string;
  kind: AuditKind;
}

export interface AuditQuery {
  module?: AuditModule | "";
  user?: string;
  kind?: AuditKind | "";
  source?: "user" | "auto" | "";
  from?: string;
  to?: string;
  q?: string;
  /** Entries about one record. */
  record?: string;
  archived?: boolean;
}

export interface AuditPage {
  rows: AuditRow[];
  stats: { today: number; sensitive: number; failed: number; auto: number };
  modules: AuditModule[];
  users: { id: string; name: string }[];
}

export interface IntegrityResult {
  at: string;
  check: ChainCheck;
  by: string;
}

let integrity: IntegrityResult | null = null;
tenantState("audit-integrity", { init: () => null as IntegrityResult | null, save: () => integrity, load: (s) => (integrity = s) });
const listeners = new Set<() => void>();

/** Modules write their history when their records are first loaded. */
async function loadHistory() {
  const here = captureSchool();
  const [access, finance] = await Promise.all([import("@/services/accessStore"), import("@/services/financeStore")]);
  here(() => {
    access.db();
    finance.db();
  });
  return here;
}

function viewer(): AuditViewer {
  const access = sessionAccess();
  return { permissions: access.permissions, roleIds: access.roleIds, phones: access.fields.studentPhones, fees: access.fields.fees === "amounts" };
}

function scope(): AuditScope {
  const found = auditScopeOf(viewer());
  if (!found) throw new ServiceError("You don't have access to the audit log.");
  return found;
}

const row = (entry: AuditEntry, who: AuditViewer, within: AuditScope | null): AuditRow => {
  const seen = redact(entry, who, within);
  return { entry: seen, text: describe(seen), kind: kindOf(seen) };
};

function matching(q: AuditQuery): AuditEntry[] {
  const filter: AuditFilter = {
    modules: q.module ? [q.module] : undefined,
    actorId: q.user || undefined,
    kind: q.kind || undefined,
    source: q.source || undefined,
    since: q.from || undefined,
    until: q.to || undefined,
    search: q.q || undefined,
    recordId: q.record || undefined,
  };
  const keep = schoolSetting("data.retention").auditMinDays;
  const now = accessNow();
  return filterByAuditScope(auditService.newest(filter), scope()).filter((e) => q.archived || !isArchived(e, now, keep));
}

function page(q: AuditQuery): AuditPage {
  const within = scope();
  const who = viewer();
  const rows = matching(q).map((e) => row(e, who, within));
  const all = filterByAuditScope(auditService.entries(), within);
  const today = accessNow().slice(0, 10);
  const todays = all.filter((e) => e.at.slice(0, 10) === today);
  return {
    rows,
    stats: {
      today: todays.length,
      sensitive: todays.filter((e) => SENSITIVE_KINDS.has(kindOf(e))).length,
      failed: todays.filter((e) => e.result === "failed" || kindOf(e) === "sign-in-failed").length,
      auto: todays.filter((e) => e.source === "auto").length,
    },
    modules: [...new Set(all.map((e) => e.module))].sort(),
    users: [...new Map(all.filter((e) => e.actor.id).map((e) => [e.actor.id!, e.actor.name])).entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export const auditLogService = scopedService({
  getPage: async (q: AuditQuery) => {
    const here = await loadHistory();
    return here(() => mockRequest<AuditPage>(() => page(q), { rows: [], stats: { today: 0, sensitive: 0, failed: 0, auto: 0 }, modules: [], users: [] }, QUICK_DELAY));
  },

  /** One entry with its place in the chain, rechecked now. */
  async getDetail(id: string) {
    const here = await loadHistory();
    const sealed = (await here(() => auditService.sealed())).find((e) => e.id === id);
    const found = here(() => {
      const stored = auditService.byId(id);
      return sealed && stored && filterByAuditScope([stored], scope()).length ? row(stored, viewer(), scope()) : null;
    });
    if (!sealed || !found) return null;
    const { prevHash, hash, ...entry } = sealed;
    const intact = (await hashEntry(entry, prevHash)) === hash;
    return { ...found, hash, prevHash, intact };
  },

  /** The history of one record, for whoever may read that module's log. */
  async getRecordHistory(ids: string[]): Promise<AuditRow[]> {
    const here = await loadHistory();
    return here(() => {
      const within = auditScopeOf(viewer());
      const found = new Map(ids.flatMap((id) => auditService.newest({ recordId: id })).map((e) => [e.id, e]));
      return filterByAuditScope([...found.values()], within)
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((e) => row(e, viewer(), within));
    });
  },

  /** Whether to offer a History tab for a module's records at all. */
  mayReadModule(module: AuditModule): boolean {
    const within = auditScopeOf(viewer());
    return !!within && (within.modules === "all" || within.modules.includes(module));
  },

  /** The signed-in person's own entries; everyone may read these. */
  async getMine(since: string): Promise<AuditRow[]> {
    const here = await loadHistory();
    return here(() => mockRequest(
      () => {
        assertCan("activity.view.own");
        const who = viewer();
        // Their own actions: nothing about a role's reading limits applies to their own words, secrets stay masked.
        return auditService.newest({ actorId: currentSubject().id, since }).map((e) => row(e, who, null));
      },
      [],
      QUICK_DELAY,
    ));
  },

  async verify(onProgress?: (done: number, total: number) => void): Promise<IntegrityResult> {
    assertCan("audit.verify");
    const here = await loadHistory();
    const check = await here(() => auditService.verify(onProgress));
    return here(() => {
      integrity = { at: accessNow(), check, by: currentSubject().name };
      auditService.record({
        module: "system",
        area: "audit",
        action: "verified",
        item: check.ok ? `Audit log checked: ${check.count} entries intact` : `Audit log check failed at entry ${check.index + 1} of ${check.count}`,
        result: check.ok ? "success" : "failed",
        reason: check.ok ? null : "An entry doesn't match its seal",
      });
      listeners.forEach((l) => l());
      return integrity;
    });
  },

  lastCheck: () => integrity,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },

  /** The filtered log as a table; the export is itself written to the log. */
  async export(q: AuditQuery): Promise<ExportTable> {
    if (!sessionCan("audit.export")) throw new ServiceError("You can't export the audit log.");
    const here = await loadHistory();
    const rows = here(() => {
      const viewing = viewer();
      const within = scope();
      const found = matching(q).map((e) => row(e, viewing, within));
      auditService.logExport({ module: "system", what: `Audit log exported: ${found.length} entries`, rows: found.length });
      return found;
    });
    return {
      filename: `audit-log-${accessNow().slice(0, 10)}`,
      sheet: "Audit log",
      headers: ["Time", "User", "Module", "Action", "What happened", "Changes", "Result", "Source", "Device", "IP", "Entry"],
      rows: rows.map(({ entry: e, text, kind }) => [
        formatDateTime(e.at, { seconds: true }),
        e.actor.name,
        AUDIT_MODULE_LABEL[e.module],
        AUDIT_KIND_LABEL[kind],
        text,
        (e.changes?.map((c) => `${c.label}: ${c.before ?? "—"} → ${c.after ?? "—"}`) ?? (e.before || e.after ? [`${e.before ?? "—"} → ${e.after ?? "—"}`] : [])).join("; "),
        e.result === "failed" ? "Failed" : "Success",
        e.source === "auto" ? "Automatic" : "Person",
        e.device.os,
        e.device.ip,
        e.id,
      ]),
    };
  },
});
