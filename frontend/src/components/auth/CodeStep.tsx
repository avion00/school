import { useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

import { AuthError, StepHeading } from "@/components/auth/AuthShell";
import { OtpInput } from "@/components/auth/OtpInput";
import { Button } from "@/components/ui/button";
import { useSecondsUntil } from "@/hooks/useSecondsUntil";
import { OTP_DIGITS } from "@/lib/auth/otp";
import { clockText } from "@/lib/auth/lockout";

/** Enter the code that was sent, or ask for another once the timer ends. */
export function CodeStep({
  title,
  description,
  resendAt,
  busy,
  error,
  onVerify,
  onResend,
  onBack,
}: {
  title: string;
  description: ReactNode;
  resendAt: number;
  busy: boolean;
  error: string | null;
  onVerify: (code: string) => void;
  onResend: () => void;
  onBack: () => void;
}) {
  const [code, setCode] = useState("");
  const wait = useSecondsUntil(resendAt);
  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === OTP_DIGITS && !busy) onVerify(code);
      }}
    >
      <StepHeading title={title}>{description}</StepHeading>
      <OtpInput value={code} onChange={setCode} onComplete={onVerify} invalid={!!error} />
      <AuthError>{error}</AuthError>
      <Button type="submit" shape="pill" size="lg" className="w-full" loading={busy} disabled={code.length < OTP_DIGITS}>
        Verify
      </Button>
      <div className="flex items-center justify-between text-xs">
        <Button type="button" variant="link" size="xs" className="px-0" onClick={onBack}>
          <ArrowLeft aria-hidden /> Back
        </Button>
        {wait ? (
          <span className="tabular text-fg-muted">Resend code in {clockText(wait)}</span>
        ) : (
          <Button
            type="button"
            variant="link"
            size="xs"
            className="px-0"
            onClick={() => {
              setCode("");
              onResend();
            }}
          >
            Resend code
          </Button>
        )}
      </div>
    </form>
  );
}
