/**
 * Finding things: an exact name beats a name that starts with the words, which
 * beats words found inside it, which beats a close spelling. Things opened
 * recently move up.
 */
import { SEARCH_GROUPS, type SearchDoc, type SearchGroup } from "./types";

export const normalise = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[“”"'’.,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

interface Indexed {
  doc: SearchDoc;
  title: string;
  words: string[];
  keywords: string[];
  rest: string;
}

export type SearchIndex = Map<string, Indexed>;

const entry = (doc: SearchDoc): Indexed => {
  const title = normalise(doc.title);
  const keywords = (doc.keywords ?? []).map(normalise).filter(Boolean);
  return { doc, title, words: title.split(/[ \-/]+/).filter(Boolean), keywords, rest: [normalise(doc.subtitle ?? ""), ...keywords].join(" ") };
};

export function buildIndex(docs: SearchDoc[]): SearchIndex {
  return new Map(docs.map((d) => [d.id, entry(d)]));
}

/** Adds or replaces some documents and removes others, without rebuilding. */
export function updateIndex(index: SearchIndex, changed: SearchDoc[], removed: string[] = []): SearchIndex {
  removed.forEach((id) => index.delete(id));
  changed.forEach((d) => index.set(d.id, entry(d)));
  return index;
}

/** One wrong, missing, extra or swapped letter. */
export function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const rest = (x: string, y: string) => x === y;
  return (
    rest(a.slice(i + 1), b.slice(i + 1)) ||
    rest(a.slice(i), b.slice(i + 1)) ||
    rest(a.slice(i + 1), b.slice(i)) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a.slice(i + 2), b.slice(i + 2)))
  );
}

function tokenScore(item: Indexed, token: string): number {
  if (item.words.includes(token)) return 70;
  if (item.words.some((w) => w.startsWith(token))) return 60;
  if (item.keywords.includes(token)) return 55;
  if (item.keywords.some((k) => k.startsWith(token) || k.split(" ").some((w) => w.startsWith(token)))) return 45;
  if (item.title.includes(token)) return 40;
  if (item.rest.includes(token)) return 30;
  if (token.length >= 4 && [...item.words, ...item.keywords.flatMap((k) => k.split(" "))].some((w) => nearly(w.slice(0, token.length + 1), token) || nearly(w.slice(0, token.length), token))) return 18;
  return 0;
}

export function score(item: Indexed, query: string, tokens: string[]): number {
  if (item.title === query) return 100;
  if (item.title.startsWith(query)) return 88;
  if (item.keywords.includes(query)) return 80;
  let total = 0;
  for (const token of tokens) {
    const s = tokenScore(item, token);
    // Every word has to match something.
    if (!s) return 0;
    total += s;
  }
  const average = total / tokens.length;
  return item.title.includes(query) ? Math.max(average, 65) : average;
}

export interface SearchOptions {
  /** Ids opened recently, newest first. */
  recent?: string[];
  /** Leave out what this person may not find. */
  allow?: (doc: SearchDoc) => boolean;
  perGroup?: number;
  groups?: SearchGroup[];
}

export interface SearchHit {
  doc: SearchDoc;
  score: number;
}

export interface SearchGroupResult {
  group: SearchGroup;
  hits: SearchHit[];
  total: number;
}

const RECENT_BOOST = 12;

export function search(index: SearchIndex, query: string, { recent = [], allow, perGroup = 5, groups }: SearchOptions = {}): SearchGroupResult[] {
  const q = normalise(query);
  if (!q) return [];
  const tokens = q.split(" ");
  const found = new Map<SearchGroup, SearchHit[]>();
  for (const item of index.values()) {
    if (groups && !groups.includes(item.doc.group)) continue;
    let s = score(item, q, tokens);
    if (!s) continue;
    s += item.doc.boost ?? 0;
    // Permission checks only for what matched.
    if (allow && !allow(item.doc)) continue;
    const at = recent.indexOf(item.doc.id);
    if (at >= 0) s += RECENT_BOOST - Math.min(at, RECENT_BOOST - 1) / 2;
    const list = found.get(item.doc.group) ?? [];
    list.push({ doc: item.doc, score: s });
    found.set(item.doc.group, list);
  }
  const order = (g: SearchGroup) => SEARCH_GROUPS.indexOf(g);
  return [...found.entries()]
    .map(([group, hits]) => {
      hits.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));
      return { group, hits: hits.slice(0, perGroup), total: hits.length };
    })
    .sort((a, b) => b.hits[0].score - a.hits[0].score || order(a.group) - order(b.group));
}
