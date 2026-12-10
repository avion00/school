import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { directoryService, type ParentEdit, type PeopleKind, type PersonAction, type PersonRow } from "@/services/platform/directoryService";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";

const key = ["platform", "directory"] as const;

/** One kind of people across every school (or one school), following the platform store. */
export function usePlatformDirectory(kind: PeopleKind, schoolId?: string) {
  const version = useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);
  return useQuery({
    queryKey: [...key, kind, schoolId ?? "all", version],
    queryFn: () => directoryService.list(kind, schoolId),
    placeholderData: (previous) => previous,
  });
}

export function usePlatformParent(row: PersonRow | null) {
  return useQuery({ queryKey: [...key, "parent", row?.key], queryFn: () => directoryService.parentForEdit(row!), enabled: !!row });
}

export function useDirectoryActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform"] });
  return {
    act: useMutation({ mutationFn: (v: { row: PersonRow; action: PersonAction; reason?: string }) => directoryService.act(v.row, v.action, v.reason), onSuccess: refresh }),
    saveParent: useMutation({ mutationFn: (v: { row: PersonRow; edit: ParentEdit }) => directoryService.saveParent(v.row, v.edit), onSuccess: refresh }),
  };
}
