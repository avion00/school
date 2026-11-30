import { shift } from "@/lib/dates";
import { localise, seedProfile, seedScale } from "@/mocks/schools";
import type {
  Admission,
  AdmissionFunnel,
  ClassPerformance,
  PerformanceOverview,
  TimeRange,
} from "@/types/dashboard";

/** Mock data for the Academics & Admissions tab (Image 2). */

const PERFORMANCE: Record<TimeRange, PerformanceOverview> = {
  week: { averageScore: 78.4, averageScoreChange: 2.1, passRate: 94, passRateChange: 1.8, examsConducted: 18, resultsPublished: 12, resultsPublishedChange: -1.3 },
  month: { averageScore: 76.9, averageScoreChange: 1.4, passRate: 92, passRateChange: 0.9, examsConducted: 54, resultsPublished: 41, resultsPublishedChange: 3.2 },
  year: { averageScore: 75.2, averageScoreChange: 3.6, passRate: 91, passRateChange: 2.4, examsConducted: 212, resultsPublished: 198, resultsPublishedChange: 4.1 },
};

export const mockPerformance = (range: TimeRange): PerformanceOverview =>
  seedProfile().empty
    ? { averageScore: 0, averageScoreChange: 0, passRate: 0, passRateChange: 0, examsConducted: 0, resultsPublished: 0, resultsPublishedChange: 0 }
    : PERFORMANCE[range];


export const mockAdmissions = (now = new Date()): Admission[] => (seedProfile().empty ? [] : localise(designAdmissions(now)));

const designAdmissions = (now: Date): Admission[] => [
  {
    id: "adm-aarav",
    name: "Aarav Sharma",
    className: "Class 6",
    section: "A",
    status: "admitted",
    tags: ["new", "scholarship"],
    note: "Merit-based scholarship applied.",
    location: "Kathmandu",
    appliedAt: shift(now, { hours: -2 }).toISOString(),
  },
  {
    id: "adm-diya",
    name: "Diya Thapa",
    className: "Class 6",
    section: "A",
    status: "pending",
    tags: ["new"],
    note: "Entrance test scheduled for Friday.",
    location: "Lalitpur",
    appliedAt: shift(now, { hours: -5 }).toISOString(),
  },
  {
    id: "adm-rohan",
    name: "Rohan Karki",
    className: "Class 7",
    section: "B",
    status: "admitted",
    tags: ["transfer"],
    note: "Transfer certificate received from previous school.",
    location: "Bhaktapur",
    appliedAt: shift(now, { days: -1 }).toISOString(),
  },
];

export const mockClassPerformance = (): ClassPerformance[] => (seedProfile().empty ? [] : designClassPerformance());

const designClassPerformance = (): ClassPerformance[] => [
  { className: "Class 1", averagePct: 82, resultsPending: true },
  { className: "Class 2", averagePct: 76 },
  { className: "Class 3", averagePct: 85 },
  { className: "Class 4", averagePct: 78, resultsPending: true },
  { className: "Class 5", averagePct: 93 },
  { className: "Class 6", averagePct: 88 },
  { className: "Class 7", averagePct: 80 },
  { className: "Class 8", averagePct: 75, resultsPending: true },
  { className: "Class 9", averagePct: 72, resultsPending: true },
  { className: "Class 10", averagePct: 86 },
];

export const mockAdmissionFunnel = (): AdmissionFunnel => ({ applications: seedScale(64), entranceTests: seedScale(12), admitted: seedScale(10) });

