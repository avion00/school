/**
 * The Setup Checklist, worked out from the records of every module. The same
 * list, narrowed to the yearly steps, is used when a new academic year starts.
 */
import { seedProfile } from "@/mocks/schools";
import { scopedService } from "@/services/tenantClient";
import { currentYear } from "@/lib/settings/academicYear";
import { letterheadStatus } from "@/lib/settings/validate";
import { academicsCompleteness } from "@/services/academicsFacts";
import { formatCount } from "@/lib/format";
import { db as accessDb, teacherFacts } from "@/services/accessStore";
import { getExamFacts } from "@/services/examService";
import { db as financeDb } from "@/services/financeStore";
import { settingsRequest, settingsService } from "@/services/settingsService";
import { commitSettings, getSettingsState, logSettings, schoolSetting } from "@/services/settingsStore";
import { getStudentDirectory } from "@/services/student/directory";
import { getTimetableFacts } from "@/services/timetableService";
import { diffPatch } from "@/lib/settings/diff";

export interface SetupStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  optional?: boolean;
  /** "1,245 students" */
  progress: string;
  to: string;
  /** Repeated every academic year. */
  yearly?: boolean;
  /** Settled by confirming right here. */
  confirm?: "regional";
}

export interface SetupStatus {
  steps: SetupStep[];
  done: number;
  required: number;
  /** 0–100 of the required steps. */
  percent: number;
  readyToGoLive: boolean;
  live: boolean;
}

function steps(): SetupStep[] {
  const s = schoolSetting;
  const letterhead = letterheadStatus({
    "school.name": s("school.name"),
    "school.logo": s("school.logo"),
    "school.street": s("school.street"),
    "school.municipality": s("school.municipality"),
    "school.district": s("school.district"),
    "school.phone": s("school.phone"),
  });
  const profileMissing = letterhead.missing.filter((m) => m.key !== "school.logo");
  const year = currentYear(s("academic.years"));
  const rollover = year ? s("academic.rollover")[year.id] : undefined;
  // A year prepared by the rollover starts with its yearly work still open.
  const fresh = !!rollover?.finishedAt;
  const students = getStudentDirectory(year?.start ?? "2025-04-01");
  const academics = academicsCompleteness();
  const teachers = teacherFacts();
  const users = accessDb().users;
  const structures = financeDb().structures.filter((x) => !year || x.academicYear === year.name);
  const timetable = getTimetableFacts().status();
  const publishedThisYear = !!timetable.published && !(fresh && timetable.hasDraft);
  const schemes = getExamFacts().gradingSchemes();
  const senderReady = s("messaging.senderName").trim().length > 1 && s("messaging.smsSenderId") !== "SCHOOL";
  const gateways = (["integrations.esewa", "integrations.khalti", "integrations.fonepay", "integrations.connectips"] as const).filter((k) => s(k).enabled && s(k).status === "connected");
  // A school just created has template defaults but has done nothing yet: its checklist starts empty.
  const blank = !!seedProfile().templates && !students.length && !teachers.length;
  const step = (x: SetupStep) => (blank ? { ...x, done: false } : x);

  return [
    step({ id: "profile", title: "School profile complete", description: "Name, address and phone for every printout.", done: profileMissing.length === 0, progress: profileMissing.length ? `Missing: ${profileMissing.map((m) => m.label).join(", ")}` : s("school.name"), to: "/settings/school-profile" }),
    step({ id: "logo", title: "Logo uploaded", description: "Shown in the app and on documents.", done: !!s("school.logo"), progress: s("school.logo") ? "Uploaded" : "No logo yet", to: "/settings/school-profile?field=school.logo" }),
    step({ id: "regional", title: "Regional settings confirmed", description: "Calendar, date and number formats, language.", done: s("setup.regionalConfirmed"), progress: s("setup.regionalConfirmed") ? "Confirmed" : "Check and confirm", to: "/settings/regional", confirm: "regional" }),
    step({ id: "year", title: "Academic year & terms set", description: "The year every module works in.", done: !!year && year.terms.length > 0, progress: year ? `${year.name} · ${year.terms.length} terms` : "No current year", to: "/settings/academic", yearly: true }),
    step({ id: "classes", title: "Classes & sections", description: "The classes students belong to.", done: academics.sections > 0 && !academics.classesWithoutSections, progress: `${academics.classes} classes · ${academics.sections} sections`, to: "/academics/classes", yearly: true }),
    step({ id: "subjects", title: "Subjects", description: "What is taught.", done: academics.subjects > 0, progress: `${academics.subjects} subjects`, to: "/academics/subjects", yearly: true }),
    step({ id: "curriculum", title: "Curriculum", description: "Periods and marks of each class.", done: academics.curriculum.total > 0 && academics.curriculum.done === academics.curriculum.total, progress: `${academics.curriculum.done} of ${academics.curriculum.total} classes`, to: "/academics/subjects", yearly: true }),
    step({ id: "syllabus", title: "Syllabus", description: "Chapters for Classes 6 and above.", done: academics.syllabus.total > 0 && academics.syllabus.done === academics.syllabus.total, optional: true, progress: `${academics.syllabus.done} of ${academics.syllabus.total} classes planned`, to: "/academics/syllabus", yearly: true }),
    step({ id: "teachers", title: "Teachers imported", description: "Staff records for timetables and attendance.", done: teachers.length > 0, progress: `${formatCount(teachers.length)} teachers`, to: "/teachers/list" }),
    step({ id: "students", title: "Students imported", description: "Enrolled students, promoted into their classes.", done: students.length > 0 && (!fresh || !!rollover?.done.includes("promotions")), progress: `${formatCount(students.length)} students`, to: "/students/list", yearly: true }),
    step({ id: "users", title: "User accounts created", description: "Sign-ins for staff, students and parents.", done: users.length > 0, progress: `${formatCount(users.length)} accounts`, to: "/users" }),
    step({ id: "fees", title: "Fee structure set", description: "What each class is charged this year.", done: structures.length > 0, progress: structures.length ? `${formatCount(structures.length)} fee lines` : "Not set for this year", to: "/finance/structure", yearly: true }),
    step({ id: "timetable", title: "Timetable published", description: "The weekly timetable everyone reads.", done: publishedThisYear, progress: publishedThisYear ? `Version ${timetable.published!.number} published` : "A draft is waiting to be published", to: "/timetable/class", yearly: true }),
    step({ id: "grading", title: "Grading system set", description: "How marks become grades.", done: schemes > 0, progress: `${schemes} grading ${schemes === 1 ? "scheme" : "schemes"}`, to: "/exams/grading" }),
    step({ id: "sender", title: "Communication sender configured", description: "The name on SMS and email.", done: senderReady, progress: senderReady ? `${s("messaging.senderName")} (${s("messaging.smsSenderId")})` : "Set your sender name and SMS ID", to: "/settings/messaging" }),
    step({ id: "gateway", title: "Payment gateway connected", description: "Online fee payments.", done: gateways.length > 0, optional: true, progress: gateways.length ? `${gateways.length} connected` : "None connected", to: "/settings/integrations" }),
  ];
}

export function setupStatus(list: SetupStep[] = steps()): SetupStatus {
  const required = list.filter((x) => !x.optional);
  const done = required.filter((x) => x.done).length;
  return {
    steps: list,
    done,
    required: required.length,
    percent: required.length ? Math.round((done / required.length) * 100) : 0,
    readyToGoLive: done === required.length,
    live: schoolSetting("setup.live"),
  };
}

export const setupService = scopedService({
  getStatus: () => settingsRequest(() => setupStatus()),

  confirmRegional: () => settingsService.saveSection("setup", { "setup.regionalConfirmed": true }),

  goLive: () =>
    settingsRequest(() => {
      const status = setupStatus();
      if (!status.readyToGoLive) throw new Error("Finish the required steps first.");
      commitSettings(diffPatch(getSettingsState(), { "setup.live": true }), { silent: true });
      logSettings({ section: "setup", action: "went-live", label: "School is live", before: "Setting up", after: "Live" });
    }),
});
