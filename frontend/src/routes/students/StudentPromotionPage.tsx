import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, BarChart3, CheckCircle2, LogOut, RefreshCcw, RefreshCw, Users } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { GaugeChart } from "@/components/charts/GaugeChart";
import { PageHeader } from "@/components/layout/PageHeader";
import { suggestAction } from "@/components/students/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { BulkActionBar } from "@/components/ui/BulkActionBar";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { DataTable, TableSkeleton, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { FromToSelector, type SelectorField } from "@/components/ui/FromToSelector";
import { KpiCard } from "@/components/ui/KpiCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Stagger, StaggerItem } from "@/components/ui/Stagger";
import { StatusChip } from "@/components/ui/StatusChip";
import { usePromoteStudents, usePromotionCandidates, useStudentAcademics, useStudents } from "@/hooks/students/useStudents";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AcademicOptions, PromotionAction, PromotionCandidate, PromotionScope } from "@/types/student";

const ACTIONS = [
  { value: "promote" as const, label: "Promote", tone: "brand" as const },
  { value: "retain" as const, label: "Retain", tone: "warning" as const },
  { value: "leave" as const, label: "Leave", tone: "neutral" as const },
];

const EMPTY: PromotionScope = { yearId: "", classId: "", sectionId: "" };


function scopeFields(scope: PromotionScope, set: (s: PromotionScope) => void, academics: AcademicOptions | undefined): SelectorField[] {
  return [
    { key: "year", label: "Academic Year", value: scope.yearId, options: (academics?.years ?? []).map((y) => ({ value: y.id, label: y.name })), onChange: (v) => set({ ...scope, yearId: v }) },
    { key: "class", label: "Class", value: scope.classId, options: (academics?.classes ?? []).map((c) => ({ value: c.id, label: c.name.replace("Class ", "") })), onChange: (v) => set({ ...scope, classId: v, sectionId: "" }) },
    {
      key: "section",
      label: "Section",
      value: scope.sectionId,
      options: (academics?.sections ?? []).filter((s) => s.classId === scope.classId).map((s) => ({ value: s.id, label: s.name })),
      onChange: (v) => set({ ...scope, sectionId: v }),
    },
  ];
}

/** The same section letter in the next class, next academic year. */
function nextScope(from: PromotionScope, a: AcademicOptions): PromotionScope {
  const years = a.years;
  const yi = years.findIndex((y) => y.id === from.yearId);
  const cls = a.classes.find((c) => c.id === from.classId);
  const nextClass = cls ? a.classes.find((c) => c.order === cls.order + 1) : undefined;
  const sectionName = a.sections.find((s) => s.id === from.sectionId)?.name;
  const nextSection = nextClass ? a.sections.find((s) => s.classId === nextClass.id && s.name === sectionName) : undefined;
  return { yearId: years[yi + 1]?.id ?? from.yearId, classId: nextClass?.id ?? "", sectionId: nextSection?.id ?? "" };
}

/** Students › Promotion (design image 7). */
export function StudentPromotionPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const presetIds = useMemo(() => (params.get("ids") ?? "").split(",").filter(Boolean), [params]);
  const academics = useStudentAcademics();
  const preset = useStudents({ ids: presetIds, page: 1, pageSize: presetIds.length || 1 });
  const [from, setFrom] = useState<PromotionScope>(EMPTY);
  const [to, setTo] = useState<PromotionScope>(EMPTY);
  const [loaded, setLoaded] = useState<PromotionScope | null>(null);
  const [actions, setActions] = useState<Record<string, PromotionAction>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const candidates = usePromotionCandidates(loaded);
  const promote = usePromoteStudents();
  const a = academics.data;

  // Initial scope: the pre-selected students' class, or Class 8-A style defaults.
  useEffect(() => {
    if (!a || from.yearId) return;
    const first = presetIds.length ? preset.data?.rows[0] : undefined;
    if (presetIds.length && !first) return;
    const start: PromotionScope = first
      ? { yearId: first.academicYearId || (a.years.find((y) => y.isCurrent)?.id ?? ""), classId: first.classId, sectionId: first.sectionId ?? "" }
      : { yearId: a.years.find((y) => y.isCurrent)?.id ?? "", classId: "", sectionId: "" };
    setFrom(start);
    if (start.classId) {
      setTo(nextScope(start, a));
      setLoaded(start);
    }
  }, [a, from.yearId, presetIds.length, preset.data]);

  // New candidates: suggested actions; pre-selected ids stay selected.
  useEffect(() => {
    if (!candidates.data) return;
    setActions(Object.fromEntries(candidates.data.map((c) => [c.id, suggestAction(c)])));
    setSelected(presetIds.filter((id) => candidates.data.some((c) => c.id === id)));
  }, [candidates.data, presetIds]);

  const list = candidates.data ?? [];
  const count = (x: PromotionAction) => list.filter((c) => actions[c.id] === x).length;
  const [nPromote, nRetain, nLeave] = [count("promote"), count("retain"), count("leave")];
  const pct = list.length ? Math.round((nPromote / list.length) * 100) : 0;
  const label = (s: PromotionScope) => {
    const c = a?.classes.find((x) => x.id === s.classId)?.name ?? "—";
    const sec = a?.sections.find((x) => x.id === s.sectionId)?.name;
    return `${c}${sec ? `-${sec}` : ""}`;
  };

  const setMany = (ids: string[], action: PromotionAction) => setActions((cur) => ({ ...cur, ...Object.fromEntries(ids.map((id) => [id, action])) }));

  const columns: DataTableColumn<PromotionCandidate>[] = [
    {
      key: "student",
      header: "Student",
      render: (c) => (
        <span className="flex items-center gap-3">
          <PersonAvatar name={c.name} src={c.photoUrl} size="md" />
          <span>
            <span className="block font-medium text-fg">{c.name}</span>
            <span className="block text-xs text-fg-muted">Roll No. {c.roll ?? "—"}</span>
          </span>
        </span>
      ),
    },
    {
      key: "final",
      header: "Final Result %",
      width: "w-40",
      render: (c) => (c.finalPct === null ? "—" : <ProgressBar value={c.finalPct} showValue size="xs" tone={c.result === "fail" ? "warning" : "brand"} label={`${c.name} final result`} />),
    },
    {
      key: "result",
      header: "Result",
      render: (c) => (c.result ? <StatusChip tone={c.result === "pass" ? "success" : "danger"} appearance="outline">{c.result === "pass" ? "Pass" : "Fail"}</StatusChip> : "—"),
    },
    { key: "attendance", header: "Attendance", render: (c) => (c.attendancePct === null ? "—" : formatPercent(c.attendancePct, 0)), hideOnMobile: true },
    {
      key: "action",
      header: "Action",
      width: "w-64",
      render: (c) => (
        <SegmentedControl
          options={ACTIONS}
          value={actions[c.id] ?? "promote"}
          onChange={(v) => setMany([c.id], v)}
          semantics="radio"
          variant="pills"
          size="xs"
          className="flex-nowrap"
          ariaLabel={`Action for ${c.name}`}
        />
      ),
    },
  ];

  const confirm = () => {
    if (!loaded) return;
    promote.mutate(
      { from: loaded, to, actions: Object.fromEntries(list.map((c) => [c.id, actions[c.id] ?? "promote"])) },
      {
        onSuccess: (r) => {
          toast.success(`${r.promoted} promoted to ${label(to)}.`, { description: `${r.retained} retained · ${r.left} leaving` });
          setConfirming(false);
          setSelected([]);
        },
        onError: () => toast.error("Promotion failed. Nothing was changed."),
      },
    );
  };

  const canLoad = !!(from.yearId && from.classId);
  const canConfirm = !!(loaded && to.yearId && to.classId && list.length);

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: "Promotion" }]}
        title="Promote Students"
        description="Move students to the next class for the new academic year."
      />

      <Stagger className="space-y-grid">
        <StaggerItem>
          <Card title="Promotion Setup" icon={Users} iconStyle="tile">
            <FromToSelector
              from={scopeFields(from, setFrom, a)}
              to={scopeFields(to, setTo, a)}
              action={
                <Button
                  size="lg"
                  shape="pill"
                  disabled={!canLoad}
                  onClick={() => {
                    setLoaded({ ...from });
                    if (a && !to.classId) setTo(nextScope(from, a));
                  }}
                >
                  <RefreshCw aria-hidden />
                  Load Students
                </Button>
              }
            />
          </Card>
        </StaggerItem>

        <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem>
            <KpiCard label="Total Students" icon={Users} iconStyle="tile" value={list.length} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="Promote" icon={CheckCircle2} iconStyle="tile" highlighted value={nPromote} arrow={{ label: "Open the student list", to: "/students/list" }} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="Retain / Repeat" icon={RefreshCcw} iconStyle="tile" tone="warning" value={nRetain} />
          </StaggerItem>
          <StaggerItem>
            <KpiCard label="Transfer / Leave" icon={LogOut} iconStyle="tile" tone="danger" value={nLeave} />
          </StaggerItem>
        </div>

        <div className="grid gap-grid xl:grid-cols-form-aside">
          <StaggerItem>
            <Card title="Students" icon={Users} iconStyle="tile" className="h-full">
              <div className="space-y-4">
                <BulkActionBar
                  count={selected.length}
                  onClear={() => setSelected([])}
                  actions={ACTIONS.map((x) => ({ label: `Set ${x.label}`, icon: x.value === "promote" ? CheckCircle2 : x.value === "retain" ? RefreshCcw : LogOut, onClick: () => setMany(selected, x.value) }))}
                />
                {!loaded ? (
                  <EmptyState icon={ArrowRightLeft} title="Choose a class and load its students" description="Pick the academic year, class and section to promote from." />
                ) : candidates.isPending ? (
                  <TableSkeleton rows={5} columns={5} />
                ) : (
                  <DataTable
                    caption="Students to promote"
                    columns={columns}
                    rows={list}
                    rowKey={(c) => c.id}
                    rowLabel={(c) => c.name}
                    selection={{ selected, onChange: setSelected }}
                    rowTone={(c) => (actions[c.id] === "retain" ? "warning" : undefined)}
                    error={candidates.isError ? { onRetry: () => void candidates.refetch() } : undefined}
                    pageSize={10}
                    minWidth="min-w-[48rem]"
                    empty={{ title: "No active students in this class", icon: Users }}
                  />
                )}
              </div>
            </Card>
          </StaggerItem>

          <StaggerItem>
            <Card title="Promotion Summary" icon={BarChart3} iconStyle="tile" className="h-full">
              <div className="flex flex-col gap-5">
                <div className="mx-auto w-full max-w-[15rem]">
                  <GaugeChart
                    label={`${pct}% promoted`}
                    value={`${pct}%`}
                    caption="promoted"
                    segments={[
                      { label: "Promote", value: nPromote, kind: "primary" },
                      { label: "Other", value: nRetain + nLeave || (list.length ? 0 : 1), kind: "hatch" },
                    ]}
                  />
                </div>
                <ul className="space-y-3 text-sm text-fg">
                  {[
                    { dot: "bg-success", text: `${label(to)}: ${nPromote} students` },
                    { dot: "bg-warning", text: `${label(loaded ?? from)} (repeat): ${nRetain}` },
                    { dot: "bg-danger", text: `Leaving: ${nLeave}` },
                  ].map((l) => (
                    <li key={l.text} className="flex items-center gap-3">
                      <span aria-hidden className={cn("h-3 w-3 rounded-pill", l.dot)} />
                      {l.text}
                    </li>
                  ))}
                </ul>
                <Callout tone="warning">This action cannot be undone easily. Review before confirming.</Callout>
                <div className="flex flex-wrap gap-3">
                  <Button size="lg" shape="pill" className="flex-1" disabled={!canConfirm} onClick={() => setConfirming(true)}>
                    <CheckCircle2 aria-hidden />
                    Confirm Promotion
                  </Button>
                  <Button variant="outline" size="lg" shape="pill" className="flex-1" onClick={() => navigate("/students")}>
                    Cancel
                  </Button>
                </div>
              </div>
            </Card>
          </StaggerItem>
        </div>
      </Stagger>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        icon={CheckCircle2}
        title={`Promote ${nPromote} students to ${label(to)}?`}
        description={`${nRetain} will repeat ${label(loaded ?? from)} and ${nLeave} will be marked as left.`}
        confirmLabel="Confirm Promotion"
        loading={promote.isPending}
        onConfirm={confirm}
      />
    </div>
  );
}
