/**
 * Reports & Analytics types. Money cells are integer paisa (see lib/finance/money);
 * everything a screen shows comes from these shapes, never from mocks.
 */

export type ReportArea = "students" | "attendance" | "exams" | "fees" | "staff" | "official";
export type ReportOccasion = "daily" | "monthly" | "term-end" | "year-end" | "official" | "anytime";
export type ReportFormat = "pdf" | "excel" | "csv";
export type ReportTone = "success" | "warning" | "danger" | "info" | "neutral" | "brand" | "violet" | "orange";
/** Which module's "today" a date filter follows (the demo modules run on different days). */
export type ReportClock = "attendance" | "fees" | "exams" | "staff";

/* ── Filters ──────────────────────────────────────────────────────────── */

export type FilterKind =
  | "class"
  | "section"
  | "exam"
  | "term"
  | "month"
  | "date"
  | "department"
  | "threshold"
  | "student"
  | "select";

export interface Option {
  value: string;
  label: string;
}

export interface FilterDef {
  /** Also the URL parameter. */
  key: string;
  kind: FilterKind;
  label: string;
  /** Required filters have no "All" choice. */
  required?: boolean;
  allLabel?: string;
  /** Fixed choices ("select"). */
  options?: Option[];
  default?: string;
  clock?: ReportClock;
  min?: number;
  max?: number;
  step?: number;
}

export type FilterValues = Record<string, string>;

/** The choices the filter dropdowns offer, from the modules' own data. */
export interface ReportReference {
  session: string;
  classes: Option[];
  /** classId → its sections. */
  sections: Record<string, Option[]>;
  exams: (Option & { published: boolean })[];
  departments: Option[];
  months: Record<ReportClock, Option[]>;
  today: Record<ReportClock, string>;
  defaultExam: string;
  students: (Option & { classId: string; sectionId: string })[];
}

/* ── Report definitions and results ───────────────────────────────────── */

export type ColumnType = "text" | "number" | "percent" | "money" | "date" | "status" | "decimal";
export type TotalKind = "sum" | "avg" | "count" | "label" | "none";

export interface ReportColumn {
  key: string;
  label: string;
  type: ColumnType;
  /** How the totals row summarises this column. */
  total?: TotalKind;
  hideOnMobile?: boolean;
}

export type ReportCell = string | number | null;

export interface ReportRow {
  id: string;
  cells: Record<string, ReportCell>;
  /** The record behind the row (profile, receipt, register…). */
  to?: string;
  /** Column key → chip tone, for cells that need attention. */
  tones?: Record<string, ReportTone>;
  flagged?: boolean;
}

export interface ReportStat {
  label: string;
  value: string;
  hint?: string;
  tone?: ReportTone;
  to?: string;
}

export interface ReportChart {
  kind: "bars" | "line";
  title: string;
  unit: "percent" | "number" | "money";
  points: { label: string; value: number; compare?: number }[];
}

export type PrintOrientation = "portrait" | "landscape";

/** Icon names the components map to glyphs (keeps lib/ free of UI imports). */
export type ReportIcon =
  | "ledger"
  | "trophy"
  | "chart"
  | "star"
  | "people"
  | "money"
  | "calendar"
  | "clock"
  | "list"
  | "file"
  | "shield"
  | "cap"
  | "cake"
  | "wallet";

export interface ReportDefinition {
  id: string;
  name: string;
  /** Plain words: what is on it. */
  description: string;
  occasion: ReportOccasion;
  area: ReportArea;
  icon: ReportIcon;
  /** Any one of these permission codes grants access. */
  permissions: string[];
  filters: FilterDef[];
  layout: PrintOrientation;
  /** Where the figures come from, in plain words ("Approved exam marks"). */
  source: string;
  /** Extra words people search with. */
  keywords: string[];
  columns: (filters: FilterValues) => ReportColumn[];
  run: (filters: FilterValues) => ReportRow[];
  summary: (rows: ReportRow[], filters: FilterValues) => ReportStat[];
  chart?: (rows: ReportRow[], filters: FilterValues) => ReportChart | null;
  /** Heading on the printed page; defaults to the name. */
  title?: (filters: FilterValues) => string;
  /** Signature lines under the table. */
  signatures?: string[];
  /** One person's page, drawn as a profile. */
  profile?: (filters: FilterValues) => ReportProfile | null;
  /** One plain sentence about the figures (shown as an AI summary). */
  insight?: (rows: ReportRow[], filters: FilterValues) => string | null;
}

/** A definition without its functions (what screens list). */
export type ReportMeta = Pick<
  ReportDefinition,
  "id" | "name" | "description" | "occasion" | "area" | "icon" | "permissions" | "keywords" | "filters"
>;

/** What the Run Report page needs before running. */
export type ReportInfo = ReportMeta & { layout: PrintOrientation; custom: boolean };

/** One person on a page (Student Profile), printed as a profile, not a table. */
export interface ReportProfile {
  name: string;
  photoUrl: string | null;
  /** "Class 1 A · Roll 8" */
  line: string;
  idLine: string;
  link?: string;
  details: { label: string; value: string }[];
  attendance: { period: string; pct: number; present: number; late: number; absent: number; excused: number; link?: string } | null;
  exam: {
    name: string;
    percentage: number;
    gpa: number | null;
    grade: string;
    rank: number | null;
    classSize: number;
    result: "pass" | "fail" | "withheld";
    total: number;
    full: number;
    subjects: { name: string; marks: number; full: number; percentage: number; grade: string; passed: boolean; absent: boolean }[];
    link?: string;
  } | null;
  fees: { due: number; lines: number; link?: string };
}

export interface ReportResult {
  reportId: string;
  /** Set when the report is about one person. */
  profile?: ReportProfile | null;
  title: string;
  subtitle: string;
  description: string;
  layout: PrintOrientation;
  columns: ReportColumn[];
  rows: ReportRow[];
  totals: Record<string, ReportCell> | null;
  summary: ReportStat[];
  chart: ReportChart | null;
  filters: FilterValues;
  /** "Class 10 · Section A · First Terminal Exam" */
  filterLine: string;
  source: string;
  generatedAt: string;
  signatures: string[];
  insight: string | null;
}

export interface LibraryReport extends ReportMeta {
  lastRunAt: string | null;
  favorite: boolean;
}

export interface LibraryData {
  reports: LibraryReport[];
}

/* ── Period & overview ────────────────────────────────────────────────── */

export type TermId = "t1" | "t2";
export type OverviewTab = "overview" | "students" | "academics" | "fees" | "staff";

export interface OverviewQuery {
  tab: OverviewTab;
  term: TermId;
  compare: boolean;
  /** "all" or a class id ("c10"). */
  classId: string;
  /** "all" or a department id (Staff tab). */
  department: string;
}

export interface KpiDelta {
  label: string;
  direction: "up" | "down";
  good: boolean;
  suffix?: string;
}

export interface OverviewKpi {
  id: string;
  label: string;
  value: number;
  format: "number" | "percent" | "gpa" | "money";
  /** "64 / 68": the total behind the value, drawn with a ring. */
  of?: number;
  delta?: KpiDelta;
  /** "How is this calculated?" in plain words. */
  explain: string;
  /** The records behind the number. */
  to: string;
  action?: { label: string; to: string };
}

export type PeriodTone = ReportTone;

export interface TrendBlock {
  kind: "trend";
  title: string;
  explain: string;
  unit: "percent" | "number" | "money";
  points: { label: string; values: Record<string, number | null> }[];
  series: { key: string; label: string; previous?: boolean }[];
}

export interface BarsBlock {
  kind: "bars";
  title: string;
  explain: string;
  unit: "percent" | "number" | "money";
  /** "single": one bar per item. "grouped": current beside the previous period. "scale": green → rose. */
  style: "single" | "grouped" | "scale";
  currentLabel?: string;
  previousLabel?: string;
  items: { id: string; label: string; value: number; previous?: number; tone?: string; flag?: string; to: string }[];
  viewAll?: { label: string; to: string };
}

export interface AttentionBlock {
  kind: "attention";
  title: string;
  explain: string;
  items: { id: string; icon: ReportIcon; tone: ReportTone; text: string; chip: string; chipTone: ReportTone; to: string }[];
}

export interface MatrixCell {
  value: number | null;
  display: string;
  band: "good" | "watch" | "low" | "none";
  tooltip: string;
  to: string;
}

export interface MatrixBlock {
  kind: "matrix";
  title: string;
  explain: string;
  rowHeader: string;
  columns: { id: string; label: string }[];
  rows: { id: string; label: string; cells: Record<string, MatrixCell> }[];
  /** What the colours mean here, when not "On track / Watch / Low". */
  bandLabels?: Record<MatrixCell["band"], string>;
}

export interface TableBlock {
  kind: "table";
  title: string;
  explain: string;
  note?: string;
  columns: ReportColumn[];
  rows: (ReportRow & { photoUrl?: string | null; trend?: number[]; change?: number })[];
  viewAll?: { label: string; to: string };
}

export interface ReportsBlock {
  kind: "reports";
  title: string;
  explain: string;
  items: { id: string; name: string; icon: ReportIcon; area: ReportArea; lastRunAt: string | null; to: string }[];
}

export interface PeopleBlock {
  kind: "people";
  title: string;
  explain: string;
  tone: "good" | "bad";
  items: { id: string; name: string; photoUrl: string | null; subtitle: string; value: string; caption: string; to: string }[];
  viewAll?: { label: string; to: string };
  action?: { label: string; message: string };
}

export type OverviewBlock = TrendBlock | BarsBlock | AttentionBlock | MatrixBlock | TableBlock | ReportsBlock | PeopleBlock;

export interface OverviewData {
  tab: OverviewTab;
  periodLabel: string;
  compareLabel: string;
  kpis: OverviewKpi[];
  /** Rows of two blocks: [wide, side], [left, right], … */
  rows: [OverviewBlock, OverviewBlock][];
  generatedAt: string;
}

/* ── Saved, scheduled, shared, downloaded ─────────────────────────────── */

export type ScheduleModule = "attendance" | "finance" | "exams" | "communication" | "reports";
export type ScheduleFrequency = "daily" | "weekly" | "monthly" | "term";

export interface ReportScheduleEntry {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  module: ScheduleModule;
  reportId: string;
  filters: FilterValues;
  frequency: ScheduleFrequency;
  /** "Every day · 5:00 PM" */
  scheduleLabel: string;
  recipients: string[];
  formats: ReportFormat[];
  icon: "chart" | "file" | "users" | "mail";
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: "sent" | "failed" | null;
  /** The owning module's own settings (its page reads them back). */
  meta?: Record<string, unknown>;
}

export type ScheduleInput = Pick<ReportScheduleEntry, "name" | "reportId" | "filters" | "frequency" | "recipients" | "formats"> & { id?: string };

export interface SavedReport {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  /** A library report with remembered filters… */
  reportId: string;
  filters: FilterValues;
  /** …or a custom report built in the builder. */
  spec: BuilderSpec | null;
  createdAt: string;
  lastRunAt: string | null;
}

export interface SharedReport {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  name: string;
  reportId: string;
  filters: FilterValues;
  sharedBy: string;
  sharedByRole: string;
  sharedWith: string[];
  sharedAt: string;
}

export interface DownloadRecord {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  fileName: string;
  reportId: string;
  filters: FilterValues;
  format: ReportFormat;
  sizeBytes: number;
  at: string;
}

export interface PackSection {
  id: "attendance" | "exams" | "fees" | "staff" | "attention" | "enrolment" | "syllabus" | "collection" | "houses" | "workload";
  label: string;
  reportId: string | null;
  included: boolean;
  /** One line on what the part shows. */
  description?: string;
}

/** What "Edit contents" saves. */
export interface PackEdit {
  title: string;
  /** A short note printed on the cover page. */
  note: string;
  /** Section ids in print order. */
  order: string[];
  included: string[];
}

export interface MonthlyPack {
  title: string;
  note: string;
  monthLabel: string;
  sections: PackSection[];
  scheduleId: string | null;
  scheduleLabel: string;
  recipients: string[];
}

/* ── Custom report builder ────────────────────────────────────────────── */

export type TopicId = "students" | "attendance" | "exams" | "fees" | "staff";
export type RuleOp = "lt" | "gt" | "eq" | "contains";
export type BuilderLayout = "table" | "chart" | "both";

export interface BuilderField {
  id: string;
  /** Plain name shown on screen. */
  label: string;
  topic: TopicId;
  type: ColumnType;
}

export interface BuilderRule {
  id: string;
  field: string;
  op: RuleOp;
  value: string;
}

export interface BuilderSpec {
  title: string;
  topics: TopicId[];
  /** In column order. */
  fields: string[];
  rules: BuilderRule[];
  layout: BuilderLayout;
  /** The number the chart shows. */
  chartField: string | null;
}

/** One person with every builder field filled (null = not applicable). */
export interface BuilderRecord {
  id: string;
  to: string;
  values: Record<string, ReportCell>;
}

export interface UnderstoodPart {
  key: string;
  label: string;
}

export type AskResult =
  | { kind: "reports"; query: string; reportIds: string[]; filters: FilterValues; understood: UnderstoodPart[] }
  | { kind: "builder"; query: string; spec: BuilderSpec; understood: UnderstoodPart[] }
  | { kind: "none"; query: string; understood: UnderstoodPart[] };

/* ── Certificates & letters ───────────────────────────────────────────── */

/** The school's own templates add their ids (`tpl-…`) to the built-in ones. */
export type BuiltInCertificate = "transfer" | "character" | "bonafide" | "fee-clearance" | "experience" | "volunteer";
export type CertificateType = BuiltInCertificate | (string & {});
export type CertificateLanguage = "en" | "ne";
export type CertificateAudience = "student" | "staff" | "parent";

/** A detail the person issuing types in, because the school doesn't keep it. */
export interface LetterInput {
  /** The placeholder name: `{key}` in the wording. */
  key: string;
  label: string;
  kind: "text" | "paragraph" | "date" | "choice";
  /** Choice only. */
  choices?: string[];
  required: boolean;
  hint?: string;
}

/** A certificate or letter layout: built in, or written by the school. */
export interface CertificateTemplate {
  /** The template id. */
  type: CertificateType;
  label: string;
  /** One line, shown in the template list. */
  description?: string;
  /** Number prefix: "TC" gives TC-2082-0001. */
  prefix: string;
  who: CertificateAudience;
  signatures: string[];
  /** Paragraphs with {field} placeholders. Nepali may be left empty. */
  body: Record<CertificateLanguage, string[]>;
  title: Record<CertificateLanguage, string>;
  /** Key into the letter icon set (components/reports/meta). */
  icon?: string;
  builtIn?: boolean;
  /** Drafts are not offered on Certificates & Letters. */
  status?: "active" | "draft";
  inputs?: LetterInput[];
  /** Starting switches when issuing. */
  defaults?: Pick<CertificateOptions, "photo" | "qr" | "signature">;
  updatedAt?: string;
  updatedBy?: string;
}

export interface TemplateSummary {
  template: CertificateTemplate;
  /** Issued this fiscal year. */
  issued: number;
  lastIssued: string | null;
  nextSerial: string;
  /** A built-in template whose wording the school changed. */
  edited: boolean;
}

export interface CertificatePerson {
  id: string;
  kind: "student" | "staff";
  name: string;
  detail: string;
  classId: string | null;
  photoUrl: string | null;
  /** Students only. */
  feesDue: number | null;
  fields: Record<string, string>;
}

export interface CertificateOptions {
  language: CertificateLanguage;
  photo: boolean;
  qr: boolean;
  signature: boolean;
  conduct: string;
  reason: string;
  /** Issue a transfer certificate even though fees are owed. */
  allowDues: boolean;
  /** Answers to the template's own questions. */
  inputs?: Record<string, string>;
}

export interface IssuedCertificate {
  /** The owning school (see types/tenancy). */
  schoolId?: string;
  id: string;
  serial: string;
  type: CertificateType;
  fiscalYear: number;
  personId: string;
  personName: string;
  detail: string;
  issuedOn: string;
  issuedBy: string;
  /** What was printed, so a reprint matches the original. */
  fields: Record<string, string>;
  options: CertificateOptions;
  reprints: number;
  /** The wording as printed, so a reprint matches even after the template changes. */
  template?: CertificateTemplate;
}

export interface CertificateOverview {
  counts: Record<CertificateType, number>;
  today: string;
  /** The serial the next document of each type will carry. */
  nextSerial: Record<CertificateType, string>;
}

/* ── School profile (letterhead) ──────────────────────────────────────── */

export interface SchoolDocumentProfile {
  name: string;
  tagline: string;
  /** Printed under the name when the letterhead shows them. */
  nameNe?: string;
  motto?: string;
  /** The details line the letterhead prints (else address · phone · email). */
  contactLine?: string;
  headerLayout?: "logo-left" | "logo-centre";
  footer?: string;
  stampImage?: string | null;
  address: string;
  phone: string;
  email: string;
  website: string;
  logoUrl: string | null;
  principal: string;
  signatures: { role: string; name: string; imageUrl?: string | null }[];
  /** Words around the stamp. */
  stamp: { top: string; bottom: string };
}
