import { useState } from "react";
import { ExternalLink, FileText, History, Rocket, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";

import { act, useOps } from "@/components/platform/settings/opsHooks";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useAfterRender, useCanEditPlatformSection } from "@/components/platform/settings/usePlatformSettings";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { Drawer } from "@/components/ui/drawer";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatDateTime, timeAgo } from "@/lib/format";
import { LEGAL_DOCS, latestVersion, type LegalDocId, type LegalVersion } from "@/lib/settings/platform/ops";
import { acceptanceTotals, publishLegal, saveLegalDraft } from "@/services/platform/platformOpsService";
import { opsVersion } from "@/services/platform/platformOpsStore";
import { findSchool } from "@/services/platform/platformStore";

const titleOf = (id: LegalDocId) => LEGAL_DOCS.find((d) => d.id === id)!.title;

function EditorCard({ doc }: { doc: LegalDocId }) {
  const { legal } = useOps();
  const canEdit = useCanEditPlatformSection("legal");
  const state = legal[doc];
  const latest = latestVersion(state.versions);
  const changed = !latest || latest.body !== state.draft;
  const [publishing, setPublishing] = useState(false);
  const [summary, setSummary] = useState("");
  const [require, setRequire] = useState(doc === "terms" || doc === "privacy");
  const publish = () => {
    if (act(() => publishLegal(doc, { summary, requireAcceptance: require }), require ? `${titleOf(doc)} published. School Admins will be asked to accept it.` : `${titleOf(doc)} published.`)) {
      setPublishing(false);
      setSummary("");
    }
  };
  return (
    <Card
      title={titleOf(doc)}
      icon={FileText}
      subtitle={latest ? `Version ${latest.version}, published ${formatDate(latest.publishedAt)}${changed ? " · draft has changes" : ""}` : "Not published yet"}
      className="p-card"
      wrapHeader
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" asChild>
            <Link to={`/legal/${doc}`} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              Public page
            </Link>
          </Button>
          {canEdit && (
            <Button size="sm" onClick={() => setPublishing(true)} disabled={!changed}>
              <Rocket aria-hidden />
              Publish new version
            </Button>
          )}
        </div>
      }
    >
      <Textarea aria-label={`${titleOf(doc)} text`} rows={14} value={state.draft} onChange={(e) => saveLegalDraft(doc, e.target.value)} disabled={!canEdit} className="font-[inherit] leading-relaxed" />
      <p className="mt-2 text-xs text-fg-muted">The draft saves as you type. Schools only see published versions. Blank lines start new paragraphs.</p>
      <ConfirmDialog open={publishing} onOpenChange={setPublishing} icon={Rocket} title={`Publish ${titleOf(doc)} v${(latest?.version ?? 0) + 1}?`} description="It replaces the current version on the public page straight away." confirmLabel="Publish" confirmDisabled={!summary.trim()} onConfirm={publish}>
        <div className="space-y-4">
          <FormField label="What changed" hint="One line, shown in the version history and to School Admins.">
            <Input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Clearer section on how long we keep data" autoFocus />
          </FormField>
          <label className="flex items-start gap-2 text-sm text-fg">
            <Checkbox checked={require} onCheckedChange={(on) => setRequire(on === true)} className="mt-0.5" />
            <span>
              School Admins must accept it
              <span className="block text-xs text-fg-muted">They see it when they next open the app and can't continue until they accept.</span>
            </span>
          </label>
        </div>
      </ConfirmDialog>
    </Card>
  );
}

function VersionsCard({ doc }: { doc: LegalDocId }) {
  const { legal } = useOps();
  const [viewing, setViewing] = useState<LegalVersion | null>(null);
  const versions = [...legal[doc].versions].sort((a, b) => b.version - a.version);
  return (
    <Card title="Version history" icon={History} className="p-card" wrapHeader>
      <ul className="divide-y divide-border">
        {versions.map((v) => (
          <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">
                Version {v.version} · {v.summary}
              </p>
              <p className="text-xs text-fg-muted">
                {formatDateTime(v.publishedAt)} by {v.publishedBy}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {v.requireAcceptance && <StatusChip tone="info">Acceptance required</StatusChip>}
              <Button size="xs" variant="outline" onClick={() => setViewing(v)}>
                View
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Drawer open={!!viewing} onOpenChange={(o) => !o && setViewing(null)} title={viewing ? `${titleOf(doc)} · version ${viewing.version}` : ""} description={viewing?.summary}>
        <div className="space-y-3 p-5 text-sm leading-relaxed text-fg">
          {viewing?.body.split(/\n{2,}/).map((p, i) => (
            <p key={i} className="whitespace-pre-line">
              {p}
            </p>
          ))}
        </div>
      </Drawer>
    </Card>
  );
}

function AcceptanceCard() {
  const { acceptances } = useOps();
  const totals = useAfterRender(() => acceptanceTotals(), String(opsVersion()));
  const rows = LEGAL_DOCS.filter((d) => totals?.[d.id]);
  const recent = [...acceptances].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  return (
    <Card title="Who has accepted" icon={UserCheck} subtitle="School Admins in every open school, for the latest version that needs acceptance." className="p-card" wrapHeader>
      {rows.length ? (
        <ul className="space-y-4">
          {rows.map((d) => {
            const t = totals![d.id]!;
            return (
              <li key={d.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-fg">
                    {d.title} <span className="text-fg-muted">v{t.version}</span>
                  </span>
                  <span className="tabular text-xs text-fg-muted">
                    {t.accepted} of {t.admins} accepted
                  </span>
                </div>
                <ProgressBar value={t.admins ? (t.accepted / t.admins) * 100 : 0} tone={t.accepted === t.admins ? "success" : "brand"} label={`${d.title} acceptance`} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">No published version asks for acceptance.</p>
      )}
      {recent.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-2xs font-semibold uppercase tracking-wide text-fg-muted">Recent acceptances</p>
          <ul className="divide-y divide-border rounded-tile border border-border">
            {recent.map((a) => (
              <li key={`${a.docId}:${a.version}:${a.schoolId}:${a.userId}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="font-medium text-fg">{a.name}</span>
                <span className="text-fg-muted">{findSchool(a.schoolId)?.name}</span>
                <span className="text-fg-muted">
                  {titleOf(a.docId)} v{a.version}
                </span>
                <span className="text-fg-muted">{timeAgo(a.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

export function LegalSection() {
  const [doc, setDoc] = useState<LegalDocId>("terms");
  return (
    <>
      <PlatformSectionHeading section="legal" description="Shown on the sign-in page, in every footer and at /legal." />
      <SegmentedControl semantics="tabs" ariaLabel="Document" value={doc} onChange={setDoc} options={LEGAL_DOCS.map((d) => ({ value: d.id, label: d.title }))} size="sm" className="max-w-full overflow-x-auto" />
      <EditorCard key={doc} doc={doc} />
      <VersionsCard doc={doc} />
      <AcceptanceCard />
    </>
  );
}
