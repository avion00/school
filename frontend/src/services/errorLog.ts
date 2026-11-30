/**
 * Page errors: each gets a short reference code, goes to the console in
 * development and into the audit log as a failed action.
 */
import { auditService } from "@/services/auditService";

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function errorCode(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(4));
  return `ERR-${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("")}`;
}

let last: { code: string; page: string } | null = null;
export const lastError = () => last;

export function reportError(error: unknown, code: string, page: string) {
  last = { code, page };
  const message = error instanceof Error ? error.message : String(error);
  if (import.meta.env.DEV) console.error(`${code} on ${page}:`, error);
  try {
    auditService.record({
      module: "system",
      area: "errors",
      action: "error",
      item: `A page failed: ${page} (${code})`,
      result: "failed",
      reason: message.slice(0, 200),
      meta: { code, page },
    });
  } catch {
    // Reporting an error must never raise another.
  }
}
