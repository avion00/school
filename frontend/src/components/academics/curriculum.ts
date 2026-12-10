/** Curriculum values, and the one way a change is saved: check, show the effect, confirm, save. */
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { passMarks } from "@/lib/academics/templates";
import { academicsService, type CurriculumInput } from "@/services/academicsService";
import type { CurriculumEntry, Subject } from "@/types/academics";

export const inputOfEntry = ({ id, classId, streamId, subjectId, required, optionalGroupId, periodsPerWeek, theoryFM, practicalFM, theoryPM, practicalPM, creditHours, examDurationMinutes }: CurriculumEntry): CurriculumInput => ({
  id, classId, streamId, subjectId, required, optionalGroupId, periodsPerWeek, theoryFM, practicalFM, theoryPM, practicalPM, creditHours, examDurationMinutes,
});

export function newEntry(classId: string, streamId: string | null, subject: Subject, level: number): CurriculumInput {
  const theory = subject.components.practical ? 75 : 100;
  const practical = subject.components.practical ? 25 : 0;
  const graded = subject.type !== "non-graded" && subject.type !== "extra-curricular";
  return {
    classId,
    streamId,
    subjectId: subject.id,
    required: subject.type !== "optional",
    optionalGroupId: null,
    periodsPerWeek: 4,
    theoryFM: graded ? theory : 0,
    practicalFM: graded ? practical : 0,
    theoryPM: graded ? passMarks(theory) : 0,
    practicalPM: graded ? passMarks(practical) : 0,
    creditHours: level >= 11 ? (subject.creditHoursDefault ?? 4) : undefined,
    examDurationMinutes: theory >= 75 ? 180 : 90,
  };
}

/** "6 · 100": periods a week and total full marks. */
export const cellText = (e: Pick<CurriculumEntry, "periodsPerWeek" | "theoryFM" | "practicalFM">) => `${e.periodsPerWeek} · ${e.theoryFM + e.practicalFM}`;

type Pending = { kind: "save"; input: CurriculumInput; lines: string[]; blocked: boolean } | { kind: "remove"; id: string; lines: string[]; blocked: boolean };

/**
 * `save` and `remove` apply at once when nothing else is affected; otherwise
 * `pending` holds the consequences until `confirm` (or `cancel`).
 */
export function useCurriculumChange(done?: () => void) {
  const client = useQueryClient();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      toast.success(message);
      setPending(null);
      done?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
      await client.invalidateQueries();
    }
  }

  const commit = (p: Pending) =>
    p.kind === "save" ? run(() => academicsService.saveCurriculumEntry(p.input), "Curriculum saved") : run(() => academicsService.removeCurriculumEntry(p.id), "Subject removed from the curriculum");

  async function check(next: Promise<Pending>) {
    try {
      const p = await next;
      if (p.lines.length || p.kind === "remove") setPending(p);
      else await commit(p);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work. Try again.");
      // Puts rejected values on screen back.
      await client.invalidateQueries();
    }
  }

  return {
    busy,
    pending,
    save: (input: CurriculumInput) => check(academicsService.previewCurriculumChange(input).then((i) => ({ kind: "save" as const, input, ...i }))),
    remove: (id: string) => check(academicsService.previewRemoveCurriculumEntry(id).then((i) => ({ kind: "remove" as const, id, ...i }))),
    confirm: () => pending && void commit(pending),
    cancel: () => {
      setPending(null);
      void client.invalidateQueries();
    },
  };
}

export type CurriculumChange = ReturnType<typeof useCurriculumChange>;
