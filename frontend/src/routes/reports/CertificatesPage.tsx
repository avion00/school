import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight, Eye, Image, Info, LayoutTemplate, List, PenLine, Plus, Printer, QrCode, Settings2, Users, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";

import { CertificateSheet, ScaledSheet, type CertificateDoc } from "@/components/reports/CertificateSheet";
import { formatDay, letterIcon } from "@/components/reports/meta";
import { Textarea } from "@/components/ui/textarea";
import { DateInput } from "@/components/ui/DateInput";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { PrintSheet } from "@/components/print/PrintSheet";
import { PersonAvatar } from "@/components/ui/avatar";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useCertificateOverview, useCertificatePeople, useIssueCertificates, useLetterTemplates, useRegister, useReportReference, useReprint } from "@/hooks/reports/useReports";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { usePrint } from "@/hooks/usePrint";
import { useUrlState } from "@/hooks/useUrlState";
import { useWindowedRows } from "@/hooks/useWindowedRows";
import { formatMoney } from "@/lib/format";
import { CONDUCT_OPTIONS, fiscalYearOf, formatSerial, templateOf, usesField } from "@/lib/reports/certificates";
import { cn } from "@/lib/utils";
import type { CertificateOptions, CertificatePerson, CertificateTemplate, IssuedCertificate, LetterInput } from "@/types/reports";
import { auditService } from "@/services/auditService";

const DEFAULTS: CertificateOptions = { language: "en", photo: true, qr: true, signature: true, conduct: "Good", reason: "Completed studies at this level", allowDues: false };
const ROW_HEIGHT = 60;
const REGISTER_PAGE = 12;

/* ── Who ──────────────────────────────────────────────────────────────── */

function PeoplePicker({ people, selected, onChange, onPreview }: { people: CertificatePerson[]; selected: Set<string>; onChange: (next: Set<string>) => void; onPreview: (id: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  // The whole school can be listed, so only the rows in view are drawn.
  const view = useWindowedRows(list, { count: people.length, rowHeight: ROW_HEIGHT, overscan: 6, enabled: people.length > 100 });
  const shown = people.slice(view.start, view.end);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    onChange(next);
    if (on) onPreview(id);
  };
  return (
    <div ref={list} className="max-h-[28rem] overflow-y-auto">
      <ul>
        {view.before > 0 && <li aria-hidden style={{ height: view.before }} />}
        {shown.map((p) => (
          <li key={p.id} style={{ height: ROW_HEIGHT }} className="flex items-center gap-2.5 border-b border-border/60">
            <Checkbox checked={selected.has(p.id)} onCheckedChange={(v) => toggle(p.id, v === true)} aria-label={`Choose ${p.name}`} />
            <button type="button" onClick={() => onPreview(p.id)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-control text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <PersonAvatar name={p.name} src={p.photoUrl} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-fg">{p.name}</span>
                <span className="block truncate text-xs text-fg-muted">{p.detail}</span>
              </span>
            </button>
            {p.feesDue !== null && (
              <StatusChip tone={p.feesDue ? "warning" : "success"}>
                {p.feesDue ? "Fees due" : "Fees cleared ✓"}
                {p.feesDue ? <span className="sr-only"> {formatMoney(p.feesDue)}</span> : null}
              </StatusChip>
            )}
          </li>
        ))}
        {view.after > 0 && <li aria-hidden style={{ height: view.after }} />}
      </ul>
    </div>
  );
}

/* ── Preview ──────────────────────────────────────────────────────────── */

/* ── Issued register ──────────────────────────────────────────────────── */

function Register({ onReprint, pendingId, templates }: { onReprint: (c: IssuedCertificate) => void; pendingId: string | null; templates: CertificateTemplate[] }) {
  const labelOf = (c: IssuedCertificate) => templates.find((t) => t.type === c.type)?.label ?? c.template?.label ?? templateOf(c.type).label;
  const query = useRegister(true);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [search, type]);
  const columns: DataTableColumn<IssuedCertificate>[] = [
    { key: "serial", header: "Number", card: "title", sortValue: (c) => c.serial, render: (c) => <span className="font-medium tabular text-fg">{c.serial}</span> },
    { key: "type", header: "Document", render: labelOf },
    { key: "name", header: "Issued to", sortValue: (c) => c.personName, render: (c) => <span className="text-fg">{c.personName}<span className="block text-xs text-fg-muted">{c.detail}</span></span> },
    { key: "date", header: "Date", sortValue: (c) => c.issuedOn, render: (c) => formatDay(c.issuedOn) },
    { key: "by", header: "Issued by", hideOnMobile: true, render: (c) => c.issuedBy },
    { key: "copies", header: "Copies", align: "right", render: (c) => (c.reprints ? <StatusChip tone="info">{c.reprints} duplicate</StatusChip> : "Original") },
    {
      key: "action",
      header: "",
      align: "right",
      render: (c) => (
        <Button permission="reports.create" variant="outline-primary" size="xs" shape="pill" loading={pendingId === c.id} onClick={() => onReprint(c)}>
          <Printer aria-hidden /> Reprint
        </Button>
      ),
    },
  ];
  return (
    <Card title="Issued Register" icon={List} iconStyle="tile">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchField label="Search the register" value={search} onChange={setSearch} />
        <PremiumSelect size="pill" aria-label="Document" value={type} onChange={setType} options={[{ value: "all", label: "All documents" }, ...templates.map((t) => ({ value: t.type, label: t.label }))]} />
      </div>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={6} />} empty={{ title: "Nothing issued yet", icon: List }}>
        {(all) => {
          const needle = search.trim().toLowerCase();
          const rows = all.filter((c) => (type === "all" || c.type === type) && (!needle || `${c.serial} ${c.personName}`.toLowerCase().includes(needle)));
          return rows.length ? (
            <DataTable empty={{ title: "No certificates issued yet", description: "Choose people above and generate one." }} caption="Issued certificates" density="compact" cardsOnPhone columns={columns} rows={rows.slice((page - 1) * REGISTER_PAGE, page * REGISTER_PAGE)} rowKey={(c) => c.id} pagination={{ page, pageSize: REGISTER_PAGE, total: rows.length, onPageChange: setPage, itemLabel: "documents" }} />
          ) : (
            <EmptyState compact icon={List} title="No document matches" />
          );
        }}
      </AsyncContent>
    </Card>
  );
}

/* ── A template's own question ───────────────────────────────────────── */

function QuestionField({ question: q, value, onChange }: { question: LetterInput; value: string; onChange: (v: string) => void }) {
  const label = `${q.label}${q.required ? "" : " (optional)"}`;
  return (
    <FormField label={label} hint={q.hint}>
      {q.kind === "paragraph" ? (
        <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : q.kind === "choice" ? (
        <PremiumSelect aria-label={q.label} value={value} onChange={onChange} placeholder="Choose…" options={(q.choices ?? []).map((c) => ({ value: c, label: c }))} />
      ) : q.kind === "date" ? (
        <DateInput aria-label={q.label} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </FormField>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** /reports/certificates: official documents on the school's letterhead. */
export function CertificatesPage() {
  const [url, setUrl] = useUrlState({ type: "transfer", class: "c10", view: "" });
  const templateList = useLetterTemplates();
  const allTemplates = useMemo(() => (templateList.data ?? []).map((s) => s.template), [templateList.data]);
  const ready = allTemplates.filter((t) => t.status !== "draft");
  const template = ready.find((t) => t.type === url.type) ?? ready[0] ?? templateOf("transfer");
  const type = template.type;
  const staff = template.who === "staff";
  const questions = template.inputs ?? [];
  const register = url.view === "register";
  const overview = useCertificateOverview();
  const reference = useReportReference();
  const classId = url.class === "all" || reference.data?.classes.some((c) => c.value === url.class) ? url.class : "c10";
  const people = useCertificatePeople(type, staff ? "all" : classId);
  const profile = useSchoolDocumentProfile();
  const issue = useIssueCertificates();
  const reprint = useReprint();
  const { printing, print } = usePrint();

  const [options, setOptions] = useState<CertificateOptions>(DEFAULTS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [focus, setFocus] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const [sheets, setSheets] = useState<CertificateDoc[]>([]);

  // Choosing another document or class starts again.
  useEffect(() => {
    setSelected(new Set());
    setFocus(null);
    setOptions((o) => ({ ...o, allowDues: false }));
  }, [type, classId]);
  // Each template starts with its own switches and empty answers.
  const defaults = template.defaults;
  useEffect(() => {
    setOptions((o) => ({ ...o, ...(defaults ?? { photo: true, qr: true, signature: true }), inputs: {} }));
  }, [type, defaults]);
  const answers = options.inputs ?? {};
  const unanswered = questions.filter((q) => q.required && !answers[q.key]?.trim());
  const setAnswer = (key: string, value: string) => setOptions((o) => ({ ...o, inputs: { ...o.inputs, [key]: value } }));

  const list = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (people.data ?? []).filter((p) => !needle || `${p.name} ${p.detail}`.toLowerCase().includes(needle));
  }, [people.data, search]);
  const chosen = useMemo(() => (people.data ?? []).filter((p) => selected.has(p.id)), [people.data, selected]);
  // The preview walks the chosen people; with nobody chosen it shows a sample.
  const queue = chosen.length ? chosen : (people.data ?? []).filter((p) => p.id === (focus ?? list[0]?.id));
  const index = Math.max(0, queue.findIndex((p) => p.id === focus));
  const person = queue[index];
  const owing = type === "transfer" ? chosen.filter((p) => (p.feesDue ?? 0) > 0) : [];
  const blocked = owing.length > 0 && !options.allowDues;

  const today = overview.data?.today ?? "";
  const docFor = (p: CertificatePerson, offset: number): CertificateDoc => {
    const next = overview.data!.nextSerial[type] ?? `${template.prefix}-0-0`;
    const sequence = Number(next.split("-").pop()) + offset;
    // Unanswered questions show their label, so the preview reads sensibly.
    const filled = Object.fromEntries(questions.map((q) => {
      const v = answers[q.key]?.trim();
      return [q.key, v ? (q.kind === "date" ? formatDay(v) : v) : `[${q.label}]`];
    }));
    return {
      type,
      template,
      serial: formatSerial(template.prefix, fiscalYearOf(today), sequence),
      date: today,
      personName: p.name,
      photoUrl: p.photoUrl,
      options,
      fields: { ...p.fields, ...filled, conduct: options.conduct, reason: options.reason, date: formatDay(today) },
    };
  };
  const preview = person && overview.data ? docFor(person, chosen.length ? index : 0) : null;
  const photoOf = (id: string) => people.data?.find((p) => p.id === id)?.photoUrl ?? null;
  const asDoc = (c: IssuedCertificate, duplicate: boolean): CertificateDoc => ({ type: c.type, template: c.template ?? allTemplates.find((t) => t.type === c.type), serial: c.serial, date: c.issuedOn, personName: c.personName, photoUrl: photoOf(c.personId), fields: c.fields, options: c.options, duplicate });

  const generate = () =>
    issue.mutate(
      { type, ids: chosen.map((p) => p.id), options },
      {
        onSuccess: (made) => {
          setConfirm(false);
          if (!made.length) return;
          setSheets(made.map((c) => asDoc(c, false)));
          setSelected(new Set());
          auditService.logExport({ module: "reports", kind: "print", what: `Certificates printed: ${made.map((c) => c.serial).join(", ")}`, rows: made.length });
          toast.success(`${made.length} ${made.length === 1 ? "document" : "documents"} issued.`, { description: `${made[0].serial}${made.length > 1 ? ` to ${made[made.length - 1].serial}` : ""} · recorded in the Issued Register` });
          print();
        },
        onError: () => setConfirm(false),
      },
    );
  const copy = (c: IssuedCertificate) =>
    reprint.mutate(c.id, {
      onSuccess: (record) => {
        if (!record) return;
        setSheets([asDoc(record, true)]);
        auditService.logExport({ module: "reports", kind: "print", what: `Duplicate certificate printed: ${record.serial}`, rows: 1 });
        print();
      },
    });

  return (
    <ReportsPage
      crumbs={[{ label: "Reports Library", to: "/reports/library" }, { label: "Certificates & Letters" }]}
      title="Certificates & Letters"
      description="Official documents with your letterhead. Details fill in by themselves."
      actions={
        <>
          <Button variant="outline-primary" size="lg" shape="pill" asChild>
            <Link to="/reports/templates">
              <LayoutTemplate aria-hidden /> Templates
            </Link>
          </Button>
          <Button variant="outline-primary" size="lg" shape="pill" onClick={() => setUrl({ view: register ? "" : "register" })}>
            {register ? <ArrowLeft aria-hidden /> : <List aria-hidden />} {register ? "Back to documents" : "Issued Register"}
          </Button>
          {!register && (
            <Button permission="reports.create" size="lg" shape="pill" disabled={!chosen.length || blocked || unanswered.length > 0 || !profile.data} loading={issue.isPending} onClick={() => setConfirm(true)}>
              <Printer aria-hidden /> Generate & Print{chosen.length > 1 ? ` (${chosen.length})` : ""}
            </Button>
          )}
        </>
      }
    >
      <div role="radiogroup" aria-label="Document" className="grid grid-cols-2 gap-grid sm:grid-cols-3 xl:grid-cols-5">
        {templateList.isPending
          ? Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-36 rounded-card" />)
          : ready.map((t) => {
              const on = t.type === type;
              const count = overview.data?.counts[t.type];
              return (
                <button
                  key={t.type}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setUrl({ type: t.type, view: "" })}
                  className="rounded-card text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                >
                  <Card interactive className={cn("flex h-full flex-col items-center gap-2 p-card text-center", on && "border-primary bg-primary-soft/50")}>
                    <IconTile icon={letterIcon(t.icon)} size="lg" round />
                    <span className="text-sm font-semibold text-fg">{t.label}</span>
                    {count === undefined ? <Skeleton className="h-5 w-28 rounded-pill" /> : <StatusChip tone={on ? "success" : "neutral"}>{count} issued this year</StatusChip>}
                  </Card>
                </button>
              );
            })}
        {!templateList.isPending && (
          <Link to="/reports/templates?new=1" className="rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
            <span className="flex h-full min-h-36 flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-border p-card text-center text-fg-muted transition-colors duration-fast hover:border-primary/60 hover:bg-primary-soft/40 hover:text-primary">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-muted">
                <Plus className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-sm font-semibold">New template</span>
              <span className="text-xs">Recommendation, relieving letter…</span>
            </span>
          </Link>
        )}
      </div>

      {register ? (
        <Register templates={allTemplates} onReprint={copy} pendingId={reprint.isPending ? (reprint.variables ?? null) : null} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-grid md:grid-cols-2 2xl:grid-cols-cert">
          <Card
            title={staff ? "Staff" : "Students"}
            icon={Users}
            iconStyle="tile"
            actions={
              <Button variant="ghost" size="sm" shape="pill" disabled={!list.length} onClick={() => setSelected(selected.size >= list.length ? new Set() : new Set(list.map((p) => p.id)))}>
                {list.length && selected.size >= list.length ? "Clear all" : "Select all"}
              </Button>
            }
          >
            <div className="mb-2 flex flex-wrap gap-2">
              {!staff && <PremiumSelect size="pill" aria-label="Class" value={classId} onChange={(v) => setUrl({ class: v })} options={[{ value: "all", label: "All classes" }, ...(reference.data?.classes ?? [])]} />}
              <SearchField label={staff ? "Search staff" : "Search students"} value={search} onChange={setSearch} />
            </div>
            <AsyncContent query={people} skeleton={<ListSkeleton rows={6} />} empty={{ title: "Nobody to show", icon: Users }}>
              {() => (list.length ? <PeoplePicker people={list} selected={selected} onChange={setSelected} onPreview={setFocus} /> : <EmptyState compact icon={Users} title="No match" />)}
            </AsyncContent>
          </Card>

          <Card
            title="Preview"
            icon={Eye}
            iconStyle="tile"
            wrapHeader
            // On tablets people and options sit side by side, with the page below them.
            className="min-w-0 md:order-last md:col-span-2 2xl:order-none 2xl:col-span-1"
            actions={
              <div className="flex items-center gap-1">
                <IconButton icon={ZoomIn} size="sm" label="Zoom in" disabled={zoom >= 1.6} onClick={() => setZoom((z) => z + 0.15)} />
                <IconButton icon={ZoomOut} size="sm" label="Zoom out" disabled={zoom <= 0.6} onClick={() => setZoom((z) => z - 0.15)} />
                <IconButton icon={ChevronLeft} size="sm" label="Previous document" disabled={index === 0} onClick={() => setFocus(queue[index - 1].id)} />
                <span className="text-sm tabular text-fg" aria-live="polite">
                  {queue.length ? index + 1 : 0} of {queue.length}
                </span>
                <IconButton icon={ChevronRight} size="sm" label="Next document" disabled={index >= queue.length - 1} onClick={() => setFocus(queue[index + 1].id)} />
              </div>
            }
          >
            {preview && profile.data ? <ScaledSheet doc={preview} profile={profile.data} zoom={zoom} /> : <Skeleton className="h-96 w-full rounded-control" />}
            {!chosen.length && preview && <p className="mt-2 text-xs text-fg-muted">A sample. Tick the people to issue it to.</p>}
          </Card>

          <Card title="Options" icon={Settings2} iconStyle="tile" className="min-w-0">
            <div className="space-y-3">
              <SegmentedControl
                ariaLabel="Language"
                semantics="radio"
                value={options.language}
                onChange={(language) => setOptions((o) => ({ ...o, language }))}
                options={[
                  { value: "en", label: "English" },
                  { value: "ne", label: "नेपाली" },
                ]}
              />
              <RuleToggleRow icon={Image} title="Include photo" checked={options.photo} onCheckedChange={(photo) => setOptions((o) => ({ ...o, photo }))} />
              <RuleToggleRow icon={QrCode} title="Include QR verification" checked={options.qr} onCheckedChange={(qr) => setOptions((o) => ({ ...o, qr }))} />
              <RuleToggleRow icon={PenLine} title="Add principal's digital signature" checked={options.signature} onCheckedChange={(signature) => setOptions((o) => ({ ...o, signature }))} />
              {template.body.ne.some((l) => l.trim()) ? null : <p className="text-xs text-fg-muted">This template is written in English only.</p>}
              {questions.map((q) => (
                <QuestionField key={q.key} question={q} value={answers[q.key] ?? ""} onChange={(v) => setAnswer(q.key, v)} />
              ))}
              {usesField(template, "conduct") && (
                <FormField label="Conduct">
                  <PremiumSelect aria-label="Conduct" value={options.conduct} onChange={(conduct) => setOptions((o) => ({ ...o, conduct }))} options={CONDUCT_OPTIONS.map((v) => ({ value: v, label: v }))} />
                </FormField>
              )}
              {usesField(template, "reason") && (
                <FormField label="Reason for leaving">
                  <Input value={options.reason} onChange={(e) => setOptions((o) => ({ ...o, reason: e.target.value }))} />
                </FormField>
              )}
              {owing.length > 0 && (
                <Callout tone="warning" icon={AlertTriangle}>
                  <RuleToggleRow
                    title={`${owing.length} chosen ${owing.length === 1 ? "student has" : "students have"} fees due. Issue anyway?`}
                    checked={options.allowDues}
                    onCheckedChange={(allowDues) => setOptions((o) => ({ ...o, allowDues }))}
                  />
                </Callout>
              )}
              {type === "fee-clearance" && chosen.some((p) => (p.feesDue ?? 0) > 0) && <Callout tone="warning">Some chosen students still owe fees. Their letter will say so.</Callout>}
              <Callout tone="info" icon={Info}>
                Every issued document is recorded in the{" "}
                <Link className="font-medium underline" to={`/reports/certificates?type=${type}&view=register`}>
                  Issued Register
                </Link>{" "}
                with its number.
              </Callout>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Issue ${chosen.length} ${template.label}${chosen.length === 1 ? "" : "s"}?`}
        description="Each one gets the next number and is recorded in the Issued Register, then the print window opens."
        confirmLabel="Generate & Print"
        loading={issue.isPending}
        onConfirm={generate}
      />
      {printing && profile.data && sheets.length > 0 && (
        <PrintSheet title={sheets[0].serial}>
          {sheets.map((doc, i) => (
            <div key={doc.serial} className={cn(i > 0 && "break-before-page")}>
              <CertificateSheet doc={doc} profile={profile.data!} />
            </div>
          ))}
        </PrintSheet>
      )}
    </ReportsPage>
  );
}
