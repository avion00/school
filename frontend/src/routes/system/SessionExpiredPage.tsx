import { useState, useSyncExternalStore } from "react";
import { LogIn, ShieldCheck, TimerOff } from "lucide-react";
import { Navigate, useNavigate } from "react-router-dom";

import { useSession } from "@/components/access/useAccess";
import { SystemPage } from "@/components/system/SystemPage";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { setVerified } from "@/services/accessSession";
import { authService } from "@/services/authService";
import { DEMO_PASSWORD } from "@/services/secretVault";
import { expiredSession, resumeSession, subscribeExpiry } from "@/services/sessionExpiry";

/**
 * 401: sign in again where you are. Unsaved forms were kept when the session
 * ended; they come back with the page. 2-step accounts give a code too.
 */
export function SessionExpiredPage() {
  const expired = useSyncExternalStore(subscribeExpiry, expiredSession);
  const { user } = useSession();
  const { user: account, logout } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [step, setStep] = useState<"password" | "code">("password");
  const [busy, setBusy] = useState(false);
  // Opened directly (to see the page): nothing to return to.
  if (!account) return <Navigate to="/login" replace />;

  const finish = () => {
    const back = expired?.returnTo ?? "/";
    setVerified(user.twoStepEnabled);
    resumeSession();
    navigate(back, { replace: true });
  };

  const submit = async () => {
    setError("");
    if (step === "password") {
      setBusy(true);
      try {
        if (!(await authService.verifyPassword(password))) return setError("That password isn't right.");
      } catch (e) {
        return setError(e instanceof Error ? e.message : "Sign in failed.");
      } finally {
        setBusy(false);
      }
      if (user.twoStepEnabled) return setStep("code");
      return finish();
    }
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code.");
    finish();
  };

  /** Someone else: end this session first, then the sign-in page. */
  const switchAccount = async () => {
    resumeSession();
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <SystemPage
      standalone
      alert
      icon={step === "code" ? ShieldCheck : TimerOff}
      badge="401"
      title="You were signed out for your security"
      description={expired?.drafts ? "Your unsaved changes are kept. Sign in to carry on where you were." : "Sign in to carry on where you were."}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-sm text-fg">
          Signing in as <span className="font-semibold">{user.name}</span>
        </p>
        {step === "password" ? (
          <FormField label="Password" hint={`Demo password: ${DEMO_PASSWORD}`} error={error || undefined}>
            <Input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
        ) : (
          <FormField label="Verification code" hint="Demo: any 6 digits work." error={error || undefined}>
            <Input inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </FormField>
        )}
        <Button type="submit" shape="pill" size="lg" className="w-full" loading={busy}>
          <LogIn aria-hidden />
          {step === "password" ? "Sign in" : "Verify and continue"}
        </Button>
        <p className="text-center text-xs text-fg-muted">
          Not you?{" "}
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => void switchAccount()}>
            Use another account
          </button>
        </p>
      </form>
    </SystemPage>
  );
}
