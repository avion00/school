/**
 * Shared AI types (every module): insights with an optional action, and chat
 * messages for the assistant panel. Produced by services/aiService.ts.
 */

export type AIInsightIcon = "swap" | "calendar" | "chart" | "alert" | "trophy" | "lightbulb" | "users" | "clock" | "bell" | "trend";

export type AIActionKind =
  | "assign-substitute"
  | "notify-teacher"
  | "auto-balance"
  | "apply-balance"
  | "send-note"
  | "navigate"
  // Attendance
  | "notify-teachers"
  | "notify-parents"
  | "schedule-meeting"
  | "send-notice"
  | "apply-rule"
  // Timetable
  | "assign-adjustment"
  | "apply-move"
  // Exams
  | "remind-setters"
  | "go-to-question"
  | "ask-teachers";

export interface AIAction {
  label: string;
  kind: AIActionKind;
  /** Free-form ids the action needs (substitution id, teacher id, route…). */
  payload?: Record<string, string>;
}

export interface AIInsight {
  id: string;
  icon: AIInsightIcon;
  /** Plain text; wrap names in **double asterisks** to emphasise them. */
  text: string;
  action?: AIAction;
  /** Person the insight is about (avatar in some layouts). */
  personId?: string;
  personName?: string;
  personPhotoUrl?: string | null;
}

export interface AIChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
}

/* ── Communication ────────────────────────────────────────────────────── */

export type RewriteMode = "improve" | "shorten" | "friendlier" | "formal";

/** Tone / urgency flag on an incoming message. */
export interface UrgencyCheck {
  urgent: boolean;
  tone: "calm" | "upset" | "anxious";
  reason: string | null;
}

export interface EventConflict {
  id: string;
  eventIds: string[];
  text: string;
  suggestion: string;
}

export interface SurveySummary {
  text: string;
  praise: string[];
  concerns: string[];
  action: { label: string; title: string; body: string } | null;
}
