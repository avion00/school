import { useEffect, useState, useSyncExternalStore } from "react";

import { CredentialDialog } from "@/components/auth/CredentialDialog";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { dismissCredentials, issuedCredentials, issuedLinked, issuedVersion, subscribeIssued } from "@/services/auth/issued";
import { schoolProfileNow } from "@/services/schoolProfileService";

/** An import issues accounts one after another: wait until they stop arriving. */
const SETTLE_MS = 900;

/**
 * Shows the credentials of accounts just created or reset in this school,
 * wherever the work was done (a teacher form, an admission, a file import).
 */
export function CredentialHost() {
  const version = useSyncExternalStore(subscribeIssued, issuedVersion);
  const [settled, setSettled] = useState(-1);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(version), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [version]);
  const profile = useSchoolDocumentProfile().data ?? schoolProfileNow();
  const credentials = settled === version ? issuedCredentials() : [];
  const linked = settled === version ? issuedLinked() : [];
  return <CredentialDialog credentials={credentials} linked={linked} profile={profile} onClose={dismissCredentials} />;
}
