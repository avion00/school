/**
 * The student's homework: the list (kept for offline use), one homework,
 * and sending it. Sending while offline queues it (services/offlineQueue)
 * and keeps the draft; it goes when the connection is back.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { ChipTone } from "@/components/ui/StatusChip";
import { useCachedQuery, useMyStudentId } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { isoDay, parseIsoDay } from "@/lib/dates";
import { currentSchoolId } from "@/lib/tenancy/context";
import { clearDraft, readDraft, writeDraft } from "@/lib/student/homeworkDraft";
import { isOnline } from "@/services/connectivity";
import { homeworkService } from "@/services/homeworkService";
import { offlineQueue } from "@/services/offlineQueue";
import type { MyHomework, SubmitInput } from "@/types/homework";

const STALE = 30_000;

export const homeworkKeys = {
  all: (id: string | null) => ["student-app", id, "homework"] as const,
  one: (id: string | null, hw: string) => ["student-app", id, "homework", hw] as const,
};

export const draftScope = (studentId: string | null) => `${currentSchoolId()}:${studentId ?? "none"}`;

export function useMyHomework(enabled = true) {
  const id = useMyStudentId();
  const q = useCachedQuery<MyHomework[]>(enabled ? id : null, "homework", "", homeworkKeys.all(id), homeworkService.listMine);
  return enabled ? q : { ...q, data: undefined };
}

export function useHomework(homeworkId: string) {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return useQuery({
    queryKey: homeworkKeys.one(id, homeworkId),
    queryFn: () => homeworkService.getMine(homeworkId),
    enabled: !!id && !!homeworkId,
    staleTime: STALE,
    // From the list while offline or loading.
    placeholderData: () => qc.getQueryData<MyHomework[]>(homeworkKeys.all(id))?.find((x) => x.homework.id === homeworkId),
  });
}

export type SendResult = { kind: "sent"; data: MyHomework | null } | { kind: "queued" };

export function useSubmitHomework(homeworkId: string) {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return useMutation<SendResult, Error, SubmitInput>({
    mutationFn: async (input) => {
      const scope = draftScope(id);
      if (!isOnline()) {
        offlineQueue.add("Homework", 1, { kind: "homework", homeworkId, input });
        const draft = readDraft(scope, homeworkId);
        writeDraft(scope, homeworkId, { text: input.text ?? draft?.text ?? "", files: input.files ?? draft?.files ?? [], note: input.note ?? draft?.note ?? "", queuedId: input.clientId });
        return { kind: "queued" };
      }
      const data = await homeworkService.submit(homeworkId, input);
      clearDraft(scope, homeworkId);
      return { kind: "sent", data };
    },
    onSuccess: (r) => {
      if (r.kind === "sent" && r.data) qc.setQueryData(homeworkKeys.one(id, homeworkId), r.data);
      void qc.invalidateQueries({ queryKey: homeworkKeys.all(id) });
    },
  });
}

export function useUnsubmitHomework(homeworkId: string) {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => homeworkService.unsubmit(homeworkId),
    onSuccess: (data) => {
      if (data) qc.setQueryData(homeworkKeys.one(id, homeworkId), data);
      void qc.invalidateQueries({ queryKey: homeworkKeys.all(id) });
    },
  });
}

const DAY = 86_400_000;

/** "Due today 5 PM" · "Tomorrow" · "Due Mon 12 Jan" · "Overdue 2 days". */
export function useDueText() {
  const format = useFormat();
  return (dueAt: string, now: Date): { text: string; tone: ChipTone } => {
    const due = new Date(dueAt);
    const days = Math.round((parseIsoDay(isoDay(due)).getTime() - parseIsoDay(isoDay(now)).getTime()) / DAY);
    if (due < now) {
      const late = Math.max(1, -days);
      return { text: days === 0 ? `Was due ${format.time(dueAt)}` : `Overdue ${late} ${late === 1 ? "day" : "days"}`, tone: "danger" };
    }
    if (days === 0) return { text: `Due today ${format.time(dueAt)}`, tone: "warning" };
    if (days === 1) return { text: `Tomorrow ${format.time(dueAt)}`, tone: "info" };
    return { text: `Due ${format.date(dueAt, { style: "weekdayDay" })}`, tone: "neutral" };
  };
}

