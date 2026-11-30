/**
 * The platform's own audit log, with its own hash chain: separate from every
 * school's. Append only. Saved to `sms:platform:audit`.
 */
import { GENESIS, sealChain, verifyChain, type ChainCheck, type SealedEntry } from "@/lib/audit/hashChain";
import { platformKey, readJson, removeKey, writeJson } from "@/lib/tenancy/storage";
import type { AuditEntry } from "@/types/access";

const KEY = platformKey("audit");

export interface PlatformAuditInput {
  actor: { id: string; name: string; role: string };
  action: string;
  item: string;
  /** The school it concerns, as a target (platform entries have no schoolId). */
  targets?: string[];
  at?: string;
}

let entries: AuditEntry[] = readJson<AuditEntry[]>(KEY, []);
const listeners = new Set<() => void>();
let version = 0;

export const platformAudit = {
  record(input: PlatformAuditInput): AuditEntry {
    const entry: AuditEntry = Object.freeze({
      id: `pau-${entries.length + 1}`,
      at: input.at ?? new Date().toISOString(),
      module: "system",
      area: "platform",
      actor: { ...input.actor },
      action: input.action,
      item: input.item,
      before: null,
      after: null,
      device: { ip: "—", os: "Web" },
      source: "user",
      rule: null,
      targets: [...(input.targets ?? [])],
      result: "success",
      reason: null,
      location: "Platform",
    });
    entries = [...entries, entry];
    writeJson(KEY, entries);
    version++;
    listeners.forEach((l) => l());
    return entry;
  },
  entries: () => entries,
  newest: () => [...entries].reverse(),
  sealed: (): Promise<SealedEntry[]> => sealChain(entries, GENESIS),
  /** Recalculates every hash of the platform chain. */
  async verify(): Promise<ChainCheck> {
    return verifyChain(await sealChain(entries, GENESIS));
  },
  version: () => version,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  reset() {
    entries = [];
    removeKey(KEY);
    version++;
  },
};
