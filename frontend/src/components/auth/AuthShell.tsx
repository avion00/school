/**
 * The frame of the signed-out pages: the product's brand panel (a compact header
 * on phones) and one card whose steps slide in. It shows the platform's brand,
 * not a school's: the school is only known once the account is.
 */
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarCheck2, GraduationCap, School, ShieldCheck, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { ErrorShake } from "@/components/motion/ErrorShake";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { PremiumCard } from "@/components/ui/PremiumCard";
import { useProduct } from "@/hooks/useProduct";
import { fadeUp, stepSlide } from "@/lib/motion";
import { subscribeDevCodes } from "@/services/authService";
import { startThemePreview, stopThemePreview } from "@/theme/preview";
import { themeFromSettings } from "@/theme/fromSettings";
import { DEFAULT_THEME } from "@/theme/presets";

const BENEFITS: { icon: LucideIcon; text: string }[] = [
  { icon: School, text: "One account that opens your own school" },
  { icon: CalendarCheck2, text: "Attendance, fees, exams and messages together" },
  { icon: ShieldCheck, text: "2-step codes and automatic account locking" },
];

/** The product's own colours while nobody is signed in. */
function useProductTheme() {
  useEffect(() => {
    startThemePreview({ ...DEFAULT_THEME, mode: themeFromSettings().mode }, 86_400);
    return stopThemePreview;
  }, []);
}

/** Development: the code a server would send by SMS or email. */
function useDevCodes() {
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const stop = subscribeDevCodes((c) => toast.info(`Dev code: ${c.code}`, { id: "dev-code", description: `${c.purpose} for ${c.sentTo}`, duration: 60_000 }));
    return () => {
      stop();
      toast.dismiss("dev-code");
    };
  }, []);
}


/** `direction`: which way the next step slides in; 0 cross-fades (the welcome). */
export function AuthShell({ step, direction = 1, shake = 0, children }: { step: string; direction?: 1 | -1 | 0; shake?: number; children: ReactNode }) {
  const { productName, logo } = useProduct();
  const [year] = useState(() => new Date().getFullYear());
  useProductTheme();
  useDevCodes();
  useEffect(() => {
    document.title = `Sign in · ${productName}`;
    return () => {
      document.title = productName;
    };
  }, [productName]);

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] bg-shell lg:grid-cols-[1.05fr_1fr] lg:grid-rows-1">
      <header className="relative flex flex-col justify-between gap-8 overflow-hidden bg-gradient-to-br from-primary-dark via-primary to-primary-mid px-5 py-5 text-primary-foreground lg:p-12">
        {/* Hairlines at any size: scaled up to a tall panel they would run through the text. */}
        <PatternBackground variant="waves" className="opacity-70 [&_path]:[vector-effect:non-scaling-stroke]" />
        <p className="relative flex items-center justify-center gap-3 lg:justify-start">
          {logo ? (
            <img src={logo} alt="" className="h-10 w-10 rounded-control bg-surface object-contain p-1 lg:h-12 lg:w-12" />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-control bg-surface text-primary shadow-card lg:h-12 lg:w-12">
              <GraduationCap aria-hidden className="h-6 w-6" />
            </span>
          )}
          <span className="text-xl font-semibold tracking-tight">{productName}</span>
        </p>
        <motion.div variants={fadeUp} initial="hidden" animate="show" className="relative hidden max-w-md space-y-8 lg:block">
          <p className="text-3xl font-semibold leading-tight">Your school day, in one place.</p>
          <ul className="space-y-4">
            {BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-primary-foreground/15">
                  <Icon aria-hidden className="h-4 w-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </motion.div>
        <p className="relative hidden text-xs text-primary-foreground/70 lg:block">
          © {year} {productName}
        </p>
      </header>

      <main className="flex items-center justify-center p-4 sm:p-8">
        <motion.div variants={fadeUp} initial="hidden" animate="show" className="w-full max-w-[420px]">
          <ErrorShake trigger={shake}>
            <PremiumCard className="overflow-hidden rounded-3xl p-6 shadow-lg sm:p-8">
              <AnimatePresence mode="wait" initial={false} custom={direction}>
                <motion.div key={step} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit">
                  {children}
                </motion.div>
              </AnimatePresence>
            </PremiumCard>
          </ErrorShake>
        </motion.div>
      </main>
    </div>
  );
}

export function StepHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="space-y-1.5 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
      {children && <p className="text-sm text-fg-muted">{children}</p>}
    </div>
  );
}

/** The one place errors are announced. Always present, so screen readers hear changes. */
export function AuthError({ children }: { children?: ReactNode }) {
  return (
    <div aria-live="assertive" role="alert">
      {children && <div className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{children}</div>}
    </div>
  );
}
