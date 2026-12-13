/**
 * Live previews for General & Branding, drawn from the draft values: the
 * sign-in page (a scaled copy of its brand panel and card), an email header
 * and the console header.
 */
import { AnimatePresence, motion } from "framer-motion";
import { Bell, GraduationCap, Lock, Search } from "lucide-react";

import { fastTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { usePlatformField } from "./usePlatformSettings";

function useBrand() {
  return {
    name: usePlatformField("brand.productName").value as string,
    tagline: usePlatformField("brand.tagline").value as string,
    logo: usePlatformField("brand.logoLight").value as string | null,
    logoDark: usePlatformField("brand.logoDark").value as string | null,
    color: usePlatformField("brand.color").value as string,
    headline: usePlatformField("login.headline").value as string,
    benefits: usePlatformField("login.benefits").value as string[],
    trusted: usePlatformField("login.trustedText").value as string,
    background: usePlatformField("login.background").value as string | null,
    sender: usePlatformField("email.senderName").value as string,
    supportEmail: usePlatformField("brand.supportEmail").value as string,
  };
}

function Mark({ logo, className }: { logo: string | null; className?: string }) {
  return logo ? (
    <img src={logo} alt="" className={cn("rounded-control bg-white object-contain p-0.5", className)} />
  ) : (
    <span className={cn("flex items-center justify-center rounded-control bg-white text-[--brand]", className)}>
      <GraduationCap aria-hidden className="h-3/5 w-3/5" />
    </span>
  );
}

export function LoginPreview() {
  const b = useBrand();
  return (
    <figure className="space-y-2">
      <div className="overflow-hidden rounded-tile border border-border shadow-card" style={{ ["--brand" as string]: b.color }}>
        <div className="grid aspect-[16/10] grid-cols-[1.1fr_1fr] bg-surface">
          <div className="relative flex flex-col gap-2 overflow-hidden p-3 text-white" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${b.color} 70%, black), ${b.color})` }}>
            {b.background && <img src={b.background} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />}
            <div className="relative flex items-center gap-1.5">
              <Mark logo={b.logoDark ?? b.logo} className="h-5 w-5" />
              <span className="truncate text-[0.6rem] font-semibold">{b.name || "—"}</span>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={b.headline} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fastTransition} className="relative line-clamp-3 text-[0.7rem] font-semibold leading-tight">
                {b.headline}
              </motion.p>
            </AnimatePresence>
            <ul className="relative space-y-0.5">
              {b.benefits.slice(0, 4).map((line) => (
                <li key={line} className="flex items-start gap-1 text-[0.5rem] leading-snug text-white/80">
                  <span aria-hidden className="mt-[0.2rem] h-1 w-1 shrink-0 rounded-pill bg-white/70" />
                  <span className="line-clamp-1">{line}</span>
                </li>
              ))}
            </ul>
            <p className="relative mt-auto truncate text-[0.5rem] text-white/75">{b.trusted}</p>
          </div>
          <div className="flex flex-col justify-center gap-1.5 p-3">
            <p className="text-[0.65rem] font-semibold text-fg">Sign in</p>
            <span className="h-3.5 rounded-[0.25rem] border border-border bg-surface" />
            <span className="h-3.5 rounded-[0.25rem] border border-border bg-surface" />
            <span className="mt-1 h-3.5 rounded-[0.25rem]" style={{ background: b.color }} />
            <p className="mt-1 flex items-center justify-center gap-1 text-[0.45rem] text-fg-muted">
              <Lock aria-hidden className="h-2 w-2" />
              Secure sign-in
            </p>
          </div>
        </div>
      </div>
      <figcaption className="text-xs text-fg-muted">Sign-in page</figcaption>
    </figure>
  );
}

export function EmailPreview() {
  const b = useBrand();
  return (
    <figure className="space-y-2">
      <div className="overflow-hidden rounded-tile border border-border bg-surface shadow-card">
        <div className="border-b border-border px-3 py-2 text-[0.65rem] text-fg-muted">
          <p>
            From: <span className="font-medium text-fg">{b.sender || b.name}</span> &lt;no-reply@{"…"}&gt;
          </p>
          <p>Subject: Your sign-in code</p>
        </div>
        <div className="flex items-center gap-2 px-3 py-2.5" style={{ background: b.color }}>
          <Mark logo={b.logoDark ?? b.logo} className="h-6 w-6" />
          <span className="text-xs font-semibold text-white">{b.name}</span>
        </div>
        <div className="space-y-1.5 px-3 py-3">
          <span className="block h-2 w-4/5 rounded-pill bg-surface-muted" />
          <span className="block h-2 w-3/5 rounded-pill bg-surface-muted" />
          <p className="pt-1 text-[0.6rem] text-fg-muted">
            {b.tagline} · Help: {b.supportEmail || "—"}
          </p>
        </div>
      </div>
      <figcaption className="text-xs text-fg-muted">Email header</figcaption>
    </figure>
  );
}

export function ConsoleHeaderPreview() {
  const b = useBrand();
  return (
    <figure className="space-y-2">
      <div className="flex items-center gap-2 rounded-tile border border-border bg-surface px-3 py-2 shadow-card" style={{ ["--brand" as string]: b.color }}>
        <Mark logo={b.logo} className="h-6 w-6 border border-border" />
        <span className="min-w-0 truncate text-xs font-semibold text-fg">{b.name}</span>
        <span className="rounded-pill px-1.5 py-0.5 text-[0.55rem] font-semibold text-white" style={{ background: b.color }}>
          Platform
        </span>
        <span className="ml-auto flex h-5 w-24 items-center gap-1 rounded-pill bg-surface-muted px-2 text-[0.55rem] text-fg-muted">
          <Search aria-hidden className="h-2.5 w-2.5" />
          Search
        </span>
        <Bell aria-hidden className="h-3.5 w-3.5 text-fg-muted" />
      </div>
      <figcaption className="text-xs text-fg-muted">Console header</figcaption>
    </figure>
  );
}
