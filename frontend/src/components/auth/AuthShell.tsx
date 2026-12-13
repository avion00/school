/**
 * The frame of the signed-out pages, full screen: on the left the product's
 * brand panel, which ends in a soft curved edge with a paler wave behind it
 * and holds the school scene (a lesson and practicals in 3D, turning toward
 * the pointer); on the right the card whose steps slide in. The panel stays
 * the height of the screen while the form side scrolls. On phones the panel
 * becomes a short header ending in a wave. It shows the platform's brand, not
 * a school's: the school is only known once the account is.
 */
import { Link } from "react-router-dom";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion, useTransform } from "framer-motion";
import { GraduationCap, LifeBuoy, Lock, MonitorSmartphone, ShieldCheck, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { AuthScene } from "@/components/auth/AuthScene";
import { BreathingPath } from "@/components/auth/BreathingPath";
import { usePointerTilt } from "@/components/auth/usePointerTilt";
import { ErrorShake } from "@/components/motion/ErrorShake";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useProduct } from "@/hooks/useProduct";
import { useT } from "@/hooks/useT";
import { useBrowserTab } from "@/hooks/useBrowserTab";
import { EASE_OUT, stepSlide } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { subscribeDevCodes } from "@/services/authService";
import { startThemePreview, stopThemePreview } from "@/theme/preview";
import { themeFromSettings } from "@/theme/fromSettings";
import { DEFAULT_THEME } from "@/theme/presets";

const SLIDE_MS = 6500;

const SLIDES = [
  { title: "Everything your school needs, in one place.", body: "Attendance, exams, fees and messages, for admins, teachers, students and parents." },
  { title: "Run the school day, not the paperwork.", body: "Attendance in seconds, substitutes arranged for you, results published in one click." },
  { title: "Made for schools in Nepal.", body: "Bikram Sambat dates, Nepali and English, rupees, and SMS that reach every parent." },
] as const;

const TRUST: { icon: LucideIcon; key: string }[] = [
  { icon: Lock, key: "auth.encrypted" },
  { icon: ShieldCheck, key: "auth.twoStep" },
  { icon: MonitorSmartphone, key: "auth.anyDevice" },
];

/** The product's own colours while nobody is signed in. */
function useProductTheme() {
  const { color } = useProduct();
  useEffect(() => {
    startThemePreview({ ...DEFAULT_THEME, primaryColor: color || DEFAULT_THEME.primaryColor, mode: themeFromSettings().mode }, 86_400);
    return stopThemePreview;
  }, [color]);
}

/** The headlines: the first is Platform Settings' headline and benefit lines, then the product's own. */
function useSlideList() {
  const { headline, benefits } = useProduct();
  return [{ title: headline || SLIDES[0].title, body: benefits.length ? benefits.join(" · ") : SLIDES[0].body }, ...SLIDES.slice(1)];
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

/** Moves through the headlines on a timer; stops for reduced motion. */
function useSlides(count: number) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (reduce || paused) return;
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [index, reduce, paused, count]);
  return { index, setIndex, setPaused };
}

function Logo({ size = "lg" }: { size?: "md" | "lg" }) {
  const { productName, logo } = useProduct();
  const box = size === "lg" ? "h-12 w-12" : "h-10 w-10";
  return (
    <p className="flex items-center gap-3">
      {logo ? (
        <img src={logo} alt="" className={cn(box, "rounded-tile bg-surface object-contain p-1.5 shadow-card")} />
      ) : (
        <span className={cn(box, "flex items-center justify-center rounded-tile bg-surface text-primary shadow-card")}>
          <GraduationCap aria-hidden className="h-6 w-6" />
        </span>
      )}
      <span className={cn("font-semibold tracking-tight", size === "lg" ? "text-2xl" : "text-xl")}>{productName}</span>
    </p>
  );
}

/* ── Brand side ──────────────────────────────────────────────────────── */

function SlideDots({ index, onPick, slides }: { index: number; onPick: (i: number) => void; slides: { title: string }[] }) {
  return (
    <div className="flex items-center gap-1.5" role="tablist" aria-label="Highlights">
      {slides.map((_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === index}
          aria-label={`Highlight ${i + 1} of ${slides.length}`}
          onClick={() => onPick(i)}
          className="group grid h-6 place-items-center px-0.5 focus-visible:outline-none"
        >
          <span
            className={cn(
              "relative block h-1.5 overflow-hidden rounded-pill transition-all duration-slow ease-out group-focus-visible:ring-2 group-focus-visible:ring-primary-foreground",
              i === index ? "w-8 bg-primary-foreground/30" : "w-1.5 bg-primary-foreground/40 group-hover:bg-primary-foreground/70",
            )}
          >
            {/* The active dot fills up until the next headline */}
            {i === index && (
              <motion.span
                key={index}
                className="absolute inset-y-0 left-0 bg-primary-foreground"
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: SLIDE_MS / 1000, ease: "linear" }}
              />
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

/** The panel's curved right edge (two forms, so it can breathe) and the paler wave behind it. */
const EDGE = [
  "M0,0 H0.93 C0.99,0.12 1,0.28 0.97,0.42 C0.93,0.58 0.84,0.66 0.84,0.80 C0.84,0.90 0.87,0.96 0.89,1 H0 Z",
  "M0,0 H0.95 C1,0.14 0.99,0.30 0.96,0.45 C0.92,0.60 0.85,0.68 0.85,0.81 C0.85,0.91 0.88,0.96 0.91,1 H0 Z",
] as const;
const EDGE_BACK = [
  "M0,0 H0.97 C1,0.10 1,0.30 1,0.44 C0.99,0.60 0.90,0.68 0.89,0.82 C0.88,0.92 0.92,0.97 0.94,1 H0 Z",
  "M0,0 H0.99 C1,0.12 1,0.32 0.99,0.47 C0.97,0.62 0.91,0.70 0.90,0.83 C0.89,0.93 0.93,0.97 0.96,1 H0 Z",
] as const;

function EdgeClips() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        <clipPath id="auth-edge" clipPathUnits="objectBoundingBox">
          <BreathingPath forms={EDGE} duration={18} />
        </clipPath>
        <clipPath id="auth-edge-back" clipPathUnits="objectBoundingBox">
          <BreathingPath forms={EDGE_BACK} duration={18} delay={1.5} />
        </clipPath>
      </defs>
    </svg>
  );
}

function BrandSide() {
  const reduce = useReducedMotion();
  const area = useRef<HTMLElement>(null);
  const tilt = usePointerTilt(area);
  const slides = useSlideList();
  const { trustedText, loginBackground } = useProduct();
  const { index, setIndex, setPaused } = useSlides(slides.length);
  const slide = slides[index] ?? slides[0];
  // The soft light follows the pointer a little.
  const glowX = useTransform(tilt.x, (v) => `${40 + v * 30}%`);
  const glowY = useTransform(tilt.y, (v) => `${55 + v * 30}%`);

  return (
    <div className="relative lg:sticky lg:top-0 lg:h-screen">
      <EdgeClips />
      {/* The paler wave that peeks out behind the curve */}
      <div aria-hidden className="absolute inset-0 hidden bg-primary/15 lg:block lg:[clip-path:url(#auth-edge-back)]" />

      <header
        ref={area}
        className="relative isolate flex min-h-[12rem] flex-col overflow-hidden bg-gradient-to-br from-primary-dark via-primary-dark to-primary text-primary-foreground lg:h-full lg:[clip-path:url(#auth-edge)]"
      >
        <motion.div
          aria-hidden
          className="absolute -z-10 h-[42rem] w-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-pill bg-primary-mid/35 blur-[120px]"
          style={{ left: glowX, top: glowY }}
        />

        <div className="flex min-h-0 flex-1 flex-col gap-6 px-6 py-6 sm:px-10 lg:gap-8 lg:py-10 lg:pl-14 lg:pr-[18%] xl:pl-20">
          <motion.div initial={reduce ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE_OUT }}>
            <Logo />
          </motion.div>

          {/* Headline */}
          <div className="lg:min-h-[8.5rem]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={index}
                initial={reduce ? false : { opacity: 0, y: 14, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.7, ease: EASE_OUT } }}
                exit={{ opacity: 0, y: -10, filter: "blur(6px)", transition: { duration: 0.35, ease: EASE_OUT } }}
                className="max-w-[32rem]"
              >
                <h2 className="text-balance text-2xl font-semibold !leading-[1.12] tracking-tight sm:text-3xl xl:text-[2.6rem]">{slide.title}</h2>
                <p className="mt-3 hidden max-w-[29rem] text-pretty text-base leading-relaxed text-primary-foreground/75 lg:block">{slide.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* The school scene, scaled to the room left */}
          <div className="relative hidden min-h-0 flex-1 lg:block">
            {loginBackground ? <img src={loginBackground} alt="" className="h-full w-full rounded-card object-cover shadow-pop" /> : <AuthScene tilt={tilt} />}
          </div>

          <div className="hidden items-center gap-4 lg:flex">
            <SlideDots index={index} onPick={setIndex} slides={slides} />
            {trustedText && <span aria-hidden className="h-4 w-px bg-primary-foreground/30" />}
            <p className="text-sm text-primary-foreground/75">{trustedText}</p>
          </div>
        </div>

        {/* Phones: the panel ends in a soft wave instead of the side curve */}
        <svg aria-hidden viewBox="0 0 1440 48" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-6 w-full text-surface sm:h-8 lg:hidden">
          <path fill="currentColor" d="M0,48 L0,30 C240,6 480,0 720,18 C960,36 1200,40 1440,12 L1440,48 Z" />
        </svg>
      </header>
    </div>
  );
}

/* ── Form side ───────────────────────────────────────────────────────── */

function HelpMenu() {
  const t = useT(useProduct().language);
  const { supportEmail, supportPhone } = useProduct();
  return (
    <div className="flex items-center justify-end gap-3 text-sm">
      <span className="hidden text-fg-muted sm:inline">{t("auth.needHelp")}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-pill bg-surface-muted px-4 font-medium text-fg transition-colors duration-fast hover:bg-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <LifeBuoy className="h-4 w-4 text-fg-muted" aria-hidden />
            {t("auth.contactSupport")}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-w-xs rounded-tile border-border bg-surface p-4 shadow-pop">
          <p className="text-sm font-semibold text-fg">Your school office can help</p>
          <p className="mt-1 text-sm text-fg-muted">
            School accounts are created by the school. Ask the office to send your username again, unlock your account or reset your password. Forgot it yourself? Use “Forgot password?”.
          </p>
          {(supportEmail || supportPhone) && (
            <p className="mt-2 text-xs text-fg-muted">
              School offices can reach us at {[supportEmail, supportPhone].filter(Boolean).join(" · ")}.
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function TrustFooter() {
  const t = useT(useProduct().language);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 text-xs font-medium text-fg-muted">
        <span className="h-px flex-1 bg-border" />
        {t("auth.secureSignIn")}
        <span className="h-px flex-1 bg-border" />
      </div>
      <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs text-fg-muted sm:text-[0.8125rem]">
        {TRUST.map(({ icon: Icon, key }, i) => (
          <li key={key} className={cn("flex items-center gap-1.5 whitespace-nowrap", i > 0 && "sm:border-l sm:border-border sm:pl-3")}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {t(key)}
          </li>
        ))}
      </ul>
      <p className="text-center text-xs leading-relaxed text-fg-muted sm:text-sm">
        Your school account is created by your school office.
        <br className="hidden sm:block" /> Don't have one? <span className="font-medium text-primary">Contact your school.</span>
      </p>
      <p className="flex justify-center gap-3 text-xs text-fg-muted">
        <Link to="/legal/terms" className="hover:text-fg hover:underline">Terms</Link>
        <span aria-hidden>·</span>
        <Link to="/legal/privacy" className="hover:text-fg hover:underline">Privacy</Link>
      </p>
    </div>
  );
}

/** `direction`: which way the next step slides in; 0 cross-fades (the welcome). */
export function AuthShell({ step, direction = 1, shake = 0, children }: { step: string; direction?: 1 | -1 | 0; shake?: number; children: ReactNode }) {
  const { productName, favicon } = useProduct();
  const reduce = useReducedMotion();
  const [year] = useState(() => new Date().getFullYear());
  useProductTheme();
  useDevCodes();
  useBrowserTab(`Sign in · ${productName}`, favicon);

  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <BrandSide />

      <main className="relative flex min-w-0 flex-col px-5 pb-6 pt-5 sm:px-10 lg:min-h-screen lg:px-14 lg:py-10 xl:px-20">
        {/* A faint wash of the brand colour in the corner */}
        <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-80 w-80 bg-[radial-gradient(circle_at_top_right,hsl(var(--color-primary)/0.08),transparent_70%)]" />
        <HelpMenu />
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 }}
          className="relative mx-auto flex w-full max-w-[27rem] flex-1 flex-col justify-center py-8"
        >
          <ErrorShake trigger={shake}>
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div key={step} custom={direction} variants={stepSlide} initial="enter" animate="center" exit="exit">
                {children}
              </motion.div>
            </AnimatePresence>
          </ErrorShake>
        </motion.div>
        <div className="relative mx-auto w-full max-w-[27rem]">
          <TrustFooter />
          <p className="mt-5 text-center text-2xs text-fg-muted/80">
            © {year} {productName}
          </p>
        </div>
      </main>
    </div>
  );
}

export function StepHeading({ title, align = "center", children }: { title: string; align?: "center" | "start"; children?: ReactNode }) {
  return (
    <div className={cn("space-y-2", align === "center" ? "text-center" : "text-left")}>
      <h1 className={cn("font-semibold tracking-tight text-fg", align === "start" ? "text-3xl sm:text-4xl" : "text-2xl")}>{title}</h1>
      {children && <p className={cn("text-fg-muted", align === "start" ? "text-base" : "text-sm")}>{children}</p>}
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
