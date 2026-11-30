import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Cake, CalendarDays, Coins, FileText, GraduationCap, Pencil, Siren, UserX } from "lucide-react";
import { toast } from "sonner";

import { SOURCE, fmtCount } from "@/components/communication/meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/Dropdown";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useSaveTemplate } from "@/hooks/communication/useCommunication";
import { countSms } from "@/lib/communication/sms";
import { KNOWN_VARIABLES, extractVariables, tokenize, validateTemplate } from "@/lib/communication/templates";
import { cn } from "@/lib/utils";
import type { SourceModule, Template } from "@/types/communication";

const TEMPLATE_ICON: Record<NonNullable<Template["icon"]>, { icon: typeof FileText; tone: string }> = {
  absence: { icon: UserX, tone: "bg-success-soft text-success" },
  fee: { icon: Coins, tone: "bg-warning-soft text-warning" },
  event: { icon: CalendarDays, tone: "bg-primary-soft text-primary" },
  emergency: { icon: Siren, tone: "bg-danger-soft text-danger" },
  result: { icon: GraduationCap, tone: "bg-info-soft text-info" },
  general: { icon: FileText, tone: "bg-surface-muted text-fg-muted" },
  birthday: { icon: Cake, tone: "bg-accent-pink text-accent-pink-foreground" },
};

/** Template text with its {variables} highlighted (unknown ones marked). */
export function HighlightedTemplate({ body, className }: { body: string; className?: string }) {
  const known = new Set(Object.keys(KNOWN_VARIABLES));
  return (
    <p className={cn("whitespace-pre-line", className)}>
      {tokenize(body).map((t, i) =>
        t.variable ? (
          <mark key={i} className={cn("rounded px-0.5", known.has(t.text.slice(1, -1).toLowerCase()) ? "bg-primary-soft text-primary" : "bg-danger-soft text-danger")}>
            {t.text}
          </mark>
        ) : (
          <span key={i}>{t.text}</span>
        ),
      )}
    </p>
  );
}

export function TemplateCard({ t, onEdit }: { t: Template; onEdit: () => void }) {
  const ic = TEMPLATE_ICON[t.icon ?? "general"];
  const Icon = ic.icon;
  return (
    <Card className="flex h-full flex-col p-card">
      <div className="flex items-start gap-3">
        <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-pill", ic.tone)}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-fg">{t.name}</p>
          <StatusChip tone={SOURCE[t.source].tone}>{SOURCE[t.source].label}</StatusChip>
        </div>
      </div>
      <HighlightedTemplate body={t.body.en ?? t.body.ne ?? ""} className="mt-3 line-clamp-3 flex-1 text-sm text-fg-muted" />
      <div className="mt-3 flex items-center gap-1.5">
        <StatusChip tone={t.body.en ? "info" : "neutral"}>EN</StatusChip>
        <StatusChip tone={t.body.ne ? "info" : "neutral"}>
          NE{!t.body.ne && <span className="sr-only"> missing</span>}
        </StatusChip>
        <Button permission="communication.edit" variant="outline" size="sm" shape="pill" className="ml-auto" onClick={onEdit}>
          <Pencil aria-hidden />
          Edit
        </Button>
      </div>
    </Card>
  );
}

const SOURCES: SourceModule[] = ["communication", "attendance", "finance", "exams", "timetable", "calendar", "students", "admissions"];

/** Create / edit a template: English and Nepali text, variables, live validation and SMS length. */
export function TemplateDialog({ template, open, onOpenChange }: { template: Template | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState("");
  const [source, setSource] = useState<SourceModule>("communication");
  const [en, setEn] = useState("");
  const [ne, setNe] = useState("");
  const [active, setActive] = useState<"en" | "ne">("en");
  const enRef = useRef<HTMLTextAreaElement>(null);
  const neRef = useRef<HTMLTextAreaElement>(null);
  const save = useSaveTemplate();

  useEffect(() => {
    if (!open) return;
    setName(template?.name ?? "");
    setSource(template?.source ?? "communication");
    setEn(template?.body.en ?? "");
    setNe(template?.body.ne ?? "");
  }, [open, template]);

  const insert = (v: string) => {
    const el = active === "en" ? enRef.current : neRef.current;
    const set = active === "en" ? setEn : setNe;
    const value = active === "en" ? en : ne;
    const at = el?.selectionStart ?? value.length;
    set(`${value.slice(0, at)}{${v}}${value.slice(at)}`);
    requestAnimationFrame(() => el?.focus());
  };
  const checks = [en, ne].map((b) => (b ? validateTemplate(b, Object.fromEntries(extractVariables(b).map((v) => [v, "x"]))) : null));
  const problems = checks.flatMap((c, i) => (c && !c.ok ? [`${i ? "Nepali" : "English"}: ${c.malformed ? "an unclosed { }" : `unknown ${c.unknown.map((v) => `{${v}}`).join(", ")}`}`] : []));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{template ? "Edit template" : "New template"}</DialogTitle>
          <DialogDescription>Used by automations and in Compose. Every module shares these templates.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <FormField label="Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </FormField>
            <FormField label="Module">
              <Dropdown
                label="Module"
                value={source}
                onSelect={(v) => setSource(v as SourceModule)}
                items={SOURCES.map((s) => ({ value: s, label: SOURCE[s].label }))}
                trigger={
                  <Button variant="outline" className="w-full justify-between">
                    {SOURCE[source].label}
                  </Button>
                }
              />
            </FormField>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-fg">Insert a variable</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(KNOWN_VARIABLES).map((v) => (
                <button key={v} type="button" onClick={() => insert(v)} className="rounded-pill bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
                  {`{${v}}`}
                </button>
              ))}
            </div>
          </div>
          <FormField label="English" hint={en ? `${countSms(en).length} characters · ${countSms(en).segments} SMS part${countSms(en).segments === 1 ? "" : "s"}` : undefined}>
            <Textarea ref={enRef} value={en} onFocus={() => setActive("en")} onChange={(e) => setEn(e.target.value)} rows={3} />
          </FormField>
          <FormField label="नेपाली (Nepali)" hint={ne ? `${countSms(ne).length} characters · Unicode SMS: ${countSms(ne).segments} part${countSms(ne).segments === 1 ? "" : "s"}` : "Optional: parents who prefer Nepali get this version"}>
            <Textarea ref={neRef} lang="ne" value={ne} onFocus={() => setActive("ne")} onChange={(e) => setNe(e.target.value)} rows={3} />
          </FormField>
          {problems.length > 0 && (
            <p role="alert" className="flex items-center gap-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              {problems.join(" · ")}
            </p>
          )}
          <div className="rounded-tile bg-surface-muted p-3 text-sm">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">Preview with sample data</p>
            <HighlightedTemplate body={en || ne} />
            <p className="mt-1 text-xs text-fg-muted">{fmtCount(extractVariables(en || ne).length)} variables</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" shape="pill" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            shape="pill"
            disabled={!name.trim() || (!en.trim() && !ne.trim()) || problems.length > 0}
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                { id: template?.id, name, source, channel: template?.channel ?? "any", body: { ...(en ? { en } : {}), ...(ne ? { ne } : {}) }, icon: template?.icon ?? "general" },
                { onSuccess: () => { toast.success("Template saved."); onOpenChange(false); } },
              )
            }
          >
            Save template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
