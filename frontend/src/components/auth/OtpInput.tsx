/**
 * Six boxes for a one-time code. Typing moves on, Backspace moves back, and a
 * pasted or auto-filled code fills every box.
 */
import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { motion } from "framer-motion";

import { fieldControlClass } from "@/components/ui/input";
import { OTP_DIGITS } from "@/lib/auth/otp";
import { popInStagger } from "@/lib/motion";
import { cn } from "@/lib/utils";

const onlyDigits = (text: string) => text.replace(/\D/g, "");

export function OtpInput({
  value,
  onChange,
  onComplete,
  invalid,
  disabled,
  autoFocus = true,
}: {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (i: number) => boxes.current[Math.max(0, Math.min(i, OTP_DIGITS - 1))]?.focus();

  const put = (next: string) => {
    const code = onlyDigits(next).slice(0, OTP_DIGITS);
    onChange(code);
    if (code.length === OTP_DIGITS && code !== value) onComplete?.(code);
  };

  /** Digits entered at box `i`: one typed, or a whole code filled in at once. */
  const enter = (i: number, text: string) => {
    const digits = onlyDigits(text);
    if (!digits) return;
    const full = digits.length >= OTP_DIGITS;
    // A box that already had a digit reports old + new: keep the new one.
    const added = full || digits.length < 2 || !value[i] ? digits : digits.replace(value[i], "");
    const at = full ? 0 : Math.min(i, value.length);
    const next = (value.slice(0, at) + added + value.slice(at + added.length)).slice(0, OTP_DIGITS);
    put(next);
    focus(at + added.length);
  };

  const key = (i: number) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      event.preventDefault();
      const at = value[i] ? i : i - 1;
      if (at < 0) return;
      put(value.slice(0, at) + value.slice(at + 1));
      focus(at);
    } else if (event.key === "ArrowLeft") focus(i - 1);
    else if (event.key === "ArrowRight") focus(i + 1);
  };

  const paste = (event: ClipboardEvent) => {
    event.preventDefault();
    const digits = onlyDigits(event.clipboardData.getData("text")).slice(0, OTP_DIGITS);
    if (!digits) return;
    put(digits);
    focus(digits.length);
  };

  return (
    <div role="group" aria-label={`${OTP_DIGITS}-digit code`} className="flex justify-center gap-2" onPaste={paste}>
      {Array.from({ length: OTP_DIGITS }, (_, i) => (
        <motion.input
          key={i}
          custom={i}
          variants={popInStagger}
          initial="hidden"
          animate="show"
          ref={(el) => (boxes.current[i] = el)}
          inputMode="numeric"
          pattern="\d*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1} of ${OTP_DIGITS}`}
          aria-invalid={invalid || undefined}
          autoFocus={autoFocus && i === 0}
          disabled={disabled}
          value={value[i] ?? ""}
          onChange={(e) => enter(i, e.target.value)}
          onKeyDown={key(i)}
          onFocus={(e) => e.target.select()}
          className={cn(fieldControlClass, "h-12 w-11 text-center text-xl font-semibold tabular sm:w-12")}
        />
      ))}
    </div>
  );
}
