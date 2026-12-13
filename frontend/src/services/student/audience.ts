/**
 * Which students an audience reaches (everyone, a class, a section, a house,
 * a stream or an optional-subject group): for notifying them when a notice
 * goes out. Sync, from the student directory and Academics.
 */
import { ACCESS_TODAY } from "@/services/accessSession";
import { houseOf, optionalSubjectsOf } from "@/services/academicsFacts";
import { academicData } from "@/services/academicsStore";
import { getStudentDirectory } from "@/services/student/directory";
import type { AudienceRule } from "@/types/communication";

export function studentsReached(rules: AudienceRule[]): string[] {
  const forStudents = rules.filter((r) => "role" in r && r.role === "students");
  if (!forStudents.length) return [];
  const sections = academicData().sections;
  const out = new Set<string>();
  for (const st of getStudentDirectory(ACCESS_TODAY)) {
    const hit = forStudents.some((r) => {
      switch (r.kind) {
        case "role":
          return true;
        case "class":
          return r.grade === st.grade;
        case "section":
          return r.sectionId === st.sectionId;
        case "house":
          return houseOf(st.id)?.id === r.houseId;
        case "stream":
          return sections.find((x) => x.id === st.sectionId)?.streamId === r.streamId;
        case "optional":
          return (r.grade === null || r.grade === st.grade) && optionalSubjectsOf(st.id, st.classId).some((x) => x.subjectId === r.subjectId);
        default:
          return false;
      }
    });
    if (hit) out.add(st.id);
  }
  return [...out];
}
