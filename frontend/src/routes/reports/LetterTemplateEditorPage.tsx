import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowDown, ArrowUp, Braces, CheckCircle2, Image, PenLine, Plus, Printer, QrCode, RotateCcw, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { ScaledSheet, type CertificateDoc } from "@/components/reports/CertificateSheet";
import { LETTER_ICONS } from "@/components/reports/meta";
import { ReportsPage } from "@/components/reports/ReportsPage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useCertificateOverview, useDeleteTemplate, useLetterTemplate, useLetterTemplates, useRestoreTemplate, useSaveTemplate, useTemplatePeople } from "@/hooks/reports/useReports";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { BLANK_TEMPLATE, fieldGroups, fiscalYearOf, formatSerial, inputKey, LETTER_STARTERS, templateProblems } from "@/lib/reports/certificates";
import { cn } from "@/lib/utils";
import type { CertificateLanguage, CertificateTemplate, LetterInput } from "@/types/reports";

const SIGNATURE_ROLES = ["Principal", "Vice Principal", "Class Teacher", "Head of Department", "Accountant", "Admin Officer"];
const KIND_OPTIONS: { value: LetterInput["kind"]; label: string }[] = [
  { value: "text", label: "Short answer" },
  { value: "paragraph", label: "Paragraph" },
  { value: "date", label: "Date" },
  { value: "choice", label: "Choice" },
];

const NEW_ID = "__new__";

function startingTemplate(from: string | null): CertificateTemplate {
  const starter = LETTER_STARTERS.find((s) => s.id === from)?.template;
  return { ...structuredClone(starter ?? BLANK_TEMPLATE), type: NEW_ID, builtIn: false, status: starter ? "active" : "draft" };
}

/** Puts `{key}` where the cursor was in the last wording box used. */
function insertAt(el: HTMLInputElement | HTMLTextAreaElement | null, value: string, token: string): { next: string; caret: number } {
  const start = el?.selectionStart ?? value.length;
  const end = el?.selectionEnd ?? value.length;
  return { next: value.slice(0, start) + token + value.slice(end), caret: start + token.length };
}

/* ── Field picker ─────────────────────────────────────────────────────── */

function FieldPicker({ template, onInsert }: { template: CertificateTemplate; onInsert: (key: string) => void }) {
  const groups = fieldGroups(template.who === "staff" ? "staff" : "student", template.inputs);
  return (
    <div className="space-y-3 rounded-tile bg-surface-muted/60 p-3.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-fg">
        <Braces className="h-3.5 w-3.5 text-primary" aria-hidden /> Insert a detail
        <span className="font-normal text-fg-muted">· it goes where your cursor is</span>
      </p>
      {groups.map((g) => (
        <div key={g.label}>
          <p className="mb-1.5 text-2xs font-semibold uppercase tracking-wide text-fg-muted">{g.label}</p>
          <div className="flex flex-wrap gap-1.5">
            {g.fields.map((f) => (
              <button
                key={f.key}
                type="button"
                // Keep the cursor in the wording box.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsert(f.key)}
                title={`Inserts {${f.key}}, e.g. "${f.sample}"`}
                className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2.5 py-1 text-xs text-fg transition-colors duration-fast hover:border-primary/60 hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <Plus className="h-3 w-3" aria-hidden />
                {f.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── One question ─────────────────────────────────────────────────────── */

function QuestionRow({ q, index, count, onChange, onMove, onRemove, onInsert }: { q: LetterInput; index: number; count: number; onChange: (next: LetterInput) => void; onMove: (by: number) => void; onRemove: () => void; onInsert: () => void }) {
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18 }} className="rounded-tile border border-border bg-surface p-3.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <FormField label={`Question ${index + 1}`}>
          <Input value={q.label} placeholder="e.g. Last working day" onChange={(e) => onChange({ ...q, label: e.target.value })} />
        </FormField>
        <FormField label="Answer type">
          <PremiumSelect aria-label="Answer type" value={q.kind} onChange={(kind) => onChange({ ...q, kind: kind as LetterInput["kind"], choices: kind === "choice" ? (q.choices?.length ? q.choices : ["", ""]) : undefined })} options={KIND_OPTIONS} />
        </FormField>
      </div>
      {q.kind === "choice" && (
        <FormField label="Choices" hint="Separate them with commas." className="mt-3">
          <Input value={(q.choices ?? []).join(", ")} placeholder="first place, second place, third place" onChange={(e) => onChange({ ...q, choices: e.target.value.split(",").map((c) => c.trimStart()) })} />
        </FormField>
      )}
      <FormField label="Example for the person issuing (optional)" className="mt-3">
        <Input value={q.hint ?? ""} placeholder="e.g. Rs 58,400" onChange={(e) => onChange({ ...q, hint: e.target.value })} />
      </FormField>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <span className="flex items-center gap-2">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onInsert}
            className="inline-flex items-center gap-1 rounded-pill bg-primary-soft px-2.5 py-1 font-mono text-xs text-primary transition-colors duration-fast hover:bg-primary/15"
            title="Insert into the wording"
          >
            <Plus className="h-3 w-3" aria-hidden />
            {`{${q.key}}`}
          </button>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <Switch checked={q.required} onCheckedChange={(required) => onChange({ ...q, required })} aria-label="Required" /> Required
          </label>
        </span>
        <span className="flex items-center gap-0.5">
          <IconButton icon={ArrowUp} size="sm" label="Move up" disabled={index === 0} onClick={() => onMove(-1)} />
          <IconButton icon={ArrowDown} size="sm" label="Move down" disabled={index === count - 1} onClick={() => onMove(1)} />
          <IconButton icon={X} size="sm" label={`Remove ${q.label || "question"}`} onClick={onRemove} />
        </span>
      </div>
    </motion.li>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/** /reports/templates/new and /reports/templates/:id: write a certificate or letter. */
export function LetterTemplateEditorPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const isNew = !id || id === "new";
  const saved = useLetterTemplate(isNew ? undefined : id);
  const list = useLetterTemplates();
  const overview = useCertificateOverview();
  const profile = useSchoolDocumentProfile();
  const save = useSaveTemplate();
  const restore = useRestoreTemplate();
  const remove = useDeleteTemplate();

  const [draft, setDraft] = useState<CertificateTemplate | null>(null);
  const [base, setBase] = useState("");
  const [lang, setLang] = useState<CertificateLanguage>("en");
  const [personId, setPersonId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastBox = useRef<"title" | "body">("body");

  // Load once: the saved template, or a starter.
  const from = search.get("from");
  useEffect(() => {
    const start = isNew ? startingTemplate(from) : saved.data ? structuredClone(saved.data) : null;
    if (!start) return;
    setDraft(start);
    setBase(JSON.stringify(start));
  }, [isNew, from, saved.data]);

  const dirty = Boolean(draft) && JSON.stringify(draft) !== base;
  const { blocker, allowNextNavigation } = useUnsavedChangesGuard(dirty);

  const others = useMemo(() => (list.data ?? []).map((s) => s.template), [list.data]);
  const summary = list.data?.find((s) => s.template.type === id);
  const problems = draft ? templateProblems(draft, others) : [];
  const people = useTemplatePeople(draft?.who === "staff" ? "staff" : "student", "all");
  const person = people.data?.find((p) => p.id === personId) ?? people.data?.[0];

  const today = overview.data?.today ?? new Date().toISOString().slice(0, 10);
  const serial = summary && draft?.prefix === summary.template.prefix ? summary.nextSerial : formatSerial(draft?.prefix || "XX", fiscalYearOf(today), 1);

  if (!isNew && saved.isSuccess && !saved.data) {
    return (
      <ReportsPage crumbs={[{ label: "Templates", to: "/reports/templates" }, { label: "Not found" }]} title="Template not found">
        <EmptyState title="This template doesn't exist" description="It may have been deleted." action={<Button asChild shape="pill"><Link to="/reports/templates">Back to templates</Link></Button>} />
      </ReportsPage>
    );
  }

  const update = (patch: Partial<CertificateTemplate>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setWording = (box: "title" | "body", value: string) =>
    setDraft((d) => (d ? (box === "title" ? { ...d, title: { ...d.title, [lang]: value } } : { ...d, body: { ...d.body, [lang]: value.split("\n") } }) : d));
  const insert = (key: string) => {
    if (!draft) return;
    const box = lastBox.current;
    const el = box === "title" ? titleRef.current : bodyRef.current;
    const value = box === "title" ? draft.title[lang] : draft.body[lang].join("\n");
    const { next, caret } = insertAt(el, value, `{${key}}`);
    setWording(box, next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  const inputs = draft?.inputs ?? [];
  const setInputs = (next: LetterInput[]) => update({ inputs: next });
  const addQuestion = () => setInputs([...inputs, { key: inputKey("detail", inputs.map((i) => i.key)), label: "", kind: "text", required: true }]);
  const changeQuestion = (i: number, q: LetterInput) => {
    const prev = inputs[i];
    // The placeholder follows the label until the wording uses it.
    const used = draft ? [...draft.body.en, ...draft.body.ne, draft.title.en, draft.title.ne].join("\n").includes(`{${prev.key}}`) : false;
    const key = used || q.label === prev.label ? q.key : inputKey(q.label, inputs.filter((_, j) => j !== i).map((x) => x.key).concat(fieldGroups("student").flatMap((g) => g.fields.map((f) => f.key))));
    setInputs(inputs.map((x, j) => (j === i ? { ...q, key } : x)));
  };
  const moveQuestion = (i: number, by: number) => {
    const next = [...inputs];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setInputs(next);
  };
  const toggleSignature = (role: string) => {
    if (!draft) return;
    const has = draft.signatures.includes(role);
    if (!has && draft.signatures.length >= 3) return void toast.info("A document fits up to three signatures.");
    update({ signatures: has ? draft.signatures.filter((r) => r !== role) : [...draft.signatures, role] });
  };

  const submit = () => {
    if (!draft) return;
    if (problems.length) {
      setShowProblems(true);
      return void toast.error(problems[0]);
    }
    save.mutate(draft, {
      onSuccess: (t) => {
        if (!t) return;
        setBase(JSON.stringify(t));
        setDraft(t);
        toast.success(isNew ? `${t.label} created.` : `${t.label} saved.`, { description: t.status === "draft" ? "It's a draft, so it won't appear on Certificates & Letters yet." : "It's ready to issue on Certificates & Letters." });
        if (isNew) {
          allowNextNavigation();
          navigate(`/reports/templates/${t.type}`, { replace: true });
        }
      },
    });
  };

  const builtIn = Boolean(draft?.builtIn);
  const edited = Boolean(summary?.edited);

  const previewDoc: CertificateDoc | null =
    draft && person
      ? {
          type: draft.type,
          template: draft,
          serial,
          date: today,
          personName: person.name,
          photoUrl: person.photoUrl,
          fields: { ...person.fields, ...Object.fromEntries(inputs.map((q) => [q.key, `[${q.label || q.key}]`])), conduct: "Good", reason: "Completed studies at this level", date: today },
          options: { language: lang, photo: draft.defaults?.photo ?? true, qr: draft.defaults?.qr ?? true, signature: draft.defaults?.signature ?? true, conduct: "Good", reason: "", allowDues: true },
        }
      : null;

  const title = isNew ? draft?.label || "New template" : (saved.data?.label ?? "Template");

  return (
    <ReportsPage
      crumbs={[{ label: "Certificates & Letters", to: "/reports/certificates" }, { label: "Templates", to: "/reports/templates" }, { label: isNew ? "New" : title }]}
      title={title}
      description={builtIn ? "A built-in document. Change its wording freely; the details still come from the school's records." : "Write it once. Each person's details fill in by themselves when you issue it."}
      actions={
        <>
          {builtIn && edited && (
            <Button permission="reports.edit" variant="ghost" size="lg" shape="pill" loading={restore.isPending} onClick={() => restore.mutate(draft!.type, { onSuccess: (t) => t && (setDraft(t), setBase(JSON.stringify(t)), toast.success("Default wording restored.")) })}>
              <RotateCcw aria-hidden /> Restore default
            </Button>
          )}
          {!isNew && !builtIn && <IconButton icon={Trash2} label="Delete template" variant="outline" size="lg" className="rounded-full" onClick={() => setConfirmDelete(true)} />}
          {!isNew && draft?.status !== "draft" && (
            <Button variant="outline-primary" size="lg" shape="pill" disabled={dirty} title={dirty ? "Save your changes first" : undefined} asChild={!dirty}>
              {dirty ? (
                <span>
                  <Printer aria-hidden /> Issue
                </span>
              ) : (
                <Link to={`/reports/certificates?type=${draft?.type}`}>
                  <Printer aria-hidden /> Issue
                </Link>
              )}
            </Button>
          )}
          <Button permission="reports.edit" size="lg" shape="pill" loading={save.isPending} disabled={!dirty && !isNew} onClick={submit}>
            <Save aria-hidden /> {isNew ? "Create template" : "Save template"}
          </Button>
        </>
      }
    >
      {!draft ? (
        <div className="grid grid-cols-1 gap-grid xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
          <Skeleton className="h-[36rem] rounded-card" />
          <Skeleton className="h-[36rem] rounded-card" />
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,42rem)]">
          <div className="min-w-0 space-y-grid">
            {/* About */}
            <Card title="About this template" subtitle="How it's listed, numbered and who it's for.">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
                <FormField label="Name">
                  <Input value={draft.label} maxLength={60} placeholder="e.g. Recommendation Letter" onChange={(e) => update({ label: e.target.value })} autoFocus={isNew && !draft.label} />
                </FormField>
                <FormField label="Number prefix" hint={<span className="tabular">Next: {serial}</span>}>
                  <Input value={draft.prefix} maxLength={4} placeholder="RL" className="font-semibold uppercase tracking-widest" onChange={(e) => update({ prefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })} />
                </FormField>
              </div>
              <FormField label="Short description" className="mt-4">
                <Input value={draft.description ?? ""} maxLength={120} placeholder="One line about when it's used" onChange={(e) => update({ description: e.target.value })} />
              </FormField>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Issued to" hint={builtIn ? "Fixed for built-in documents." : "Decides which details you can use."}>
                  <SegmentedControl
                    ariaLabel="Issued to"
                    semantics="radio"
                    value={draft.who === "staff" ? "staff" : "student"}
                    onChange={(who) => !builtIn && update({ who })}
                    options={[
                      { value: "student", label: "Students", disabled: builtIn },
                      { value: "staff", label: "Staff", disabled: builtIn },
                    ]}
                  />
                </FormField>
                <FormField label="Icon">
                  <div role="radiogroup" aria-label="Icon" className="flex flex-wrap gap-1.5">
                    {Object.entries(LETTER_ICONS).map(([key, Icon]) => {
                      const on = (draft.icon ?? "file-text") === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          aria-label={key.replace("-", " ")}
                          onClick={() => update({ icon: key })}
                          className={cn(
                            "grid h-9 w-9 place-items-center rounded-control border transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                            on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-fg-muted hover:border-primary/50 hover:text-primary",
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden />
                        </button>
                      );
                    })}
                  </div>
                </FormField>
              </div>
              {!builtIn && (
                <RuleToggleRow
                  className="mt-4 border-t border-border/60 pt-3"
                  divided={false}
                  icon={CheckCircle2}
                  title="Ready to issue"
                  description={draft.status === "draft" ? "Off: it's a draft and won't appear on Certificates & Letters." : "On: it appears on Certificates & Letters."}
                  checked={draft.status !== "draft"}
                  onCheckedChange={(on) => update({ status: on ? "active" : "draft" })}
                />
              )}
            </Card>

            {/* Wording */}
            <Card
              title="Wording"
              subtitle="Each line is a paragraph. Details in {curly brackets} fill in for each person."
              wrapHeader
              actions={
                <SegmentedControl
                  ariaLabel="Language"
                  semantics="radio"
                  value={lang}
                  onChange={setLang}
                  options={[
                    { value: "en", label: "English" },
                    { value: "ne", label: draft.body.ne.some((l) => l.trim()) ? "नेपाली" : "नेपाली · optional" },
                  ]}
                />
              }
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={lang} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="space-y-4">
                  <FormField label="Title on the document">
                    <Input
                      ref={titleRef}
                      lang={lang}
                      value={draft.title[lang]}
                      placeholder={lang === "ne" ? "e.g. सिफारिस पत्र" : "e.g. Letter of Recommendation"}
                      onFocus={() => (lastBox.current = "title")}
                      onChange={(e) => setWording("title", e.target.value)}
                      className="text-base font-semibold"
                    />
                  </FormField>
                  <FormField label="Body" hint={lang === "ne" && !draft.body.ne.some((l) => l.trim()) ? "Leave empty to print in English only." : undefined}>
                    <Textarea
                      ref={bodyRef}
                      lang={lang}
                      rows={11}
                      value={draft.body[lang].join("\n")}
                      onFocus={() => (lastBox.current = "body")}
                      onChange={(e) => setWording("body", e.target.value)}
                      placeholder={lang === "ne" ? "नेपालीमा पत्रको व्यहोरा लेख्नुहोस्…" : "To whom it may concern,\nThis is to certify that {name} …"}
                      className="font-serif text-[0.9375rem] leading-relaxed"
                    />
                  </FormField>
                </motion.div>
              </AnimatePresence>
              <div className="mt-4">
                <FieldPicker template={draft} onInsert={insert} />
              </div>
            </Card>

            {/* Questions */}
            <Card
              title="Asked when issuing"
              subtitle="For details the school doesn't keep, like a last working day. The answer fills its {field}."
              wrapHeader
              actions={
                <Button variant="outline-primary" size="sm" shape="pill" onClick={addQuestion} disabled={inputs.length >= 8}>
                  <Plus aria-hidden /> Add question
                </Button>
              }
            >
              {inputs.length ? (
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {inputs.map((q, i) => (
                      <QuestionRow
                        key={`${i}-${q.key}`}
                        q={q}
                        index={i}
                        count={inputs.length}
                        onChange={(next) => changeQuestion(i, next)}
                        onMove={(by) => moveQuestion(i, by)}
                        onRemove={() => setInputs(inputs.filter((_, j) => j !== i))}
                        onInsert={() => insert(q.key)}
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              ) : (
                <p className="rounded-tile border border-dashed border-border px-4 py-5 text-center text-sm text-fg-muted">Nothing extra to ask. The school already knows every detail this document uses.</p>
              )}
            </Card>

            {/* Signatures */}
            <Card title="Signatures and printing" subtitle="Who signs, in order from left to right, and what's printed by default.">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Signatures">
                {SIGNATURE_ROLES.map((role) => {
                  const at = draft.signatures.indexOf(role);
                  const on = at >= 0;
                  return (
                    <button
                      key={role}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleSignature(role)}
                      className={cn(
                        "inline-flex h-9 items-center gap-2 rounded-pill border px-3.5 text-sm transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                        on ? "border-primary bg-primary-soft font-medium text-primary" : "border-border bg-surface text-fg-muted hover:border-primary/50 hover:text-fg",
                      )}
                    >
                      {on ? <span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-2xs font-semibold text-primary-foreground tabular">{at + 1}</span> : <Plus className="h-3.5 w-3.5" aria-hidden />}
                      {role}
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 border-t border-border/60">
                <RuleToggleRow icon={Image} title="Include the person's photo" checked={draft.defaults?.photo ?? true} onCheckedChange={(photo) => update({ defaults: { photo, qr: draft.defaults?.qr ?? true, signature: draft.defaults?.signature ?? true } })} />
                <RuleToggleRow icon={QrCode} title="Include a QR code to verify it" checked={draft.defaults?.qr ?? true} onCheckedChange={(qr) => update({ defaults: { photo: draft.defaults?.photo ?? true, qr, signature: draft.defaults?.signature ?? true } })} />
                <RuleToggleRow icon={PenLine} title="Add the principal's digital signature" checked={draft.defaults?.signature ?? true} onCheckedChange={(signature) => update({ defaults: { photo: draft.defaults?.photo ?? true, qr: draft.defaults?.qr ?? true, signature } })} />
              </div>
              <p className="mt-2 text-xs text-fg-muted">These can still be switched for each batch when issuing.</p>
            </Card>
          </div>

          {/* Preview */}
          <div className="min-w-0 xl:sticky xl:top-24">
            <Card
              title="Live preview"
              subtitle="Shown with a real record. Questions appear in [brackets]."
              wrapHeader
              actions={
                <PremiumSelect
                  size="pill"
                  aria-label="Preview with"
                  value={person?.id ?? ""}
                  onChange={setPersonId}
                  options={(people.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
                />
              }
            >
              {previewDoc && profile.data ? <ScaledSheet doc={previewDoc} profile={profile.data} animateKey={`${lang}|${person?.id}`} /> : <Skeleton className="h-[34rem] w-full rounded-control" />}
              <AnimatePresence initial={false}>
                {problems.length > 0 && (showProblems || !isNew) ? (
                  <motion.ul key="problems" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 space-y-1.5 rounded-tile bg-warning-soft p-3.5 text-sm text-warning" role="status">
                    {problems.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span className="text-fg">{p}</span>
                      </li>
                    ))}
                  </motion.ul>
                ) : problems.length === 0 ? (
                  <motion.p key="ok" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 flex items-center gap-2 text-sm text-success" role="status">
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> {dirty || isNew ? "Looks good. Save to use it." : "Saved and up to date."}
                  </motion.p>
                ) : null}
              </AnimatePresence>
            </Card>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${draft?.label || "this template"}?`}
        description={summary?.issued ? `${summary.issued} documents were issued from it this year. They stay in the Issued Register and reprint with their original wording.` : "It hasn't been used yet. This can't be undone."}
        confirmLabel="Delete template"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() =>
          draft &&
          remove.mutate(draft.type, {
            onSuccess: () => {
              toast.success(`${draft.label} deleted.`);
              setConfirmDelete(false);
              allowNextNavigation();
              navigate("/reports/templates");
            },
          })
        }
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to this template will be lost."
        confirmLabel="Discard and leave"
        variant="danger"
        onConfirm={() => blocker.proceed?.()}
      />
    </ReportsPage>
  );
}
