/**
 * Is an AI feature on here? The platform's kill switch, then the school's
 * plan, then the school's own "AI features" setting, then the feature's own
 * toggle (Platform Settings → AI). Reads platform values through the bridge.
 */
import { aiAvailability, AI_UNAVAILABLE, DEFAULT_AI_FEATURES, type AiFeatureId, type AiOffReason } from "@/lib/settings/platform/ops";
import { currentSchoolId, withTenant } from "@/lib/tenancy/context";
import { platformSetting, subscribeEnforced } from "@/services/platform/enforcedRules";
import { findSchool, subscribePlatform } from "@/services/platform/platformStore";
import { schoolSetting, subscribeSettings } from "@/services/settingsStore";
import { ServiceError } from "@/services/source";
import type { SchoolId } from "@/types/tenancy";

export { AI_UNAVAILABLE };

export function aiState(feature: AiFeatureId, schoolId: SchoolId = currentSchoolId()): { enabled: boolean; reason: AiOffReason } {
  const school = findSchool(schoolId);
  const schoolOn = schoolId === currentSchoolId() ? schoolSetting("system.aiFeatures") : withTenant(schoolId, () => schoolSetting("system.aiFeatures"));
  return aiAvailability(feature, {
    global: platformSetting("ai.enabled", true),
    features: platformSetting("ai.features", DEFAULT_AI_FEATURES),
    planId: school?.planId ?? null,
    schoolOn,
    schoolsCanTurnOff: platformSetting("ai.schoolsCanTurnOff", true),
  });
}

export const isAIEnabled = (feature: AiFeatureId, schoolId?: SchoolId) => aiState(feature, schoolId).enabled;

/** The AI switch for the whole platform (the "temporarily unavailable" note shows only for this). */
export const aiGloballyOn = () => platformSetting("ai.enabled", true);

/** Throws the plain message when a feature is off (aiService calls this first). */
export function assertAI(feature: AiFeatureId) {
  const { enabled, reason } = aiState(feature);
  if (enabled) return;
  throw new ServiceError(reason === "global" ? `${AI_UNAVAILABLE}.` : reason === "plan" ? "This AI feature isn't part of your plan." : "AI features are turned off for your school.");
}

/** Re-render when anything that decides AI changes. */
export function subscribeAI(listener: () => void): () => void {
  const off = [subscribeEnforced(listener), subscribeSettings(listener), subscribePlatform(listener)];
  return () => off.forEach((f) => f());
}
