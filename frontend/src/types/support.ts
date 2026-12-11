/**
 * Help & support: requests from students, parents, teachers, staff and
 * visitors to their school, and from schools to the platform (agency).
 */

export type SupportRole = "student" | "parent" | "teacher" | "staff" | "admin" | "visitor";
export type SupportStatus = "open" | "in-progress" | "waiting" | "resolved" | "closed";
export type SupportPriority = "low" | "normal" | "high" | "urgent";
export type SupportCategory =
  | "academic"
  | "fees"
  | "attendance"
  | "exams"
  | "timetable"
  | "transport"
  | "admission"
  | "account"
  | "technical"
  | "leave-payroll"
  | "billing"
  | "complaint"
  | "other";
export type SupportChannel = "portal" | "phone" | "email" | "walk-in" | "website";
/** Who is working on it: the school's own desk, or the platform's support team. */
export type SupportDesk = "school" | "platform";

export interface SupportPerson {
  id: string;
  name: string;
  role: SupportRole;
  photoUrl?: string | null;
  phone?: string | null;
  email?: string | null;
  /** "Class 8A · Roll 12" · "Parent of Aarav (8A)" · "Science Dept." */
  detail?: string;
}

export interface SupportAuthor {
  id: string;
  name: string;
  /** "school" = the school's help desk; "platform" = platform support. */
  side: "requester" | "school" | "platform";
}

export interface SupportMessage {
  id: string;
  at: string;
  author: SupportAuthor;
  body: string;
  /** Staff-only note: never shown to the requester. */
  internal?: boolean;
  /** A status line ("Moved to platform support"). */
  system?: boolean;
  attachments?: string[];
}

export interface SupportTicket {
  id: string;
  /** "HD-1042" (school) · "PS-2031" (platform). */
  number: string;
  schoolId: string;
  subject: string;
  category: SupportCategory;
  priority: SupportPriority;
  status: SupportStatus;
  desk: SupportDesk;
  /** Moved from the school desk to platform support. */
  escalated: boolean;
  requester: SupportPerson;
  channel: SupportChannel;
  /** The student it is about (parents, teachers). */
  about?: string | null;
  assignee: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  dueAt: string;
  rating: number | null;
  feedback?: string | null;
  resolution?: string | null;
  messages: SupportMessage[];
}

export interface SupportTicketRow extends Omit<SupportTicket, "messages"> {
  schoolName: string;
  lastMessage: string;
  lastFrom: SupportAuthor["side"];
  replies: number;
  overdue: boolean;
  /** The requester's side spoke last and nobody has answered. */
  awaitingReply: boolean;
}

export interface SupportStats {
  open: number;
  unassigned: number;
  overdue: number;
  urgent: number;
  resolvedThisWeek: number;
  /** Minutes, over the last 30 days. */
  avgFirstResponse: number | null;
  /** 1–5, over the last 30 days. */
  satisfaction: number | null;
  ratings: number;
  byRole: Record<SupportRole, number>;
  /** Open tickets per category. */
  byCategory: { category: SupportCategory; count: number }[];
  /** New tickets per day, oldest first (14 days). */
  trend: number[];
}

export interface NewTicketInput {
  subject: string;
  body: string;
  category: SupportCategory;
  priority?: SupportPriority;
  about?: string | null;
  /** Desk-logged requests (phone, walk-in, website inquiries). */
  requester?: SupportPerson;
  channel?: SupportChannel;
  attachments?: string[];
}

export interface SupportAgent {
  id: string;
  name: string;
  /** "Front office" · "Accounts" · "IT" */
  team: string;
  photoUrl?: string | null;
}
