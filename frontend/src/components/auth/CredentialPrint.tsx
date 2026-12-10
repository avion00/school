/**
 * Printed credentials: one A5 slip, or an A4 sheet of eight to cut apart. Mount
 * while `usePrint` reports `printing`.
 */
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { PrintSheet } from "@/components/print/PrintSheet";
import { Letterhead } from "@/components/reports/Letterhead";
import { slipPages, type CredentialSlip } from "@/lib/auth/slips";
import type { SchoolDocumentProfile } from "@/types/reports";

/** Username and password in boxes, the sign-in address under them. */
function Credentials({ slip, large }: { slip: CredentialSlip; large?: boolean }) {
  return (
    <div className={large ? "space-y-3" : "space-y-1.5"}>
      <div className={large ? "grid grid-cols-2 gap-3" : "grid grid-cols-2 gap-1.5"}>
        <div className={large ? "rounded-tile border border-border px-3 py-2" : "rounded-control border border-border px-2 py-1"}>
          <p className={large ? "text-xs uppercase tracking-wider text-fg-muted" : "text-[7pt] uppercase tracking-wider text-fg-muted"}>Username</p>
          <p className={large ? "break-all font-mono text-lg font-semibold text-fg" : "break-all font-mono text-[9pt] font-semibold leading-tight text-fg"}>{slip.username}</p>
        </div>
        <div className={large ? "rounded-tile border-2 border-primary px-3 py-2" : "rounded-control border-[1.5px] border-primary px-2 py-1"}>
          <p className={large ? "text-xs uppercase tracking-wider text-primary" : "text-[7pt] uppercase tracking-wider text-primary"}>Temporary password</p>
          <p className={large ? "break-all font-mono text-lg font-bold tracking-wide text-fg" : "break-all font-mono text-[9pt] font-bold leading-tight tracking-wide text-fg"}>{slip.password}</p>
        </div>
      </div>
      <p className={large ? "text-sm text-fg-muted" : "truncate text-[7.5pt] text-fg-muted"}>
        Sign in at <span className="font-mono font-semibold text-fg">{slip.loginUrl}</span>
      </p>
    </div>
  );
}

function Steps({ slip, large }: { slip: CredentialSlip; large?: boolean }) {
  return (
    <ol className={large ? "space-y-1.5" : "space-y-0.5"}>
      {slip.steps.map((step, i) => (
        <li key={step} className={large ? "flex items-start gap-2 text-sm text-fg" : "flex items-start gap-1.5 text-[7.5pt] leading-snug text-fg-muted"}>
          <span className={large ? "flex h-5 w-5 shrink-0 items-center justify-center rounded-pill border border-primary text-xs font-semibold text-primary" : "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-pill border border-primary text-[6.5pt] font-semibold text-primary"}>{i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  );
}

function Person({ slip, large }: { slip: CredentialSlip; large?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <p className={large ? "text-2xl font-semibold tracking-tight text-fg" : "truncate text-[11pt] font-semibold leading-tight tracking-tight text-fg"}>{slip.name}</p>
      <p className={large ? "shrink-0 rounded-pill border border-border px-2.5 py-0.5 text-xs text-fg-muted" : "shrink-0 rounded-pill border border-border px-1.5 text-[7pt] text-fg-muted"}>{[slip.roleName, slip.detail].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/** One person's slip on A5. */
export function SingleSlip({ slip, profile }: { slip: CredentialSlip; profile: SchoolDocumentProfile }) {
  return (
    <PrintSheet title={`Login details - ${slip.name}`}>
      <div className="print-a5 space-y-4 text-fg">
        <Letterhead profile={profile} layout="stacked" title="Your login details" subtitle="Confidential: keep it to yourself" />
        <div className="space-y-5 rounded-card border border-border p-5">
          <Person slip={slip} large />
          <Credentials slip={slip} large />
          <div className="border-t border-border pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">How to sign in</p>
            <Steps slip={slip} large />
          </div>
        </div>
        <p className="text-center text-xs text-fg-muted">Confidential. Keep this slip private and destroy it after your first sign-in.</p>
      </div>
    </PrintSheet>
  );
}

/** Eight slips to an A4 page, each with the school's letterhead. */
export function SlipSheet({ slips, profile }: { slips: CredentialSlip[]; profile: SchoolDocumentProfile }) {
  const pages = slipPages(slips);
  return (
    <PrintSheet title="Credential slips">
      {pages.map((page, i) => (
        <section key={page[0].accountId} className={i < pages.length - 1 ? "break-after-page" : undefined}>
          <div className="grid grid-cols-2 grid-rows-4 text-fg" style={{ height: "272mm" }}>
            {page.map((slip) => (
              <article key={slip.accountId} className="flex break-inside-avoid flex-col overflow-hidden border border-dashed border-fg-muted/40 px-3.5 py-3">
                <header className="flex items-center gap-2 border-b-2 border-primary pb-1.5">
                  <SchoolEmblem src={profile.logoUrl} className={profile.logoUrl ? "h-7 w-7" : "w-6"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[9pt] font-semibold leading-tight text-fg">{profile.name}</p>
                    <p className="truncate text-[7pt] leading-tight text-fg-muted">{profile.contactLine ?? [profile.address, profile.phone].filter(Boolean).join(" · ")}</p>
                  </div>
                  <p className="shrink-0 text-[7pt] font-semibold uppercase tracking-[0.14em] text-primary">Login details</p>
                </header>
                <div className="mt-2 space-y-2">
                  <Person slip={slip} />
                  <Credentials slip={slip} />
                  <Steps slip={slip} />
                </div>
                <p className="mt-auto pt-1 text-center text-[6.5pt] uppercase tracking-wider text-fg-muted">Confidential · keep this slip private</p>
              </article>
            ))}
          </div>
        </section>
      ))}
    </PrintSheet>
  );
}
