/** Ids of the demo schools. The first one owns all data from before multi-tenancy. */
export const SUNRISE_ID = "sch_sunrise";
export const HIMALAYAN_ID = "sch_himalayan";
export const EVEREST_ID = "sch_everest";
/** The suspended demo school. */
export const ANNAPURNA_ID = "sch_annapurna";

export const DEFAULT_SCHOOL_ID = SUNRISE_ID;

/**
 * A short tag that keeps record ids unique across schools. Sunrise has none, so
 * its ids stay exactly as they were.
 */
export function idTag(schoolId: string): string {
  if (schoolId === SUNRISE_ID) return "";
  if (schoolId === HIMALAYAN_ID) return "h";
  if (schoolId === EVEREST_ID) return "e";
  return `${schoolId.replace(/^sch_/, "")}.`;
}
