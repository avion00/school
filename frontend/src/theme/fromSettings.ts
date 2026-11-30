/** The theme in force for the acting user: school → role → their own choice. */
import { readSetting } from "@/services/settingsStore";

import { sanitize } from "./applyTheme";
import { TEXT_SIZE_PX, type ThemeSettings } from "./presets";

export function themeFromSettings(): ThemeSettings {
  return sanitize({
    primaryColor: readSetting("appearance.primaryColor"),
    aiColor: readSetting("appearance.aiColor"),
    fontFamily: readSetting("appearance.fontFamily"),
    fontSizeBase: TEXT_SIZE_PX[readSetting("appearance.fontSize")],
    mode: readSetting("appearance.mode"),
    density: readSetting("appearance.density"),
    corners: readSetting("appearance.corners"),
    statusColors: readSetting("appearance.statusColors"),
  });
}
