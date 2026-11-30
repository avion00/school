import { useMemo, useState } from "react";
import { Copy, Plus, Save, Table2 } from "lucide-react";
import { toast } from "sonner";

import { FinancePage } from "@/components/finance/FinancePage";
import { Money } from "@/components/finance/FinanceBits";
import { BillingScheduleCard, CategoryDialog, CategoryList, ChangePreviewCard } from "@/components/finance/structure/StructureWidgets";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { UnsavedChangesBar } from "@/components/ui/UnsavedChangesBar";
import { useApplyStructure, useArchiveCategory, useLastYearChanges, useStructure, useStructurePreview } from "@/hooks/finance/useFinance";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { monthLabel } from "@/lib/finance/calendar";
import { annualTotal } from "@/lib/finance/invoicing";
import { moneyInput, parseMoney } from "@/lib/finance/money";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FeeCategory, StructureChange, StructureView } from "@/types/finance";
import { useDraftSnapshot } from "@/hooks/useDraftSnapshot";

type Row = StructureView["rows"][number];

const key = (classId: string, categoryId: string) => `${classId}|${categoryId}`;

const HEADER_NOTE = { monthly: "(Monthly)", term: "(Per Term)", yearly: "(Yearly)", "one-time": "(Once)" } as const;

function StructureContent({ view }: { view: StructureView }) {
  const preview = useApplyStructure();
  const copy = useLastYearChanges();
  const archive = useArchiveCategory();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState(view.categories[0]?.id ?? "");
  const [dialog, setDialog] = useState<{ category: FeeCategory | null } | null>(null);
  const [archiving, setArchiving] = useState<FeeCategory | null>(null);
  useDraftSnapshot("fee-structure", Object.keys(draft).length ? draft : null, setDraft);
  const [confirming, setConfirming] = useState(false);

  const amountOf = (row: Row, categoryId: string) => draft[key(row.classId, categoryId)] ?? row.amounts[categoryId] ?? 0;
  const changes = useMemo<StructureChange[]>(
    () => Object.entries(draft).map(([k, amount]) => ({ classId: k.split("|")[0], categoryId: k.split("|")[1], amount })),
    [draft],
  );
  const effect = useStructurePreview(changes);
  const current = changes.length ? (effect.data ?? null) : null;
  const dirty = changes.length > 0;
  const { blocker } = useUnsavedChangesGuard(dirty);
  const fromLabel = monthLabel(view.nextMonth, "bs");

  const set = (row: Row, categoryId: string, text: string) => {
    const amount = parseMoney(text);
    if (amount === null) {
      toast.error("Enter an amount like 4,800.");
      return;
    }
    setDraft((d) => {
      const next = { ...d };
      if (amount === (row.amounts[categoryId] ?? 0)) delete next[key(row.classId, categoryId)];
      else next[key(row.classId, categoryId)] = amount;
      return next;
    });
  };

  // Editing shows every fee; reading shows the class-wise ones.
  const columnIds = editing ? view.categories.map((c) => c.id) : view.columns;
  const columns: DataTableColumn<Row>[] = [
    { key: "class", header: "Class", card: "title", render: (r) => <span className="whitespace-nowrap font-medium text-fg">{r.className}</span> },
    ...columnIds.flatMap((id): DataTableColumn<Row>[] => {
      const category = view.categories.find((c) => c.id === id);
      if (!category) return [];
      const label = category.name.replace(/ (Lab )?Fee$/, "").replace(" & Activities", "");
      return [
        {
          key: id,
          header: (
            <span className={cn("block", selected === id && "text-primary")}>
              {label}
              <span className="block text-2xs font-normal">{HEADER_NOTE[category.frequency]}</span>
            </span>
          ),
          align: "right",
          render: (r) => <Money amount={amountOf(r, id)} className={cn("text-fg", draft[key(r.classId, id)] !== undefined && "rounded-control bg-warning-soft px-1.5 py-0.5 font-semibold")} />,
          edit: { label: `${label} fee`, value: (r) => moneyInput(amountOf(r, id)), onCommit: (r, v) => set(r, id, v) },
        },
      ];
    }),
    {
      key: "annual",
      header: "Annual Total",
      align: "right",
      render: (r) => <Money amount={annualTotal(view.categories, Object.fromEntries(view.categories.map((c) => [c.id, amountOf(r, c.id)])))} className="font-semibold text-fg" />,
    },
  ];

  const save = () =>
    preview.mutate(changes, {
      onSuccess: (r) => {
        setDraft({});
        setEditing(false);
        setConfirming(false);
        toast.success(`${r.changes.length} ${r.changes.length === 1 ? "change" : "changes"} scheduled from ${fromLabel}.`);
      },
      onError: () => setConfirming(false),
    });

  return (
    <FinancePage
      crumbs={[{ label: "Fee Structure" }]}
      title="Fee Structure"
      description="Define fee categories once — invoices are generated from this automatically."
      actions={
        <>
          <StatusChip tone="neutral" appearance="outline" size="md" className="h-11 px-5 text-sm text-fg">
            {view.academicYear}
          </StatusChip>
          <Button
            variant="outline-primary"
            shape="pill"
            size="lg"
            loading={copy.isPending}
            onClick={() =>
              copy.mutate(undefined, {
                onSuccess: (list) => {
                  if (!list.length) {
                    toast.info("Amounts already match last year.");
                    return;
                  }
                  setDraft(Object.fromEntries(list.map((c) => [key(c.classId, c.categoryId), c.amount])));
                  setEditing(true);
                  toast.info(`${list.length} amounts copied from last year. Check the preview, then save.`);
                },
              })
            }
          >
            <Copy aria-hidden />
            Copy from last year
          </Button>
          <Button shape="pill" size="lg" onClick={() => setDialog({ category: null })}>
            <Plus aria-hidden />
            Add Fee Category
          </Button>
        </>
      }
    >
      <Stagger className="space-y-grid">
        <div className="grid gap-grid xl:grid-cols-fee-structure">
          <StaggerItem>
            <CategoryList categories={view.categories} selected={selected} onSelect={setSelected} onEdit={(category) => setDialog({ category })} onArchive={setArchiving} />
          </StaggerItem>
          <StaggerItem>
            <Card
              title="Class-wise Amounts"
              icon={Table2}
              className="h-full"
              actions={
                <label className="flex items-center gap-2 text-sm font-medium text-fg">
                  Edit
                  <Switch checked={editing} onCheckedChange={setEditing} aria-label="Edit amounts" />
                </label>
              }
            >
              <DataTable empty={{ title: "No fee categories yet", description: "Add a category to set amounts by class." }} caption={`Fee amounts by class, ${view.academicYear}`} density="tight" ruled editAppearance="ghost" cardsOnPhone minWidth="min-w-[34rem]" columns={columns} rows={view.rows} rowKey={(r) => r.classId} editingRow={() => editing} />
              <div className="mt-3 flex items-center justify-between gap-3 rounded-tile bg-primary-soft px-4 py-3">
                <span className="text-sm font-semibold text-fg">Average annual fee per student:</span>
                <Money amount={view.averageAnnual} className="text-xl font-semibold text-fg" />
              </div>
            </Card>
          </StaggerItem>
        </div>
        <div className="grid gap-grid xl:grid-cols-dash-3-2">
          <StaggerItem>
            <BillingScheduleCard schedule={view.schedule} billingDay={view.billingDay} />
          </StaggerItem>
          <StaggerItem>
            <ChangePreviewCard preview={current} pending={dirty} fromLabel={fromLabel} saving={preview.isPending} onDiscard={() => setDraft({})} onSave={() => setConfirming(true)} />
          </StaggerItem>
        </div>
      </Stagger>
      <UnsavedChangesBar visible={dirty} onDiscard={() => setDraft({})} onSave={() => setConfirming(true)} saving={preview.isPending} saveLabel="Save & Schedule" message={`${changes.length} unsaved ${changes.length === 1 ? "amount" : "amounts"}`} />

      <CategoryDialog open={Boolean(dialog)} category={dialog?.category ?? null} onOpenChange={(o) => !o && setDialog(null)} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        icon={Save}
        title="Save and schedule these amounts?"
        description={`They apply to invoices from ${fromLabel}. Existing invoices are not changed.`}
        confirmLabel="Save & Schedule"
        loading={preview.isPending}
        onConfirm={save}
      >
        {current && (
          <p className="text-sm text-fg">
            {current.changes.length} {current.changes.length === 1 ? "amount" : "amounts"} · {current.students} students · {current.monthlyDifference > 0 ? "+" : ""}
            {formatMoney(current.monthlyDifference)} per month
          </p>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(archiving)}
        onOpenChange={(o) => !o && setArchiving(null)}
        variant="danger"
        title={`Stop billing ${archiving?.name ?? ""}?`}
        description="Future invoices leave it out. Invoices already issued are not changed."
        confirmLabel="Stop billing"
        loading={archive.isPending}
        onConfirm={() => {
          const c = archiving;
          if (c) archive.mutate(c.id, { onSuccess: () => toast.success(`${c.name} won't be billed again.`), onSettled: () => setArchiving(null) });
        }}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Leave without saving?"
        description="The new amounts are only a draft."
        confirmLabel="Discard and leave"
        variant="danger"
        onConfirm={() => blocker.proceed?.()}
      />
    </FinancePage>
  );
}

/** Finance › Fee Structure: categories, class-wise amounts and the billing year. */
export function FeeStructurePage() {
  const query = useStructure();
  return (
    <AsyncContent query={query} skeleton={<PageSkeleton variant="detail" />}>
      {(view) => <StructureContent view={view} />}
    </AsyncContent>
  );
}
