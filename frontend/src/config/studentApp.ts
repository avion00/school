/**
 * The student app's navigation: the five bottom tabs and the More tiles.
 * A tile shows only when its page is built (`built`) and the school has the
 * feature on; junior mode shows the `junior` tiles only. Pages of later
 * phases flip `built` to true when they land.
 */
import {
  Award,
  BookOpenText,
  CalendarCheck,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  FileQuestion,
  Home,
  IdCard,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  NotebookPen,
  Settings,
  Shield,
  Trophy,
  type LucideIcon,
} from "lucide-react";

import type { StudentFeatures, StudentMode } from "@/hooks/student/useStudentApp";

export interface StudentTab {
  to: string;
  /** `t()` key; `label` is the English fallback. */
  labelKey: string;
  label: string;
  icon: LucideIcon;
  feature?: keyof StudentFeatures;
  /** Also active on these paths (More: the pages its tiles open). */
  activeOn?: RegExp;
}

export const STUDENT_TABS: StudentTab[] = [
  { to: "/student", labelKey: "student.home", label: "Home", icon: Home },
  { to: "/student/timetable", labelKey: "student.timetable", label: "Timetable", icon: CalendarDays, feature: "timetable" },
  { to: "/student/homework", labelKey: "student.homework", label: "Homework", icon: NotebookPen, feature: "homework" },
  { to: "/student/results", labelKey: "student.results", label: "Results", icon: Award, feature: "results" },
  { to: "/student/more", labelKey: "student.more", label: "More", icon: LayoutGrid, activeOn: /^\/student\/(more|profile|settings|notifications|exams|attendance|notices)(\/|$)/ },
];

export interface StudentTile {
  id: string;
  to: string;
  label: string;
  labelKey?: string;
  subtitle: string;
  icon: LucideIcon;
  tone: "brand" | "info" | "success" | "warning" | "violet" | "orange" | "neutral";
  feature?: keyof StudentFeatures;
  /** The page exists (Part 1 builds My ID and Settings; Part 2 the rest). */
  built: boolean;
  /** Shown in junior mode too. */
  junior: boolean;
}

export const STUDENT_TILES: StudentTile[] = [
  { id: "subjects", to: "/student/subjects", label: "Subjects & Notes", subtitle: "Chapters and class notes", icon: BookOpenText, tone: "brand", built: false, junior: false },
  { id: "exams", to: "/student/exams", label: "Exams", subtitle: "Routine, seat and admit card", icon: ClipboardList, tone: "warning", built: true, junior: true },
  { id: "attendance", to: "/student/attendance", label: "Attendance", subtitle: "Your days this year", icon: CalendarCheck, tone: "success", feature: "attendance", built: true, junior: true },
  { id: "quizzes", to: "/student/quizzes", label: "Quizzes", subtitle: "Practice and class quizzes", icon: FileQuestion, tone: "violet", feature: "quizzes", built: false, junior: false },
  { id: "notices", to: "/student/notices", label: "Notices & Events", subtitle: "From school", icon: Megaphone, tone: "orange", feature: "notices", built: true, junior: true },
  { id: "messages", to: "/student/messages", label: "Messages", subtitle: "Your teachers", icon: MessageSquare, tone: "info", feature: "messages", built: false, junior: false },
  { id: "houses", to: "/student/houses", label: "Activities & Houses", subtitle: "Clubs and house points", icon: Shield, tone: "brand", built: false, junior: false },
  { id: "achievements", to: "/student/achievements", label: "Achievements", subtitle: "Certificates and awards", icon: Trophy, tone: "warning", built: false, junior: false },
  { id: "profile", to: "/student/profile", label: "My ID & Profile", labelKey: "student.myId", subtitle: "Digital ID card", icon: IdCard, tone: "info", built: true, junior: true },
  { id: "requests", to: "/student/requests", label: "Requests", subtitle: "Leave and certificates", icon: ClipboardList, tone: "neutral", feature: "requests", built: false, junior: false },
  { id: "help", to: "/student/help", label: "Help & Wellbeing", subtitle: "Talk to someone", icon: CircleHelp, tone: "success", built: false, junior: false },
  { id: "settings", to: "/student/settings", label: "Settings", labelKey: "student.settings", subtitle: "Password, alerts, language", icon: Settings, tone: "neutral", built: true, junior: true },
];

export const visibleTabs = (features: StudentFeatures) => STUDENT_TABS.filter((t) => !t.feature || features[t.feature]);

export const visibleTiles = (features: StudentFeatures, mode: StudentMode) =>
  STUDENT_TILES.filter((t) => t.built && (!t.feature || features[t.feature]) && (mode === "full" || t.junior));
