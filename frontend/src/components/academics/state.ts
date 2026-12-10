/** Shared state and helpers of the Academics screens (components live in shared.tsx). */
import { toast } from "sonner";

import { usePermissions } from "@/components/access/useAccess";
import { useAcademicYears } from "@/hooks/academics";
import { useUrlState } from "@/hooks/useUrlState";
import type { Permission } from "@/lib/access/permissions";
import type { SectionInput } from "@/services/academicsService";
import type { SectionView } from "@/services/academicsFacts";
import type { HouseColor } from "@/types/academics";

/** The year on screen (?year=). Past years are read-only. */
export function useAcademicYear() {
  const [state, update] = useUrlState({ year: "" });
  const query = useAcademicYears();
  const current = query.data?.current ?? "";
  const years = query.data?.years ?? [];
  const chosen = years.some((y) => y.id === state.year) ? state.year : current;
  return {
    /** Undefined for the current year, which is what services default to. */
    yearId: chosen && chosen !== current ? chosen : undefined,
    readOnly: !!chosen && chosen !== current,
    name: years.find((y) => y.id === chosen)?.name ?? "",
    years,
    selected: chosen,
    setYear: (id: string) => update({ year: id === current ? "" : id }),
  };
}

export type AcademicYearState = ReturnType<typeof useAcademicYear>;

/** May the person do this now? Never in a past year. */
export function useMay(readOnly = false) {
  const { check } = usePermissions();
  return (permission: Permission, resource?: Parameters<typeof check>[1]) => !readOnly && check(permission, resource);
}

/** Shows what a write did, or why it was refused. */
export async function report<R>(run: Promise<R>, done: string | ((result: R) => string)): Promise<R | undefined> {
  try {
    const result = await run;
    toast.success(typeof done === "string" ? done : done(result));
    return result;
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "That didn't work. Try again.");
    return undefined;
  }
}

/** House colour tokens (mapped to the palette in theme.css). */
export const HOUSE_BG: Record<HouseColor, string> = { "series-1": "bg-house-1", "series-2": "bg-house-2", "series-3": "bg-house-3", "series-4": "bg-house-4", "series-5": "bg-house-5" };

export const sectionInput = (s: SectionView): SectionInput => ({ id: s.id, classId: s.classId, name: s.name, capacity: s.capacity, shift: s.shift, streamId: s.streamId, roomId: s.roomId });
