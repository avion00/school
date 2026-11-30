import { Palette } from "lucide-react";

import { SettingsSection } from "./SettingsSection";
import { ThemeControls } from "./ThemeControls";

/** Color mode, brand color, font and text size. Applies instantly and is remembered on this device. */
export function AppearanceSettings() {
  return (
    <div className="space-y-5">
      <SettingsSection icon={Palette} title="Appearance" subtitle="Applies straight away and is remembered on this device">
        <div className="max-w-xl">
          <ThemeControls />
        </div>
      </SettingsSection>
    </div>
  );
}
