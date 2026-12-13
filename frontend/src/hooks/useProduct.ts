import { useSyncExternalStore } from "react";

import { platformSettingsVersion, platformValues, subscribePlatformSettings } from "@/services/platform/platformSettingsStore";

/** The product's branding, from Platform Settings → General & Branding (values in force). */
export function productBrand() {
  const v = platformValues();
  return {
    productName: v["brand.productName"] as string,
    tagline: v["brand.tagline"] as string,
    logo: v["brand.logoLight"] as string | null,
    logoDark: v["brand.logoDark"] as string | null,
    favicon: v["brand.favicon"] as string | null,
    color: v["brand.color"] as string,
    supportEmail: v["brand.supportEmail"] as string,
    supportPhone: v["brand.supportPhone"] as string,
    whatsapp: v["brand.whatsapp"] as string,
    website: v["brand.website"] as string,
    headline: v["login.headline"] as string,
    benefits: v["login.benefits"] as string[],
    trustedText: v["login.trustedText"] as string,
    loginBackground: v["login.background"] as string | null,
    showSchoolLogo: v["login.showSchoolLogo"] as boolean,
    senderName: v["email.senderName"] as string,
    language: v["languages.default"] as string,
  };
}

export type ProductBrand = ReturnType<typeof productBrand>;

let cache: { version: number; value: ProductBrand } | null = null;

export function useProduct(): ProductBrand {
  const version = useSyncExternalStore(subscribePlatformSettings, platformSettingsVersion, platformSettingsVersion);
  if (cache?.version !== version) cache = { version, value: productBrand() };
  return cache.value;
}
