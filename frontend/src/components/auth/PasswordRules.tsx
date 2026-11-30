import { Check, Circle } from "lucide-react";

import { ProgressBar } from "@/components/ui/ProgressBar";
import type { PasswordRule } from "@/lib/access/security";
import { ruleChecks, strengthOf } from "@/lib/auth/password";
import { cn } from "@/lib/utils";

/** A strength meter and the school's password rules, each ticked as it is met. */
export function PasswordRules({ password, rule, title = "Your school's rules", className }: { password: string; rule: PasswordRule; title?: string; className?: string }) {
  const checks = ruleChecks(password, rule);
  const strength = strengthOf(password);
  return (
    <div className={cn("space-y-4 rounded-tile bg-surface-muted p-4", className)}>
      <div>
        <p className="mb-1.5 flex justify-between text-sm text-fg">
          <span>Strength</span>
          <span className="font-medium" aria-live="polite">
            {strength.label}
          </span>
        </p>
        <ProgressBar value={strength.value} max={100} tone={strength.tone} label={`Password strength: ${strength.label}`} />
      </div>
      <div>
        <p className="text-sm font-medium text-fg">{title}</p>
        <ul className="mt-2 space-y-1.5" aria-live="polite">
          {checks.map((c) => (
            <li key={c.label} className={cn("flex items-center gap-2 text-sm transition-colors duration-fast", c.met ? "text-success" : "text-fg-muted")}>
              {c.met ? <Check aria-hidden className="h-4 w-4" /> : <Circle aria-hidden className="h-4 w-4" />}
              {c.label}
              <span className="sr-only">{c.met ? " — met" : " — not met yet"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-fg-muted">Don't use your name or username.</p>
      </div>
    </div>
  );
}
