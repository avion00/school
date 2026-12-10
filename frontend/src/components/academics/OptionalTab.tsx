/** Optional subject groups of a class: choices, window, import, allocation and lock. */
import { useEffect, useState } from "react";
import { CalendarClock, FileUp, Lock, Pencil, Plus, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { ChoiceBoard } from "@/components/academics/ChoiceBoard";
import { ActionDialog, PreviewList } from "@/components/academics/shared";
import { report, useMay } from "@/components/academics/state";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { Card } from "@/components/ui/card";
import { DateInput } from "@/components/ui/DateInput";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberStepper } from "@/components/ui/NumberStepper";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { useAcademicsWrite, useAllocationPreview, useChoiceImportPreview, useCurriculum, useOptionalGroups } from "@/hooks/academics";
import { useFormat } from "@/hooks/useFormat";
import { parseImportFile } from "@/lib/studentImport";
import { academicsService, type GroupInput } from "@/services/academicsService";
import type { AllocationRule, Subject } from "@/types/academics";

type Group = Awaited<ReturnType<typeof academicsService.getGroups>>[number];

const RULES: Record<AllocationRule, string> = { "student-choice": "Student's choice", merit: "Best results first", "first-come": "First come, first served" };

/* ── Dialogs ──────────────────────────────────────────────────────────── */

function WindowDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const [opensAt, setOpens] = useState("");
  const [closesAt, setCloses] = useState("");
  const [notify, setNotify] = useState(true);
  useEffect(() => {
    setOpens(group?.choiceWindow?.opensAt ?? "");
    setCloses(group?.choiceWindow?.closesAt ?? "");
  }, [group]);
  const open = useAcademicsWrite(() => academicsService.openChoiceWindow(group!.id, opensAt, closesAt, notify));
  const submit = async () => {
    try {
      await open.mutateAsync(undefined);
      toast.success(notify ? "Choice window opened and notice sent" : "Choice window opened");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work. Try again.");
    }
  };
  return (
    <ActionDialog open={!!group} onClose={onClose} title={`Open the choice window for ${group?.name ?? ""}`} confirm="Open window" onConfirm={() => void submit()} disabled={!opensAt || !closesAt} busy={open.isPending}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Opens">
          <DateInput value={opensAt} onChange={(e) => setOpens(e.target.value)} />
        </FormField>
        <FormField label="Closes">
          <DateInput value={closesAt} onChange={(e) => setCloses(e.target.value)} />
        </FormField>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm text-fg">
        Send a notice to students and parents
        <Switch checked={notify} onCheckedChange={setNotify} />
      </label>
    </ActionDialog>
  );
}

function ImportDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const [rows, setRows] = useState<{ student: string; subject: string }[] | null>(null);
  useEffect(() => setRows(null), [group]);
  const preview = useChoiceImportPreview(group?.id ?? "", group ? rows : null);
  const run = useAcademicsWrite(() => academicsService.importChoices(group!.id, rows!));
  const read = async (files: File[]) => {
    try {
      const table = await parseImportFile(files[0]);
      // A header row is recognised by its words.
      const body = /student|name|roll/i.test(table[0]?.[0] ?? "") ? table.slice(1) : table;
      setRows(body.map((r) => ({ student: String(r[0] ?? ""), subject: String(r[1] ?? "") })));
    } catch {
      toast.error("Couldn't read that file.");
    }
  };
  const submit = async () => {
    const done = await report(run.mutateAsync(undefined), (n) => `${n} choices imported. Run Auto-allocate to place them.`);
    if (done !== undefined) onClose();
  };
  const data = preview.data;
  return (
    <ActionDialog open={!!group} onClose={onClose} title="Import choices" description="Two columns: student (name, or section-roll such as 9A-12) and subject." confirm="Import" onConfirm={() => void submit()} disabled={!data?.matched.length} busy={run.isPending}>
      <FileDropzone accept=".csv,.xlsx" maxBytes={2_000_000} onFiles={(f) => void read(f)} onError={(m) => toast.error(m)} compact />
      {rows && data && (
        <>
          {data.problems.length > 0 && (
            <Callout tone="warning" title={`${data.problems.length} rows will be skipped`}>
              {data.problems.slice(0, 4).map((p) => (
                <p key={p}>{p}</p>
              ))}
            </Callout>
          )}
          <PreviewList empty="No rows matched." items={data.matched.map((m) => ({ id: m.studentId, content: <span className="flex justify-between gap-3"><span className="truncate">{m.name}</span><span className="text-fg-muted">{m.subject}</span></span> }))} />
        </>
      )}
    </ActionDialog>
  );
}

function AllocateDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const format = useFormat();
  const preview = useAllocationPreview(group?.id ?? null);
  const run = useAcademicsWrite(() => academicsService.applyAllocation(group!.id));
  const rows = preview.data ?? [];
  const changed = rows.filter((r) => r.changed);
  const waiting = rows.filter((r) => r.status === "waitlisted").length;
  const submit = async () => {
    const done = await report(run.mutateAsync(undefined), (r) => `${format.number(r.allocated)} allocated, ${format.number(r.waiting)} waiting`);
    if (done) onClose();
  };
  return (
    <ActionDialog open={!!group} onClose={onClose} title={`Auto-allocate ${group?.name ?? ""}`} description={group ? `Rule: ${RULES[group.allocationRule]}` : undefined} confirm="Allocate" onConfirm={() => void submit()} disabled={!rows.length} busy={run.isPending}>
      {preview.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <p className="text-sm text-fg">
            {format.number(rows.length - waiting)} allocated · {format.number(waiting)} waiting · {format.number(changed.length)} would change
          </p>
          <PreviewList empty="Nobody's subject changes." items={changed.map((r) => ({ id: r.studentId, content: <span className="flex justify-between gap-3"><span className="truncate">{r.name} ({r.section})</span><span className={r.status === "waitlisted" ? "text-warning" : "text-fg-muted"}>{r.status === "waitlisted" ? "Waiting list" : r.subject}</span></span> }))} />
        </>
      )}
    </ActionDialog>
  );
}

function GroupDrawer({ open, group, classId, subjects, streamId, onClose }: { open: boolean; group: Group | null; classId: string; subjects: Subject[]; streamId: string | null; onClose: () => void }) {
  const blank = (): GroupInput => ({
    id: group?.id,
    classId,
    streamId: group?.streamId ?? streamId,
    name: group?.name ?? "",
    subjectIds: group?.subjectIds ?? [],
    primarySubjectId: group?.primarySubjectId ?? "",
    capacityPerSubject: group?.capacityPerSubject ?? null,
    allocationRule: group?.allocationRule ?? "student-choice",
  });
  const [form, setForm] = useState<GroupInput>(blank);
  useEffect(() => {
    if (open) setForm(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group?.id]);
  const save = useAcademicsWrite(academicsService.saveGroup);
  const set = (patch: Partial<GroupInput>) => setForm((f) => ({ ...f, ...patch }));
  const submit = async () => {
    const done = await report(save.mutateAsync(form), `${form.name} saved`);
    if (done) onClose();
  };
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={group ? `Edit ${group.name}` : "Add optional group"}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending}>
            Save group
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-5">
        <FormField label="Name" required hint="Such as Optional II.">
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </FormField>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-fg">Subjects (students choose one)</legend>
          <div className="space-y-2">
            {subjects.map((s) => (
              <label key={s.id} className="flex items-center justify-between gap-3 text-sm text-fg">
                {s.name}
                <Switch size="sm" checked={form.subjectIds.includes(s.id)} onCheckedChange={(v) => set({ subjectIds: v ? [...form.subjectIds, s.id] : form.subjectIds.filter((x) => x !== s.id) })} />
              </label>
            ))}
          </div>
        </fieldset>
        {form.subjectIds.length > 1 && (
          <FormField label="Timetabled as" hint="The others run beside it in the same periods.">
            <PremiumSelect value={form.subjectIds.includes(form.primarySubjectId) ? form.primarySubjectId : form.subjectIds[0]} onChange={(primarySubjectId) => set({ primarySubjectId })} options={form.subjectIds.map((id) => ({ value: id, label: subjects.find((s) => s.id === id)?.name ?? id }))} />
          </FormField>
        )}
        <FormField label="Seats per subject" hint="0 for no limit.">
          <NumberStepper value={form.capacityPerSubject ?? 0} onChange={(v) => set({ capacityPerSubject: v || null })} min={0} max={500} label="Seats per subject" />
        </FormField>
        <FormField label="Allocation rule">
          <PremiumSelect value={form.allocationRule} onChange={(v) => set({ allocationRule: v as AllocationRule })} options={Object.entries(RULES).map(([value, label]) => ({ value, label }))} />
        </FormField>
      </div>
    </Drawer>
  );
}

/* ── Tab ──────────────────────────────────────────────────────────────── */

export function OptionalTab({ classId, readOnly }: { classId: string; readOnly: boolean }) {
  const format = useFormat();
  const may = useMay(readOnly);
  const canManage = may("academics.choices.manage");
  const groups = useOptionalGroups(classId);
  const curriculum = useCurriculum();
  const [section, setSection] = useState("");
  const [q, setQ] = useState("");
  const [windowFor, setWindow] = useState<Group | null>(null);
  const [importFor, setImport] = useState<Group | null>(null);
  const [allocateFor, setAllocate] = useState<Group | null>(null);
  const [locking, setLocking] = useState<Group | null>(null);
  const [drawer, setDrawer] = useState<{ group: Group | null } | null>(null);
  const move = useAcademicsWrite((i: { groupId: string; studentId: string; subjectId: string | null }) => academicsService.setChoice(i.groupId, [i.studentId], i.subjectId));
  const lock = useAcademicsWrite((id: string) => academicsService.lockChoices(id));

  if (readOnly) return <Card className="p-card"><EmptyState title="Choices are kept for the current year only" compact /></Card>;
  if (!groups.data) return <Skeleton className="h-96 w-full rounded-card" />;

  const cls = curriculum.data?.classes.find((c) => c.id === classId);
  const subjects = (curriculum.data?.subjects ?? []).filter((s) => curriculum.data?.entries.some((e) => e.classId === classId && e.subjectId === s.id));
  const text = q.trim().toLowerCase();

  return (
    <div className="space-y-4">
      {groups.data.map((group) => {
        const sections = [...new Set(group.students.map((s) => s.section))];
        const shown = group.students.filter((s) => (!section || s.section === section) && (!text || s.name.toLowerCase().includes(text)));
        const waiting = group.students.filter((s) => s.status === "waitlisted").length;
        return (
          <Card
            key={group.id}
            title={group.name}
            subtitle={`Choose ${group.chooseCount} of ${group.subjects.map((s) => s.name).join(", ")} · ${RULES[group.allocationRule]}${group.capacityPerSubject ? ` · ${format.number(group.capacityPerSubject)} seats each` : ""}`}
            wrapHeader
            actions={
              <>
                {group.locked ? (
                  <StatusChip tone="success" dot>
                    Locked
                  </StatusChip>
                ) : group.choiceWindow ? (
                  <StatusChip tone="info" dot>
                    Window {format.dateRange(group.choiceWindow.opensAt, group.choiceWindow.closesAt)}
                  </StatusChip>
                ) : null}
                {canManage && !group.locked && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setDrawer({ group })}>
                      <Pencil aria-hidden /> Edit
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setWindow(group)}>
                      <CalendarClock aria-hidden /> Open choice window
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setImport(group)}>
                      <FileUp aria-hidden /> Import choices
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setAllocate(group)}>
                      <Wand2 aria-hidden /> Auto-allocate
                    </Button>
                    <Button size="sm" onClick={() => setLocking(group)}>
                      <Lock aria-hidden /> Lock choices
                    </Button>
                  </>
                )}
              </>
            }
          >
            {group.locked && <p className="mb-3 text-sm text-fg-muted">Exams, the timetable and fees use these choices.</p>}
            {waiting > 0 && <Callout tone="warning" className="mb-3">{format.number(waiting)} students are on a waiting list.</Callout>}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <SearchField value={q} onChange={setQ} placeholder="Find a student" label="Search students" className="sm:max-w-xs" />
              {sections.length > 1 && <PremiumSelect size="pill" aria-label="Section" value={section} onChange={setSection} options={[{ value: "", label: "All sections" }, ...sections.map((s) => ({ value: s, label: s }))]} />}
            </div>
            <ChoiceBoard
              subjects={group.subjects}
              students={shown}
              capacity={group.capacityPerSubject}
              editable={canManage && !group.locked}
              onMove={(studentId, subjectId) => void report(move.mutateAsync({ groupId: group.id, studentId, subjectId }), (r) => (r.waitlisted ? "No seat left: added to the waiting list" : "Choice changed"))}
            />
          </Card>
        );
      })}

      {!groups.data.length && (
        <Card className="p-card">
          <EmptyState title="No optional subjects" description={`${cls?.name ?? "This class"} studies every subject in its curriculum.`} compact />
        </Card>
      )}
      {canManage && (
        <Button variant="outline" onClick={() => setDrawer({ group: null })}>
          <Plus aria-hidden /> Add optional group
        </Button>
      )}

      <WindowDialog group={windowFor} onClose={() => setWindow(null)} />
      <ImportDialog group={importFor} onClose={() => setImport(null)} />
      <AllocateDialog group={allocateFor} onClose={() => setAllocate(null)} />
      <GroupDrawer open={!!drawer} group={drawer?.group ?? null} classId={classId} streamId={cls?.streams[0]?.id ?? null} subjects={subjects} onClose={() => setDrawer(null)} />
      <ActionDialog
        open={!!locking}
        onClose={() => setLocking(null)}
        title={`Lock ${locking?.name ?? ""}?`}
        description="Locked choices can't be changed. Exams, the timetable and fees use them."
        confirm="Lock choices"
        busy={lock.isPending}
        onConfirm={() => locking && void report(lock.mutateAsync(locking.id).then(() => setLocking(null)), "Choices locked")}
      />
    </div>
  );
}
