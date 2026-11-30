/**
 * Printed credentials: one A5 slip, or an A4 sheet of eight to cut apart. Mount
 * while `usePrint` reports `printing`.
 */
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { PrintSheet } from "@/components/print/PrintSheet";
import { Letterhead } from "@/components/reports/Letterhead";
import { slipPages, type CredentialSlip } from "@/lib/auth/slips";
import type { SchoolDocumentProfile } from "@/types/reports";

function Details({ slip, large }: { slip: CredentialSlip; large?: boolean }) {
  const rows = [
    ["Sign in at", slip.loginUrl],
    ["Username", slip.username],
    ["Temporary password", slip.password],
  ];
  return (
    <>
      <p className={large ? "text-lg font-semibold text-fg" : "text-sm font-semibold leading-tight text-fg"}>{slip.name}</p>
      <p className="text-2xs text-fg-muted">{[slip.roleName, slip.detail].filter(Boolean).join(" · ")}</p>
      <dl className={large ? "mt-4 space-y-2" : "mt-1.5 space-y-0.5"}>
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-2">
            <dt className={large ? "w-36 shrink-0 text-sm text-fg-muted" : "w-24 shrink-0 text-2xs text-fg-muted"}>{label}</dt>
            <dd className={large ? "break-all font-mono text-base font-semibold text-fg" : "break-all font-mono text-xs font-semibold text-fg"}>{value}</dd>
          </div>
        ))}
      </dl>
      <ol className={large ? "mt-4 list-decimal space-y-1 pl-5 text-sm text-fg" : "mt-1.5 list-decimal pl-4 text-2xs leading-snug text-fg-muted"}>
        {slip.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </>
  );
}

/** One person's slip on A5. */
export function SingleSlip({ slip, profile }: { slip: CredentialSlip; profile: SchoolDocumentProfile }) {
  return (
    <PrintSheet title={`Login details - ${slip.name}`}>
      <div className="print-a5 space-y-4 text-fg">
        <Letterhead profile={profile} layout="stacked" title="Your login details" subtitle="Confidential: keep it to yourself" />
        <div>
          <Details slip={slip} large />
        </div>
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
              <article key={slip.accountId} className="break-inside-avoid overflow-hidden border border-dashed border-border p-2.5">
                <header className="mb-1.5 flex items-center gap-1.5 border-b border-primary pb-1">
                  <SchoolEmblem src={profile.logoUrl} className={profile.logoUrl ? "h-6 w-6" : "w-5"} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold leading-tight">{profile.name}</p>
                    <p className="truncate text-2xs leading-tight text-fg-muted">{profile.contactLine ?? [profile.address, profile.phone].filter(Boolean).join(" · ")}</p>
                  </div>
                </header>
                <Details slip={slip} />
              </article>
            ))}
          </div>
        </section>
      ))}
    </PrintSheet>
  );
}
