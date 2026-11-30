/** `/forgot-password`: who you are → the code we sent → a new password. */
import { useState, type FormEvent } from "react";
import { ArrowLeft, School } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { AuthError, AuthShell, StepHeading } from "@/components/auth/AuthShell";
import { CodeStep } from "@/components/auth/CodeStep";
import { NewPasswordForm } from "@/components/auth/NewPasswordForm";
import { SuccessCheck } from "@/components/motion/SuccessCheck";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { AuthError as RequestError, authService, type ForgotResult } from "@/services/authService";

type Sent = Extract<ForgotResult, { status: "sent" }>;
type Step = "identifier" | "contact" | "code" | "password" | "success";

function BackToSignIn() {
  return (
    <Button asChild variant="link" size="xs" className="w-full">
      <Link to="/login">
        <ArrowLeft aria-hidden /> Back to sign in
      </Link>
    </Button>
  );
}

export function ForgotPasswordPage() {
  const { user } = useAuth();
  const location = useLocation();
  const [identifier, setIdentifier] = useState((location.state as { identifier?: string } | null)?.identifier ?? "");
  const [step, setStep] = useState<Step>("identifier");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  if (user) return <Navigate to="/" replace />;

  const go = (next: Step, way: 1 | -1 = 1) => {
    setDirection(way);
    setError(null);
    setStep(next);
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      if (e instanceof RequestError && e.code === "expired") go("identifier", -1);
      setError(e instanceof Error ? e.message : "That didn't work. Please try again.");
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const ask = (event: FormEvent) => {
    event.preventDefault();
    if (!identifier.trim()) {
      setError("Enter your email, phone number or username.");
      return;
    }
    void run(async () => {
      const result = await authService.forgotPassword(identifier);
      if (result.status === "contact-office") return go("contact");
      setSent(result);
      go("code");
    });
  };

  return (
    <AuthShell step={step} direction={direction} shake={shake}>
      {step === "identifier" ? (
        <form onSubmit={ask} noValidate className="space-y-4">
          <StepHeading title="Forgot your password?">Tell us who you are and we'll send you a code.</StepHeading>
          <FormField label="Email, phone or username">
            <Input autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus inputSize="lg" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
          </FormField>
          <AuthError>{error}</AuthError>
          <Button type="submit" shape="pill" size="lg" className="w-full" loading={busy}>
            Send code
          </Button>
          <BackToSignIn />
        </form>
      ) : step === "contact" ? (
        <div className="space-y-5 text-center">
          <IconTile icon={School} tone="brand" size="lg" round className="mx-auto" />
          <StepHeading title="Ask your school office">Please contact your school office to reset your password.</StepHeading>
          <BackToSignIn />
        </div>
      ) : step === "code" && sent ? (
        <CodeStep
          title="Check your messages"
          description={
            sent.sentTo ? (
              <>
                We sent a code to <span className="font-medium text-fg">{sent.sentTo}</span>
              </>
            ) : (
              "If that account exists, we've sent a code to its phone or email."
            )
          }
          resendAt={sent.resendAt}
          busy={busy}
          error={error}
          onVerify={(code) =>
            void run(async () => {
              await authService.verifyCode(sent.request, code);
              go("password");
            })
          }
          onResend={() =>
            void run(async () => {
              const resendAt = await authService.resendCode(sent.request);
              setSent({ ...sent, resendAt });
            })
          }
          onBack={() => go("identifier", -1)}
        />
      ) : step === "password" && sent ? (
        <NewPasswordForm
          title="Choose a new password"
          description="You'll use it from now on."
          rule={sent.passwordRule}
          username={identifier}
          busy={busy}
          error={error}
          submitLabel="Reset password"
          onSubmit={(password) =>
            void run(async () => {
              await authService.resetPassword(sent.request, password);
              go("success");
            })
          }
        />
      ) : (
        <div className="space-y-5 text-center" aria-live="polite">
          <SuccessCheck />
          <StepHeading title="Password changed">Sign in with your new password.</StepHeading>
          <Button asChild shape="pill" size="lg" className="w-full">
            <Link to="/login" autoFocus>
              Back to sign in
            </Link>
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
