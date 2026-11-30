/**
 * SMS segment counting. GSM-7 text: 160 characters in one part, 153 per part
 * when split. Anything outside GSM-7 (Devanagari, emoji, curly quotes) is sent
 * as Unicode: 70 in one part, 67 per part. One part costs one credit per recipient.
 */

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
/** Extension characters take two septets (escape + char). */
const GSM7_EXTENDED = "^{}\\[~]|€\f";

const BASIC = new Set(GSM7_BASIC);
const EXTENDED = new Set(GSM7_EXTENDED);

export type SmsEncoding = "gsm7" | "unicode";

export interface SmsCount {
  encoding: SmsEncoding;
  /** Length in the encoding's units (GSM-7 septets or UTF-16 code units). */
  length: number;
  segments: number;
  /** Characters a part holds at this length (160/153 or 70/67). */
  perSegment: number;
  /** Characters left in the current part. */
  remaining: number;
}

export function isGsm7(text: string): boolean {
  for (const ch of text) if (!BASIC.has(ch) && !EXTENDED.has(ch)) return false;
  return true;
}

export function countSms(text: string): SmsCount {
  const encoding: SmsEncoding = isGsm7(text) ? "gsm7" : "unicode";
  let length = 0;
  if (encoding === "gsm7") for (const ch of text) length += EXTENDED.has(ch) ? 2 : 1;
  else length = text.length; // UTF-16 code units (an emoji counts as two)
  const single = encoding === "gsm7" ? 160 : 70;
  const multi = encoding === "gsm7" ? 153 : 67;
  if (length === 0) return { encoding, length, segments: 0, perSegment: single, remaining: single };
  if (length <= single) return { encoding, length, segments: 1, perSegment: single, remaining: single - length };
  const segments = Math.ceil(length / multi);
  return { encoding, length, segments, perSegment: multi, remaining: segments * multi - length };
}

/** Credits for sending `text` to `recipients` people. */
export const smsCredits = (text: string, recipients: number) => countSms(text).segments * recipients;
