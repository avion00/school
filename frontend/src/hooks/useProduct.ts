import { useSyncExternalStore } from "react";

import { platformState, platformVersion, subscribePlatform } from "@/services/platform/platformStore";

/** The product's name and logo, from the platform's settings. */
export function useProduct() {
  useSyncExternalStore(subscribePlatform, platformVersion);
  const { productName, logo } = platformState().settings;
  return { productName, logo };
}
