import { shift } from "@/lib/dates";
import { localise, seedProfile, seedScale } from "@/mocks/schools";
import type {
  AttendancePoint,
  DashboardStats,
  Highlight,
  NavBadges,
  TeacherToday,
  TimeRange,
} from "@/types/dashboard";

/** Mock data for the Overview tab (Image 1). Built per call so relative dates stay fresh. */

export const mockStats = (): DashboardStats => ({
  totalStudents: seedProfile().students,
  studentsChangePct: seedProfile().empty ? 0 : 5.2,
  totalTeachers: seedProfile().teachers,
  newTeachersThisTerm: seedProfile().pinned ? 3 : seedProfile().empty ? 0 : 2,
  attendanceTodayPct: seedProfile().empty ? 0 : 92.4,
  presentToday: seedScale(1150),
  // Fee figures come from the finance store (services/dashboardFinance).
  feesCollectedThisMonth: null,
  monthlyFeeTarget: null,
});

const WEEK: AttendancePoint[] = [
  { label: "S", fullLabel: "Sunday", percent: null },
  { label: "M", fullLabel: "Monday", percent: 80 },
  { label: "T", fullLabel: "Tuesday", percent: 96 },
  { label: "W", fullLabel: "Wednesday", percent: 72 },
  { label: "T", fullLabel: "Thursday", percent: 88 },
  { label: "F", fullLabel: "Friday", percent: 70 },
  { label: "S", fullLabel: "Saturday", percent: null },
];

const MONTH: AttendancePoint[] = [
  { label: "W1", fullLabel: "Week 1", percent: 89 },
  { label: "W2", fullLabel: "Week 2", percent: 93 },
  { label: "W3", fullLabel: "Week 3", percent: 86 },
  { label: "W4", fullLabel: "Week 4", percent: 91 },
  { label: "W5", fullLabel: "Week 5", percent: null },
];

const YEAR: AttendancePoint[] = [
  ["Jan", "January", 88], ["Feb", "February", 90], ["Mar", "March", 91], ["Apr", "April", 85],
  ["May", "May", 87], ["Jun", "June", null], ["Jul", "July", 89], ["Aug", "August", 92],
  ["Sep", "September", 93], ["Oct", "October", 84], ["Nov", "November", 92], ["Dec", "December", null],
].map(([label, fullLabel, percent]) => ({ label: label as string, fullLabel: fullLabel as string, percent: percent as number | null }));

export const mockAttendance = (range: TimeRange): AttendancePoint[] => {
  const points = ({ week: WEEK, month: MONTH, year: YEAR })[range];
  return seedProfile().empty ? points.map((p) => ({ ...p, percent: null })) : points;
};

export function mockHighlight(now = new Date()): Highlight {
  const day = new Date(now);
  day.setHours(14, 0, 0, 0);
  return {
    id: "hl-ptm",
    title: "Parent-Teacher Meeting",
    startsAt: day.toISOString(),
    endsAt: shift(day, { hours: 2 }).toISOString(),
    description: "Term progress reviews for Classes 6–10 in the main hall.",
  };
}


export const mockTeachersToday = (): TeacherToday[] =>
  seedProfile().empty
    ? []
    : localise<TeacherToday[]>([
        { id: "t-priya", name: "Mrs. Priya Sharma", className: "Class 8", subject: "Mathematics", status: "present" },
        { id: "t-amit", name: "Mr. Amit Verma", className: "Class 7", subject: "Science", status: "on_leave" },
        { id: "t-neha", name: "Ms. Neha Gupta", className: "Class 9", subject: "English", status: "present" },
        { id: "t-sandeep", name: "Mr. Sandeep Kumar", className: "Class 6", subject: "Social Studies", status: "late" },
      ]);

export const mockNavBadges = (): NavBadges => ({ "/students": "12+" });
