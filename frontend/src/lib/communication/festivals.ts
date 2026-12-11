/**
 * Nepal's festivals and national days for the school calendar, shown on top
 * of the school's own events. Fixed national days are kept by BS date; lunar
 * festivals move every year, so they are kept by AD date.
 *
 * `holiday` marks a public holiday (shown in red). Lunar dates are the usual
 * published dates; the school's own Holidays list decides when it is closed.
 */
import { adToBs, bsToAd } from "@/lib/settings/calendar";

export interface Festival {
  /** Nepali name, shown in the grid. */
  name: string;
  /** English name, for tooltips and screen readers. */
  en: string;
  holiday: boolean;
}

/** Fixed by BS date: [month (0 = Baisakh), day]. */
const BS_FIXED: [number, number, Festival][] = [
  [0, 1, { name: "नयाँ वर्ष", en: "Nepali New Year", holiday: true }],
  [0, 11, { name: "लोकतन्त्र दिवस", en: "Loktantra Day", holiday: true }],
  [1, 15, { name: "गणतन्त्र दिवस", en: "Republic Day", holiday: true }],
  [2, 15, { name: "दही चिउरा खाने दिन", en: "Asar 15 (Paddy Day)", holiday: false }],
  [5, 3, { name: "संविधान दिवस", en: "Constitution Day", holiday: true }],
  [8, 27, { name: "पृथ्वी जयन्ती", en: "Prithvi Jayanti", holiday: true }],
  [9, 1, { name: "माघे सङ्क्रान्ति", en: "Maghe Sankranti", holiday: true }],
  [9, 16, { name: "शहीद दिवस", en: "Martyrs' Day", holiday: false }],
  [10, 7, { name: "प्रजातन्त्र दिवस", en: "Democracy Day", holiday: true }],
];

/** Fixed by AD date: "MM-DD". */
const AD_FIXED: Record<string, Festival> = {
  "03-08": { name: "अन्तर्राष्ट्रिय नारी दिवस", en: "International Women's Day", holiday: true },
  "05-01": { name: "मजदुर दिवस", en: "Labour Day", holiday: true },
  "12-25": { name: "क्रिसमस डे", en: "Christmas Day", holiday: true },
};

const F = (name: string, en: string, holiday = true): Festival => ({ name, en, holiday });

/** Lunar festivals, by AD date. */
const LUNAR: Record<string, Festival> = {
  // 2025 (BS 2082)
  "2025-08-09": F("जनै पूर्णिमा", "Janai Purnima"),
  "2025-08-16": F("श्रीकृष्ण जन्माष्टमी", "Krishna Janmashtami"),
  "2025-08-26": F("हरितालिका तीज", "Teej"),
  "2025-09-22": F("घटस्थापना", "Ghatasthapana"),
  "2025-09-29": F("फूलपाती", "Fulpati"),
  "2025-09-30": F("महाअष्टमी", "Maha Ashtami"),
  "2025-10-01": F("महानवमी", "Maha Navami"),
  "2025-10-02": F("विजया दशमी", "Vijaya Dashami"),
  "2025-10-06": F("कोजाग्रत पूर्णिमा", "Kojagrat Purnima"),
  "2025-10-20": F("काग तिहार", "Kag Tihar"),
  "2025-10-21": F("लक्ष्मी पूजा", "Laxmi Puja"),
  "2025-10-22": F("गोवर्धन पूजा", "Govardhan Puja"),
  "2025-10-23": F("भाइटीका", "Bhai Tika"),
  "2025-10-27": F("छठ पर्व", "Chhath Parva"),
  "2025-11-05": F("गुरु नानक जयन्ती", "Guru Nanak Jayanti", false),
  "2025-12-04": F("उधौली पर्व", "Udhauli Parva"),
  "2025-12-30": F("तमु ल्होसार", "Tamu Lhosar"),
  // 2026 (BS 2082–2083)
  "2026-01-19": F("सोनाम ल्होसार", "Sonam Lhosar"),
  "2026-01-23": F("सरस्वती पूजा", "Saraswati Puja"),
  "2026-02-15": F("महाशिवरात्रि", "Maha Shivaratri"),
  "2026-02-18": F("ग्याल्पो ल्होसार", "Gyalpo Lhosar"),
  "2026-03-02": F("फागु पूर्णिमा (होली)", "Holi"),
  "2026-03-03": F("तराई होली", "Holi (Terai)"),
  "2026-03-26": F("रामनवमी", "Ram Navami"),
  "2026-05-01": F("बुद्ध जयन्ती", "Buddha Jayanti"),
  "2026-08-28": F("जनै पूर्णिमा", "Janai Purnima"),
  "2026-09-04": F("श्रीकृष्ण जन्माष्टमी", "Krishna Janmashtami"),
  "2026-09-14": F("हरितालिका तीज", "Teej"),
  "2026-10-11": F("घटस्थापना", "Ghatasthapana"),
  "2026-10-17": F("फूलपाती", "Fulpati"),
  "2026-10-18": F("महाअष्टमी", "Maha Ashtami"),
  "2026-10-19": F("महानवमी", "Maha Navami"),
  "2026-10-20": F("विजया दशमी", "Vijaya Dashami"),
  "2026-10-25": F("कोजाग्रत पूर्णिमा", "Kojagrat Purnima"),
  "2026-11-07": F("काग तिहार", "Kag Tihar"),
  "2026-11-08": F("लक्ष्मी पूजा", "Laxmi Puja"),
  "2026-11-10": F("गोवर्धन पूजा", "Govardhan Puja"),
  "2026-11-11": F("भाइटीका", "Bhai Tika"),
  "2026-11-15": F("छठ पर्व", "Chhath Parva"),
  "2026-11-24": F("गुरु नानक जयन्ती", "Guru Nanak Jayanti"),
  "2026-12-23": F("उधौली पर्व", "Udhauli Parva"),
  "2026-12-30": F("तमु ल्होसार", "Tamu Lhosar"),
  // 2027 (BS 2083)
  "2027-02-08": F("सोनाम ल्होसार", "Sonam Lhosar"),
  "2027-02-11": F("सरस्वती पूजा", "Saraswati Puja"),
  "2027-03-06": F("महाशिवरात्रि", "Maha Shivaratri"),
  "2027-03-21": F("फागु पूर्णिमा (होली)", "Holi"),
};

/** The festivals and national days on an AD date ("YYYY-MM-DD"). */
export function festivalsOn(iso: string): Festival[] {
  const out: Festival[] = [];
  const lunar = LUNAR[iso];
  if (lunar) out.push(lunar);
  const bs = adToBs(iso);
  if (bs) for (const [m, d, f] of BS_FIXED) if (bs.month === m && bs.day === d) out.push(f);
  const fixed = AD_FIXED[iso.slice(5, 10)];
  if (fixed) out.push(fixed);
  return out;
}

/** The AD date of a fixed BS national day in a BS year (for tests and links). */
export const bsFixedDate = (year: number, month: number, day: number) => bsToAd(year, month, day);
