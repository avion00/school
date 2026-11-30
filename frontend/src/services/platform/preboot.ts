/**
 * Runs before any school store is loaded (it must be main.tsx's first import):
 * moves single-school browser data into Sunrise Academy's namespace, then opens
 * the signed-in person's school. The school comes from the account only.
 */
import { switchTenant } from "@/lib/tenancy/context";
import { migrateLegacyStorage } from "@/lib/tenancy/migrate";
import { browserStorage } from "@/lib/tenancy/storage";
import { platformState } from "@/services/platform/platformStore";
import { getMockSession } from "@/services/platform/sessionStore";

const storage = browserStorage();
if (storage) {
  try {
    // Per-person lists kept under a prefix move too.
    migrateLegacyStorage(storage);
  } catch (error) {
    console.error("Moving saved data into the school namespace failed; it is left where it was.", error);
  }
}

const wanted = getMockSession()?.schoolId;
if (wanted && platformState().schools.some((s) => s.id === wanted)) switchTenant(wanted);
