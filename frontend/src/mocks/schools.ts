/**
 * The demo tenants: plans, schools and the profile each mock generator seeds a
 * school from. Sunrise's profile reproduces the single-school demo exactly;
 * the other schools use different names so a leak is easy to spot.
 */
import { currentSchoolId } from "@/lib/tenancy/context";
import { ANNAPURNA_ID, EVEREST_ID, HIMALAYAN_ID, idTag, SUNRISE_ID } from "@/lib/tenancy/ids";
import { MODULE_KEYS, type Plan, type School, type SchoolId } from "@/types/tenancy";
import type { SchoolTemplates } from "@/mocks/platform";

/* ── Plans and schools ────────────────────────────────────────────────── */

const ALL = [...MODULE_KEYS];

export const DEMO_PLANS: Plan[] = [
  { id: "plan-premium", name: "Premium", modules: ALL, excludedFeatures: [], limits: { students: 1500, staff: 150, smsPerMonth: 25_000, storageMb: 51_200 }, priceNpr: 18_000 },
  { id: "plan-standard", name: "Standard", modules: ALL, excludedFeatures: ["communication.campaigns", "reports.builder"], limits: { students: 500, staff: 60, smsPerMonth: 10_000, storageMb: 20_480 }, priceNpr: 9_000 },
  { id: "plan-trial", name: "Trial", modules: ["dashboard", "students", "teachers", "attendance", "finance", "communication", "users", "settings"], excludedFeatures: [], limits: { students: 200, staff: 25, smsPerMonth: 2_000, storageMb: 5_120 }, priceNpr: 0 },
];

const school = (plan: Plan, s: Omit<School, "planId" | "enabledModules" | "excludedFeatures" | "limits" | "timezone" | "createdBy">): School => ({
  ...s,
  planId: plan.id,
  enabledModules: [...plan.modules],
  excludedFeatures: [...plan.excludedFeatures],
  limits: { ...plan.limits },
  timezone: "Asia/Kathmandu",
  createdBy: "Platform Owner",
});

export const DEMO_SCHOOLS: School[] = [
  school(DEMO_PLANS[0], { id: SUNRISE_ID, slug: "sunrise", code: "SUN01", name: "Sunrise Academy", shortName: "Sunrise", status: "active", createdAt: "2021-04-01T09:00:00" }),
  school(DEMO_PLANS[1], { id: HIMALAYAN_ID, slug: "himalayan", code: "HIM02", name: "Himalayan Secondary School", shortName: "Himalayan", status: "active", createdAt: "2023-05-14T10:00:00" }),
  // The trial ends 12 days after the demo's "today" (26 Nov 2025).
  school(DEMO_PLANS[2], { id: EVEREST_ID, slug: "everest", code: "EVE03", name: "Everest English School", shortName: "Everest", status: "trial", createdAt: "2025-11-08T11:00:00", trialEndsAt: "2025-12-08" }),
  // Suspended, to show what its people see after signing in.
  school(DEMO_PLANS[1], { id: ANNAPURNA_ID, slug: "annapurna", code: "ANN04", name: "Annapurna Valley School", shortName: "Annapurna", status: "suspended", createdAt: "2024-02-01T10:00:00" }),
];

/* ── Seed profiles ────────────────────────────────────────────────────── */

export interface SeedPerson {
  id: string;
  name: string;
  email: string;
}

export interface SeedProfile {
  schoolId: SchoolId;
  /** The design school: its pinned names and figures apply. */
  pinned: boolean;
  /** A newly created school: no records yet. */
  empty: boolean;
  /** Keeps record ids unique across schools ("" for Sunrise). */
  tag: string;
  schoolName: string;
  shortName: string;
  /** "sunrise.edu.np" */
  domain: string;
  city: string;
  sectionLetters: string[];
  /** On the attendance roster. */
  students: number;
  /** With a full student profile. */
  profiledStudents: number;
  teachers: number;
  principal: SeedPerson;
  /** The second School Admin (Sunrise) or the school's School Admin. */
  schoolAdmin: SeedPerson;
  accountant: SeedPerson;
  cashier: SeedPerson;
  boyNames: string[];
  girlNames: string[];
  surnames: string[];
  fatherNames: string[];
  motherNames: string[];
  teacherMale: string[];
  teacherFemale: string[];
  teacherSurnames: string[];
  officeStaff: string[];
  admins: string[];
  /** A school created from the platform: its own copy of the templates. */
  templates?: SchoolTemplates;
  studentUsernameStyle: "name" | "admission";
  /** A parent's number here that a parent at another school also uses (demo). */
  sharedPhone?: string;
  /** Without records, but its School Admin has been signing in already. */
  settled?: boolean;
}

const split = (names: string) => names.split(",").map((n) => n.trim());

const people = (tag: string, domain: string, names: { principal: string; admin: string; accountant: string; cashier: string }) => {
  const id = (role: string) => (tag ? `u-${tag}-${role}` : `u-${role}`);
  const mail = (name: string) => `${name.replace(/^Dr\.\s*/, "").toLowerCase().replace(/[^a-z]+/g, ".").replace(/\.$/, "")}@${domain}`;
  return {
    principal: { id: id("principal"), name: names.principal, email: `principal@${domain}` },
    schoolAdmin: { id: id("admin-2"), name: names.admin, email: mail(names.admin) },
    accountant: { id: id("accountant"), name: names.accountant, email: mail(names.accountant) },
    cashier: { id: id("cashier"), name: names.cashier, email: mail(names.cashier) },
  };
};

const SUNRISE: SeedProfile = {
  schoolId: SUNRISE_ID,
  pinned: true,
  empty: false,
  tag: "",
  schoolName: "Sunrise Academy",
  shortName: "Sunrise",
  domain: "sunrise.edu.np",
  city: "Lalitpur",
  sectionLetters: ["A", "B", "C"],
  studentUsernameStyle: "name",
  students: 1245,
  profiledStudents: 60,
  teachers: 68,
  ...people("", "sunrise.edu.np", { principal: "Dr. Ramesh Sharma", admin: "Prakash Adhikari", accountant: "Sagar Shah", cashier: "Anita K." }),
  boyNames: split("Aarav,Rohan,Vivaan,Aryan,Sujan,Kunal,Vivek,Bibek,Prakash,Nabin,Suman,Anish,Pratik,Saurav,Ayush,Rajan,Kiran,Nischal,Sandesh,Bishal"),
  girlNames: split("Diya,Saanvi,Meera,Anika,Anita,Riya,Sita,Priya,Sneha,Pooja,Aastha,Sabina,Kritika,Nisha,Puja,Asmita,Sarita,Binita,Rachana,Srijana"),
  surnames: split("Sharma,Thapa,Karki,Gupta,Singh,Joshi,Lama,Rai,Shrestha,Adhikari,Gurung,Magar,Pandey,Bhandari,Khadka,Basnet,Poudel,Maharjan,Tamang,KC"),
  fatherNames: split("Ramesh,Hari,Rajesh,Suresh,Dinesh,Krishna,Gopal,Bikash,Mohan,Shyam"),
  motherNames: split("Sita,Sunita,Anita,Gita,Radha,Kamala,Laxmi,Sarita,Maya,Bina"),
  teacherMale: split("Ramesh,Krishna,Gopal,Dinesh,Suresh,Prakash,Nabin,Kiran,Bishal,Sagar,Anil,Manoj,Bijay,Dipesh,Santosh,Umesh,Roshan,Bimal,Kamal,Tek"),
  teacherFemale: split("Sunita,Gita,Sarita,Kamala,Laxmi,Bina,Sabina,Kritika,Nisha,Asmita,Binita,Rachana,Srijana,Manisha,Sangita,Rekha,Sarala,Muna,Durga,Januka"),
  teacherSurnames: split("Shrestha,Joshi,Lama,Pandey,Bhandari,Khadka,Basnet,Poudel,Maharjan,Tamang,Magar,Bhattarai,Ghimire,Dahal,Neupane,Acharya,Koirala,Subedi,Rana,Oli"),
  officeStaff: split(
    "Indira Shahi,Sabina Maharjan,Gopal Rana,Muna Shrestha,Dipesh Lama,Rekha Thapa,Santosh KC,Sarala Joshi,Umesh Dahal,Durga Basnet,Roshan Oli,Januka Poudel,Bimal Khadka,Sangita Rai,Kamal Ghimire,Manisha Subedi,Tek Bhattarai,Laxmi Tamang,Anil Koirala,Bina Neupane,Manoj Acharya,Gita Pandey,Bijay Magar,Asmita Bhandari,Kiran Shahi,Nisha Gautam,Suresh Bista,Radha Regmi,Dinesh Panta,Maya Sunar",
  ),
  admins: split("Sunita Adhikari,Anita Karki,Meera Joshi,Rajan KC,Binita Gurung"),
};

const HIMALAYAN: SeedProfile = {
  schoolId: HIMALAYAN_ID,
  pinned: false,
  empty: false,
  tag: "h",
  schoolName: "Himalayan Secondary School",
  shortName: "Himalayan",
  domain: "himalayan.edu.np",
  city: "Pokhara",
  sectionLetters: ["A"],
  studentUsernameStyle: "admission",
  sharedPhone: "9841000001",
  students: 420,
  profiledStudents: 40,
  teachers: 24,
  ...people("h", "himalayan.edu.np", { principal: "Dr. Kalpana Sherpa", admin: "Nirmal Chaudhary", accountant: "Hemanta Regmi", cashier: "Pemba Yadav" }),
  boyNames: split("Tenzing,Pemba,Dorje,Ashok,Yubraj,Lokendra,Ishan,Samir,Utsav,Prabin,Niraj,Sudip,Amrit,Hemant,Rabin,Sulav"),
  girlNames: split("Dolma,Yangzum,Ichha,Smriti,Trishna,Alisha,Bipana,Elina,Manju,Pratima,Shristi,Unisha,Yamuna,Kopila,Mingma,Rojina"),
  surnames: split("Sherpa,Chaudhary,Yadav,Limbu,Pokharel,Regmi,Bista,Pant,Shakya,Tuladhar,Manandhar,Rijal,Dhakal,Kunwar"),
  fatherNames: split("Ang,Mahesh,Devraj,Tulsi,Nirmal,Padam,Lal,Chandra"),
  motherNames: split("Phurba,Indu,Tika,Menuka,Goma,Sushila,Parbati,Yasoda"),
  teacherMale: split("Ashok,Yubraj,Lokendra,Devraj,Mahesh,Padam,Nirmal,Tulsi,Hemant,Sudip,Amrit,Chandra"),
  teacherFemale: split("Indu,Tika,Menuka,Goma,Sushila,Parbati,Yasoda,Smriti,Manju,Pratima,Kopila,Elina"),
  teacherSurnames: split("Sherpa,Chaudhary,Yadav,Limbu,Pokharel,Regmi,Bista,Pant,Shakya,Tuladhar,Manandhar,Rijal,Dhakal,Kunwar"),
  officeStaff: split("Menuka Bista,Padam Limbu,Goma Shakya,Tulsi Dhakal,Yasoda Pant,Lal Kunwar,Tika Rijal,Chandra Pokharel"),
  admins: split("Sushila Manandhar,Devraj Pant,Parbati Tuladhar,Mahesh Dhakal,Indu Kunwar"),
};

const EVEREST: SeedProfile = {
  schoolId: EVEREST_ID,
  pinned: false,
  empty: false,
  tag: "e",
  schoolName: "Everest English School",
  shortName: "Everest",
  domain: "everest.edu.np",
  city: "Biratnagar",
  sectionLetters: ["A"],
  studentUsernameStyle: "name",
  students: 160,
  profiledStudents: 30,
  teachers: 10,
  ...people("e", "everest.edu.np", { principal: "Dr. Bhola Gautam", admin: "Rupa Aryal", accountant: "Narayan Baral", cashier: "Sharmila Kafle" }),
  boyNames: split("Arbin,Diwas,Gaurav,Kushal,Milan,Nikesh,Ojash,Pranish,Sworup,Yogesh,Bikalpa,Rojan"),
  girlNames: split("Aarushi,Deepika,Garima,Jyoti,Karuna,Nirjala,Ojaswi,Pallavi,Shreeya,Sworupa,Barsha,Rubina"),
  surnames: split("Gautam,Aryal,Baral,Kafle,Lamichhane,Mainali,Pathak,Sapkota,Thakuri,Wagle,Bajracharya,Chhetri"),
  fatherNames: split("Bhola,Narayan,Keshav,Yadu,Gyanendra,Basu"),
  motherNames: split("Rupa,Sharmila,Ambika,Dipa,Kabita,Nirmala"),
  teacherMale: split("Keshav,Yadu,Gyanendra,Basu,Milan,Gaurav,Yogesh,Kushal"),
  teacherFemale: split("Ambika,Dipa,Kabita,Nirmala,Garima,Jyoti,Karuna,Pallavi"),
  teacherSurnames: split("Gautam,Aryal,Baral,Kafle,Lamichhane,Mainali,Pathak,Sapkota,Thakuri,Wagle,Bajracharya,Chhetri"),
  officeStaff: split("Ambika Wagle,Basu Pathak,Dipa Thakuri,Yadu Mainali,Nirmala Sapkota,Keshav Bajracharya"),
  admins: split("Kabita Sapkota,Keshav Lamichhane,Nirmala Chhetri,Gyanendra Bajracharya,Pallavi Baral"),
};

const profiles = new Map<SchoolId, SeedProfile>([SUNRISE, HIMALAYAN, EVEREST].map((p) => [p.schoolId, p]));

registerEmptySchool({
  schoolId: ANNAPURNA_ID, name: "Annapurna Valley School", shortName: "Annapurna", slug: "annapurna",
  adminName: "Keshari Thakali", adminEmail: "keshari.thakali@annapurna.edu.np", templates: undefined,
  settled: true,
});

/** A school created from the platform starts with no records, only its School Admin. */
export function registerEmptySchool(input: { schoolId: SchoolId; name: string; shortName: string; slug: string; adminName: string; adminEmail: string; templates?: SchoolTemplates; settled?: boolean }) {
  const tag = idTag(input.schoolId);
  const admin = { id: `u-${tag}-admin`, name: input.adminName, email: input.adminEmail };
  profiles.set(input.schoolId, {
    ...EVEREST,
    schoolId: input.schoolId,
    empty: true,
    tag,
    schoolName: input.name,
    shortName: input.shortName,
    domain: `${input.slug}.edu.np`,
    city: "Kathmandu",
    sectionLetters: ["A"],
    studentUsernameStyle: "name",
    sharedPhone: undefined,
    students: 0,
    profiledStudents: 0,
    teachers: 0,
    principal: admin,
    schoolAdmin: admin,
    accountant: admin,
    cashier: admin,
    officeStaff: [],
    admins: [],
    templates: input.templates && structuredClone(input.templates),
    settled: input.settled,
  });
}

export function profileOf(schoolId: SchoolId): SeedProfile {
  const profile = profiles.get(schoolId);
  if (!profile) throw new Error(`No school ${schoolId}.`);
  return profile;
}


/** The profile of the school being worked in. */
export const seedProfile = () => profileOf(currentSchoolId());

/** A section the design names ("c9-B"), or the nearest one this school has. */
export function seedSection(sectionId: string): string {
  const [cls, letter] = sectionId.split("-");
  const letters = seedProfile().sectionLetters;
  return `${cls}-${letters.includes(letter) ? letter : letters[letters.length - 1]}`;
}

/** A pinned figure scaled to this school's size. */
export function seedScale(sunriseFigure: number): number {
  const p = seedProfile();
  return p.pinned ? sunriseFigure : Math.round((sunriseFigure * p.students) / SUNRISE.students);
}

/** The principal's id in the Communication directory. */
export const principalContactId = () => {
  const { tag } = seedProfile();
  return tag ? `staff-${tag}-principal` : "staff-principal";
};

/* ── Names inside seed text ───────────────────────────────────────────── */

/** People the design school's seed text names. */
const DESIGN_PEOPLE = [
  "Bikash Rai", "Anita Karki", "Rohan Thapa", "Suman Rai", "Shova Sharma", "Priya Sharma", "Amit Verma", "Neha Gupta", "Sandeep Kumar",
  "Bikash Adhikari", "Aarav Sharma", "Aarav Thapa", "Diya Thapa", "Rohan Karki",
];

const stand = new Map<string, string>();

/** The design's name for someone, or this school's stand-in for it. */
export function seedPerson(design: string): string {
  const p = seedProfile();
  if (p.pinned) return design;
  const key = `${p.schoolId}|${design}`;
  let name = stand.get(key);
  if (!name) {
    const n = Math.max(0, DESIGN_PEOPLE.indexOf(design));
    stand.set(key, (name = `${p.teacherFemale[n % p.teacherFemale.length]} ${p.teacherSurnames[(n * 5 + 2) % p.teacherSurnames.length]}`));
  }
  return name;
}

function localiseText(text: string, p: SeedProfile): string {
  let out = text
    .replace(/Sunrise Academy/g, p.schoolName)
    .replace(/sunrise\.edu\.np/g, p.domain)
    .replace(/Dr\. Ramesh Sharma/g, p.principal.name)
    .replace(/Anita K\./g, p.cashier.name)
    .replace(/\bSUNRISE\b/g, p.shortName.toUpperCase())
    .replace(/\bSunrise\b/g, p.shortName);
  for (const name of DESIGN_PEOPLE) if (out.includes(name)) out = out.split(name).join(seedPerson(name));
  return out;
}

/** A copy of seed data in the current school's names. The design school's is returned as it is. */
export function localise<T>(value: T): T {
  const p = seedProfile();
  if (p.pinned) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return localiseText(v, p);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}
