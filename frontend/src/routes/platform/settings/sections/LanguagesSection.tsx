import { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { CheckCheck, Download, Languages, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";

import { PlatformField } from "@/components/platform/settings/PlatformField";
import { PlatformSectionHeading } from "@/components/platform/settings/PlatformSectionHeading";
import { useCanEditPlatformSection, usePlatformField, usePlatformSettingsState } from "@/components/platform/settings/usePlatformSettings";
import { SettingsCard } from "@/components/settings/module/SettingRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusChip } from "@/components/ui/StatusChip";
import { Switch } from "@/components/ui/switch";
import { downloadCsv } from "@/lib/csv";
import { UI_STRING_KEYS, UI_STRINGS } from "@/lib/i18n/strings";
import { translationOf } from "@/lib/i18n/t";
import { LANGUAGES } from "@/lib/settings/platform/schema";
import { importTranslations, setTranslation } from "@/services/platform/platformSettingsService";
import type { TranslationStatus } from "@/services/platform/platformSettingsStore";

interface Row {
  key: string;
  module: string;
  en: string;
  text: string;
  status: TranslationStatus;
}

const STATUS: Record<TranslationStatus, [tone: "success" | "danger" | "warning", label: string]> = {
  translated: ["success", "Translated"],
  missing: ["danger", "Missing"],
  "needs-review": ["warning", "Needs review"],
};

/** Mock suggestions (the server will ask the AI). Marked "needs review". */
const SUGGEST: Record<string, string> = {
  "auth.anyDevice": "जुनसुकै उपकरणमा चल्छ",
  "nav.timetable": "समय तालिका",
  "common.export": "निर्यात",
  "finance.collectFee": "शुल्क सङ्कलन",
  "exams.marksEntry": "अङ्क प्रविष्टि",
};

const langName = (id: string) => LANGUAGES.find((l) => l.value === id)?.label ?? id;

export function LanguagesSection() {
  const { translations } = usePlatformSettingsState();
  const enabled = usePlatformField("languages.enabled").value as string[];
  const canEdit = useCanEditPlatformSection("languages");
  const targets = enabled.filter((l) => l !== "en");
  const [language, setLanguage] = useState(targets[0] ?? "ne");
  const lang = targets.includes(language) ? language : (targets[0] ?? "ne");
  const [module, setModule] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const all: Row[] = useMemo(
    () =>
      UI_STRINGS.map((s) => {
        const text = translationOf(s.key, lang);
        const status = translations[s.key]?.status[lang] ?? (text ? "translated" : "missing");
        return { key: s.key, module: s.module, en: translationOf(s.key, "en"), text, status };
      }),
    // translationOf reads the store's edits, which `translations` stands for.
    [lang, translations],
  );
  const modules = [...new Set(UI_STRINGS.map((s) => s.module))];
  const q = query.trim().toLowerCase();
  const rows = all.filter((r) => (!module || r.module === module) && (!missingOnly || r.status !== "translated") && (!q || `${r.key} ${r.en} ${r.text}`.toLowerCase().includes(q)));

  const coverage = (rowsOf: Row[]) => (rowsOf.length ? Math.round((rowsOf.filter((r) => r.status === "translated").length / rowsOf.length) * 100) : 0);

  const save = (row: Row, text: string, status?: TranslationStatus) => {
    try {
      setTranslation(row.key, lang, text, status);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const columns: DataTableColumn<Row>[] = [
    { key: "key", header: "Key", render: (r) => <span className="font-mono text-xs text-fg-muted">{r.key}</span>, sortValue: (r) => r.key, showFrom: 720 },
    { key: "en", header: "English", render: (r) => <span className="text-fg">{r.en}</span>, sortValue: (r) => r.en, card: "title" },
    {
      key: "text",
      header: langName(lang),
      render: (r) => <span className={r.text ? "text-fg" : "text-fg-muted"}>{r.text || "—"}</span>,
      edit: canEdit ? { value: (r) => r.text, onCommit: (r, v) => save(r, v.trim()), label: `${langName(lang)} text` } : undefined,
    },
    { key: "status", header: "Status", render: (r) => <StatusChip tone={STATUS[r.status][0]} dot>{STATUS[r.status][1]}</StatusChip>, sortValue: (r) => r.status },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      render: (r) =>
        !canEdit ? null : r.status === "missing" ? (
          <Button size="xs" variant="ghost" className="text-ai" onClick={() => save(r, lang === "ne" ? (SUGGEST[r.key] ?? `${r.en} (अनुवाद)`) : `${r.en}`, "needs-review")}>
            <Sparkles aria-hidden />
            Suggest
          </Button>
        ) : r.status === "needs-review" ? (
          <Button size="xs" variant="ghost" onClick={() => save(r, r.text, "translated")}>
            <CheckCheck aria-hidden />
            Mark reviewed
          </Button>
        ) : null,
    },
  ];

  const exportCsv = () => downloadCsv(`translations-${lang}.csv`, ["key", "module", "en", lang, "status"], all.map((r) => [r.key, r.module, r.en, r.text, r.status]));
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(Object.fromEntries(all.map((r) => [r.key, r.text])), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `translations-${lang}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    let parsed: { key: string; language: string; text: string }[] = [];
    try {
      if (f.name.endsWith(".json")) {
        const data = JSON.parse(text) as Record<string, string>;
        parsed = Object.entries(data).map(([key, value]) => ({ key, language: lang, text: String(value ?? "") }));
      } else {
        const result = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
        parsed = result.data.map((row) => ({ key: row.key ?? "", language: lang, text: row[lang] ?? row.text ?? "" }));
      }
      const count = importTranslations(parsed, UI_STRING_KEYS);
      toast.success(count ? `${count} ${count === 1 ? "string" : "strings"} imported.` : "Nothing to import: no known keys with text.");
    } catch {
      toast.error("That file couldn't be read. Use the CSV or JSON from Export.");
    }
    if (file.current) file.current.value = "";
  };

  return (
    <>
      <PlatformSectionHeading section="languages" />
      <SettingsCard title="Languages" icon={Languages}>
        <PlatformField field="languages.enabled" locked={["en"]} />
        <PlatformField field="languages.default" as="select" options={LANGUAGES.filter((l) => enabled.includes(l.value))} />
      </SettingsCard>

      <div className="grid gap-grid sm:grid-cols-2 xl:grid-cols-4">
        {targets.map((l) => {
          const rowsOf = UI_STRINGS.map((s) => ({ status: translations[s.key]?.status[l] ?? (translationOf(s.key, l) ? "translated" : "missing") }) as Row);
          const pct = coverage(rowsOf);
          return (
            <Card key={l} className="space-y-2 p-card">
              <p className="text-xs text-fg-muted">{langName(l)}</p>
              <p className="text-2xl font-semibold tabular text-fg">{pct}%</p>
              <ProgressBar value={pct} tone={pct === 100 ? "success" : pct >= 70 ? "brand" : "warning"} label={`${langName(l)} coverage`} />
            </Card>
          );
        })}
      </div>

      <Card
        title="Translations"
        icon={Languages}
        subtitle={`${rows.length} of ${all.length} strings · ${coverage(all)}% of ${langName(lang)} done`}
        wrapHeader
        className="p-card"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" shape="pill" onClick={exportCsv}>
              <Download aria-hidden />
              CSV
            </Button>
            <Button size="sm" variant="outline" shape="pill" onClick={exportJson}>
              <Download aria-hidden />
              JSON
            </Button>
            {canEdit && (
              <Button size="sm" variant="outline" shape="pill" onClick={() => file.current?.click()}>
                <Upload aria-hidden />
                Import
              </Button>
            )}
            <input ref={file} type="file" accept=".csv,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,12rem)_minmax(0,12rem)_minmax(0,1fr)_auto] md:items-center">
            <PremiumSelect aria-label="Language" value={lang} onChange={setLanguage} options={targets.map((l) => ({ value: l, label: langName(l) }))} className="w-full" />
            <PremiumSelect aria-label="Module" value={module} onChange={setModule} options={[{ value: "", label: "All modules" }, ...modules.map((m) => ({ value: m, label: `${m} · ${coverage(all.filter((r) => r.module === m))}%` }))]} className="w-full" />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a string" aria-label="Find a string" />
            <label className="flex items-center gap-2 text-sm text-fg">
              <Switch checked={missingOnly} onCheckedChange={setMissingOnly} />
              Missing only
            </label>
          </div>
          <DataTable caption="UI strings" columns={columns} rows={rows} rowKey={(r) => r.key} editingRow={() => canEdit} editAppearance="ghost" pageSize={15} cardsOnPhone empty={{ title: "Nothing matches", description: "Try another module or turn off “Missing only”." }} />
        </div>
      </Card>
    </>
  );
}
