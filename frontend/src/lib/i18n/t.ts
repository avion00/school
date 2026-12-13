/**
 * `t(key)`: a UI string in the chosen language, with the platform's edits
 * (Languages & Translations) over the built-in text. A missing translation
 * falls back to English, then to the key. Minimal on purpose: no plurals or
 * variables yet.
 */
import { UI_STRINGS, type UiString } from "./strings";

export type TranslationOverrides = Record<string, { text: Record<string, string> }>;

const BY_KEY = new Map<string, UiString>(UI_STRINGS.map((s) => [s.key, s]));
let overrides: TranslationOverrides = {};
let language = "en";

/** The platform settings store hands its edits over (lib can't import services). */
export function setTranslationOverrides(next: TranslationOverrides) {
  overrides = next;
}

/** The language `t()` uses when none is given. */
export function setUiLanguage(next: string) {
  language = next;
}

export const uiLanguage = () => language;

/** The text for one language, without falling back ("" = not translated). */
export function translationOf(key: string, lang: string): string {
  const edited = overrides[key]?.text[lang];
  if (edited !== undefined) return edited;
  const base = BY_KEY.get(key);
  if (!base) return "";
  return lang === "en" ? base.en : lang === "ne" ? (base.ne ?? "") : "";
}

export function t(key: string, lang: string = language): string {
  return translationOf(key, lang) || translationOf(key, "en") || key;
}
