/**
 * Platform billing seed. "Today" is 26 Nov 2025 (the demo's day); the fiscal
 * year 2082/83 runs Shrawan–Ashadh (17 Jul 2025 – 16 Jul 2026). The four demo
 * tenants are real schools; the rest are billing-only customers.
 */
import { rs } from "@/lib/finance/money";
import { addDays, periodEndFor } from "@/lib/billing/dates";
import { monthlyFromYearly } from "@/lib/billing/pricing";
import { ANNAPURNA_ID, EVEREST_ID, HIMALAYAN_ID, SUNRISE_ID } from "@/lib/tenancy/ids";
import { MODULE_KEYS, type ModuleKey } from "@/types/tenancy";
import type {
  AddOn, BillingCustomer, BillingCycle, BillingSettings, Plan, Subscription, SubscriptionStatus, UsageSnapshot,
} from "@/types/billing";
import { UNLIMITED } from "@/types/billing";

export const BILLING_TODAY = "2025-11-26";
export const FISCAL_YEAR = { label: "2082/83", from: "2025-07-17", to: "2026-07-16" };
/** Months of the fiscal year, each starting about the 17th of an English month. */
export const FISCAL_MONTHS = ["Shrawan", "Bhadra", "Ashwin", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra", "Baisakh", "Jestha", "Ashadh"];

const CORE: ModuleKey[] = ["dashboard", "students", "teachers", "attendance", "finance", "communication", "users", "settings"];
const STANDARD: ModuleKey[] = [...CORE, "timetable", "exams", "reports"];
const ALL = [...MODULE_KEYS];
const UPDATED = "2025-07-01T09:00:00";
const EXTRA_STUDENT = rs(60);

export const SEED_PLANS: Plan[] = [
  {
    id: "plan-starter", code: "STARTER", name: "Starter", tagline: "The essentials for a small school.", status: "active", sortOrder: 1, trialDays: 30, updatedAt: UPDATED,
    pricing: { model: "flat-plus-per-student", yearlyPrice: rs(18_000), monthlyPrice: monthlyFromYearly(rs(18_000)), perStudentPrice: EXTRA_STUDENT, includedStudents: 300 },
    modules: CORE, excludedFeatures: ["communication.campaigns", "reports.builder"],
    limits: { students: 300, staff: 30, smsPerMonth: 2_000, storageGb: 5 },
    features: { brandedParentApp: false, aiAssistant: false, attendanceDevices: false, advancedReports: false, prioritySupport: false },
  },
  {
    id: "plan-standard", code: "STANDARD", name: "Standard", tagline: "Timetable, exams and reports for a growing school.", status: "active", sortOrder: 2, trialDays: 30, highlight: "Most popular", updatedAt: UPDATED,
    pricing: { model: "flat-plus-per-student", yearlyPrice: rs(45_000), monthlyPrice: monthlyFromYearly(rs(45_000)), perStudentPrice: EXTRA_STUDENT, includedStudents: 800 },
    modules: STANDARD, excludedFeatures: ["communication.campaigns", "reports.builder"],
    limits: { students: 800, staff: 80, smsPerMonth: 5_000, storageGb: 20 },
    features: { brandedParentApp: false, aiAssistant: false, attendanceDevices: false, advancedReports: false, prioritySupport: false },
  },
  {
    id: "plan-premium", code: "PREMIUM", name: "Premium", tagline: "Every module, the AI assistant and your own parent app.", status: "active", sortOrder: 3, trialDays: 30, updatedAt: UPDATED,
    pricing: { model: "flat-plus-per-student", yearlyPrice: rs(85_000), monthlyPrice: monthlyFromYearly(rs(85_000)), perStudentPrice: EXTRA_STUDENT, includedStudents: 1_500 },
    modules: ALL, excludedFeatures: [],
    limits: { students: 1_500, staff: 150, smsPerMonth: 12_000, storageGb: 50 },
    features: { brandedParentApp: true, aiAssistant: true, attendanceDevices: true, advancedReports: true, prioritySupport: false },
  },
  {
    id: "plan-enterprise", code: "ENTERPRISE", name: "Enterprise", tagline: "Large schools and groups, priced for you.", status: "hidden", sortOrder: 4, trialDays: 30, updatedAt: UPDATED,
    pricing: { model: "flat", yearlyPrice: null, includedStudents: UNLIMITED },
    modules: ALL, excludedFeatures: [],
    limits: { students: UNLIMITED, staff: UNLIMITED, smsPerMonth: UNLIMITED, storageGb: UNLIMITED, schoolsBranches: UNLIMITED },
    features: { brandedParentApp: true, aiAssistant: true, attendanceDevices: true, advancedReports: true, prioritySupport: true },
  },
];

export const SEED_ADD_ONS: AddOn[] = [
  { id: "addon-sms-10k", name: "SMS pack 10,000", type: "sms-pack", price: rs(3_500), unit: "pack", recurring: "one-time", status: "active", description: "10,000 SMS credits, used after the monthly allowance." },
  { id: "addon-storage-50", name: "Extra storage 50 GB", type: "storage", price: rs(6_000), unit: "50 GB", recurring: "yearly", status: "active", grants: { storageGb: 50 } },
  { id: "addon-extra-students", name: "Extra students", type: "extra-students", price: EXTRA_STUDENT, unit: "student", recurring: "yearly", status: "active", grants: { students: 1 }, description: "Raises the student limit; each place is charged per year." },
  { id: "addon-branded-app", name: "Branded parent app", type: "branded-app", price: rs(10_000), setupPrice: rs(25_000), unit: "school", recurring: "yearly", status: "active", description: "The school's own name and logo in the app stores." },
  { id: "addon-devices", name: "Attendance device integration", type: "device-integration", price: rs(15_000), unit: "school", recurring: "yearly", status: "active" },
  { id: "addon-onboarding", name: "Onboarding & training", type: "onboarding", price: rs(12_000), unit: "school", recurring: "one-time", status: "active" },
];

export const DEFAULT_BILLING_SETTINGS: BillingSettings = {
  vatRate: 13,
  invoicePrefix: "SOS",
  paymentTermsDays: 7,
  monthlyMarkup: 1.15,
  extraStudentPrice: EXTRA_STUDENT,
  dunning: { pastDueDays: 7, graceDays: 7, reminderDays: [-7, -1, 3, 10], autoSuspend: true },
  sellerName: "SchoolOS Pvt. Ltd.",
  sellerPan: "609876543",
  sellerAddress: "Jhamsikhel, Lalitpur 44600, Nepal",
  sellerEmail: "billing@schoolos.com.np",
  bankAccount: { bank: "Nabil Bank", name: "SchoolOS Pvt. Ltd.", number: "0101 0170 0XXX XX", branch: "Jhamsikhel" },
  renewalLeadDays: 15,
  schoolCanUpgrade: true,
  creditNotePrefix: "CN",
};

/* ── Customers and subscriptions ──────────────────────────────────────── */

interface SeedRow {
  id: string;
  name: string;
  district: string;
  contact: string;
  plan: "starter" | "standard" | "premium" | "enterprise";
  cycle?: BillingCycle;
  status: SubscriptionStatus;
  startedAt: string;
  /** Current period start (for trials: the trial's start). */
  period: string;
  trialEnds?: string;
  dueSince?: string;
  cancelledAt?: string;
  students: number;
  staff: number;
  sms: number;
  storage: number;
  addOns?: { addOnId: string; qty: number }[];
  percent?: number;
  priceOverride?: number;
  notes?: string;
  tenant?: boolean;
}

const ROWS: SeedRow[] = [
  // The demo tenants.
  { id: SUNRISE_ID, name: "Sunrise Academy", district: "Lalitpur", contact: "Dr. Ramesh Sharma", plan: "premium", status: "active", startedAt: "2021-04-14", period: "2025-04-14", students: 1245, staff: 92, sms: 7_400, storage: 31, tenant: true },
  { id: HIMALAYAN_ID, name: "Himalayan Secondary School", district: "Kathmandu", contact: "Sita Gurung", plan: "standard", status: "active", startedAt: "2023-05-14", period: "2025-05-14", students: 420, staff: 34, sms: 2_150, storage: 8, percent: 10, notes: "Loyalty discount agreed for 2025/26.", tenant: true },
  { id: EVEREST_ID, name: "Everest English School", district: "Bhaktapur", contact: "Nirmala Thapa", plan: "starter", status: "trial", startedAt: "2025-11-08", period: "2025-11-08", trialEnds: "2025-12-08", students: 160, staff: 14, sms: 420, storage: 1, tenant: true },
  { id: ANNAPURNA_ID, name: "Annapurna Valley School", district: "Kaski", contact: "Hari Poudel", plan: "standard", status: "suspended", startedAt: "2024-10-20", period: "2024-10-20", dueSince: "2025-10-20", students: 510, staff: 41, sms: 0, storage: 9, notes: "Suspended after the grace period. Renewal unpaid.", tenant: true },
  // Billing-only customers.
  { id: "sch_janapriya", name: "Janapriya Secondary School", district: "Kaski", contact: "Bishnu Adhikari", plan: "standard", status: "active", startedAt: "2022-12-20", period: "2024-12-20", students: 600, staff: 52, sms: 3_100, storage: 12 },
  { id: "sch_gyanodaya", name: "Gyanodaya Bal Batika", district: "Bhaktapur", contact: "Laxmi Prajapati", plan: "starter", status: "active", startedAt: "2023-01-05", period: "2025-01-05", students: 285, staff: 24, sms: 1_880, storage: 4 },
  { id: "sch_saraswati", name: "Shree Saraswati Secondary School", district: "Chitwan", contact: "Gopal Neupane", plan: "premium", status: "active", startedAt: "2025-07-20", period: "2025-07-20", students: 1_150, staff: 104, sms: 6_900, storage: 22, addOns: [{ addOnId: "addon-devices", qty: 1 }] },
  { id: "sch_bhanubhakta", name: "Bhanubhakta Memorial School", district: "Tanahun", contact: "Krishna Acharya", plan: "standard", cycle: "monthly", status: "active", startedAt: "2025-07-25", period: "2025-11-25", students: 520, staff: 40, sms: 2_600, storage: 6 },
  { id: "sch_kanchenjunga", name: "Kanchenjunga Boarding School", district: "Ilam", contact: "Pemba Sherpa", plan: "starter", status: "past-due", startedAt: "2022-11-22", period: "2024-11-22", dueSince: "2025-11-22", students: 220, staff: 21, sms: 1_200, storage: 3 },
  { id: "sch_lumbini", name: "Lumbini Vidya Mandir", district: "Rupandehi", contact: "Ram Prasad Yadav", plan: "standard", status: "past-due", startedAt: "2023-11-20", period: "2024-11-20", dueSince: "2025-11-20", students: 610, staff: 47, sms: 3_400, storage: 10 },
  { id: "sch_mechi", name: "Mechi English Academy", district: "Jhapa", contact: "Sunita Rai", plan: "starter", status: "grace", startedAt: "2023-11-16", period: "2024-11-16", dueSince: "2025-11-16", students: 230, staff: 19, sms: 900, storage: 2 },
  { id: "sch_siddhartha", name: "Siddhartha Shishu Sadan", district: "Kapilvastu", contact: "Mohan Chaudhary", plan: "starter", status: "cancelled", startedAt: "2023-09-30", period: "2024-09-30", cancelledAt: "2025-09-30", students: 140, staff: 12, sms: 0, storage: 1, notes: "Merged with another school." },
  { id: "sch_rapti", name: "Rapti Valley Academy", district: "Dang", contact: "Dipak Oli", plan: "standard", status: "cancelled", startedAt: "2022-08-15", period: "2024-08-15", cancelledAt: "2025-08-15", students: 450, staff: 36, sms: 0, storage: 5, notes: "Moved to another system." },
  { id: "sch_koshi", name: "Koshi Secondary School", district: "Sunsari", contact: "Anil Mandal", plan: "starter", status: "trial", startedAt: "2025-11-01", period: "2025-11-01", trialEnds: "2025-12-01", students: 150, staff: 15, sms: 380, storage: 1 },
  { id: "sch_gorkha", name: "Gorkha Jyoti Secondary School", district: "Gorkha", contact: "Bhim Gurung", plan: "standard", status: "trial", startedAt: "2025-11-17", period: "2025-11-17", trialEnds: "2025-12-17", students: 380, staff: 29, sms: 640, storage: 2 },
  { id: "sch_pathibhara", name: "Pathibhara Academy", district: "Taplejung", contact: "Tika Limbu", plan: "starter", status: "active", startedAt: "2025-08-01", period: "2025-08-01", students: 190, staff: 16, sms: 700, storage: 2 },
  { id: "sch_narayani", name: "Narayani Model School", district: "Chitwan", contact: "Rekha Shrestha", plan: "premium", status: "active", startedAt: "2022-09-01", period: "2025-09-01", students: 1_410, staff: 118, sms: 10_200, storage: 41, addOns: [{ addOnId: "addon-branded-app", qty: 1 }] },
  { id: "sch_shivapuri", name: "Shivapuri Secondary School", district: "Kathmandu", contact: "Kamal Basnet", plan: "enterprise", status: "active", startedAt: "2023-08-10", period: "2025-08-10", students: 2_600, staff: 210, sms: 18_400, storage: 96, priceOverride: 215_192, notes: "Three campuses on one contract." },
  { id: "sch_phewa", name: "Phewa Academy", district: "Kaski", contact: "Saraswati KC", plan: "standard", status: "active", startedAt: "2021-12-12", period: "2024-12-12", students: 620, staff: 58, sms: 4_300, storage: 14 },
  { id: "sch_makalu", name: "Makalu English School", district: "Sankhuwasabha", contact: "Ang Dorje Sherpa", plan: "starter", status: "active", startedAt: "2025-03-01", period: "2025-03-01", students: 220, staff: 20, sms: 1_100, storage: 3 },
  { id: "sch_bagmati", name: "Bagmati Boarding School", district: "Lalitpur", contact: "Prakash Maharjan", plan: "premium", cycle: "monthly", status: "active", startedAt: "2023-02-05", period: "2025-11-05", students: 980, staff: 76, sms: 5_200, storage: 19 },
  { id: "sch_karnali", name: "Karnali Vidyashram", district: "Surkhet", contact: "Dhan Bahadur Shahi", plan: "starter", status: "active", startedAt: "2025-10-10", period: "2025-10-10", students: 210, staff: 18, sms: 520, storage: 1 },
  { id: "sch_tilottama", name: "Tilottama Secondary School", district: "Rupandehi", contact: "Usha Pandey", plan: "standard", status: "active", startedAt: "2022-07-20", period: "2025-07-20", students: 610, staff: 55, sms: 3_900, storage: 23, addOns: [{ addOnId: "addon-storage-50", qty: 1 }] },
];

const phone = (i: number) => `98${String(41_000_000 + i * 731_337).slice(0, 8)}`;

export const SEED_CUSTOMERS: BillingCustomer[] = ROWS.map((r, i) => ({ schoolId: r.id, name: r.name, district: r.district, contactName: r.contact, contactPhone: phone(i), tenant: !!r.tenant }));

const planOf = (key: SeedRow["plan"]) => SEED_PLANS.find((p) => p.id === `plan-${key}`)!;

export const SEED_SUBSCRIPTIONS: Subscription[] = ROWS.map((r, i) => {
  const cycle = r.cycle ?? "yearly";
  const trial = r.status === "trial";
  const periodEnd = trial ? r.trialEnds! : periodEndFor(r.period, cycle);
  const plan = planOf(r.plan);
  const history: Subscription["history"] = [
    { id: `sev-${i}-1`, at: `${r.startedAt}T10:00:00`, type: "created", text: trial ? `Trial of ${plan.name} started` : `Subscribed to ${plan.name}, ${cycle}`, by: "Platform Owner" },
  ];
  if (r.percent) history.push({ id: `sev-${i}-2`, at: `${r.period}T10:05:00`, type: "discount-applied", text: `${r.percent}% discount applied`, by: "Platform Owner" });
  if (r.status === "suspended") history.push({ id: `sev-${i}-3`, at: `${addDays(r.dueSince!, 14)}T09:00:00`, type: "suspended", text: "Suspended: renewal unpaid after the grace period", by: "Billing automation" });
  if (r.cancelledAt) history.push({ id: `sev-${i}-4`, at: `${r.cancelledAt}T09:00:00`, type: "status-changed", text: "Cancelled at the end of the period", by: "Platform Owner" });
  return {
    id: `sub-${String(i + 1).padStart(3, "0")}`,
    schoolId: r.id,
    planId: plan.id,
    cycle,
    status: r.status,
    startedAt: `${r.startedAt}T10:00:00`,
    currentPeriodStart: r.period,
    currentPeriodEnd: periodEnd,
    ...(trial && { trialEndsAt: r.trialEnds }),
    ...(r.dueSince && { dueSince: r.dueSince }),
    ...(r.cancelledAt && { cancelledAt: `${r.cancelledAt}T09:00:00` }),
    autoRenew: r.status !== "cancelled",
    addOns: r.addOns ?? [],
    discount: r.percent ? { percent: r.percent } : {},
    ...(r.priceOverride && { priceOverride: rs(r.priceOverride) }),
    notes: r.notes ?? "",
    history,
  };
});

export const SEED_USAGE: UsageSnapshot[] = ROWS.map((r) => ({ schoolId: r.id, date: BILLING_TODAY, students: r.students, staff: r.staff, smsUsed: r.sms, storageUsedGb: r.storage }));

export const PREVIOUS_FISCAL_YEAR = { label: "2081/82", from: "2024-07-16", to: "2025-07-16" };

/** The seed's rows, for the ledger (mocks/billingLedger). */
export const SEED_ROWS = ROWS;
export { planOf as seedPlanOf, EXTRA_STUDENT as SEED_EXTRA_STUDENT };
