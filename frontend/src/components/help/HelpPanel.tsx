/**
 * Help for the page you're on: short how-tos, keyboard shortcuts, what's new,
 * and a support form already filled with the page, your role and the version.
 */
import { branding } from "@/services/branding";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ChevronDown, Keyboard, LifeBuoy, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { pageName } from "@/config/pageNames";
import { helpFor, SHORTCUTS } from "@/config/help";
import { APP_VERSION } from "@/config/releases";
import { useReleases } from "@/hooks/useReleases";
import { useSchoolSetting } from "@/hooks/settings/useSettings";
import { useFormat } from "@/hooks/useFormat";
import { fastTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { auditService } from "@/services/auditService";
import { lastError } from "@/services/errorLog";
import type { SupportPrefill } from "@/services/helpBus";
import { toAccounts } from "@/services/outbox";

export function HelpPanel({ open, onOpenChange, pathname, support, hasNews }: { open: boolean; onOpenChange: (open: boolean) => void; pathname: string; /** Open on the support form, prefilled. */ support: SupportPrefill | null; /** A release the person hasn't seen. */ hasNews: boolean }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Help" description={pageName(pathname) ?? `${branding().shortName} help`} widthClassName="max-w-md">
      {open && <Content pathname={pathname} support={support} hasNews={hasNews} />}
    </Drawer>
  );
}

function Content({ pathname, support, hasNews }: { pathname: string; support: SupportPrefill | null; hasNews: boolean }) {
  const articles = helpFor(pathname);
  const [expanded, setExpanded] = useState<string | null>(support ? null : (articles[0]?.id ?? null));
  const format = useFormat();
  const supportRef = useRef<HTMLElement>(null);
  const news = useReleases();
  useEffect(() => {
    if (support) window.setTimeout(() => supportRef.current?.scrollIntoView({ block: "start" }), 250);
  }, [support]);

  return (
    <div className="space-y-6 p-5">
      {hasNews && (
        <Card variant="dark-pattern" className="p-card" role="status">
          <p className="flex items-center gap-2 text-title font-semibold">
            <Sparkles aria-hidden className="h-5 w-5" />
            What's new in {news[0].id}
          </p>
          <p className="mt-2 text-sm text-primary-foreground/90">{news[0].detail}</p>
        </Card>
      )}

      <section aria-labelledby="help-how">
        <h2 id="help-how" className="mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
          <BookOpen aria-hidden className="h-4 w-4 text-primary" />
          How to
        </h2>
        <ul className="divide-y divide-border">
          {articles.map((a) => {
            const isOpen = expanded === a.id;
            return (
              <li key={a.id} className="py-3">
                <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : a.id)} className="flex w-full items-center gap-3 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  <IconTile icon={BookOpen} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-fg">{a.title}</span>
                    <span className="block text-xs text-fg-muted">{a.steps.length} steps</span>
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-pill border border-border">
                    <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform duration-fast", isOpen && "rotate-180")} />
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.ol initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fastTransition} className="mt-3 space-y-2 pl-1">
                      {a.steps.map((step, i) => (
                        <li key={step} className="flex gap-3 text-sm text-fg">
                          <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-xs font-semibold text-primary">
                            {i + 1}
                          </span>
                          {step}
                        </li>
                      ))}
                    </motion.ol>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="help-keys">
        <h2 id="help-keys" className="mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
          <Keyboard aria-hidden className="h-4 w-4 text-primary" />
          Keyboard shortcuts
        </h2>
        <dl className="space-y-1.5">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-fg-muted">{s.does}</dt>
              <dd>
                <kbd className="whitespace-nowrap rounded-control bg-surface-muted px-2 py-1 font-sans text-xs text-fg">{s.keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="help-new">
        <h2 id="help-new" className="mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
          <Sparkles aria-hidden className="h-4 w-4 text-primary" />
          What's new
        </h2>
        <ul className="space-y-3">
          {news.slice(0, 3).map((r, i) => (
            <li key={r.id} className="rounded-tile border border-border p-3">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                {r.title}
                <StatusChip tone={i === 0 ? "brand" : "neutral"}>{r.id}</StatusChip>
                <span className="ml-auto text-xs font-normal text-fg-muted">{format.date(r.date)}</span>
              </p>
              <p className="mt-1 text-xs text-fg-muted">{r.detail}</p>
            </li>
          ))}
        </ul>
      </section>

      <section ref={supportRef} aria-labelledby="help-support" className="scroll-mt-2">
        <h2 id="help-support" className="mb-2 flex items-center gap-2 text-sm font-semibold text-fg">
          <LifeBuoy aria-hidden className="h-4 w-4 text-primary" />
          Contact support
        </h2>
        <SupportForm key={support?.code ?? "form"} prefill={support ?? { page: pathname, code: lastError()?.code }} />
      </section>
    </div>
  );
}

function SupportForm({ prefill }: { prefill: SupportPrefill }) {
  const { user, roles } = useSession();
  const email = useSchoolSetting("system.supportEmail");
  const phone = useSchoolSetting("system.supportPhone");
  const role = user.roles.map((r) => roles.find((x) => x.id === r.roleId)?.name ?? r.roleId).join(", ");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  if (sent) {
    return (
      <div role="status" className="rounded-tile bg-success-soft p-4 text-sm text-fg">
        <p className="font-semibold">Message sent.</p>
        <p className="mt-1 text-fg-muted">Reference {sent}. The school's support contact will get back to you.</p>
      </div>
    );
  }

  const send = () => {
    if (message.trim().length < 5) return setError("Describe the problem in a few words.");
    const reference = prefill.code ?? `SUP-${Date.now().toString(36).slice(-5).toUpperCase()}`;
    const to = email || "support@school";
    toAccounts([{ contactId: `support:${to}`, name: "Support", phone: null, role: "staff" }], { source: "settings", trigger: "Support request", channels: ["email"], title: `Support ${reference}`, body: `${message.trim()}\nPage: ${prefill.page}\nFrom: ${user.name} (${role})\nVersion: ${APP_VERSION}${prefill.code ? `\nError: ${prefill.code}` : ""}`, label: "Support" });
    auditService.record({ module: "system", area: "support", action: "created", item: `Support request ${reference} about ${prefill.page}` });
    setSent(reference);
    toast.success("Support has your message.");
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Page">
          <Input value={prefill.page} readOnly />
        </FormField>
        <FormField label="Your role">
          <Input value={role} readOnly />
        </FormField>
        <FormField label="App version">
          <Input value={APP_VERSION} readOnly />
        </FormField>
        <FormField label="Error code">
          <Input value={prefill.code ?? "None"} readOnly />
        </FormField>
      </div>
      <FormField label="What happened?" required error={error || undefined}>
        <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What were you doing when it went wrong?" />
      </FormField>
      <Button type="submit" shape="pill" className="w-full">
        <Send aria-hidden />
        Send to support
      </Button>
      {phone && <p className="text-center text-xs text-fg-muted">Or call {phone}</p>}
    </form>
  );
}
