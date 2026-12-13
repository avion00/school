import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useSchoolSetting, useSettingsVersion } from "@/hooks/settings/useSettings";
import { useFormatVersion } from "@/hooks/useFormat";
import { useProduct } from "@/hooks/useProduct";
import { setUiLanguage } from "@/lib/i18n/t";
import { getSettingsState } from "@/services/settingsStore";
import { startSettingsAutomation } from "@/services/systemAutomation";
import { USE_MOCKS } from "@/services/source";

/** Settings that are written into data the app has already fetched (labels, documents, messages). */
const BAKED_IN = /^(school\.|letterhead\.|messaging\.|academic\.|regional\.|roles\.|integrations\.)/;

/**
 * App-wide effects of settings: the browser tab's name and icon, and a refetch
 * of anything built with an old value, so no preview or report stays outdated.
 */
export function SettingsEffects() {
  const client = useQueryClient();
  const version = useSettingsVersion();
  const formats = useFormatVersion();
  const name = useSchoolSetting("school.name");
  const own = useSchoolSetting("school.favicon");
  const language = useSchoolSetting("regional.language");
  // A school without its own icon shows the product's (Platform Settings → General & Branding).
  const product = useProduct();
  const favicon = own ?? product.favicon;
  const previous = useRef(getSettingsState().school);
  const lastFormats = useRef(formats);

  useEffect(() => {
    const now = getSettingsState().school;
    const before = previous.current;
    previous.current = now;
    const changed = [...new Set([...Object.keys(now), ...Object.keys(before)])].filter((k) => now[k] !== before[k]);
    const reformatted = lastFormats.current !== formats;
    lastFormats.current = formats;
    if (reformatted || changed.some((k) => BAKED_IN.test(k))) void client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
  }, [version, formats, client]);

  useEffect(() => {
    document.title = name;
  }, [name]);

  // t() speaks the school's language (Languages & Translations holds the words).
  useEffect(() => setUiLanguage(language), [language]);

  useEffect(() => {
    if (!favicon) return;
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
    const before = links.map((l) => l.href);
    links.forEach((l) => (l.href = favicon));
    return () => links.forEach((l, i) => (l.href = before[i]));
  }, [favicon]);

  // The simulated daily backup and year-end reminder (the server's jobs, later).
  useEffect(() => (USE_MOCKS ? startSettingsAutomation() : undefined), []);

  return null;
}
