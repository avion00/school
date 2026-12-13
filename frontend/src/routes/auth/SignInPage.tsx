/**
 * `/login`, the one sign-in page. The account decides the school; the card then
 * walks through what is due (a 2-step code, a first password) and welcomes the
 * person before opening their home page.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { ArrowRight, KeyRound, Lock, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";
import { Link, Navigate } from "react-router-dom";

import { AuthError, AuthShell, StepHeading } from "@/components/auth/AuthShell";
import { CodeStep } from "@/components/auth/CodeStep";
import { NewPasswordForm } from "@/components/auth/NewPasswordForm";
import { PasswordField } from "@/components/auth/PasswordField";
import { WelcomeStep } from "@/components/auth/WelcomeStep";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { useSecondsUntil } from "@/hooks/useSecondsUntil";
import { useAuth } from "@/lib/auth";
import { fadeUp, staggerContainer } from "@/lib/motion";
import { detectIdentifier } from "@/lib/auth/identifier";
import { clockText } from "@/lib/auth/lockout";
import { subscribePrefill, takePrefill } from "@/services/auth/devPrefill";
import { AuthError as SignInError, authService, type SignInState } from "@/services/authService";
import { getMockSession } from "@/services/platform/authSession";

const IDENTIFIER_ICON = { email: Mail, phone: Phone, username: UserRound };

export function SignInPage() {
  const { user } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [state, setState] = useState<SignInState | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [tried, setTried] = useState(false);
  const [lock, setLock] = useState<{ identifier: string; until: number } | null>(null);
  const lockedFor = useSecondsUntil(lock?.until ?? 0);
  const locked = !!lock && lock.identifier === identifier && lockedFor > 0;
  const passwordRef = useRef<HTMLInputElement>(null);

  const back = useCallback((message: string | null = null) => {
    setDirection(-1);
    setState(null);
    setPassword("");
    setError(message);
  }, []);

  /** Runs one step: the next state on success, the reason (and a shake) when refused. */
  const run = useCallback(
    async (step: () => Promise<SignInState | null>, typed = identifier) => {
      setBusy(true);
      setError(null);
      try {
        const next = await step();
        if (next) {
          setDirection(1);
          setState(next);
        }
      } catch (e) {
        const refused = e instanceof SignInError ? e : null;
        if (refused?.code === "expired") return back(refused.message);
        if (refused?.code === "locked" && refused.lockedSeconds) setLock({ identifier: typed, until: Date.now() + refused.lockedSeconds * 1000 });
        else setError(e instanceof Error ? e.message : "Sign in failed. Please try again.");
        setShake((n) => n + 1);
        passwordRef.current?.select();
      } finally {
        setBusy(false);
      }
    },
    [back, identifier],
  );

  // Development panel: "Quick sign-in" fills the form and sends it.
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const use = () => {
      const next = takePrefill();
      if (!next) return;
      setState(null);
      setLock(null);
      setIdentifier(next.identifier);
      setPassword(next.password);
      void latest.current(() => authService.signIn(next.identifier, next.password), next.identifier);
    };
    use();
    return subscribePrefill(use);
  }, []);

  if (user) return <Navigate to={getMockSession()?.scope === "platform" ? "/platform" : "/"} replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!identifier.trim() || !password || locked) return;
    setLock(null);
    void run(() => authService.signIn(identifier, password, { remember }));
  };

  const step = !state ? "credentials" : state.step === "done" ? "welcome" : state.step;
  const IdentifierIcon = IDENTIFIER_ICON[detectIdentifier(identifier)];

  return (
    <AuthShell step={step} direction={step === "welcome" ? 0 : direction} shake={shake}>
      {!state ? (
        <motion.form onSubmit={submit} noValidate className="space-y-5" variants={staggerContainer} initial="hidden" animate="show">
          <motion.div variants={fadeUp}>
            <StepHeading title="Welcome back" align="start">
              Sign in with your email, phone or username.
            </StepHeading>
          </motion.div>
          <motion.div variants={fadeUp} className="space-y-5 pt-2">
            <FormField label="Email, phone or username" error={tried && !identifier.trim() ? "Enter your email, phone number or username." : undefined}>
              <div className="relative">
                <IdentifierIcon aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-fg-muted" />
                <Input
                  id="identifier"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  inputSize="lg"
                  className="h-[3.25rem] rounded-pill pl-12"
                  placeholder="e.g. aarav.thapa"
                  aria-invalid={tried && !identifier.trim() ? true : undefined}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setError(null);
                  }}
                />
              </div>
            </FormField>
            <FormField label="Password" error={tried && !password ? "Enter your password." : undefined}>
              <div className="relative">
                <KeyRound aria-hidden className="pointer-events-none absolute left-4 top-1/2 z-[1] h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-fg-muted" />
                <PasswordField
                  ref={passwordRef}
                  id="password"
                  label="Password"
                  autoComplete="current-password"
                  inputSize="lg"
                  className="h-[3.25rem] rounded-pill pl-12"
                  placeholder="Enter your password"
                  aria-invalid={tried && !password ? true : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </FormField>
          </motion.div>
          <motion.div variants={fadeUp} className="flex items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-fg">
              <Checkbox checked={remember} onCheckedChange={(v) => setRemember(v === true)} />
              Remember me
            </label>
            <Link to="/forgot-password" state={{ identifier }} className="rounded-control text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              Forgot password?
            </Link>
          </motion.div>
          <AuthError>
            {locked ? (
              <>
                <Lock aria-hidden className="mr-1.5 inline h-4 w-4 align-text-bottom" />
                Too many wrong passwords. Try again in <span className="font-semibold tabular" aria-live="off">{clockText(lockedFor)}</span>, or use “Forgot password?”.
              </>
            ) : (
              error
            )}
          </AuthError>
          <motion.div variants={fadeUp}>
            <Button type="submit" shape="pill" size="lg" className="group h-[3.25rem] w-full text-base shadow-card" loading={busy} disabled={locked}>
              Sign in
              <ArrowRight aria-hidden className="transition-transform duration-normal ease-out group-hover:translate-x-1" />
            </Button>
          </motion.div>
        </motion.form>
      ) : state.step === "two-step" ? (
        <CodeStep
          title="Enter your code"
          description={<>We sent a 6-digit code to <span className="font-medium text-fg">{state.sentTo}</span></>}
          resendAt={state.resendAt}
          busy={busy}
          error={error}
          onVerify={(code) => void run(() => authService.verifyCode(state.ticket, code))}
          onResend={() =>
            void run(async () => {
              const resendAt = await authService.resendCode(state.ticket);
              setState({ ...state, resendAt });
              return null;
            })
          }
          onBack={() => back()}
        />
      ) : state.step === "new-password" ? (
        <NewPasswordForm
          title="Set your new password"
          description="Replace your temporary password with one only you know."
          rule={state.passwordRule}
          username={identifier}
          busy={busy}
          error={error}
          submitLabel="Save and continue"
          onSubmit={(next) => void run(() => authService.firstLoginSetPassword(state.ticket, next))}
        />
      ) : state.step === "offer-two-step" ? (
        <div className="space-y-5 text-center">
          <IconTile icon={ShieldCheck} tone="brand" size="lg" round className="mx-auto" />
          <StepHeading title="Turn on 2-step sign-in?">
            After your password we'll also ask for a code sent to your phone or email. You can change this later in Settings.
          </StepHeading>
          <AuthError>{error}</AuthError>
          <div className="space-y-2">
            <Button shape="pill" size="lg" className="w-full" loading={busy} autoFocus onClick={() => void run(() => authService.chooseTwoStep(state.ticket, true))}>
              Turn on 2-step
            </Button>
            <Button variant="ghost" shape="pill" size="lg" className="w-full" disabled={busy} onClick={() => void run(() => authService.chooseTwoStep(state.ticket, false))}>
              Skip for now
            </Button>
          </div>
        </div>
      ) : (
        <WelcomeStep
          state={state}
          onDone={() => {
            // Signing in changes `user`, and the redirect above takes over.
            authService.completeSignIn(state.ticket).catch((e: unknown) => back(e instanceof Error ? e.message : "Sign in failed. Please try again."));
          }}
        />
      )}
    </AuthShell>
  );
}
