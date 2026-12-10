/**
 * Parents & guardians: the single source of parent data for every module
 * (Students, Finance, Communication, Users & Access, Attendance, Reports).
 * Every record carries its `schoolId` (see types/tenancy).
 */

export type Relation = "father" | "mother" | "guardian" | "grandparent" | "sibling" | "other";
export type PhoneType = "mobile" | "home" | "work";
export type GuardianStatus = "active" | "inactive" | "archived";
export type GuardianSource = "admission" | "import" | "app-request" | "manual";
export type ParentLanguage = "en" | "ne";
export type ParentChannel = "app" | "sms" | "email";
export type Custody = true | false | "restricted";
export type IncomeBand = "below-25k" | "25k-50k" | "50k-100k" | "above-100k";
/** Parent app: signed in recently, invited but never signed in, or no account. */
export type AppStatus = "active" | "invited" | "not-invited";
export type EngagementBand = "high" | "medium" | "low";
export type NoteVisibility = "admins" | "class-teachers" | "all-staff";

export interface GuardianPhone {
  /** Normalised: +977XXXXXXXXXX (see lib/parents/phone). */
  number: string;
  type: PhoneType;
  isPrimary: boolean;
  verified: boolean;
  smsOptOut: boolean;
}

export interface GuardianAddress {
  province: string;
  district: string;
  municipality: string;
  ward: string;
  street: string;
}

export interface Guardian {
  id: string;
  schoolId: string;
  firstName: string;
  lastName: string;
  nameNe?: string;
  relationDefault: Relation;
  gender?: "male" | "female" | "other";
  photo?: string | null;
  phones: GuardianPhone[];
  email?: string;
  emailVerified: boolean;
  address: GuardianAddress;
  occupation?: string;
  organisation?: string;
  education?: string;
  /** Sensitive: only with parents.sensitive.view. */
  incomeBand?: IncomeBand;
  preferredLanguage: ParentLanguage;
  preferredChannel: ParentChannel;
  isPrimaryContactDefault: boolean;
  /** The parent's login (Users & Access account id). */
  accountId?: string;
  status: GuardianStatus;
  tags: string[];
  createdAt: string;
  createdBy: string;
  source: GuardianSource;
}

export interface GuardianLink {
  id: string;
  guardianId: string;
  studentId: string;
  relation: Relation;
  isPrimaryContact: boolean;
  isFeePayer: boolean;
  canPickUp: boolean;
  hasCustody: Custody;
  livesWithStudent: boolean;
  receivesCommunications: boolean;
  /** Restricted: only with parents.sensitive.view. */
  legalNote?: string;
  /** Order among the student's guardians (0 first). */
  order: number;
}

export interface Family {
  id: string;
  schoolId: string;
  /** "Thapa family". */
  name: string;
  guardianIds: string[];
  studentIds: string[];
  primaryPayerGuardianId: string | null;
  siblingDiscountRuleId?: string;
  address: GuardianAddress;
  notes?: string;
}

export interface ParentNote {
  id: string;
  guardianId: string;
  authorId: string;
  authorName?: string;
  text: string;
  visibility: NoteVisibility;
  pinned: boolean;
  createdAt: string;
}

/** What the engagement score is built from (one guardian, last 30 days unless noted). */
export interface EngagementStats {
  guardianId: string;
  /** Days since the parent app was last opened; null = never. */
  appLastActiveDays: number | null;
  /** Share of messages read, 0–1. */
  readRate: number;
  meetingsAttended: number;
  meetingsInvited: number;
  consentsAnswered: number;
  consentsSent: number;
  /** Requests answered on time / asked of them. */
  requestsOnTime: number;
  requestsTotal: number;
  /** Score for each of the last 6 months, oldest first. */
  history: number[];
}

/* ── Placeholders for Parts 2–4 (types only) ─────────────────────────── */

export interface LinkRequest {
  id: string;
  schoolId: string;
  guardianId?: string;
  requesterName: string;
  requesterPhone: string;
  studentId: string;
  relation: Relation;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export interface DuplicateCandidate {
  id: string;
  guardianIds: [string, string];
  /** 0–100: how likely the two records are the same person. */
  score: number;
  reasons: string[];
}

export interface PtmEvent {
  id: string;
  schoolId: string;
  title: string;
  date: string;
  classIds: string[];
  slotMinutes: number;
  status: "draft" | "open" | "closed";
}

export interface PtmSlot {
  id: string;
  eventId: string;
  teacherId: string;
  start: string;
  end: string;
}

export interface PtmBooking {
  id: string;
  slotId: string;
  guardianId: string;
  studentId: string;
  status: "booked" | "attended" | "missed" | "cancelled";
}

/* ── View models ─────────────────────────────────────────────────────── */

export interface ChildChip {
  id: string;
  name: string;
  firstName: string;
  className: string;
  section: string | null;
  /** "8A". */
  label: string;
  admissionNo: string;
}

/** One row of the parents directory. */
export interface GuardianRow {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  photo: string | null;
  relation: Relation;
  children: ChildChip[];
  familyId: string | null;
  /** Masked unless the viewer has parents.contacts.view. */
  phone: string | null;
  phoneMasked: boolean;
  phoneVerified: boolean;
  smsOptOut: boolean;
  email: string | null;
  app: AppStatus;
  /** Days since last sign-in; null when never. */
  appLastActiveDays: number | null;
  accountId: string | null;
  language: ParentLanguage;
  engagement: number;
  engagementBand: EngagementBand;
  engagementHistory: number[];
  /** Family dues in rupees; 0 when none. */
  familyDues: number;
  duesOverdue: boolean;
  tags: string[];
  status: GuardianStatus;
}

export type ParentTab = "all" | "fathers" | "mothers" | "others" | "not-on-app" | "missing-contact" | "with-dues" | "pta";

export interface ParentsListQuery {
  tab: ParentTab;
  q: string;
  classId: string;
  sectionId: string;
  relation: Relation | "";
  app: AppStatus | "";
  language: ParentLanguage | "";
  tag: string;
  band: EngagementBand | "";
  sort: string;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export interface ParentsPage {
  rows: GuardianRow[];
  /** Students whose parents the viewer can see. */
  students: number;
  total: number;
  counts: Record<ParentTab, number>;
  tags: string[];
}

export interface GuardianDetail extends GuardianRow {
  phones: GuardianPhone[];
  address: GuardianAddress;
  occupation: string | null;
  organisation: string | null;
  preferredChannel: ParentChannel;
  /** Only with parents.sensitive.view. */
  incomeBand: IncomeBand | null;
  links: (GuardianLink & { child: ChildChip })[];
  family: { id: string; name: string; studentCount: number; guardianCount: number } | null;
  notes: ParentNote[];
  engagementExplanation: string[];
  createdAt: string;
  source: GuardianSource;
}

export interface AttentionRow {
  id: string;
  text: string;
  count: number;
  tone: "warning" | "danger" | "info";
  to: string;
}

export interface FamilyTile {
  id: string;
  name: string;
  children: ChildChip[];
  score: number;
  guardianIds: string[];
  photo: string | null;
  guardianName: string;
}

export interface ParentsOverview {
  guardians: number;
  families: number;
  app: { accounts: number; pct: number };
  reachable: { pct: number; unreachable: number };
  familiesWithDues: number;
  engagement: { month: string; active: number; read: number; prevActive: number; prevRead: number }[];
  attention: AttentionRow[];
  adoptionByClass: { classId: string; label: string; pct: number }[];
  languages: { en: number; ne: number };
  upcoming: { id: string; title: string; date: string; detail: string; to: string }[];
  mostEngaged: FamilyTile[];
  leastEngaged: FamilyTile[];
}

/* ── Part 6: visits, volunteers, financial aid ───────────────────────── */

export type AppointmentRole = "principal" | "office" | "accountant" | "class-teacher" | "counsellor";
export type AppointmentMode = "in-person" | "phone" | "online";
export type AppointmentStatus = "requested" | "confirmed" | "checked-in" | "completed" | "no-show" | "cancelled";

export interface AppointmentFollowUp {
  id: string;
  kind: "request" | "meeting" | "summary";
  text: string;
  at: string;
}

export interface Appointment {
  id: string;
  schoolId: string;
  guardianId: string;
  studentIds: string[];
  /** A named person (staff id), or anyone in a role ("office"). */
  withStaffId: string | null;
  role: AppointmentRole;
  purpose: string;
  mode: AppointmentMode;
  /** Online meetings: the call link. */
  link?: string;
  /** Local ISO date-times ("2025-11-26T10:00"). */
  start: string;
  end: string;
  status: AppointmentStatus;
  /** Where the request came from. */
  source: "office" | "parent-app";
  notes?: string;
  outcome?: string;
  followUps: AppointmentFollowUp[];
  createdAt: string;
}

/** One weekly window a staff member takes appointments, e.g. Mon 10:00–12:00. */
export interface WeeklySlot {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  from: string;
  to: string;
}

export interface StaffAvailability {
  staffId: string;
  name: string;
  role: AppointmentRole;
  weeklySlots: WeeklySlot[];
  blockedDates: string[];
  maxPerDay: number;
  slotMinutes: number;
}

export interface VisitorLogEntry {
  id: string;
  schoolId: string;
  visitorName: string;
  phone?: string;
  relation?: string;
  guardianId?: string;
  appointmentId?: string;
  purpose: string;
  /** Who they came to see (a name). */
  host: string;
  checkInAt: string;
  checkOutAt?: string;
  passCode: string;
  photo?: string | null;
  idLast4?: string;
}

export type VolunteerAvailability = "weekdays" | "weekends" | "events-only";
export type BackgroundCheck = "not-required" | "pending" | "done";

export interface Volunteer {
  guardianId: string;
  skills: string[];
  availability: VolunteerAvailability;
  interests: string[];
  backgroundCheckStatus: BackgroundCheck;
  hoursLogged: number;
  lastVolunteeredOn: string | null;
  /** How many times they were asked this term (for fairness). */
  timesAsked: number;
}

export interface VolunteerShift {
  id: string;
  schoolId: string;
  eventId: string;
  eventTitle: string;
  date: string;
  role: string;
  /** Skill that suits the role ("First aid" → Doctor / Nurse). */
  skill?: string;
  needed: number;
  hours: number;
  assignedGuardianIds: string[];
  invitedGuardianIds: string[];
  checkedInGuardianIds: string[];
  status: "open" | "filled" | "done";
}

export type AidType = "need-based" | "merit" | "sibling" | "staff" | "special-case";
export type AidStatus = "draft" | "submitted" | "under-review" | "needs-info" | "approved" | "partially-approved" | "rejected";

export interface AidDocument {
  id: string;
  name: string;
  status: "verified" | "pending" | "rejected";
}

export interface AidReviewer {
  id: string;
  name: string;
  step: "recommend" | "approve";
  decision: "recommended" | "approved" | "rejected" | null;
  at?: string;
}

export interface AidDecision {
  percent: number;
  /** Rupees per year. */
  amount: number;
  validFrom: string;
  validTo: string;
  conditions: string[];
}

export interface AidApplication {
  id: string;
  schoolId: string;
  /** "FA-2025-014". */
  number: string;
  familyId: string;
  studentIds: string[];
  guardianId: string;
  type: AidType;
  requestedPercent: number | null;
  /** Rupees per year, when asked as an amount. */
  requestedAmount: number | null;
  reason: string;
  householdInfo: { members: number; earningMembers: number; incomeBand: IncomeBand };
  /** Reviewer's score per criterion (0–10); missing = computed from the facts. */
  scoreOverrides: Partial<Record<AidCriterion, number>>;
  specialCircumstances: boolean;
  documents: AidDocument[];
  status: AidStatus;
  reviewers: AidReviewer[];
  decision: AidDecision | null;
  /** Concession created in Fees on approval. */
  concessionId: string | null;
  history: { at: string; by: string; text: string }[];
  submittedAt: string | null;
}

export type AidCriterion = "income" | "earners" | "siblings" | "results" | "circumstances";

export interface AidRules {
  weights: Record<AidCriterion, number>;
  /** Rupees for the year. */
  budget: number;
  recommendRole: string;
  approveRole: string;
  window: { from: string; to: string };
  requiredDocuments: string[];
}
