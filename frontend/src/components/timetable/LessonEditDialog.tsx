import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import type { LessonView, TimetableReference } from "@/types/timetable";

export interface LessonPatch {
  subjectId: string;
  teacherId: string | null;
  roomId: string | null;
}

const NONE = "__none";

/** Change a lesson's subject, teacher or room (teachers of the subject's department first). */
export function LessonEditDialog({
  lesson,
  when,
  reference,
  subjectIds,
  saving,
  onSave,
  onClose,
}: {
  lesson: LessonView | null;
  when?: string;
  reference: TimetableReference | undefined;
  /** Subjects this class takes. */
  subjectIds: string[];
  saving?: boolean;
  onSave: (patch: LessonPatch) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<LessonPatch>({ subjectId: "", teacherId: null, roomId: null });
  useEffect(() => {
    if (lesson) setForm({ subjectId: lesson.subjectId, teacherId: lesson.teacherId, roomId: lesson.roomId });
  }, [lesson]);

  const subject = reference?.subjects.find((s) => s.id === form.subjectId);
  const teachers = [...(reference?.teachers ?? [])].sort((a, b) => Number(b.department === subject?.department) - Number(a.department === subject?.department) || a.name.localeCompare(b.name));

  return (
    <Dialog open={Boolean(lesson)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md bg-surface">
        <DialogHeader>
          <DialogTitle>Edit lesson</DialogTitle>
          {when && <DialogDescription>{lesson?.section.short} · {when}</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-4">
          <div className="space-y-1.5">
            <label htmlFor="lesson-subject" className="text-xs font-medium text-fg-muted">Subject</label>
            <PremiumSelect
              id="lesson-subject"
              value={form.subjectId}
              onChange={(v) => setForm((f) => ({ ...f, subjectId: v }))}
              options={(reference?.subjects ?? []).filter((s) => subjectIds.includes(s.id)).map((s) => ({ value: s.id, label: s.name }))}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lesson-teacher" className="text-xs font-medium text-fg-muted">Teacher</label>
            <PremiumSelect
              id="lesson-teacher"
              value={form.teacherId ?? NONE}
              onChange={(v) => setForm((f) => ({ ...f, teacherId: v === NONE ? null : v }))}
              options={[{ value: NONE, label: "No teacher" }, ...teachers.map((t) => ({ value: t.id, label: t.department === subject?.department ? `${t.name} · ${subject?.name}` : t.name }))]}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lesson-room" className="text-xs font-medium text-fg-muted">Room</label>
            <PremiumSelect
              id="lesson-room"
              value={form.roomId ?? NONE}
              onChange={(v) => setForm((f) => ({ ...f, roomId: v === NONE ? null : v }))}
              options={[{ value: NONE, label: "No room" }, ...(reference?.rooms ?? []).map((r) => ({ value: r.id, label: r.name }))]}
            />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={() => onSave(form)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
