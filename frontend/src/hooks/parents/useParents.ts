import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { parentsService, type GuardianInput } from "@/services/parentsService";
import type { Family, GuardianLink, NoteVisibility, ParentsListQuery, Relation } from "@/types/parents";

/** Query keys. Everything is under ["parents"], so one invalidation refreshes the module. */
export const parentsQueryKeys = {
  all: ["parents"] as const,
  overview: () => ["parents", "overview"] as const,
  lists: () => ["parents", "list"] as const,
  list: (q: ParentsListQuery) => ["parents", "list", q] as const,
  detail: (id: string) => ["parents", "detail", id] as const,
  families: () => ["parents", "families"] as const,
  family: (id: string) => ["parents", "families", id] as const,
  duplicates: () => ["parents", "duplicates"] as const,
};

const STALE = 30_000;

/** Parents feed Students, Communication, Users & Access and Finance: refresh them all after a write. */
function refreshAll(qc: QueryClient) {
  for (const root of [parentsQueryKeys.all, ["students"], ["comm"], ["access"], ["finance"], ["dashboard"]]) void qc.invalidateQueries({ queryKey: root });
}

/* ── Queries ──────────────────────────────────────────────────────────── */

export const useParentsOverview = () => useQuery({ queryKey: parentsQueryKeys.overview(), queryFn: parentsService.getOverview, staleTime: STALE });

export const useParents = (q: ParentsListQuery) =>
  useQuery({ queryKey: parentsQueryKeys.list(q), queryFn: () => parentsService.getGuardians(q), placeholderData: keepPreviousData, staleTime: STALE });

export const useParent = (id: string | null | undefined) =>
  useQuery({ queryKey: parentsQueryKeys.detail(id ?? ""), queryFn: () => parentsService.getGuardian(id ?? ""), enabled: Boolean(id), staleTime: STALE });

export const useFamilies = () => useQuery({ queryKey: parentsQueryKeys.families(), queryFn: parentsService.listFamilies, staleTime: STALE });

export const useParentDuplicates = () => useQuery({ queryKey: parentsQueryKeys.duplicates(), queryFn: parentsService.duplicates, staleTime: STALE });

/* ── Mutations ────────────────────────────────────────────────────────── */

function useWrite<A, R>(fn: (args: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => refreshAll(qc) });
}

export const useCreateParent = () => useWrite((input: GuardianInput) => parentsService.create(input));
export const useUpdateParent = () => useWrite(({ id, patch }: { id: string; patch: Partial<GuardianInput> }) => parentsService.update(id, patch));
export const useArchiveParents = () => useWrite((ids: string[]) => parentsService.archive(ids));
export const useAddParentLink = () =>
  useWrite(({ guardianId, studentId, relation }: { guardianId: string; studentId: string; relation: Relation }) => parentsService.addLink(guardianId, studentId, relation));
export const useUpdateParentLink = () =>
  useWrite(({ linkId, patch }: { linkId: string; patch: Partial<GuardianLink> }) => parentsService.updateLink(linkId, patch));
export const useRemoveParentLink = () => useWrite((linkId: string) => parentsService.removeLink(linkId));
export const useAddParentNote = () =>
  useWrite(({ guardianId, text, visibility }: { guardianId: string; text: string; visibility: NoteVisibility }) => parentsService.addNote(guardianId, text, visibility));
export const useTagParents = () => useWrite(({ ids, label, on = true }: { ids: string[]; label: string; on?: boolean }) => parentsService.tag(ids, label, on));
export const useInviteParents = () => useWrite((ids: string[]) => parentsService.invite(ids));
export const useExportParents = () =>
  useMutation({ mutationFn: ({ q, ids }: { q: Partial<ParentsListQuery>; ids?: string[] }) => parentsService.exportRows(q, ids) });
export const useUpdateFamily = () =>
  useWrite(({ id, patch }: { id: string; patch: Partial<Pick<Family, "name" | "primaryPayerGuardianId" | "notes">> }) => parentsService.updateFamily(id, patch));
export const useMergeParents = () => useWrite(({ keepId, dropId }: { keepId: string; dropId: string }) => parentsService.mergeGuardians(keepId, dropId));
