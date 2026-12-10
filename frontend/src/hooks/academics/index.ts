/**
 * Academics queries and writes. Academic master data feeds every module, so a
 * write refreshes the whole cache; what is on screen stays while it reloads.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { academicsHousesService, academicsSyllabusService } from "@/services/academicsLearningService";
import { academicsService, type BalanceInput, type CopySource, type CurriculumInput } from "@/services/academicsService";
import type { ChapterImportRow } from "@/services/academicsLearningService";
import type { RollOrder } from "@/lib/academics/roll";

const key = (...parts: unknown[]) => ["academics", ...parts] as const;

/* ── Structure ────────────────────────────────────────────────────────── */

export const useAcademicYears = () => useQuery({ queryKey: key("years"), queryFn: () => academicsService.getYears() });
export const useClasses = (yearId?: string) => useQuery({ queryKey: key("classes", yearId), queryFn: () => academicsService.getClasses(yearId), placeholderData: keepPreviousData });
export const useSections = (yearId?: string) => useQuery({ queryKey: key("sections", yearId), queryFn: () => academicsService.getSections(yearId), placeholderData: keepPreviousData });
export const useClassDetail = (classId: string, yearId?: string) => useQuery({ queryKey: key("class", classId, yearId), queryFn: () => academicsService.getClass(classId, yearId) });
export const useClassOverview = (classId: string, enabled = true) => useQuery({ queryKey: key("class-overview", classId), queryFn: () => academicsService.getClassOverview(classId), enabled });
export const useSectionDetail = (sectionId: string, yearId?: string) => useQuery({ queryKey: key("section", sectionId, yearId), queryFn: () => academicsService.getSection(sectionId, yearId) });
export const useAcademicIssues = (enabled = true) => useQuery({ queryKey: key("issues"), queryFn: () => academicsService.getIssues(), enabled });
export const useAudienceGroups = () => useQuery({ queryKey: key("audience-groups"), queryFn: () => academicsService.getAudienceGroups() });
export const useRooms = () => useQuery({ queryKey: key("rooms"), queryFn: () => academicsService.getRooms() });
export const useAcademicTeachers = () => useQuery({ queryKey: key("teachers"), queryFn: () => academicsService.getTeachers() });

/* ── Previews: computed only while their dialog is open ───────────────── */

export const useBalancePreview = (input: BalanceInput | null) => useQuery({ queryKey: key("balance", input), queryFn: () => academicsService.previewBalance(input!), enabled: !!input, placeholderData: keepPreviousData });
export const useRenumberPreview = (sectionId: string | null, rule: RollOrder) => useQuery({ queryKey: key("renumber", sectionId, rule), queryFn: () => academicsService.previewRenumber(sectionId!, rule), enabled: !!sectionId, placeholderData: keepPreviousData });
export const useMovePreview = (studentIds: string[], targetId: string) => useQuery({ queryKey: key("move", studentIds, targetId), queryFn: () => academicsService.previewMove(studentIds, targetId), enabled: !!targetId && studentIds.length > 0 });
export const useArchivePreview = (kind: "class" | "section" | "subject", id: string | null) =>
  useQuery({
    queryKey: key("archive", kind, id),
    queryFn: () => (kind === "class" ? academicsService.previewArchiveClass(id!) : kind === "section" ? academicsService.previewArchiveSection(id!) : academicsService.previewArchiveSubject(id!)),
    enabled: !!id,
  });
export const useCurriculumImpact = (input: CurriculumInput | null) => useQuery({ queryKey: key("impact", input), queryFn: () => academicsService.previewCurriculumChange(input!), enabled: !!input, retry: false });
export const useRemoveCurriculumImpact = (id: string | null) => useQuery({ queryKey: key("impact-remove", id), queryFn: () => academicsService.previewRemoveCurriculumEntry(id!), enabled: !!id });
export const useCopyPreview = (classId: string, streamId: string | null, source: CopySource | null) => useQuery({ queryKey: key("copy", classId, streamId, source), queryFn: () => academicsService.previewCopyCurriculum(classId, streamId, source!), enabled: !!source && !!classId });

/* ── Subjects, curriculum, choices ────────────────────────────────────── */

export const useSubjects = (yearId?: string) => useQuery({ queryKey: key("subjects", yearId), queryFn: () => academicsService.getSubjects(yearId), placeholderData: keepPreviousData });
export const useFeeCategoryOptions = () => useQuery({ queryKey: key("fee-categories"), queryFn: () => academicsService.getFeeCategories() });
export const useCurriculum = (yearId?: string) => useQuery({ queryKey: key("curriculum", yearId), queryFn: () => academicsService.getCurriculum(yearId), placeholderData: keepPreviousData });
export const useOptionalGroups = (classId: string) => useQuery({ queryKey: key("groups", classId), queryFn: () => academicsService.getGroups(classId) });
export const useAllocationPreview = (groupId: string | null) => useQuery({ queryKey: key("allocation", groupId), queryFn: () => academicsService.previewAllocation(groupId!), enabled: !!groupId });
export const useChoiceImportPreview = (groupId: string, rows: { student: string; subject: string }[] | null) => useQuery({ queryKey: key("choice-import", groupId, rows), queryFn: () => academicsService.previewImportChoices(groupId, rows!), enabled: !!rows });

/* ── Syllabus and houses ──────────────────────────────────────────────── */

export const useSyllabusOptions = (yearId?: string) => useQuery({ queryKey: key("syllabus-options", yearId), queryFn: () => academicsSyllabusService.getOptions(yearId) });
export const useSyllabus = (classId: string, subjectId: string, yearId?: string) => useQuery({ queryKey: key("syllabus", classId, subjectId, yearId), queryFn: () => academicsSyllabusService.getSyllabus(classId, subjectId, yearId), enabled: !!classId && !!subjectId, placeholderData: keepPreviousData });
export const useSyllabusMatrix = (yearId?: string, enabled = true) => useQuery({ queryKey: key("syllabus-matrix", yearId), queryFn: () => academicsSyllabusService.getMatrix(yearId), enabled });
export const useChapterImportPreview = (classId: string, subjectId: string, rows: ChapterImportRow[] | null) => useQuery({ queryKey: key("chapter-import", classId, subjectId, rows), queryFn: () => academicsSyllabusService.previewImportChapters(classId, subjectId, rows!), enabled: !!rows });
export const useHouses = (yearId?: string) => useQuery({ queryKey: key("houses", yearId), queryFn: () => academicsHousesService.getHouses(yearId), placeholderData: keepPreviousData });
export const useAutoHousePreview = (enabled: boolean) => useQuery({ queryKey: key("house-plan"), queryFn: () => academicsHousesService.previewAutoAssign(), enabled });

/* ── Writes ───────────────────────────────────────────────────────────── */

/** Any Academics write. `run` is the service call; the cache is refreshed after it. */
export function useAcademicsWrite<V, R>(run: (input: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSettled: () => client.invalidateQueries() });
}
