/**
 * Question paper checks (pure): marks total vs full marks, per-group marks,
 * time, format, answer key, chapter coverage vs the blueprint, difficulty mix,
 * questions similar to past papers and chapters outside the syllabus.
 */
import type { Chapter, Difficulty, PaperCheck, PaperCheckItem, PaperContent } from "@/types/exam";

export interface PaperCheckInput {
  fullMarks: number;
  /** "3 hrs" expected in the header. */
  time: string;
  answerKey: boolean;
  /** Chapters of this class and subject (with blueprint targets). */
  chapters: Chapter[];
  pastQuestions: { source: string; text: string }[];
}

const words = (text: string) => new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2));

/** Word-set (Jaccard) similarity 0–1. */
export function similarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const w of x) if (y.has(w)) inter++;
  return inter / (x.size + y.size - inter);
}

export function checkPaper(content: PaperContent, input: PaperCheckInput): PaperCheck {
  const questions = content.sections.flatMap((s) => s.questions.map((q) => ({ ...q, section: s })));
  const total = questions.reduce((n, q) => n + q.marks, 0);
  const items: PaperCheckItem[] = [
    { id: "total", ok: total === input.fullMarks, label: total === input.fullMarks ? `Marks total = ${input.fullMarks}` : `Marks total is ${total}, not ${input.fullMarks}` },
    { id: "time", ok: content.header.time === input.time, label: `Time ${input.time}` },
    { id: "format", ok: content.sections.length >= 2 && Boolean(content.header.subject), label: "Format follows template" },
    { id: "key", ok: input.answerKey, label: input.answerKey ? "Answer key attached" : "Answer key missing" },
  ];
  for (const q of questions) {
    if (q.marks !== q.section.marksEach) items.push({ id: `mismatch-${q.id}`, ok: false, label: `Q${q.number} marks mismatch`, questionId: q.id });
  }

  const chapterBy = new Map(input.chapters.map((c) => [c.id, c]));
  const marksBy = new Map<string, number>();
  for (const q of questions) marksBy.set(q.chapterId, (marksBy.get(q.chapterId) ?? 0) + q.marks);
  const blueprint = input.chapters.map((c) => ({ chapterId: c.id, name: c.name, target: c.target, actual: total ? Math.round(((marksBy.get(c.id) ?? 0) / total) * 100) : 0 }));

  const difficulty: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  for (const q of questions) difficulty[q.difficulty] += q.marks;
  for (const k of Object.keys(difficulty) as Difficulty[]) difficulty[k] = total ? Math.round((difficulty[k] / total) * 100) : 0;

  const similar = questions
    .map((q) => {
      const best = input.pastQuestions.map((p) => ({ source: p.source, s: similarity(q.text, p.text) })).sort((a, b) => b.s - a.s)[0];
      return best && best.s >= 0.6 ? { questionId: q.id, number: q.number, source: best.source, similarity: Math.round(best.s * 100) / 100 } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const outOfSyllabus = questions.filter((q) => !chapterBy.has(q.chapterId)).map((q) => ({ questionId: q.id, number: q.number }));
  return { total, items, blueprint, difficulty, similar, outOfSyllabus };
}
