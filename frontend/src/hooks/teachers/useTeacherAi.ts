import { useMutation, useQuery } from "@tanstack/react-query";

import { aiService } from "@/services/aiService";
import type { AIChatMessage, AIContext, DepartmentId, Term } from "@/types/teacher";

/** AI keys live under ["teachers", "ai"], so teacher writes refresh insights too. */
const aiKeys = {
  insights: (ctx: AIContext) => ["teachers", "ai", "insights", ctx] as const,
  summary: (id: string) => ["teachers", "ai", "summary", id] as const,
  recommendations: (term: Term) => ["teachers", "ai", "recommendations", term] as const,
  assignment: (department: DepartmentId) => ["teachers", "ai", "assignment", department] as const,
};

export const useAiInsights = (ctx: AIContext) =>
  useQuery({ queryKey: aiKeys.insights(ctx), queryFn: () => aiService.getInsights(ctx), staleTime: 60_000 });

export const useAiTeacherSummary = (id: string) => useQuery({ queryKey: aiKeys.summary(id), queryFn: () => aiService.getTeacherSummary(id) });

export const useAiRecommendations = (term: Term) =>
  useQuery({ queryKey: aiKeys.recommendations(term), queryFn: () => aiService.getRecommendations(term) });

export const useAiSuggestedAssignment = (department: DepartmentId | undefined, firstName: string) =>
  useQuery({
    queryKey: aiKeys.assignment(department ?? "science"),
    queryFn: () => aiService.suggestAssignment({ department: department ?? "science", firstName }),
    enabled: Boolean(department),
  });

export const useExtractCv = () => useMutation({ mutationFn: (file: File) => aiService.extractFromCV(file) });

export const useSmartFilter = () => useMutation({ mutationFn: (text: string) => aiService.parseSmartFilter(text) });

export const useAiChat = () => useMutation({ mutationFn: (messages: AIChatMessage[]) => aiService.chat(messages) });
