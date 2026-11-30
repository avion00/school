/**
 * The ONE audit log. Append only: entries are frozen, there is no way to change
 * or remove one (only tests and a store rebuild reset a module's seeded
 * history), and each is sealed into a hash chain as it is written.
 */
import { GENESIS, hashEntry, verifyChain, type ChainCheck, type SealedEntry } from "@/lib/audit/hashChain";
import { kindOf } from "@/lib/audit/kinds";
import type { AuditEntry, AuditFieldChange, AuditKind, AuditModule, AuditRecordRef } from "@/types/access";
import { accessNow, currentSubject, subscribeSession } from "@/services/accessSession";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { idTag } from "@/lib/tenancy/ids";
import { tenantState } from "@/lib/tenancy/tenantStore";

export interface AuditInput<A extends string = string> {
  module: AuditModule;
  action: A;
  item: string;
  area?: string;
  before?: string | null;
  after?: string | null;
  actor?: AuditEntry["actor"];
  device?: AuditEntry["device"];
  /** An automatic action; give the rule that caused it. */
  auto?: boolean;
  rule?: string | null;
  targets?: string[];
  at?: string;
  kind?: AuditKind;
  record?: AuditRecordRef | null;
  changes?: AuditFieldChange[];
  result?: "success" | "failed";
  reason?: string | null;
  location?: string;
  meta?: Record<string, string | number | boolean>;
}

export const AUTO_ACTOR = { id: "system", name: "Automation", role: "system" } as const;
const SERVER = { ip: "—", os: "Server" } as const;
const DEVICES: Record<string, { ip: string; os: string }> = {
  "school-admin": { ip: "192.168.1.45", os: "Windows" },
  principal: { ip: "192.168.1.51", os: "macOS" },
  accountant: { ip: "192.168.1.62", os: "Windows" },
  cashier: { ip: "192.168.1.78", os: "Windows" },
};
export const deviceFor = (role: string) => ({ ...(DEVICES[role] ?? { ip: "192.168.1.90", os: "Windows" }) });

let entries: AuditEntry[] = [];
let seq = 0;
let version = 0;
const listeners = new Set<() => void>();
let announced = false;

function changed() {
  version++;
  if (announced || !listeners.size) return;
  announced = true;
  // Told once the current work is done, so a burst of entries redraws once.
  queueMicrotask(() => {
    announced = false;
    listeners.forEach((l) => l());
  });
}

const freeze = <T extends AuditEntry>(e: T): T => {
  Object.freeze(e.actor);
  Object.freeze(e.device);
  Object.freeze(e.targets);
  if (e.record) Object.freeze(e.record);
  e.changes?.forEach((c) => Object.freeze(c));
  if (e.changes) Object.freeze(e.changes);
  if (e.meta) Object.freeze(e.meta);
  return Object.freeze(e);
};

/* ── The chain (one per school) ───────────────────────────────────────── */

interface Chain {
  links: Map<string, { prevHash: string; hash: string }>;
  head: string;
  /** Goes up when the chain is rebuilt, so older sealing work is dropped. */
  generation: number;
  sealing: Promise<void>;
}

const newChain = (): Chain => ({ links: new Map(), head: GENESIS, generation: 0, sealing: Promise.resolve() });
let chain = newChain();

function seal(entry: AuditEntry) {
  // Held on to: sealing finishes later, perhaps after the school has changed.
  const own = chain;
  const mine = own.generation;
  own.sealing = own.sealing.then(async () => {
    if (mine !== own.generation) return;
    const prevHash = own.head;
    const hash = await hashEntry(entry, prevHash);
    if (mine !== own.generation) return;
    own.links.set(entry.id, { prevHash, hash });
    own.head = hash;
  });
}

/** A module's history was loaded again: the chain is rebuilt over what is there now. */
function reseal() {
  chain.generation++;
  chain.links = new Map();
  chain.head = GENESIS;
  entries.forEach(seal);
}

/* ── Reading ──────────────────────────────────────────────────────────── */

export interface AuditFilter {
  modules?: AuditModule[];
  area?: string;
  action?: string;
  /** Entries about this account or role. */
  target?: string;
  /** Entries made by this account. */
  actorId?: string;
  search?: string;
  /** Only entries at or after this ISO time. */
  since?: string;
  /** Only entries up to the end of this day (YYYY-MM-DD). */
  until?: string;
  kind?: AuditKind;
  source?: "user" | "auto";
  /** Entries about one record. */
  recordId?: string;
}

/** Is this entry about that record? Older entries name their records as targets. */
export const isAbout = (e: AuditEntry, recordId: string) => e.record?.id === recordId || e.targets.includes(recordId);

function matching(f: AuditFilter): AuditEntry[] {
  const term = f.search?.trim().toLowerCase();
  return entries.filter(
    (e) =>
      (!f.modules || f.modules.includes(e.module)) &&
      (!f.area || e.area === f.area) &&
      (!f.action || e.action === f.action) &&
      (!f.target || e.targets.includes(f.target)) &&
      (!f.actorId || e.actor.id === f.actorId) &&
      (!f.since || e.at >= f.since) &&
      (!f.until || e.at.slice(0, 10) <= f.until) &&
      (!f.kind || kindOf(e) === f.kind) &&
      (!f.source || e.source === f.source) &&
      (!f.recordId || isAbout(e, f.recordId)) &&
      (!term || [e.item, e.actor.name, e.action, e.before, e.after, e.rule, e.record?.label].some((v) => v?.toLowerCase().includes(term))),
  );
}

/* ── Views: one entry per person, page and sign-in ────────────────────── */

let viewed = new Set<string>();
let viewer = currentSubject().id;
subscribeSession(() => {
  const next = currentSubject().id;
  if (next === viewer) return;
  viewer = next;
  viewed = new Set();
});

tenantState("audit", {
  init: () => ({ entries: [] as AuditEntry[], seq: 0, chain: newChain(), viewed: new Set<string>(), viewer: currentSubject().id }),
  save: () => ({ entries, seq, chain, viewed, viewer }),
  load: (s) => ({ entries, seq, chain, viewed, viewer } = s),
});

/** Adds what the platform knows about who is acting (support sessions). Installed by the platform layer. */
export interface AuditHooks {
  actor: (actor: AuditEntry["actor"]) => AuditEntry["actor"];
  recorded: (entry: AuditEntry) => void;
}
let hooks: AuditHooks = { actor: (a) => a, recorded: () => {} };
export function setAuditHooks(next: AuditHooks) {
  hooks = next;
}

export const auditService = {
  record<A extends string = string>(input: AuditInput<A>): AuditEntry<A> {
    const user = currentSubject();
    const role = user.roles[0]?.roleId ?? "staff";
    const actor = input.auto ? { ...AUTO_ACTOR } : hooks.actor(input.actor ?? { id: user.id, name: user.name, role });
    const schoolId = currentSchoolId();
    const entry: AuditEntry<A> = freeze({
      id: `au-${idTag(schoolId)}${input.module}-${++seq}`,
      schoolId,
      at: input.at ?? accessNow(),
      module: input.module,
      area: input.area ?? input.module,
      actor: { ...actor },
      action: input.action,
      item: input.item,
      before: input.before ?? null,
      after: input.after ?? null,
      device: input.device ? { ...input.device } : input.auto ? { ...SERVER } : deviceFor(actor.role),
      source: input.auto ? "auto" : "user",
      rule: input.rule ?? null,
      targets: [...(input.targets ?? [])],
      ...(input.kind && { kind: input.kind }),
      ...(input.record && { record: { ...input.record } }),
      ...(input.changes && { changes: input.changes.map((c) => ({ ...c })) }),
      result: input.result ?? "success",
      reason: input.reason ?? null,
      location: input.location ?? (input.auto ? "Server" : "School network"),
      ...(input.meta && { meta: { ...input.meta } }),
    });
    entries.push(entry);
    seal(entry);
    changed();
    hooks.recorded(entry);
    return entry;
  },

  /**
   * Someone looked at sensitive data. Written once per person and `key` until
   * the person changes, not on every redraw.
   */
  logView(input: { key: string; module: AuditModule; what: string; record?: AuditRecordRef | null }) {
    const key = `${currentSubject().id}:${input.key}`;
    if (viewed.has(key)) return null;
    viewed.add(key);
    return auditService.record({ module: input.module, area: "views", action: "viewed", kind: "view-sensitive", item: input.what, record: input.record });
  },

  /** A file or printout containing sensitive data left the app. */
  logExport(input: { module: AuditModule; what: string; rows?: number; kind?: "export" | "print"; record?: AuditRecordRef | null }) {
    return auditService.record({
      module: input.module,
      area: "exports",
      action: input.kind === "print" ? "printed" : "exported",
      kind: input.kind ?? "export",
      item: input.what,
      record: input.record,
      ...(input.rows !== undefined && { meta: { rows: input.rows } }),
    });
  },

  /** Oldest first, in the order they were written. */
  entries: (filter: AuditFilter = {}) => matching(filter),

  /** Newest first. */
  newest: (filter: AuditFilter = {}) => matching(filter).reverse().sort((a, b) => b.at.localeCompare(a.at)),

  byId: (id: string) => entries.find((e) => e.id === id) ?? null,

  /** Entries with their chain hashes, once sealing has caught up. */
  async sealed(): Promise<SealedEntry[]> {
    const own = chain;
    const school = currentSchoolId();
    await own.sealing;
    return withTenant(school, () => entries.map((e) => ({ ...e, ...(own.links.get(e.id) ?? { prevHash: "", hash: "" }) })));
  },

  /** Recalculates every hash. */
  async verify(onProgress?: (done: number, total: number) => void): Promise<ChainCheck> {
    return verifyChain(await auditService.sealed(), onProgress);
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },

  version: () => version,

  /** Load a module's history when its mock store is (re)built. */
  seed(module: AuditModule, history: AuditEntry[]) {
    const kept = entries.filter((e) => e.module !== module);
    const rebuilt = kept.length !== entries.length;
    const schoolId = currentSchoolId();
    const added = history.map((e) => freeze({ ...e, schoolId, actor: { ...e.actor }, device: { ...e.device }, targets: [...e.targets] }));
    entries = [...kept, ...added];
    if (rebuilt) reseal();
    else added.forEach(seal);
    changed();
  },

  /** Development only: alter a stored entry behind the log's back, to prove the check finds it. */
  tamper(id: string): boolean {
    if (!import.meta.env.DEV) return false;
    const i = entries.findIndex((e) => e.id === id);
    if (i < 0) return false;
    entries = entries.map((e, k) => (k === i ? { ...e, item: `${e.item} (altered)` } : e));
    changed();
    return true;
  },
};
