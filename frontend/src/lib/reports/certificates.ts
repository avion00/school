/**
 * Certificates and letters: templates, field filling, serial numbers (one
 * sequence per type per fiscal year) and the QR payload. Pure.
 */
import { fiscalYearOf } from "@/lib/settings/fiscal";
import type { CertificateLanguage, CertificateType, IssuedCertificate } from "@/types/reports";

export interface CertificateTemplate {
  type: CertificateType;
  label: string;
  prefix: string;
  who: "student" | "staff" | "parent";
  signatures: string[];
  /** Paragraphs with {field} placeholders. */
  body: Record<CertificateLanguage, string[]>;
  title: Record<CertificateLanguage, string>;
}

export const CERTIFICATES: CertificateTemplate[] = [
  {
    type: "transfer",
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

export const formatSerial = (type: CertificateType, fiscalYear: number, sequence: number) => `${templateOf(type).prefix}-${fiscalYear}-${String(sequence).padStart(4, "0")}`;

export function nextSequence(issued: Pick<IssuedCertificate, "type" | "fiscalYear" | "serial">[], type: CertificateType, fiscalYear: number): number {
  return (
    issued
      .filter((c) => c.type === type && c.fiscalYear === fiscalYear)
      .reduce((max, c) => Math.max(max, Number(c.serial.split("-").pop()) || 0), 0) + 1
  );
}

/** `count` new serials in order, continuing the sequence. */
export function nextSerials(issued: Pick<IssuedCertificate, "type" | "fiscalYear" | "serial">[], type: CertificateType, date: string, count: number): string[] {
  const fy = fiscalYearOf(date);
  const start = nextSequence(issued, type, fy);
  return Array.from({ length: count }, (_, i) => formatSerial(type, fy, start + i));
}

/** What the QR code on a document holds: the school's verification address. */
export function qrPayload(website: string, c: { serial: string; personName: string; issuedOn: string }): string {
  const query = new URLSearchParams({ name: c.personName, date: c.issuedOn });
  return `https://${website.replace(/^https?:\/\//, "").replace(/\/$/, "")}/verify/${c.serial}?${query.toString()}`;
}
