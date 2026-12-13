/**
 * Certificates and letters: templates, field filling, serial numbers (one
 * sequence per type per fiscal year) and the QR payload. Pure.
 */
import { fiscalYearOf } from "@/lib/settings/fiscal";
import type { CertificateAudience, CertificateTemplate, CertificateType, IssuedCertificate, LetterInput } from "@/types/reports";

export type { CertificateTemplate };

export const CERTIFICATES: CertificateTemplate[] = [
  {
    type: "transfer",
    icon: "file-text",
    description: "For a student leaving the school.",
    builtIn: true,
    label: "Transfer Certificate",
    prefix: "TC",
    who: "student",
    signatures: ["Class Teacher", "Principal"],
    title: { en: "Transfer Certificate", ne: "स्थानान्तरण प्रमाणपत्र" },
    body: {
      en: [
        "This is to certify that Mr. / Ms. {name}, son / daughter of {father} and {mother}, was a student of this school.",
        "Date of birth: {dob}    Admission date: {admitted}",
        "Class last studied: {class}    Conduct: {conduct}",
        "Reason for leaving: {reason}",
        "We wish him / her all the best for the future.",
      ],
      ne: [
        "प्रमाणित गरिन्छ कि श्री / सुश्री {name}, {father} र {mother} का छोरा / छोरी, यस विद्यालयका विद्यार्थी हुनुहुन्थ्यो।",
        "जन्म मिति: {dob}    भर्ना मिति: {admitted}",
        "अन्तिम अध्ययन कक्षा: {class}    आचरण: {conduct}",
        "विद्यालय छोड्नुको कारण: {reason}",
        "उहाँको उज्ज्वल भविष्यको कामना गर्दछौं।",
      ],
    },
  },
  {
    type: "character",
    icon: "award",
    description: "Confirms a student's conduct.",
    builtIn: true,
    label: "Character Certificate",
    prefix: "CC",
    who: "student",
    signatures: ["Class Teacher", "Principal"],
    title: { en: "Character Certificate", ne: "चारित्रिक प्रमाणपत्र" },
    body: {
      en: [
        "This is to certify that Mr. / Ms. {name}, son / daughter of {father} and {mother}, has studied at this school since {admitted} and is in {class}.",
        "During this time his / her conduct has been {conduct}.",
        "We wish him / her every success.",
      ],
      ne: [
        "प्रमाणित गरिन्छ कि श्री / सुश्री {name}, {father} र {mother} का छोरा / छोरी, {admitted} देखि यस विद्यालयमा अध्ययनरत हुनुहुन्छ र हाल {class} मा पढ्नुहुन्छ।",
        "यस अवधिमा उहाँको आचरण {conduct} रहेको छ।",
        "उहाँको सफलताको कामना गर्दछौं।",
      ],
    },
  },
  {
    type: "bonafide",
    icon: "mail",
    description: "Proof that a student studies here.",
    builtIn: true,
    label: "Bonafide Letter",
    prefix: "BL",
    who: "student",
    signatures: ["Principal"],
    title: { en: "Bonafide Letter", ne: "अध्ययनरत प्रमाणपत्र" },
    body: {
      en: [
        "To whom it may concern,",
        "This is to certify that {name} (roll {roll}) is a bonafide student of {class} at this school in the academic year {session}.",
        "Date of birth: {dob}",
        "This letter is issued on request.",
      ],
      ne: [
        "जो जससँग सम्बन्धित छ,",
        "प्रमाणित गरिन्छ कि {name} (क्रम संख्या {roll}) शैक्षिक सत्र {session} मा यस विद्यालयको {class} मा अध्ययनरत हुनुहुन्छ।",
        "जन्म मिति: {dob}",
        "अनुरोध बमोजिम यो पत्र जारी गरिएको छ।",
      ],
    },
  },
  {
    type: "fee-clearance",
    icon: "badge-check",
    description: "A student's fee position on a date.",
    builtIn: true,
    label: "Fee Clearance",
    prefix: "FC",
    who: "student",
    signatures: ["Accountant", "Principal"],
    title: { en: "Fee Clearance Certificate", ne: "शुल्क चुक्ता प्रमाणपत्र" },
    body: {
      en: ["This is to certify that {name} of {class} (roll {roll}), son / daughter of {father}, has the following fee position on {date}:", "Amount due: {due}", "Status: {feeStatus}"],
      ne: ["प्रमाणित गरिन्छ कि {class} (क्रम संख्या {roll}) का {name}, {father} का छोरा / छोरी, को {date} सम्मको शुल्क विवरण यस प्रकार छ:", "बाँकी रकम: {due}", "अवस्था: {feeStatus}"],
    },
  },
  {
    type: "experience",
    icon: "briefcase",
    description: "For staff who worked at the school.",
    builtIn: true,
    label: "Staff Experience Letter",
    prefix: "EL",
    who: "staff",
    signatures: ["Principal"],
    title: { en: "Experience Letter", ne: "अनुभव प्रमाणपत्र" },
    body: {
      en: [
        "To whom it may concern,",
        "This is to certify that {name} has worked at this school as {designation} in the {department} department since {joined}.",
        "His / her conduct has been {conduct}.",
        "We wish him / her success in all future work.",
      ],
      ne: [
        "जो जससँग सम्बन्धित छ,",
        "प्रमाणित गरिन्छ कि {name} ले {joined} देखि यस विद्यालयको {department} विभागमा {designation} पदमा काम गर्नुभएको छ।",
        "उहाँको आचरण {conduct} रहेको छ।",
        "उहाँको आगामी कार्यको सफलताको कामना गर्दछौं।",
      ],
    },
  },
  {
    // Printed from Parents › Volunteers (not listed on the Certificates page).
    type: "volunteer",
    icon: "heart",
    description: "Thanks a parent volunteer.",
    builtIn: true,
    label: "Volunteer Appreciation",
    prefix: "VA",
    who: "parent",
    signatures: ["Principal"],
    title: { en: "Certificate of Appreciation", ne: "कदरपत्र" },
    body: {
      en: [
        "This certificate is presented to {name} with our thanks for volunteering {hours} hours at the school in {year}.",
        "Your time and care made our events possible and our children's school days richer.",
      ],
      ne: ["विद्यालयमा {year} मा {hours} घण्टा स्वयंसेवा गर्नुभएकोमा {name} लाई यो कदरपत्र सधन्यवाद प्रदान गरिन्छ।", "तपाईंको समय र सहयोगले हाम्रा कार्यक्रम सफल भए।"],
    },
  },
];

export const templateOf = (type: CertificateType) => CERTIFICATES.find((c) => c.type === type) ?? CERTIFICATES[0];

/* ── Ready-made letters (starting points for a new template) ──────────── */

export interface LetterStarter {
  id: string;
  template: Omit<CertificateTemplate, "type" | "builtIn">;
}

const q = (key: string, label: string, kind: LetterInput["kind"], required = true, extra: Partial<LetterInput> = {}): LetterInput => ({ key, label, kind, required, ...extra });

export const LETTER_STARTERS: LetterStarter[] = [
  {
    id: "recommendation",
    template: {
      label: "Recommendation Letter",
      description: "Recommends a student for admission, a scholarship or a programme.",
      prefix: "RL",
      who: "student",
      icon: "star",
      signatures: ["Principal"],
      title: { en: "Letter of Recommendation", ne: "सिफारिस पत्र" },
      body: {
        en: [
          "To whom it may concern,",
          "It is my pleasure to recommend {title} {name}, who has studied at {school} since {admitted} and is now in {class}.",
          "{heSheCap} has shown {strengths}. Throughout this time {hisHer} conduct has been {conduct}.",
          "I recommend {himHer} without reservation for {purpose}.",
          "Please feel free to contact the school for any further information.",
        ],
        ne: [
          "जो जससँग सम्बन्धित छ,",
          "{admitted} देखि {school} मा अध्ययनरत र हाल {class} मा पढ्ने {name} लाई सिफारिस गर्न पाउँदा खुसी लागेको छ।",
          "उहाँले {strengths} देखाउनुभएको छ र उहाँको आचरण {conduct} रहेको छ।",
          "उहाँलाई {purpose} का लागि सिफारिस गर्दछु।",
        ],
      },
      inputs: [q("purpose", "Recommended for", "text", true, { hint: "e.g. admission to +2 Science at a college" }), q("strengths", "Strengths to mention", "paragraph", true, { hint: "e.g. strong results in Science and leadership in the eco club" })],
      defaults: { photo: false, qr: true, signature: true },
    },
  },
  {
    id: "relieving",
    template: {
      label: "Relieving Letter",
      description: "Accepts a staff member's resignation and relieves them.",
      prefix: "RV",
      who: "staff",
      icon: "handshake",
      signatures: ["Principal"],
      title: { en: "Relieving Letter", ne: "कार्यमुक्त पत्र" },
      body: {
        en: [
          "Dear {name},",
          "This is to acknowledge your resignation letter dated {resignedOn}. Your resignation from the post of {designation} in the {department} department has been accepted.",
          "You are relieved of your duties at the close of work on {lastDay}. All school property and records in your care have been handed over.",
          "We thank you for your service since {joined} and wish you every success.",
        ],
        ne: [
          "प्रिय {name},",
          "{resignedOn} मितिको तपाईंको राजीनामा पत्र प्राप्त भयो। {department} विभागको {designation} पदबाट तपाईंको राजीनामा स्वीकृत गरिएको छ।",
          "तपाईंलाई {lastDay} को कार्यालय समय पछि कार्यमुक्त गरिएको छ।",
          "{joined} देखिको सेवाका लागि धन्यवाद, तपाईंको सफलताको कामना गर्दछौं।",
        ],
      },
      inputs: [q("resignedOn", "Resignation letter date", "date"), q("lastDay", "Last working day", "date")],
      defaults: { photo: false, qr: true, signature: true },
    },
  },
  {
    id: "achievement",
    template: {
      label: "Certificate of Achievement",
      description: "Awards a student for a competition, event or result.",
      prefix: "CA",
      who: "student",
      icon: "trophy",
      signatures: ["Class Teacher", "Principal"],
      title: { en: "Certificate of Achievement", ne: "उपलब्धि प्रमाणपत्र" },
      body: {
        en: ["This certificate is proudly presented to", "{name} of {class}", "for securing {position} in {event}.", "We congratulate {himHer} and wish {himHer} continued success."],
        ne: ["यो प्रमाणपत्र", "{class} का {name} लाई", "{event} मा {position} हासिल गर्नुभएकोमा प्रदान गरिन्छ।", "हार्दिक बधाई तथा शुभकामना।"],
      },
      inputs: [q("event", "Event or competition", "text", true, { hint: "e.g. Inter-school Science Quiz 2082" }), q("position", "Position", "choice", true, { choices: ["first place", "second place", "third place", "a special mention"] })],
      defaults: { photo: true, qr: true, signature: true },
    },
  },
  {
    id: "salary",
    template: {
      label: "Salary Certificate",
      description: "States a staff member's post and pay, often for a bank or visa.",
      prefix: "SC",
      who: "staff",
      icon: "wallet",
      signatures: ["Accountant", "Principal"],
      title: { en: "Salary Certificate", ne: "तलब प्रमाणपत्र" },
      body: {
        en: [
          "To whom it may concern,",
          "This is to certify that {title} {name} has worked at {school} as {designation} in the {department} department since {joined}.",
          "{hisHerCap} gross monthly salary is {salary}.",
          "This certificate is issued on {hisHer} request for {purpose}.",
        ],
        ne: [],
      },
      inputs: [q("salary", "Gross monthly salary", "text", true, { hint: "e.g. Rs 58,400" }), q("purpose", "Purpose", "text", true, { hint: "e.g. opening a bank account" })],
      defaults: { photo: false, qr: true, signature: true },
    },
  },
  {
    id: "noc",
    template: {
      label: "No Objection Certificate",
      description: "The school has no objection to a student's trip, course or event.",
      prefix: "NO",
      who: "student",
      icon: "shield-check",
      signatures: ["Principal"],
      title: { en: "No Objection Certificate", ne: "स्वीकृति पत्र" },
      body: {
        en: ["To whom it may concern,", "{name}, {sonDaughter} of {father}, is a student of {class} at this school.", "The school has no objection to {himHer} {activity} from {from} to {to}.", "{heSheCap} will make up any class work missed during this time."],
        ne: ["जो जससँग सम्बन्धित छ,", "{father} का छोरा / छोरी {name} यस विद्यालयको {class} का विद्यार्थी हुनुहुन्छ।", "उहाँले {from} देखि {to} सम्म {activity} मा विद्यालयको कुनै आपत्ति छैन।"],
      },
      inputs: [q("activity", "Taking part in", "text", true, { hint: "e.g. taking part in the national football camp" }), q("from", "From", "date"), q("to", "To", "date")],
      defaults: { photo: true, qr: true, signature: true },
    },
  },
  {
    id: "appointment",
    template: {
      label: "Appointment Letter",
      description: "Offers a post to a new member of staff.",
      prefix: "AP",
      who: "staff",
      icon: "scroll",
      signatures: ["Principal"],
      title: { en: "Appointment Letter", ne: "नियुक्ति पत्र" },
      body: {
        en: [
          "Dear {name},",
          "We are pleased to appoint you as {designation} in the {department} department at {school}, from {startDate}.",
          "You will be on probation for {probation}. Your duties, pay and leave follow the school's staff rules.",
          "Please sign and return a copy of this letter to confirm that you accept.",
        ],
        ne: [],
      },
      inputs: [q("startDate", "Start date", "date"), q("probation", "Probation period", "choice", true, { choices: ["three months", "six months", "one year"] })],
      defaults: { photo: false, qr: false, signature: true },
    },
  },
];

export const BLANK_TEMPLATE: Omit<CertificateTemplate, "type" | "builtIn"> = {
  label: "",
  description: "",
  prefix: "",
  who: "student",
  icon: "file-text",
  signatures: ["Principal"],
  title: { en: "", ne: "" },
  body: { en: ["To whom it may concern,", "This is to certify that {name} of {class} …"], ne: [] },
  inputs: [],
  defaults: { photo: false, qr: true, signature: true },
  status: "draft",
};

/* ── Fields a template can use ────────────────────────────────────────── */

export interface FieldInfo {
  key: string;
  label: string;
  /** Shown in the preview when no person is chosen. */
  sample: string;
}

const PERSON: Record<"student" | "staff", FieldInfo[]> = {
  student: [
    { key: "name", label: "Full name", sample: "Aarav Sharma" },
    { key: "class", label: "Class", sample: "Class 10 A" },
    { key: "roll", label: "Roll no.", sample: "12" },
    { key: "father", label: "Father", sample: "Ramesh Sharma" },
    { key: "mother", label: "Mother", sample: "Sita Sharma" },
    { key: "dob", label: "Date of birth", sample: "12 May 2010" },
    { key: "admitted", label: "Admitted on", sample: "15 Apr 2018" },
    { key: "session", label: "Academic year", sample: "2082/83" },
    { key: "due", label: "Fees due", sample: "Rs 0" },
    { key: "feeStatus", label: "Fee status", sample: "All fees cleared" },
  ],
  staff: [
    { key: "name", label: "Full name", sample: "Mrs. Anita Karki" },
    { key: "designation", label: "Post", sample: "Senior Teacher" },
    { key: "department", label: "Department", sample: "Science" },
    { key: "joined", label: "Joined on", sample: "1 Shrawan 2075" },
  ],
};

const WORDS: FieldInfo[] = [
  { key: "title", label: "Mr. / Ms.", sample: "Mr." },
  { key: "heShe", label: "he / she", sample: "he" },
  { key: "heSheCap", label: "He / She", sample: "He" },
  { key: "hisHer", label: "his / her", sample: "his" },
  { key: "hisHerCap", label: "His / Her", sample: "His" },
  { key: "himHer", label: "him / her", sample: "him" },
];

const SCHOOL: FieldInfo[] = [
  { key: "school", label: "School name", sample: "Himalayan Secondary School" },
  { key: "principal", label: "Principal", sample: "Dr. Avi Sherpa" },
  { key: "date", label: "Today's date", sample: "12 Dec 2026" },
  { key: "conduct", label: "Conduct (chosen when issuing)", sample: "Good" },
  { key: "reason", label: "Reason (typed when issuing)", sample: "Completed studies at this level" },
];

export interface FieldGroup {
  label: string;
  fields: FieldInfo[];
}

/** The fields a template for `who` can use, grouped for the picker. */
export function fieldGroups(who: CertificateAudience, inputs: LetterInput[] = []): FieldGroup[] {
  const person = who === "staff" ? PERSON.staff : PERSON.student;
  const words = who === "student" ? [...WORDS, { key: "sonDaughter", label: "son / daughter", sample: "son" }] : WORDS;
  return [
    { label: who === "staff" ? "Staff member" : "Student", fields: person },
    { label: "Words that follow gender", fields: words },
    { label: "School and issuing", fields: SCHOOL },
    ...(inputs.length ? [{ label: "Asked when issuing", fields: inputs.map((i) => ({ key: i.key, label: i.label || i.key, sample: `[${i.label || i.key}]` })) }] : []),
  ];
}

const PLACEHOLDER = /\{([a-zA-Z]+)\}/g;

/** Every {field} a template's wording uses. */
export function placeholdersIn(t: Pick<CertificateTemplate, "title" | "body">): string[] {
  const text = [t.title.en, t.title.ne, ...t.body.en, ...t.body.ne].join("\n");
  return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))];
}

export const usesField = (t: Pick<CertificateTemplate, "title" | "body">, key: string) => placeholdersIn(t).includes(key);

/** "Last working day" → "lastWorkingDay". */
export function inputKey(label: string, taken: string[] = []): string {
  const words = label.replace(/[^a-zA-Z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
  const base = words.length ? words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("").replace(/^[0-9]+/, "") || "detail" : "detail";
  let key = base;
  for (let n = 2; taken.includes(key); n++) key = `${base}${n}`;
  return key;
}

/** Plain-language problems that stop a template being saved. */
export function templateProblems(t: CertificateTemplate, others: CertificateTemplate[]): string[] {
  const out: string[] = [];
  if (!t.label.trim()) out.push("Give the template a name.");
  if (!/^[A-Z]{2,4}$/.test(t.prefix)) out.push("The number prefix needs 2 to 4 capital letters, like RL.");
  else if (others.some((o) => o.type !== t.type && o.prefix === t.prefix)) out.push(`${t.prefix} is already used by another template.`);
  if (!t.title.en.trim()) out.push("Add an English title.");
  if (!t.body.en.some((l) => l.trim())) out.push("Write the English wording.");
  if (t.who !== "parent") {
    const known = new Set(fieldGroups(t.who, t.inputs).flatMap((g) => g.fields.map((f) => f.key)));
    const unknown = placeholdersIn(t).filter((k) => !known.has(k));
    if (unknown.length) out.push(`${unknown.map((k) => `{${k}}`).join(", ")} ${unknown.length === 1 ? "isn't a field" : "aren't fields"}. Pick fields from the list.`);
  }
  const inputs = t.inputs ?? [];
  if (inputs.some((i) => !i.label.trim())) out.push("Every question needs a label.");
  if (inputs.some((i) => i.kind === "choice" && (i.choices ?? []).filter((c) => c.trim()).length < 2)) out.push("A choice question needs at least two choices.");
  if (!t.signatures.length) out.push("Choose at least one signature.");
  return out;
}

/** Words that follow the person's gender, for the letter's wording. */
export function genderWords(gender: string | null | undefined, kind: "student" | "staff"): Record<string, string> {
  const g = (gender ?? "").toLowerCase();
  const male = g === "male";
  const female = g === "female";
  const pick = (m: string, f: string, o: string) => (male ? m : female ? f : o);
  const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
  const words = { heShe: pick("he", "she", "they"), hisHer: pick("his", "her", "their"), himHer: pick("him", "her", "them") };
  return {
    ...words,
    heSheCap: cap(words.heShe),
    hisHerCap: cap(words.hisHer),
    title: pick("Mr.", "Ms.", "Mx."),
    ...(kind === "student" && { sonDaughter: pick("son", "daughter", "child") }),
  };
}

export const CONDUCT_OPTIONS = ["Excellent", "Very good", "Good", "Satisfactory"];

export interface Segment {
  text: string;
  /** Set on filled-in parts (highlighted in the preview). */
  field?: string;
}

/** A template line → plain and filled segments. Unknown or empty fields show "—". */
export function fillTemplate(line: string, fields: Record<string, string>): Segment[] {
  return line
    .split(/(\{[a-zA-Z]+\})/)
    .filter(Boolean)
    .map((part) => {
      const key = /^\{([a-zA-Z]+)\}$/.exec(part)?.[1];
      return key ? { text: fields[key]?.trim() || "—", field: key } : { text: part };
    });
}

// Serial numbers restart with the school's fiscal year (Settings › Regional).
export { fiscalYearOf };

/** "TC", 2082, 7 → TC-2082-0007. */
export const formatSerial = (prefix: string, fiscalYear: number, sequence: number) => `${prefix}-${fiscalYear}-${String(sequence).padStart(4, "0")}`;

export function nextSequence(issued: Pick<IssuedCertificate, "type" | "fiscalYear" | "serial">[], type: CertificateType, fiscalYear: number): number {
  return (
    issued
      .filter((c) => c.type === type && c.fiscalYear === fiscalYear)
      .reduce((max, c) => Math.max(max, Number(c.serial.split("-").pop()) || 0), 0) + 1
  );
}

/** `count` new serials in order, continuing the sequence. */
export function nextSerials(issued: Pick<IssuedCertificate, "type" | "fiscalYear" | "serial">[], type: CertificateType, date: string, count: number, prefix = templateOf(type).prefix): string[] {
  const fy = fiscalYearOf(date);
  const start = nextSequence(issued, type, fy);
  return Array.from({ length: count }, (_, i) => formatSerial(prefix, fy, start + i));
}

/** What the QR code on a document holds: the school's verification address. */
export function qrPayload(website: string, c: { serial: string; personName: string; issuedOn: string }): string {
  const query = new URLSearchParams({ name: c.personName, date: c.issuedOn });
  return `https://${website.replace(/^https?:\/\//, "").replace(/\/$/, "")}/verify/${c.serial}?${query.toString()}`;
}
