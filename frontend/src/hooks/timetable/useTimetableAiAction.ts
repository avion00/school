import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useAssignAdjustment, useMoveLesson } from "@/hooks/timetable/useTimetable";
import type { AIInsight } from "@/types/ai";
import type { SchoolDay } from "@/types/timetable";

/** Runs a timetable AI action (move in the draft, assign a substitute, open a page). */
export function useTimetableAiAction() {
  const navigate = useNavigate();
  const move = useMoveLesson();
  const assign = useAssignAdjustment();
  return useCallback(
    async (i: AIInsight) => {
      const a = i.action;
      if (!a) return;
      const p = a.payload ?? {};
      if (a.kind === "apply-move" && p.lessonId && p.slotId) {
        await move.mutateAsync({ lessonId: p.lessonId, target: { day: Number(p.day) as SchoolDay, slotId: p.slotId } });
        toast.success("Moved in the draft.", {
          description: "Publish when you're happy with the changes.",
          action: p.classId ? { label: "Review", onClick: () => navigate(`/timetable/class/${p.classId}/${p.sectionId}?mode=edit`) } : undefined,
        });
        return;
      }
      if (a.kind === "assign-adjustment" && p.adjustmentId && p.teacherId) {
        await assign.mutateAsync({ id: p.adjustmentId, teacherId: p.teacherId });
        toast.success("Substitute assigned.", { description: "They were notified in the app." });
        return;
      }
      if (p.to) navigate(p.to);
    },
    [assign, move, navigate],
  );
}

