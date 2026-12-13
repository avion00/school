/**
 * The answer being written for one homework, shared by the detail page and
 * the phone camera flow: starts from the saved draft (or what was sent
 * before), saves a draft on the device as the student works, and sends it.
 * Sending is idempotent: one client id per send, reused while it waits in
 * the offline queue.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { ComposerValue } from "@/components/student/HomeworkSubmit";
import { useMyStudentId } from "@/hooks/student/useStudentApp";
import { draftScope, useSubmitHomework } from "@/hooks/student/useStudentHomework";
import { readDraft, writeDraft } from "@/lib/student/homeworkDraft";
import { schoolNow } from "@/services/clock";
import type { MyHomework, SubmitInput } from "@/types/homework";

export interface SendOutcome {
  late: boolean;
  queued: boolean;
}

const hasContent = (item: MyHomework, v: ComposerValue) => {
  const type = item.homework.submissionType;
  if (type === "none") return true;
  if (type === "text") return v.text.trim().length > 0;
  return v.files.length > 0;
};

export function useHomeworkComposer(item: MyHomework) {
  const studentId = useMyStudentId();
  const scope = draftScope(studentId);
  const hw = item.homework;
  const sub = item.submission;
  const submit = useSubmitHomework(hw.id);

  const initial = useMemo(() => {
    const d = readDraft(scope, hw.id);
    if (d) return { value: { text: d.text, files: d.files, note: d.note ?? "" }, savedAt: d.savedAt as number | null, queuedId: d.queuedId };
    // Sending again: start from what was sent.
    return { value: { text: sub?.text ?? "", files: sub?.files ?? [], note: sub?.note ?? "" }, savedAt: null, queuedId: null as string | null };
  }, [scope, hw.id, sub]);

  const [value, setValue] = useState<ComposerValue>(initial.value);
  const [savedAt, setSavedAt] = useState<number | null>(initial.savedAt);
  const [queuedId, setQueuedId] = useState<string | null>(initial.queuedId);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);

  // Keep the draft as the student works (debounced).
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(() => {
      const ok = writeDraft(scope, hw.id, { ...value, queuedId });
      setSavedAt(Date.now());
      if (!ok) toast.warning("Your photos are too big to keep on this device. Your words are saved.");
    }, 600);
    return () => clearTimeout(id);
  }, [value, scope, hw.id, queuedId]);

  // A queued send that has gone through: the server copy is newer than the draft.
  useEffect(() => {
    if (queuedId && sub?.submittedAt && sub.status !== "not-submitted") setQueuedId(null);
  }, [queuedId, sub]);

  const change = (v: ComposerValue) => {
    dirty.current = true;
    setValue(v);
  };

  const send = (done: (o: SendOutcome) => void) => {
    const clientId = queuedId ?? `${hw.id}:${Date.now().toString(36)}`;
    const note = value.note.trim() || null;
    const input: SubmitInput = hw.submissionType === "text" ? { clientId, text: value.text, note } : hw.submissionType === "none" ? { clientId, note } : { clientId, files: value.files, note };
    const late = schoolNow() > new Date(hw.dueAt) && item.state !== "returned";
    submit.mutate(input, {
      onSuccess: (r) => {
        dirty.current = false;
        if (r.kind === "queued") setQueuedId(clientId);
        done({ late, queued: r.kind === "queued" });
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't send it. Please try again."),
    });
  };

  return { value, change, savedAt, queuedId, busy, setBusy, send, sending: submit.isPending, ready: hasContent(item, value) && !busy };
}
