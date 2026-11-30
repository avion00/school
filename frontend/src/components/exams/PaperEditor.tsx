import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import type { Chapter, Difficulty, PaperContent, PaperQuestion } from "@/types/exam";

/** Renumbers questions 1…n across the groups (after add / remove / move). */
function renumber(content: PaperContent): PaperContent {
  let n = 0;
  return { ...content, sections: content.sections.map((s) => ({ ...s, questions: s.questions.map((q) => ({ ...q, number: ++n })) })) };
}

/**
 * Edits a paper in place: question text, marks, chapter and difficulty; add,
 * remove and reorder questions within a group. The marks total updates live
 * against the full marks. Saving (by the caller) makes a new version.
 */
export function PaperEditor({ content, chapters, fullMarks, onChange }: { content: PaperContent; chapters: Chapter[]; fullMarks: number; onChange: (c: PaperContent) => void }) {
  const total = content.sections.reduce((n, s) => n + s.questions.reduce((m, q) => m + q.marks, 0), 0);
  const setQ = (sid: string, qid: string, patch: Partial<PaperQuestion>) => onChange({ ...content, sections: content.sections.map((s) => (s.id === sid ? { ...s, questions: s.questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)) } : s)) });
  const move = (sid: string, i: number, by: number) =>
    onChange(
      renumber({
        ...content,
        sections: content.sections.map((s) => {
          if (s.id !== sid) return s;
          const qs = [...s.questions];
          const [q] = qs.splice(i, 1);
          qs.splice(Math.max(0, Math.min(qs.length, i + by)), 0, q);
          return { ...s, questions: qs };
        }),
      }),
    );
  const remove = (sid: string, qid: string) => onChange(renumber({ ...content, sections: content.sections.map((s) => (s.id === sid ? { ...s, questions: s.questions.filter((q) => q.id !== qid) } : s)) }));
  const addTo = (sid: string) =>
    onChange(
      renumber({
        ...content,
        sections: content.sections.map((s) =>
          s.id === sid ? { ...s, questions: [...s.questions, { id: `q-new-${Date.now().toString(36)}`, number: 0, text: "", marks: s.marksEach, chapterId: chapters[0]?.id ?? "", difficulty: "medium" as Difficulty, type: "short" as const }] } : s,
        ),
      }),
    );
  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-10 flex items-center justify-between rounded-control bg-surface/95 px-1 py-2 backdrop-blur">
        <p className="text-sm text-fg-muted">Editing — saving creates a new version for the setter to see.</p>
        <StatusChip tone={total === fullMarks ? "success" : "danger"} size="md" aria-live="polite">
          Total {total} / {fullMarks}
        </StatusChip>
      </div>
      {content.sections.map((s) => (
        <section key={s.id} aria-label={s.title} className="space-y-2">
          <h3 className="text-sm font-semibold text-fg">
            {s.title} <span className="font-normal text-fg-muted">· {s.marksEach} marks each</span>
          </h3>
          <ol className="space-y-2">
            {s.questions.map((q, i) => (
              <li key={q.id} className="grid gap-2 rounded-tile border border-border/60 p-3 md:grid-cols-[2rem_minmax(0,1fr)_auto]">
                <span className="pt-2 text-sm font-semibold tabular text-fg">{q.number}.</span>
                <div className="space-y-2">
                  <Textarea rows={2} value={q.text} onChange={(e) => setQ(s.id, q.id, { text: e.target.value })} aria-label={`Question ${q.number} text`} placeholder="Question text" />
                  <div className="flex flex-wrap items-center gap-2">
                    <NumberStepper value={q.marks} onChange={(marks) => setQ(s.id, q.id, { marks })} min={0} max={20} label={`Question ${q.number} marks`} suffix="marks" />
                    <PremiumSelect aria-label={`Question ${q.number} chapter`} className="w-44" value={q.chapterId} onChange={(chapterId) => setQ(s.id, q.id, { chapterId })} options={chapters.map((c) => ({ value: c.id, label: c.name }))} placeholder="Chapter" invalid={!chapters.some((c) => c.id === q.chapterId)} />
                    <PremiumSelect aria-label={`Question ${q.number} difficulty`} className="w-32" value={q.difficulty} onChange={(d) => setQ(s.id, q.id, { difficulty: d as Difficulty })} options={(["easy", "medium", "hard"] as const).map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) }))} />
                  </div>
                </div>
                <div className="flex items-start gap-1">
                  <IconButton icon={ArrowUp} size="xs" label={`Move question ${q.number} up`} disabled={i === 0} onClick={() => move(s.id, i, -1)} />
                  <IconButton icon={ArrowDown} size="xs" label={`Move question ${q.number} down`} disabled={i === s.questions.length - 1} onClick={() => move(s.id, i, 1)} />
                  <IconButton icon={Trash2} size="xs" label={`Remove question ${q.number}`} onClick={() => remove(s.id, q.id)} />
                </div>
              </li>
            ))}
          </ol>
          <Button size="sm" variant="outline" shape="pill" onClick={() => addTo(s.id)}>
            <Plus aria-hidden />
            Add question to {s.title}
          </Button>
        </section>
      ))}
    </div>
  );
}
