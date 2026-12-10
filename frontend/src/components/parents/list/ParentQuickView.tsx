import { BadgeCheck, Mail, MessageSquare, Phone, PhoneOff, Pin } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { commPaths } from "@/components/communication/meta";
import { APP_STATUS, BAND, LANGUAGE_LABEL, lastActive, RELATION_LABEL } from "@/components/parents/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { ErrorState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useParent } from "@/hooks/parents/useParents";
import { useFormat } from "@/hooks/useFormat";
import type { GuardianDetail } from "@/types/parents";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{title}</h3>
      {children}
    </section>
  );
}

function Body({ p }: { p: GuardianDetail }) {
  const format = useFormat();
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <PersonAvatar name={p.name} src={p.photo ?? undefined} size="lg" />
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5">
            <StatusChip tone="neutral">{RELATION_LABEL[p.relation]}</StatusChip>
            <StatusChip tone={APP_STATUS[p.app].tone}>{APP_STATUS[p.app].label}</StatusChip>
            {p.tags.map((t) => <StatusChip key={t} tone="brand">{t}</StatusChip>)}
          </div>
        </div>
      </div>

      <Section title="Contact">
        <ul className="divide-y divide-border rounded-control border border-border">
          {p.phones.map((ph) => (
            <li key={ph.number} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              {ph.verified ? <Phone className="h-4 w-4 text-fg-muted" aria-hidden /> : <PhoneOff className="h-4 w-4 text-danger" aria-hidden />}
              <span className="flex-1 tabular text-fg">{ph.number}</span>
              {ph.verified ? (
                <span className="inline-flex items-center gap-1 text-xs text-success"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Verified</span>
              ) : (
                <span className="text-xs text-danger">Not verified</span>
              )}
              {ph.smsOptOut && <span className="text-xs text-fg-muted">No SMS</span>}
            </li>
          ))}
          {p.email && (
            <li className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <Mail className="h-4 w-4 text-fg-muted" aria-hidden />
              <span className="flex-1 truncate text-fg">{p.email}</span>
            </li>
          )}
        </ul>
        <p className="text-xs text-fg-muted">
          Prefers {LANGUAGE_LABEL[p.language]} · {p.preferredChannel === "app" ? "the parent app" : p.preferredChannel === "sms" ? "SMS" : "email"}
          {p.occupation ? ` · ${p.occupation}${p.organisation ? `, ${p.organisation}` : ""}` : ""}
        </p>
      </Section>

      <Section title={p.links.length === 1 ? "Child" : "Children"}>
        <ul className="space-y-1">
          {p.links.map((l) => (
            <li key={l.id}>
              <Link to={`/students/${l.child.id}`} className="flex items-center gap-3 rounded-control px-2 py-2 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                <PersonAvatar name={l.child.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{l.child.name}</span>
                  <span className="block text-xs text-fg-muted">
                    {l.child.className}{l.child.section ? ` · ${l.child.section}` : ""} · {RELATION_LABEL[l.relation]}
                    {l.isPrimaryContact ? " · Main contact" : ""}{l.isFeePayer ? " · Pays fees" : ""}
                  </span>
                </span>
                {l.hasCustody === "restricted" && <StatusChip tone="danger">Custody note</StatusChip>}
              </Link>
              {l.legalNote && <p className="ml-11 mt-1 rounded-control bg-danger-soft px-3 py-2 text-xs text-danger">{l.legalNote}</p>}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Parent app and engagement">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-control bg-surface-muted p-3">
            <p className="text-xs text-fg-muted">Parent app</p>
            <p className="mt-0.5 text-sm font-medium text-fg">{p.accountId ? lastActive(p.appLastActiveDays) : "No account yet"}</p>
          </div>
          <div className="rounded-control bg-surface-muted p-3">
            <p className="text-xs text-fg-muted">Engagement</p>
            <p className="mt-0.5 flex items-center gap-2 text-sm font-medium text-fg">
              <span className="tabular">{p.engagement}</span>
              <StatusChip tone={BAND[p.engagementBand].tone}>{BAND[p.engagementBand].label}</StatusChip>
            </p>
          </div>
        </div>
        {p.familyDues > 0 && (
          <p className="text-sm text-fg">
            Family owes <span className={p.duesOverdue ? "font-semibold text-danger" : "font-semibold"}>{format.money(p.familyDues * 100)}</span>
            {p.duesOverdue ? ", some of it overdue." : "."}
          </p>
        )}
      </Section>

      {p.notes.length > 0 && (
        <Section title="Staff notes">
          <ul className="space-y-2">
            {p.notes.map((n) => (
              <li key={n.id} className="rounded-control border border-border p-3 text-sm">
                <p className="text-fg">{n.pinned && <Pin className="mr-1 inline h-3.5 w-3.5 text-primary" aria-label="Pinned" />}{n.text}</p>
                <p className="mt-1 text-xs text-fg-muted">{n.authorName ?? "Staff"} · {format.date(n.createdAt)}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** Quick look at a parent from the list, without leaving it. */
export function ParentQuickView({ id, onClose }: { id: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  const parent = useParent(id);
  return (
    <Drawer
      open={Boolean(id)}
      onOpenChange={(o) => !o && onClose()}
      title={parent.data?.name ?? "Parent"}
      description="Contacts, children and how this family uses the parent app."
      widthClassName="max-w-lg"
      footer={
        parent.data && (
          <div className="flex gap-2">
            <Button className="flex-1" shape="pill" permission="communication.create" onClick={() => navigate(commPaths.compose({ type: "message", to: `people:${parent.data!.id}` }))}>
              <MessageSquare aria-hidden />
              Message
            </Button>
          </div>
        )
      }
    >
      <div className="p-5">
      {parent.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-16 rounded-control" />
          <Skeleton className="h-28 rounded-control" />
          <Skeleton className="h-24 rounded-control" />
        </div>
      ) : parent.isError || !parent.data ? (
        <ErrorState compact onRetry={() => void parent.refetch()} />
      ) : (
        <Body p={parent.data} />
      )}
      </div>
    </Drawer>
  );
}
