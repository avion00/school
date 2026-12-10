import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { platformService, type NewSchoolInput } from "@/services/platform/platformService";
import { platformVersion, subscribePlatform } from "@/services/platform/platformStore";
import type { SupportMode } from "@/types/tenancy";

const keys = { all: ["platform"] as const };

/** Platform answers follow the platform store. */
const usePlatformVersion = () => useSyncExternalStore(subscribePlatform, platformVersion, platformVersion);

export function usePlatformOverview() {
  const version = usePlatformVersion();
  return useQuery({ queryKey: [...keys.all, "overview", version], queryFn: platformService.getOverview, placeholderData: (previous) => previous });
}

export function usePlatformSchools() {
  const version = usePlatformVersion();
  return useQuery({ queryKey: [...keys.all, "schools", version], queryFn: platformService.getSchools, placeholderData: (previous) => previous });
}

export function usePlatformSchool(id: string) {
  const version = usePlatformVersion();
  return useQuery({ queryKey: [...keys.all, "school", id, version], queryFn: () => platformService.getSchool(id), placeholderData: (previous) => previous });
}

export function usePlatformActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.all });
  return {
    create: useMutation({ mutationFn: (input: NewSchoolInput) => platformService.createSchool(input), onSuccess: refresh }),
    suspend: useMutation({ mutationFn: platformService.suspend, onSuccess: refresh }),
    reactivate: useMutation({ mutationFn: platformService.reactivate, onSuccess: refresh }),
    update: useMutation({ mutationFn: platformService.update, onSuccess: refresh }),
    archive: useMutation({ mutationFn: platformService.archive, onSuccess: refresh }),
    restore: useMutation({ mutationFn: platformService.restore, onSuccess: refresh }),
    remove: useMutation({ mutationFn: platformService.remove, onSuccess: refresh }),
    manage: useMutation({ mutationFn: platformService.manage }),
    support: useMutation({ mutationFn: (v: { schoolId: string; mode: SupportMode; reason: string }) => platformService.openAsSupport(v.schoolId, v.mode, v.reason), onSuccess: refresh }),
  };
}
