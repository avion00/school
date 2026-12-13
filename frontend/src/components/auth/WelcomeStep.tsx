import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { GraduationCap, ShieldCheck } from "lucide-react";

import { useProduct } from "@/hooks/useProduct";
import { growX, popIn } from "@/lib/motion";
import type { SignInState } from "@/services/authService";

/** Long enough to read where you are going. */
const WELCOME_MS = 1200;

/** "Welcome, Rajan" with the school's own logo and name, then in. */
export function WelcomeStep({ state, onDone }: { state: SignInState; onDone: () => void }) {
  const { logo, showSchoolLogo } = useProduct();
  const heading = useRef<HTMLHeadingElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    heading.current?.focus();
    const timer = setTimeout(() => done.current(), WELCOME_MS);
    return () => clearTimeout(timer);
  }, []);

  const school = state.school;
  const mark = school && showSchoolLogo ? (school.logo ?? logo) : logo;
  const Fallback = school ? GraduationCap : ShieldCheck;
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center" aria-live="polite">
      <motion.span variants={popIn} initial="hidden" animate="show" className="flex h-20 w-20 items-center justify-center rounded-card bg-primary-soft text-primary">
        {mark ? <img src={mark} alt="" className="h-16 w-16 object-contain" /> : <Fallback aria-hidden className="h-10 w-10" />}
      </motion.span>
      <div>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-fg focus:outline-none">
          Welcome, {state.firstName}
        </h1>
        <p className="mt-1 text-sm font-medium text-fg-muted">{school ? school.name : "Platform Console"}</p>
      </div>
      <div className="w-full max-w-[16rem] space-y-2">
        <div className="h-1.5 overflow-hidden rounded-pill bg-surface-muted" aria-hidden>
          <motion.div variants={growX} initial="hidden" animate="show" className="h-full w-full origin-left rounded-pill bg-primary" />
        </div>
        <p className="text-xs text-fg-muted">Opening {school ? school.name : "Platform Console"}…</p>
      </div>
    </div>
  );
}
