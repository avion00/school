/** The student's own attendance month, and asking for leave (Class 11–12). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useMyStudentId } from "@/hooks/student/useStudentApp";
import { attendanceService } from "@/services/attendanceService";
import type { StudentLeaveType } from "@/types/attendance";

export function useOwnMonth(month: string, enabled = true) {
  const id = useMyStudentId();
  return useQuery({
    queryKey: ["student-app", id, "attendance-month", month],
    queryFn: () => attendanceService.getOwnMonth(id!, month),
    enabled: !!id && enabled,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });
}

export function useRequestLeave() {
  const id = useMyStudentId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { type: StudentLeaveType; from: string; to: string; reason: string; attachmentName?: string | null }) => attendanceService.requestOwnLeave(id!, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["student-app", id] }),
  });
}
