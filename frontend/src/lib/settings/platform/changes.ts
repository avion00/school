/**
 * Change management for platform settings: drafts reviewed together, changes
 * applied now or from a date ("Applies from"), and rollback from history.
 * Pure: the store keeps the state, these functions move it on.
 */
import { formatPlatformValue, isPlatformKey, platformDef, type PlatformKey, type PlatformSectionId } from "./schema";

export type ChangeStatus = "applied" | "scheduled" | "rolled-back" | "cancelled";

export interface PlatformChange {
  id: string;
  key: PlatformKey;
  section: PlatformSectionId;
  before: unknown;
  after: unknown;
  status: ChangeStatus;
  /** ISO time the value takes effect. */
  appliesFrom: string;
  createdAt: string;
  actor: { id: string; name: string };
  /** Plain words, secrets masked. */
  beforeText: string;
  afterText: string;
  /** "3 schools of 23 will change…" at the time it was made. */
  impact: string;
  affected: number;
  /** School defaults pushed to existing schools too. */
  applyToExisting?: boolean;
  /** The change this one undid. */
  reverts?: string;
  /** Who rolled it back (status "rolled-back"). */
  rolledBackBy?: string;
}

export interface DraftChange {
  key: PlatformKey;
  section: PlatformSectionId;
  before: unknown;
  after: unknown;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The draft values that differ from what is in force. */
export function draftChanges(current: Partial<Record<PlatformKey, unknown>>, draft: Partial<Record<PlatformKey, unknown>>): DraftChange[] {
  return (Object.keys(draft) as PlatformKey[])
    .filter((key) => isPlatformKey(key) && !same(current[key], draft[key]))
    .map((key) => ({ key, section: platformDef(key).section, before: current[key], after: draft[key] }));
}

/** Changes grouped by section, in registry order. */
export function bySection<T extends { section: PlatformSectionId }>(changes: readonly T[]): [PlatformSectionId, T[]][] {
  const groups = new Map<PlatformSectionId, T[]>();
  for (const c of changes) groups.set(c.section, [...(groups.get(c.section) ?? []), c]);
  return [...groups.entries()];
}

export interface NewChange {
  id: string;
  draft: DraftChange;
  at: string;
  /** Leave out (or a time not after `at`) to apply now. */
  appliesFrom?: string | null;
  actor: { id: string; name: string };
  impact: string;
  affected: number;
  applyToExisting?: boolean;
  reverts?: string;
}

export function makeChange({ id, draft, at, appliesFrom, actor, impact, affected, applyToExisting, reverts }: NewChange): PlatformChange {
  const scheduled = !!appliesFrom && appliesFrom > at;
  return {
    id,
    key: draft.key,
    section: draft.section,
    before: draft.before,
    after: draft.after,
    status: scheduled ? "scheduled" : "applied",
    appliesFrom: scheduled ? appliesFrom! : at,
    createdAt: at,
    actor,
    beforeText: formatPlatformValue(draft.key, draft.before),
    afterText: formatPlatformValue(draft.key, draft.after),
    impact,
    affected,
    applyToExisting,
    reverts,
  };
}

/**
 * The values in force at a time: the stored values with every scheduled
 * change whose time has come laid over them, oldest first. Resolution reads
 * this, so a scheduled change counts from its moment even before the store
 * has marked it applied.
 */
export function valuesAt<V extends Partial<Record<PlatformKey, unknown>>>(values: V, changes: readonly PlatformChange[], at: string): V {
  const due = changes.filter((c) => c.status === "scheduled" && c.appliesFrom <= at).sort((a, b) => a.appliesFrom.localeCompare(b.appliesFrom));
  if (!due.length) return values;
  const next = { ...values } as Record<string, unknown>;
  for (const c of due) next[c.key] = c.after;
  return next as V;
}

/** Scheduled changes whose time has come. */
export const dueChanges = (changes: readonly PlatformChange[], at: string) => changes.filter((c) => c.status === "scheduled" && c.appliesFrom <= at);

/** Apply what is due: values updated and the changes marked applied. */
export function activateDue<V extends Partial<Record<PlatformKey, unknown>>>(values: V, changes: readonly PlatformChange[], at: string): { values: V; changes: PlatformChange[]; activated: PlatformChange[] } {
  const due = dueChanges(changes, at);
  if (!due.length) return { values, changes: [...changes], activated: [] };
  const ids = new Set(due.map((c) => c.id));
  return { values: valuesAt(values, changes, at), changes: changes.map((c) => (ids.has(c.id) ? { ...c, status: "applied" as const } : c)), activated: due };
}

/** Why a change can't be rolled back, or null. */
export function rollbackProblem(change: PlatformChange, current: Partial<Record<PlatformKey, unknown>>): string | null {
  if (change.status === "rolled-back") return "This change was already rolled back.";
  if (change.status === "cancelled") return "This change was cancelled before it applied.";
  if (change.status === "scheduled") return null;
  if (platformDef(change.key).type === "secret") return "Secrets can't be restored from history. Enter the old one again.";
  if (!same(current[change.key], change.after)) return "The setting has changed again since. Roll back the newer change first.";
  return null;
}

/**
 * Roll a change back. A scheduled one is simply cancelled; an applied one
 * gets a new change that restores its "before" value, and is marked rolled back.
 */
export function rollback<V extends Partial<Record<PlatformKey, unknown>>>(
  change: PlatformChange,
  state: { values: V; changes: readonly PlatformChange[] },
  revert: Omit<NewChange, "draft" | "reverts" | "appliesFrom">,
): { values: V; changes: PlatformChange[]; created: PlatformChange | null } {
  const problem = rollbackProblem(change, state.values);
  if (problem) throw new Error(problem);
  if (change.status === "scheduled") {
    return { values: state.values, changes: state.changes.map((c) => (c.id === change.id ? { ...c, status: "cancelled" as const } : c)), created: null };
  }
  const created = makeChange({ ...revert, draft: { key: change.key, section: change.section, before: change.after, after: change.before }, reverts: change.id });
  const values = { ...state.values, [change.key]: change.before } as V;
  return { values, changes: [created, ...state.changes.map((c) => (c.id === change.id ? { ...c, status: "rolled-back" as const, rolledBackBy: revert.actor.name } : c))], created };
}
