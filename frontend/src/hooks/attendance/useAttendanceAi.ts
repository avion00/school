import { useMutation, useQuery } from "@tanstack/react-query";

import { aiService } from "@/services/aiService";
import type { StudentLeaveRequest } from "@/types/attendance";

/** Attendance AI keys live under ["attendance", "ai"], so attendance writes refresh insights too. */
const keys = {
  insights: (date: string) => ["attendance", "ai", "insights", date] as const,
  followUps: () => ["attendance", "ai", "follow-ups"] as const,
  leave: (id: string) => ["attendance", "ai", "leave-check", id] as const,
  rules: () => ["attendance", "ai", "rules"] as const,
  register: (sectionId: string) => ["attendance", "ai", "register", sectionId] as const,
};

export const useAttendanceInsights = (date: string) =>
  useQuery({ queryKey: keys.insights(date), queryFn: () => aiService.getAttendanceInsights(date), staleTime: 60_000 });

export const useFollowUpSuggestions = () => useQuery({ queryKey: keys.followUps(), queryFn: () => aiService.getFollowUpSuggestions(), staleTime: 60_000 });

export const useLeaveCheck = (request: StudentLeaveRequest | null) =>
  useQuery({
    queryKey: keys.leave(request?.id ?? ""),
    queryFn: () => (request ? aiService.checkLeaveRequest(request) : Promise.resolve(null)),
    enabled: Boolean(request && request.status === "pending"),
    staleTime: Infinity,
  });

export const useRulesRecommendation = () => useQuery({ queryKey: keys.rules(), queryFn: () => aiService.getRulesRecommendation(), staleTime: 60_000 });

export const useRegisterSuggestion = (sectionId: string) =>
  useQuery({ queryKey: keys.register(sectionId), queryFn: () => aiService.getRegisterSuggestion(sectionId), enabled: Boolean(sectionId), staleTime: 60_000 });

export const useParseReportQuery = () => useMutation({ mutationFn: (text: string) => aiService.parseReportQuery(text) });
