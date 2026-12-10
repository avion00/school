import type { DuplicateCandidate, Guardian, GuardianLink } from "@/types/parents";
import { normalizeNpPhone } from "./phone";

/**
 * Folds spelling variants that come from transliterating Nepali names into
 * Latin letters (Sita/Seeta, Shrestha/Shresta, Laxmi/Lakshmi, Bhattarai/Bhatarai),
 * so close names compare equal or nearly so.
 */
export function foldName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, "")
    .replace(/ksh/g, "x")
    .replace(/chh/g, "ch")
    .replace(/sh/g, "s")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/bh/g, "b")
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/ee|ii/g, "i")
    .replace(/oo|uu/g, "u")
    .replace(/aa/g, "a")
    .replace(/y$/g, "i")
    .replace(/(.)\1+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** 0–1: how alike two full names are once transliteration differences are folded away. */
export function nameSimilarity(a: string, b: string): number {
  const fa = foldName(a);
  const fb = foldName(b);
  if (!fa || !fb) return 0;
  return 1 - levenshtein(fa, fb) / Math.max(fa.length, fb.length);
}

const fullName = (g: Guardian) => `${g.firstName} ${g.lastName}`;
const addressKey = (g: Guardian) =>
  [g.address.municipality, g.address.ward, g.address.street].map((x) => (x ?? "").trim().toLowerCase()).join("|");

/**
 * Pairs of guardian records that are probably the same person, best first.
 * Weights: same phone 45, similar name up to 30, same children 15, same address 10.
 * Pairs scoring under `threshold` are left out.
 */
export function scoreDuplicates(guardians: Guardian[], links: Pick<GuardianLink, "guardianId" | "studentId">[], threshold = 55): DuplicateCandidate[] {
  const active = guardians.filter((g) => g.status !== "archived");
  const children = new Map<string, Set<string>>();
  for (const l of links) children.set(l.guardianId, (children.get(l.guardianId) ?? new Set()).add(l.studentId));
  const phonesOf = (g: Guardian) => new Set(g.phones.map((p) => normalizeNpPhone(p.number)).filter(Boolean) as string[]);

  // Only compare records that share something cheap to index: a phone, a folded surname, or a child.
  const buckets = new Map<string, string[]>();
  const put = (key: string, id: string) => buckets.set(key, [...(buckets.get(key) ?? []), id]);
  for (const g of active) {
    for (const p of phonesOf(g)) put(`p:${p}`, g.id);
    put(`n:${foldName(g.lastName)}:${foldName(g.firstName).slice(0, 2)}`, g.id);
    for (const s of children.get(g.id) ?? []) put(`c:${s}`, g.id);
  }
  const byId = new Map(active.map((g) => [g.id, g]));
  const seen = new Set<string>();
  const out: DuplicateCandidate[] = [];
  for (const ids of buckets.values()) {
    if (ids.length < 2 || ids.length > 40) continue;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]].sort();
        const key = `${a}|${b}`;
        if (a === b || seen.has(key)) continue;
        seen.add(key);
        const ga = byId.get(a)!;
        const gb = byId.get(b)!;
        const reasons: string[] = [];
        let score = 0;
        const pa = phonesOf(ga);
        if ([...phonesOf(gb)].some((p) => pa.has(p))) {
          score += 45;
          reasons.push("Same phone number");
        }
        const sim = nameSimilarity(fullName(ga), fullName(gb));
        if (sim >= 0.75) {
          score += Math.round(30 * sim);
          reasons.push(fullName(ga).toLowerCase() === fullName(gb).toLowerCase() ? "Same name" : "Very similar name");
        }
        const ca = children.get(a) ?? new Set();
        const shared = [...(children.get(b) ?? [])].filter((s) => ca.has(s)).length;
        // Two parents of the same child are normal; only count shared children when the names match too.
        if (shared && sim >= 0.75) {
          score += 15;
          reasons.push(shared === 1 ? "Same child" : `Same ${shared} children`);
        }
        if (addressKey(ga) !== "||" && addressKey(ga) === addressKey(gb)) {
          score += 10;
          reasons.push("Same address");
        }
        if (ga.relationDefault !== gb.relationDefault && sim < 0.98 && !shared) score -= 10;
        if (score >= threshold) out.push({ id: `dup-${a}-${b}`, guardianIds: [a, b], score: Math.min(100, score), reasons });
      }
    }
  }
  return out.sort((x, y) => y.score - x.score);
}
