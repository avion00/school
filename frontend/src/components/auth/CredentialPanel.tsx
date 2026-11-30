/**
 * Credentials just issued, shown once: a card for one person, or a summary with
 * printable slips for many. Passwords live only in this view and on paper.
 */
import { useState } from "react";
import { Copy, KeyRound, Mail, MessageSquare, Printer } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { SingleSlip, SlipSheet } from "@/components/auth/CredentialPrint";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { PatternBackground } from "@/components/ui/PatternBackground";
import { StatusChip } from "@/components/ui/StatusChip";
import { usePrint } from "@/hooks/usePrint";
import { buildSlips, credentialText, SLIPS_PER_PAGE, type IssuedCredential } from "@/lib/auth/slips";
import { formatCount } from "@/lib/format";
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

export function CredentialSummary(props: PanelProps) {
  const { printing, printSlips, send } = useDelivery(props);
  const [printed, setPrinted] = useState(false);
  const slips = buildSlips(props.credentials, props.profile.name, window.location.origin);
  const pages = Math.ceil(slips.length / SLIPS_PER_PAGE);
  return (
    <div className="space-y-4 text-left">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip tone="brand" size="md">
          <KeyRound aria-hidden className="mr-1 inline h-3.5 w-3.5" />
          {formatCount(slips.length)} logins
        </StatusChip>
        <span className="text-xs text-fg-muted">
          {pages} A4 {pages === 1 ? "page" : "pages"}, {SLIPS_PER_PAGE} slips each
        </span>
        {printed && <StatusChip tone="success">Sent to the printer</StatusChip>}
      </div>
      <ul className="max-h-52 divide-y divide-border overflow-y-auto rounded-tile border border-border px-3" aria-label="New logins">
        {slips.map((s) => (
          <li key={s.accountId} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
            <span className="min-w-0 text-sm text-fg">
              {s.name} <span className="text-xs text-fg-muted">{s.roleName}</span>
            </span>
            <span className="select-all font-mono text-xs text-fg">{s.username}</span>
          </li>
        ))}
      </ul>
      <Callout tone="warning" title="The passwords are shown only once">
        They are on the printed slips and nowhere else. Print before closing, hand each slip to its owner and destroy spare copies.
      </Callout>
      <div className="flex flex-wrap justify-center gap-3">
        <Button
          shape="pill"
          size="lg"
          onClick={() => {
            setPrinted(true);
            printSlips();
          }}
        >
          <Printer aria-hidden /> Print credential slips
        </Button>
        <Button variant="outline-primary" shape="pill" size="lg" loading={send.isPending} onClick={() => send.mutate("sms")}>
          <MessageSquare aria-hidden /> Send all by SMS
        </Button>
      </div>
      {printing && <SlipSheet slips={slips} profile={props.profile} />}
    </div>
  );
}

export const CredentialPanel = (props: PanelProps) => (props.credentials.length === 1 ? <CredentialCard {...props} /> : <CredentialSummary {...props} />);
