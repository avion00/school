/** The student app lives under `/student`. Old `/s/*` links map to the same page there. */
export const STUDENT_BASE = "/student";

export function studentPathFrom(pathname: string): string {
  const mapped = pathname.replace(/^\/s(?=\/|$)/, STUDENT_BASE).replace(/(.)\/$/, "$1");
  return mapped;
}
