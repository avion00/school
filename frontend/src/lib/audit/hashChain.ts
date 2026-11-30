/**
 * Tamper evidence: each entry's hash covers its content and the hash before it,
 * so changing, removing or reordering any entry breaks the chain from there on.
 * The server will keep the real chain; this is the same calculation.
 */
import type { AuditEntry } from "@/types/access";

export type SealedEntry = AuditEntry & { readonly prevHash: string; readonly hash: string };

export const GENESIS = "0".repeat(64);

/** JSON with sorted keys, so the same content always hashes the same. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object)
      .filter((k) => object[k] !== undefined && k !== "hash" && k !== "prevHash")
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(object[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export async function sha256(text: string): Promise<string> {
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const hashEntry = (entry: AuditEntry, prevHash: string) => sha256(prevHash + canonical(entry));

/** Adds the chain to entries, in the order given, continuing from `prevHash`. */
export async function sealChain(entries: readonly AuditEntry[], prevHash: string = GENESIS): Promise<SealedEntry[]> {
  const out: SealedEntry[] = [];
  let previous = prevHash;
  for (const entry of entries) {
    const hash = await hashEntry(entry, previous);
    out.push({ ...entry, prevHash: previous, hash });
    previous = hash;
  }
  return out;
}

export type ChainCheck = { ok: true; count: number } | { ok: false; count: number; index: number; id: string; reason: "changed" | "link" };

/** Walks the chain; reports the first entry that doesn't match. */
export async function verifyChain(entries: readonly SealedEntry[], onProgress?: (done: number, total: number) => void): Promise<ChainCheck> {
  let previous = GENESIS;
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    if (entry.prevHash !== previous) return { ok: false, count: entries.length, index, id: entry.id, reason: "link" };
    if ((await hashEntry(entry, previous)) !== entry.hash) return { ok: false, count: entries.length, index, id: entry.id, reason: "changed" };
    previous = entry.hash;
    if (onProgress && (index % 50 === 49 || index === entries.length - 1)) onProgress(index + 1, entries.length);
  }
  return { ok: true, count: entries.length };
}
