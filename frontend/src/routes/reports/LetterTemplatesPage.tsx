import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Copy, FilePlus2, FileText, GraduationCap, LayoutTemplate, MoreVertical, Pencil, Plus, Printer, RotateCcw, Send, Trash2, Undo2, Users, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { formatDay, letterIcon } from "@/components/reports/meta";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { IconTile } from "@/components/ui/IconTile";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusChip } from "@/components/ui/StatusChip";
import { useDeleteTemplate, useDuplicateTemplate, useLetterTemplates, useRestoreTemplate, useSetTemplateStatus } from "@/hooks/reports/useReports";
import { useUrlState } from "@/hooks/useUrlState";
import { LETTER_STARTERS, type LetterStarter } from "@/lib/reports/certificates";
import { cn } from "@/lib/utils";
import type { TemplateSummary } from "@/types/reports";

type Tab = "all" | "student" | "staff" | "draft";

const WHO_LABEL = { student: "Students", staff: "Staff", parent: "Parents" } as const;

/* ── Ready-made letters ───────────────────────────────────────────────── */

function StarterCard({ icon, title, who, description, onClick, inUse }: { icon: LucideIcon; title: string; who?: string; description: string; onClick: () => void; inUse?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-full flex-col gap-3 rounded-card border border-border bg-surface p-4 text-left transition-[border-color,box-shadow,transform] duration-fast hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 motion-reduce:hover:translate-y-0"
    >
      <span className="flex items-start justify-between gap-2">
        <IconTile icon={icon} size="md" />
        {inUse ? <StatusChip tone="success">In use</StatusChip> : who ? <StatusChip tone="neutral">{who}</StatusChip> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-fg">{title}</span>
        <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-fg-muted">{description}</span>
      </span>
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
        Start from this <ArrowRight className="h-3.5 w-3.5 transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
      </span>
    </button>
  );
}

function StarterGrid({ inUse, onPick, columns = "sm:grid-cols-2 lg:grid-cols-4" }: { inUse: Set<string>; onPick: (from: string) => void; columns?: string }) {
  return (
    <div className={cn("grid grid-cols-1 gap-3", columns)}>
      <StarterCard icon={FilePlus2} title="Blank template" description="Start with an empty page and write your own wording." onClick={() => onPick("blank")} />
      {LETTER_STARTERS.map((s: LetterStarter) => (
        <StarterCard
          key={s.id}
          icon={letterIcon(s.template.icon)}
          title={s.template.label}
          who={WHO_LABEL[s.template.who]}
          description={s.template.description ?? ""}
          inUse={inUse.has(s.template.label)}
          onClick={() => onPick(s.id)}
        />
      ))}
    </div>
  );
}

/* ── Table ────────────────────────────────────────────────────────────── */

function TemplateTable({ rows, onDelete }: { rows: TemplateSummary[]; onDelete: (s: TemplateSummary) => void }) {
  const navigate = useNavigate();
  const duplicate = useDuplicateTemplate();
  const status = useSetTemplateStatus();
  const restore = useRestoreTemplate();
  const edit = (id: string) => navigate(`/reports/templates/${id}`);

  const act = (row: TemplateSummary, action: string) => {
    const t = row.template;
    if (action === "edit") edit(t.type);
    else if (action === "issue") navigate(`/reports/certificates?type=${t.type}`);
    else if (action === "duplicate")
      duplicate.mutate(t.type, {
        onSuccess: (copy) => {
          if (!copy) return;
          toast.success(`Copied as "${copy.label}"`, { description: "Saved as a draft. Change it, then make it ready." });
          edit(copy.type);
        },
      });
    else if (action === "ready" || action === "draft")
      status.mutate({ id: t.type, status: action === "ready" ? "active" : "draft" }, { onSuccess: () => toast.success(action === "ready" ? `${t.label} is ready to issue.` : `${t.label} moved to drafts.`) });
    else if (action === "restore") restore.mutate(t.type, { onSuccess: () => toast.success(`Default wording restored for ${t.label}.`) });
    else if (action === "delete") onDelete(row);
  };

  const columns: DataTableColumn<TemplateSummary>[] = [
    {
      key: "name",
      header: "Template",
      card: "title",
      sortValue: (r) => r.template.label,
      render: ({ template: t, edited }) => (
        <span className="flex min-w-0 items-center gap-3">
          <IconTile icon={letterIcon(t.icon)} size="sm" tone={t.status === "draft" ? "neutral" : "brand"} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-medium text-fg">{t.label}</span>
              {t.builtIn && <span className="shrink-0 rounded-pill bg-surface-muted px-1.5 py-px text-2xs font-medium text-fg-muted">{edited ? "Built-in · edited" : "Built-in"}</span>}
            </span>
            <span className="block max-w-[26rem] truncate text-xs text-fg-muted">{t.description || "No description"}</span>
          </span>
        </span>
      ),
    },
    { key: "who", header: "For", sortValue: (r) => r.template.who, render: (r) => <StatusChip tone={r.template.who === "staff" ? "info" : "neutral"}>{WHO_LABEL[r.template.who]}</StatusChip> },
    { key: "next", header: "Next number", showFrom: 1100, render: (r) => <span className="tabular text-fg-muted">{r.nextSerial}</span> },
    {
      key: "asks",
      header: "Asks",
      showFrom: 1280,
      sortValue: (r) => r.template.inputs?.length ?? 0,
      render: (r) => {
        const n = r.template.inputs?.length ?? 0;
        return <span className="text-fg-muted">{n ? `${n} ${n === 1 ? "question" : "questions"}` : "Nothing extra"}</span>;
      },
    },
    {
      key: "issued",
      header: "This year",
      align: "right",
      sortValue: (r) => r.issued,
      render: (r) => (
        <span className="text-right">
          <span className="block font-semibold tabular text-fg">{r.issued}</span>
          <span className="block text-xs text-fg-muted">{r.lastIssued ? `Last ${formatDay(r.lastIssued)}` : "Not issued yet"}</span>
        </span>
      ),
    },
    { key: "status", header: "Status", sortValue: (r) => r.template.status ?? "active", render: (r) => (r.template.status === "draft" ? <StatusChip tone="warning">Draft</StatusChip> : <StatusChip tone="success">Ready</StatusChip>) },
  ];

  return (
    <DataTable
      caption="Letter and certificate templates"
      density="compact"
      cardsOnPhone
      columns={columns}
      rows={rows}
      rowKey={(r) => r.template.type}
      rowLabel={(r) => r.template.label}
      onRowClick={(r) => edit(r.template.type)}
      empty={{ title: "No templates here", description: "Try another tab, or start a new template.", icon: LayoutTemplate }}
      rowActions={(row) => {
        const t = row.template;
        const draft = t.status === "draft";
        return (
          <span className="flex items-center justify-end gap-1">
            <Button permission="reports.create" variant="outline-primary" size="xs" shape="pill" disabled={draft} title={draft ? "Make it ready to issue first" : undefined} onClick={() => act(row, "issue")}>
              <Printer aria-hidden /> Issue
            </Button>
            <Dropdown
              onSelect={(v) => act(row, v)}
              trigger={<IconButton icon={MoreVertical} size="sm" label={`More actions for ${t.label}`} />}
              items={[
                { value: "edit", label: "Edit template", icon: Pencil, permission: "reports.edit" as const },
                { value: "duplicate", label: "Duplicate", icon: Copy, permission: "reports.edit" as const },
                ...(!t.builtIn ? [draft ? { value: "ready", label: "Make ready to issue", icon: Send, permission: "reports.edit" as const } : { value: "draft", label: "Move to drafts", icon: Undo2, permission: "reports.edit" as const }] : []),
                ...(t.builtIn && row.edited ? [{ value: "restore", label: "Restore default wording", icon: RotateCcw, permission: "reports.edit" as const, separated: true }] : []),
                ...(!t.builtIn ? [{ value: "delete", label: "Delete", icon: Trash2, tone: "danger" as const, permission: "reports.delete" as const, separated: true }] : []),
              ]}
            />
          </span>
        );
      }}
    />
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** /reports/templates: the school's certificate and letter templates. */
export function LetterTemplatesPage() {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlState({ tab: "all", q: "", new: "" });
  const tab = (["all", "student", "staff", "draft"].includes(url.tab) ? url.tab : "all") as Tab;
  const query = useLetterTemplates();
  const remove = useDeleteTemplate();
  const [deleting, setDeleting] = useState<TemplateSummary | null>(null);

  const all = useMemo(() => query.data ?? [], [query.data]);
  const inUse = useMemo(() => new Set(all.map((s) => s.template.label)), [all]);
  const count = (t: Tab) => all.filter((s) => (t === "all" ? true : t === "draft" ? s.template.status === "draft" : s.template.who === t)).length;
  const rows = useMemo(() => {
    const needle = url.q.trim().toLowerCase();
    return all
      .filter((s) => (tab === "all" ? true : tab === "draft" ? s.template.status === "draft" : s.template.who === tab))
      .filter((s) => !needle || `${s.template.label} ${s.template.description ?? ""} ${s.template.prefix}`.toLowerCase().includes(needle));
  }, [all, tab, url.q]);

  const custom = all.filter((s) => !s.template.builtIn).length;
  const issued = all.reduce((sum, s) => sum + s.issued, 0);
  const start = (from: string) => navigate(`/reports/templates/new?from=${from}`);

  return (
    <ReportsPage
      crumbs={[{ label: "Reports Library", to: "/reports/library" }, { label: "Certificates & Letters", to: "/reports/certificates" }, { label: "Templates" }]}
      title="Letter & Certificate Templates"
      description="Write a letter once. Each person's details fill in by themselves when you issue it."
      actions={
        <>
          <Button variant="outline-primary" size="lg" shape="pill" asChild>
            <Link to="/reports/certificates">
              <Printer aria-hidden /> Issue documents
            </Link>
          </Button>
          <Button permission="reports.edit" size="lg" shape="pill" onClick={() => setUrl({ new: "1" })}>
            <Plus aria-hidden /> New Template
          </Button>
        </>
      }
    >
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-card pb-4 pt-card">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-fg">Your templates</h2>
            <p className="text-sm text-fg-muted">
              {all.length ? `${all.length} templates · ${custom} written by your school · ${issued.toLocaleString()} documents issued this year` : "Loading…"}
            </p>
          </div>
          <SearchField label="Search templates" value={url.q} onChange={(q) => setUrl({ q })} />
        </div>
        <div className="overflow-x-auto px-card pt-4 scrollbar-none">
          <SegmentedControl<Tab>
            ariaLabel="Show templates"
            variant="pills"
            countStyle="badge"
            className="w-max flex-nowrap"
            value={tab}
            onChange={(t) => setUrl({ tab: t })}
            options={[
              { value: "all", label: "All", icon: LayoutTemplate, count: query.data ? count("all") : undefined },
              { value: "student", label: "Students", icon: GraduationCap, count: query.data ? count("student") : undefined },
              { value: "staff", label: "Staff", icon: Users, count: query.data ? count("staff") : undefined },
              { value: "draft", label: "Drafts", icon: FileText, count: query.data ? count("draft") : undefined },
            ]}
          />
        </div>
        <div className="p-card pt-3">
          <motion.div key={tab} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
            {query.isPending ? <DataTable caption="Letter and certificate templates" columns={[]} rows={[]} rowKey={() => ""} loading skeletonRows={6} /> : <TemplateTable rows={rows} onDelete={setDeleting} />}
          </motion.div>
        </div>
      </Card>

      <Card title="Start from a ready-made letter" subtitle="Common school letters, already written. Pick one, change anything, and save it as your own.">
        <StarterGrid inUse={inUse} onPick={start} />
      </Card>

      <Dialog open={url.new === "1"} onOpenChange={(open) => !open && setUrl({ new: "" })}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>New template</DialogTitle>
            <DialogDescription>Start from a ready-made letter, or a blank page. You can change every word before you save.</DialogDescription>
          </DialogHeader>
          <StarterGrid inUse={inUse} onPick={start} columns="sm:grid-cols-2 lg:grid-cols-3" />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.template.label ?? "template"}?`}
        description={deleting?.issued ? `${deleting.issued} documents were issued from it this year. They stay in the Issued Register and still reprint with their original wording.` : "It hasn't been used to issue anything. This can't be undone."}
        confirmLabel="Delete template"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.template.type, {
            onSuccess: () => {
              toast.success(`${deleting.template.label} deleted.`);
              setDeleting(null);
            },
          })
        }
      />
    </ReportsPage>
  );
}
