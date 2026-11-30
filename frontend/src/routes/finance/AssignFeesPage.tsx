import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Gift, MoreVertical, Play, Plus, Trash2, Upload, User, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { ApprovalList } from "@/components/finance/ApprovalList";
import { ConcessionRulesCard, InvoiceSummaryCard, ScholarshipsCard } from "@/components/finance/assign/AssignCards";
import { BulkImportDialog, ConcessionDialog, GenerateInvoicesDialog, InvoicePreviewDrawer } from "@/components/finance/assign/AssignDialogs";
import { FinancePage } from "@/components/finance/FinancePage";
import { Money, StudentCell } from "@/components/finance/FinanceBits";
import { financePaths } from "@/components/finance/meta";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { ListItem, ListSkeleton } from "@/components/ui/ListItem";
import { PersonAvatar } from "@/components/ui/avatar";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { useAssignment, useAssignments, useFinanceReference, useInvoicePreview, useOptionalFees, useRemoveConcessions, useScholarships, useStudentSearch } from "@/hooks/finance/useFinance";
import { useUrlState } from "@/hooks/useUrlState";
import { formatMoney } from "@/lib/format";
import { panelSwap } from "@/lib/motion";
import type { AssignmentRow, FeeCategory } from "@/types/finance";

type Tab = "class" | "student" | "concessions";

const CONCESSION_TONE = { staff: "warning", scholarship: "violet", sibling: "brand", custom: "info", early: "success" } as const;

function Concessions({ row }: { row: AssignmentRow }) {
  if (!row.concessions.length) return <span className="text-fg-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {row.concessions.map((c) => (
        <StatusChip key={c.id} tone={c.pending ? "fin-pending" : CONCESSION_TONE[c.kind]}>
          {c.label}
          {c.pending && " · pending"}
        </StatusChip>
      ))}
    </span>
  );
}

function ByClass({ sectionId, onSection, optional }: { sectionId: string; onSection: (id: string) => void; optional: FeeCategory[] }) {
  const reference = useFinanceReference();
  const rows = useAssignments(sectionId);
  const fees = useOptionalFees();
  const remove = useRemoveConcessions();
  const [selected, setSelected] = useState<string[]>([]);
  const [concession, setConcession] = useState<string[] | null>(null);
  const [adding, setAdding] = useState<string[] | null>(null);
  const [removing, setRemoving] = useState<string[] | null>(null);
  useEffect(() => setSelected([]), [sectionId]);

  const sections = reference.data?.sections ?? [];
  const section = sections.find((s) => s.id === sectionId);
  const grade = section?.grade ?? 8;
  const grades = [grade - 1, grade, grade + 1].map((g) => (grade === 1 ? g + 1 : grade === 10 ? g - 1 : g));
  const toSection = (g: number) => {
    const match = sections.find((s) => s.grade === g && s.label.slice(-1) === section?.label.slice(-1)) ?? sections.find((s) => s.grade === g);
    if (match) onSection(match.id);
  };

  const columns: DataTableColumn<AssignmentRow>[] = [
    { key: "student", header: "Student", card: "title", sortValue: (r) => r.student.name, render: (r) => <StudentCell name={r.student.name} /> },
    { key: "roll", header: "Roll No.", sortValue: (r) => r.student.roll, render: (r) => <span className="tabular">{String(r.student.roll).padStart(3, "0")}</span> },
    { key: "base", header: "Base Fee (Monthly)", align: "right", render: (r) => <Money amount={r.base} className="text-fg" /> },
    {
      key: "optional",
      header: "Optional Fees",
      render: (r) =>
        r.optional.length ? (
          <span className="flex flex-wrap gap-1">
            {r.optional.map((o) => (
              <StatusChip key={o.categoryId} tone={o.categoryId === "hostel" ? "info" : "success"} title={formatMoney(o.amount)}>
                {o.label}
              </StatusChip>
            ))}
          </span>
        ) : (
          <span className="text-fg-muted">—</span>
        ),
    },
    { key: "concession", header: "Concession", render: (r) => <Concessions row={r} /> },
    { key: "net", header: "Net Fee", align: "right", sortValue: (r) => r.net, render: (r) => <Money amount={r.net} className="font-semibold text-fg" /> },
  ];

  const addFee = (categoryId: string) => {
    if (!adding) return;
    fees.mutate(
      { studentIds: adding, categoryId, add: true },
      {
        onSuccess: (n) => {
          toast.success(n ? `Added to ${n} ${n === 1 ? "student" : "students"}.` : "They already have it.");
          setAdding(null);
          setSelected([]);
        },
      },
    );
  };

  return (
    <Card
      title={section ? `Class ${section.grade} · Section ${section.label.slice(-1)}` : "Class"}
      icon={Users}
      className="h-full"
      wrapHeader
      actions={
        <>
          <span className="text-sm text-fg-muted">Class</span>
          <SegmentedControl semantics="radio" size="xs" ariaLabel="Class" value={String(grade)} onChange={(g) => toSection(Number(g))} options={grades.map((g) => ({ value: String(g), label: String(g), srLabel: `Class ${g}` }))} />
          <PremiumSelect size="pill" aria-label="Class and section" value={sectionId} onChange={onSection} options={sections.map((s) => ({ value: s.id, label: s.label }))} className="w-24" />
        </>
      }
    >
      <div className="space-y-3">
        <AsyncContent query={rows} skeleton={<TableSkeleton rows={8} />} empty={{ title: "No students in this section", icon: Users }}>
          {(list) => (
            <DataTable
              empty={{ title: "No students in this class", description: "Choose another class, or add students first." }} caption={`Fee assignment, class ${section?.label ?? ""}`}
              density="compact"
              cardsOnPhone
              pageSize={8}
              columns={columns}
              rows={list}
              rowKey={(r) => r.student.id}
              selection={{ selected, onChange: setSelected }}
              rowActions={(r) => (
                <Dropdown
                  onSelect={(v) => {
                    if (v === "fee") setAdding([r.student.id]);
                    else if (v === "concession") setConcession([r.student.id]);
                    else if (v === "remove") setRemoving([r.student.id]);
                  }}
                  items={[
                    { value: "fee", label: "Add optional fee", permission: "fees.edit", icon: Plus },
                    { value: "concession", label: "Apply concession", permission: "fees.edit", icon: Gift },
                    { value: "remove", label: "Remove concession", permission: "fees.edit", icon: Trash2, tone: "danger" },
                  ]}
                  trigger={<IconButton icon={MoreVertical} size="xs" label={`Actions for ${r.student.name}`} />}
                />
              )}
            />
          )}
        </AsyncContent>
        <BulkActionBar
          className="justify-center"
          count={selected.length}
          onClear={() => setSelected([])}
          actions={[
            { label: "Add optional fee", permission: "fees.edit", icon: Plus, onClick: () => setAdding(selected) },
            { label: "Apply concession", permission: "fees.edit", icon: Gift, onClick: () => setConcession(selected) },
            { label: "Remove", permission: "fees.edit", icon: Trash2, tone: "danger", onClick: () => setRemoving(selected) },
          ]}
        />
      </div>

      <Dialog open={Boolean(adding)} onOpenChange={(o) => !o && setAdding(null)}>
        <DialogContent className="max-w-sm rounded-card border-border bg-surface">
          <DialogHeader>
            <DialogTitle>Add optional fee</DialogTitle>
            <DialogDescription>
              {adding?.length} {adding?.length === 1 ? "student" : "students"}, billed from the next invoice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {optional.map((c) => (
              <Button permission="fees.edit" key={c.id} variant="outline" className="w-full justify-start" loading={fees.isPending && fees.variables?.categoryId === c.id} disabled={fees.isPending} onClick={() => addFee(c.id)}>
                <Plus aria-hidden />
                {c.name}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <ConcessionDialog open={Boolean(concession)} studentIds={concession ?? []} onOpenChange={(o) => !o && setConcession(null)} onDone={() => setSelected([])} />
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        variant="danger"
        title="Remove hand-given concessions?"
        description={`${removing?.length ?? 0} selected. Rule and scholarship discounts stay (change them in Concession Rules).`}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing, {
            onSuccess: (n) => {
              toast.success(n ? `${n} removed.` : "None of them had a hand-given concession.");
              setSelected([]);
            },
            onSettled: () => setRemoving(null),
          })
        }
      />
    </Card>
  );
}

function ByStudent({ studentId, onSelect, optional }: { studentId: string; onSelect: (id: string) => void; optional: FeeCategory[] }) {
  const [search, setSearch] = useState("");
  const hits = useStudentSearch(search, 8);
  const assignment = useAssignment(studentId);
  const fees = useOptionalFees();
  const remove = useRemoveConcessions();
  const [concession, setConcession] = useState(false);
  return (
    <div className="grid items-start gap-grid xl:grid-cols-dash-1-2">
      <Card title="Find Student" icon={User}>
        <div className="space-y-2">
          <SearchField value={search} onChange={setSearch} label="Search students" placeholder="Name, roll, admission no. or phone" />
          <AsyncContent query={hits} skeleton={<ListSkeleton rows={6} trailing={false} />} empty={{ title: "No student matches", icon: User }}>
            {(list) => (
              <div>
                {list.map((h) => (
                  <ListItem key={h.student.id} divided leading={<PersonAvatar name={h.student.name} size="sm" />} title={h.student.name} subtitle={`${h.student.label} · ${h.student.admissionNo}`} onClick={() => onSelect(h.student.id)} className={h.student.id === studentId ? "rounded-control bg-primary-soft px-2" : "px-2"} />
                ))}
              </div>
            )}
          </AsyncContent>
        </div>
      </Card>
      <Card title="Fee assignment" icon={Gift}>
        {!studentId ? (
          <EmptyState icon={User} title="Choose a student" description="Their fees and concessions appear here." />
        ) : (
          <AsyncContent query={assignment} skeleton={<Skeleton className="h-64 w-full rounded-tile" />}>
            {(row) => (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex-1">
                    <StudentCell size="lg" name={row.student.name} detail={`Class ${row.student.label} · Roll ${row.student.roll} · ${row.student.admissionNo}`} />
                  </div>
                  <Button asChild variant="outline-primary" size="sm" shape="pill">
                    <Link to={financePaths.collect(row.student.id)}>Collect fee</Link>
                  </Button>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-fg">Optional fees</h4>
                  {optional.map((c) => (
                    <RuleToggleRow
                      key={c.id}
                      title={c.name}
                      description={row.optional.find((o) => o.categoryId === c.id) ? formatMoney(row.optional.find((o) => o.categoryId === c.id)!.amount) : undefined}
                      checked={row.optional.some((o) => o.categoryId === c.id)}
                      disabled={fees.isPending}
                      onCheckedChange={(add) => fees.mutate({ studentIds: [row.student.id], categoryId: c.id, add }, { onSuccess: () => toast.success(`${c.name} ${add ? "added" : "removed"}.`) })}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold text-fg">Concessions</h4>
                  <Concessions row={row} />
                  <Button permission="fees.edit" variant="soft" size="xs" shape="pill" onClick={() => setConcession(true)}>
                    <Plus aria-hidden />
                    Add
                  </Button>
                  {row.concessions.some((c) => c.kind === "custom" && !c.pending) && (
                    <Button permission="fees.edit" variant="ghost" size="xs" shape="pill" className="text-danger" loading={remove.isPending} onClick={() => remove.mutate([row.student.id], { onSuccess: () => toast.success("Concession removed.") })}>
                      Remove
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-tile bg-primary-soft px-4 py-3">
                  <span className="text-sm text-fg">
                    Monthly fee <span className="text-fg-muted">(base {formatMoney(row.base)})</span>
                  </span>
                  <Money amount={row.net} className="text-xl font-semibold text-fg" />
                </div>
                <ConcessionDialog open={concession} studentIds={[row.student.id]} onOpenChange={setConcession} />
              </div>
            )}
          </AsyncContent>
        )}
      </Card>
    </div>
  );
}

function ScholarshipDirectory() {
  const query = useScholarships();
  return (
    <Card title="Scholarship holders" icon={Users}>
      <AsyncContent query={query} skeleton={<ListSkeleton rows={6} />}>
        {(list) => (
          <div className="grid gap-grid lg:grid-cols-3">
            {list.map((s) => (
              <section key={s.id} aria-label={s.name}>
                <h4 className="mb-1 text-sm font-semibold text-fg">
                  {s.name} · {s.percentLabel}
                </h4>
                <ul className="max-h-72 overflow-y-auto">
                  {s.students.map((x) => (
                    <li key={x.id}>
                      <ListItem divided leading={<PersonAvatar name={x.name} size="sm" />} title={x.name} subtitle={`Class ${x.label}`} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </AsyncContent>
    </Card>
  );
}

/** Finance › Assign Fees: who pays what, with concessions, and the monthly invoice run. */
export function AssignFeesPage() {
  const [url, setUrl] = useUrlState({ tab: "class", class: "c8-A", student: "", generate: "" });
  const tab: Tab = url.tab === "student" || url.tab === "concessions" ? url.tab : "class";
  const reference = useFinanceReference();
  const preview = useInvoicePreview();
  const optional = reference.data?.categories.filter((c) => c.optional && c.frequency === "monthly") ?? [];
  const [drawer, setDrawer] = useState(url.generate === "1");
  const [confirm, setConfirm] = useState(false);
  const [importing, setImporting] = useState(false);
  const closeDrawer = (open: boolean) => {
    setDrawer(open);
    if (!open && url.generate) setUrl({ generate: "" });
  };
  const askGenerate = () => setConfirm(true);

  return (
    <FinancePage
      crumbs={[{ label: "Assign Fees" }]}
      title="Assign Fees"
      description="Apply fees to classes and students, with discounts and scholarships."
      actions={
        <>
          <Button permission="fees.edit" variant="outline-primary" size="lg" shape="pill" onClick={() => setImporting(true)}>
            <Upload aria-hidden />
            Bulk Import
          </Button>
          <Button permission="fees.create" size="lg" shape="pill" onClick={() => setDrawer(true)}>
            <Play aria-hidden />
            Generate Invoices
          </Button>
        </>
      }
    >
      <SegmentedControl
        variant="pills"
        size="lg"
        ariaLabel="Assign fees by"
        value={tab}
        onChange={(v) => setUrl({ tab: v })}
        options={[
          { value: "class", label: "By Class", icon: Users },
          { value: "student", label: "By Student", icon: User },
          { value: "concessions", label: "Concessions & Scholarships", icon: Gift },
        ]}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} variants={panelSwap} initial="hidden" animate="show" exit="exit">
          {tab === "class" && (
            <Stagger className="space-y-grid">
              <div className="grid gap-grid xl:grid-cols-table-aside">
                <StaggerItem>
                  <ByClass sectionId={url.class} onSection={(id) => setUrl({ class: id })} optional={optional} />
                </StaggerItem>
                <StaggerItem>
                  <ConcessionRulesCard />
                </StaggerItem>
              </div>
              <div className="grid gap-grid xl:grid-cols-2">
                <StaggerItem>
                  <ScholarshipsCard viewAll={() => setUrl({ tab: "concessions" })} />
                </StaggerItem>
                <StaggerItem>
                  <InvoiceSummaryCard onPreview={() => setDrawer(true)} onGenerate={askGenerate} />
                </StaggerItem>
              </div>
            </Stagger>
          )}
          {tab === "student" && <ByStudent studentId={url.student} onSelect={(id) => setUrl({ student: id })} optional={optional} />}
          {tab === "concessions" && (
            <div className="space-y-grid">
              <ApprovalList kinds={["discount", "waiver"]} title="Discounts and waivers waiting for approval" showEmpty />
              <div className="grid gap-grid xl:grid-cols-table-aside">
                <ScholarshipsCard />
                <ConcessionRulesCard />
              </div>
              <ScholarshipDirectory />
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <InvoicePreviewDrawer open={drawer} onOpenChange={closeDrawer} onGenerate={askGenerate} />
      {preview.data && <GenerateInvoicesDialog open={confirm} preview={preview.data} onOpenChange={setConfirm} onDone={() => closeDrawer(false)} />}
      <BulkImportDialog open={importing} onOpenChange={setImporting} />
    </FinancePage>
  );
}
