/**
 * Credentials just issued, shown once: a card for one person, or a summary with
 * printable slips for many. Passwords live only in this view and on paper.
 */
import { useState } from "react";
import { Copy, Eye, EyeOff, Link2, Mail, MessageSquare, Printer } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { SingleSlip, SlipSheet } from "@/components/auth/CredentialPrint";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { StatusChip } from "@/components/ui/StatusChip";
import { usePrint } from "@/hooks/usePrint";
import { buildSlips, credentialText, SLIPS_PER_PAGE, type CredentialSlip, type IssuedCredential, type LinkedAccount } from "@/lib/auth/slips";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { authService, type AdminTarget } from "@/services/authService";
import type { SchoolDocumentProfile } from "@/types/reports";

interface PanelProps {
  credentials: IssuedCredential[];
  profile: SchoolDocumentProfile;
  /** Platform staff managing a school's administrators. */
  target?: AdminTarget;
}

function useDelivery({ credentials, target }: PanelProps) {
  const { printing, print } = usePrint();
  const ids = credentials.map((c) => c.accountId);
  const send = useMutation({
    mutationFn: (channel: "sms" | "email") => authService.resendCredentials(ids, target, channel),
    onSuccess: (r, channel) => {
      const missing = channel === "sms" ? "phone number" : "email address";
      if (r.sent) toast.success(`Sign-in details sent to ${formatCount(r.sent)} by ${channel === "sms" ? "SMS" : "email"}.`, { description: `The password is not included.${r.skipped ? ` ${r.skipped} have no ${missing}.` : ""}` });
      else toast.warning(`Nothing sent: no ${missing}.`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const printSlips = () => {
    authService.recordPrinted(ids, target).catch((e: Error) => toast.error(e.message));
    print();
  };
  return { printing, printSlips, send };
}

export function CredentialCard(props: PanelProps) {
  const { printing, printSlips, send } = useDelivery(props);
  const [slip] = buildSlips(props.credentials, props.profile.name, window.location.origin);
  const copy = () => navigator.clipboard.writeText(credentialText(slip)).then(() => toast.success("Login details copied."), () => toast.error("Couldn't copy. Select the text and copy it yourself."));
  const rows = [
    ["Sign in at", slip.loginUrl],
    ["Username", slip.username],
  ];
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-card border border-border">
        <div className="relative overflow-hidden bg-gradient-to-br from-primary-dark via-primary to-primary-mid px-4 py-3 text-primary-foreground">
          <PatternBackground variant="waves" />
          <p className="relative text-xs uppercase tracking-wider text-primary-foreground/80">{props.profile.name}</p>
          <p className="relative text-lg font-semibold">{slip.name}</p>
          <p className="relative text-sm text-primary-foreground/80">{[slip.roleName, slip.detail].filter(Boolean).join(" · ")}</p>
        </div>
        <dl className="space-y-2.5 p-4">
          {rows.map(([label, value]) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="text-sm text-fg-muted">{label}</dt>
              <dd className="select-all break-all font-mono text-sm font-semibold text-fg">{value}</dd>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-tile bg-primary-soft px-3 py-2.5">
            <dt className="text-sm text-fg">Temporary password</dt>
            <dd className="select-all font-mono text-lg font-semibold tracking-wide text-fg">{slip.password}</dd>
          </div>
          {slip.mustChangePassword && <p className="text-xs text-fg-muted">Must change on first login.</p>}
        </dl>
      </div>
      <Callout tone="warning" title="The password is shown only once">
        Copy or print it now. If it is lost, reset the password to make a new one. Messages carry the username and sign-in address, never the password.
      </Callout>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button variant="outline" shape="pill" onClick={() => void copy()}>
          <Copy aria-hidden /> Copy
        </Button>
        <Button variant="outline" shape="pill" onClick={printSlips}>
          <Printer aria-hidden /> Print
        </Button>
        <Button variant="outline" shape="pill" loading={send.isPending && send.variables === "sms"} onClick={() => send.mutate("sms")}>
          <MessageSquare aria-hidden /> SMS
        </Button>
        <Button variant="outline" shape="pill" loading={send.isPending && send.variables === "email"} onClick={() => send.mutate("email")}>
          <Mail aria-hidden /> Email
        </Button>
      </div>
      {printing && <SingleSlip slip={slip} profile={props.profile} />}
    </div>
  );
}

const GROUPS = [
  { key: "student", title: "Students", match: (r: string) => /student/i.test(r) },
  { key: "parent", title: "Parents", match: (r: string) => /parent|guardian/i.test(r) },
  { key: "staff", title: "Staff", match: () => true },
] as const;

function Stat({ label, value, tone }: { label: string; value: number; tone?: "brand" | "muted" }) {
  return (
    <div className={cn("rounded-tile border px-3 py-2.5", tone === "brand" ? "border-primary/30 bg-primary-soft/50" : "border-border bg-surface-muted/50")}>
      <p className="text-xs text-fg-muted">{label}</p>
      <p className="text-xl font-semibold tabular text-fg">{formatCount(value)}</p>
    </div>
  );
}

function LoginRow({ slip, reveal }: { slip: CredentialSlip; reveal: boolean }) {
  const copy = () => navigator.clipboard.writeText(credentialText(slip)).then(() => toast.success(`Login details for ${slip.name} copied.`), () => toast.error("Couldn't copy."));
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 transition-colors duration-fast hover:bg-surface-muted/60">
      <PersonAvatar name={slip.name} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{slip.name}</p>
        <p className="truncate text-xs text-fg-muted">{[slip.roleName, slip.detail].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="hidden shrink-0 text-right sm:block">
        <p className="select-all font-mono text-xs font-semibold text-fg">{slip.username}</p>
        <p className="font-mono text-xs tracking-wide text-fg-muted">{reveal ? <span className="select-all text-fg">{slip.password}</span> : "•••••••••"}</p>
      </div>
      <Button variant="ghost" size="xs" shape="pill" onClick={() => void copy()} aria-label={`Copy login details for ${slip.name}`} title="Copy">
        <Copy aria-hidden />
      </Button>
    </li>
  );
}

export function CredentialSummary(props: PanelProps & { linked?: LinkedAccount[] }) {
  const { printing, printSlips, send } = useDelivery(props);
  const [printed, setPrinted] = useState(false);
  const [reveal, setReveal] = useState(false);
  const linked = props.linked ?? [];
  const slips = buildSlips(props.credentials, props.profile.name, window.location.origin);
  const pages = Math.ceil(slips.length / SLIPS_PER_PAGE);
  const grouped = GROUPS.map((g) => ({ ...g, slips: [] as CredentialSlip[] }));
  for (const slip of slips) grouped.find((g) => g.match(slip.roleName))!.slips.push(slip);
  const count = (key: string) => grouped.find((g) => g.key === key)!.slips.length;

  return (
    <div className="space-y-4 text-left">
      <div className={cn("grid gap-2", linked.length ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
        <Stat label="New logins" value={slips.length} tone="brand" />
        <Stat label="Students" value={count("student")} />
        <Stat label="Parents" value={count("parent")} />
        {linked.length > 0 && <Stat label="Already had a login" value={linked.length} />}
      </div>

      {slips.length > 0 && (
        <div className="overflow-hidden rounded-tile border border-border">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-3 py-2">
            <span className="text-xs font-medium text-fg-muted">Username and temporary password</span>
            <Button variant="ghost" size="xs" shape="pill" onClick={() => setReveal((v) => !v)} aria-pressed={reveal}>
              {reveal ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {reveal ? "Hide passwords" : "Show passwords"}
            </Button>
          </div>
          <div className="max-h-56 overflow-y-auto">
            {grouped
              .filter((g) => g.slips.length)
              .map((g) => (
                <section key={g.key} aria-label={g.title}>
                  <h3 className="sticky top-0 z-10 border-b border-border/60 bg-surface px-3 py-1.5 text-2xs font-semibold uppercase tracking-wider text-fg-muted">
                    {g.title} · {g.slips.length}
                  </h3>
                  <ul className="divide-y divide-border/60">
                    {g.slips.map((slip) => (
                      <LoginRow key={slip.accountId} slip={slip} reveal={reveal} />
                    ))}
                  </ul>
                </section>
              ))}
          </div>
        </div>
      )}

      {linked.length > 0 && (
        <div className="overflow-hidden rounded-tile border border-border">
          <div className="border-b border-border bg-surface-muted/60 px-3 py-2">
            <p className="text-xs font-medium text-fg">Parents who already had a login</p>
            <p className="text-xs text-fg-muted">The new child was added to their account. No new password: they sign in as before.</p>
          </div>
          <ul className="max-h-32 divide-y divide-border/60 overflow-y-auto">
            {linked.map((l) => (
              <li key={l.accountId} className="flex items-center gap-3 px-3 py-2.5">
                <PersonAvatar name={l.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{l.name}</p>
                  <p className="truncate text-xs text-fg-muted">Now also linked to {l.children.join(", ")}</p>
                </div>
                <span className="hidden font-mono text-xs text-fg-muted sm:inline">{l.username}</span>
                <StatusChip tone="info" size="sm">
                  <Link2 aria-hidden className="mr-1 inline h-3 w-3" />
                  Linked
                </StatusChip>
              </li>
            ))}
          </ul>
        </div>
      )}

      {slips.length > 0 && (
        <>
          <Callout tone="warning" title="Passwords are shown only once">
            Print the slips before closing: {pages} A4 {pages === 1 ? "page" : "pages"}, {SLIPS_PER_PAGE} slips each. Hand each slip to its owner and destroy spare copies.
          </Callout>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              shape="pill"
              size="lg"
              onClick={() => {
                setPrinted(true);
                printSlips();
              }}
            >
              <Printer aria-hidden /> Print slips
            </Button>
            <Button variant="outline-primary" shape="pill" size="lg" loading={send.isPending} onClick={() => send.mutate("sms")}>
              <MessageSquare aria-hidden /> Send by SMS
            </Button>
            {printed && <StatusChip tone="success">Sent to the printer</StatusChip>}
          </div>
        </>
      )}
      {printing && <SlipSheet slips={slips} profile={props.profile} />}
    </div>
  );
}

export const CredentialPanel = (props: PanelProps & { linked?: LinkedAccount[] }) => (props.credentials.length === 1 && !props.linked?.length ? <CredentialCard {...props} /> : <CredentialSummary {...props} />);
