import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, CreditCard, Download, Eye, Minus, Plus, Printer, Settings2, Users } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { PrintSheet } from "@/components/print/PrintSheet";
import { formatDateDMY } from "@/components/students/meta";
import { PersonAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ColorSwatchPicker } from "@/components/ui/ColorSwatchPicker";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { SearchField } from "@/components/ui/FilterBar";
import { IconButton } from "@/components/ui/icon-button";
import { IdCard, type IdCardFace, type IdCardOrientation, type IdCardPerson, type IdCardSchool, type IdCardTemplate } from "@/components/ui/IdCard";
import { ListSkeleton } from "@/components/ui/ListItem";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { TemplatePicker } from "@/components/ui/TemplatePicker";
import { useBranding } from "@/hooks/useBranding";
import { principalSignature } from "@/services/branding";
import { useIdCardData, useStudentAcademics, useStudents } from "@/hooks/students/useStudents";
import { usePrint } from "@/hooks/usePrint";
import { cardFlip } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useTheme } from "@/theme";
import type { IdCardData } from "@/types/student";

/** Swatches offered for cards (data, not app styling). The first one follows the app theme. */
const CARD_COLORS = [
  { id: "blue", label: "Blue", hex: "#1d4ed8" },
  { id: "violet", label: "Violet", hex: "#7c3aed" },
  { id: "navy", label: "Navy", hex: "#1e2a5a" },
  { id: "gold", label: "Gold", hex: "#a16207" },
];
const TEMPLATES: { id: IdCardTemplate; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "bold", label: "Bold" },
];
const PER_PAGE = [4, 6, 8, 9];
const ZOOM = { min: 0.6, max: 1.4, step: 0.1 } as const;
const THUMB_SCALE = 0.32;

type FaceMode = IdCardFace | "both";

function toPerson(d: IdCardData, school: string): IdCardPerson {
  return {
    name: d.name,
    subtitle: `${d.className} · Section ${d.section ?? "—"}${d.roll !== null ? ` · Roll ${d.roll}` : ""}`,
    idNo: d.admissionNo,
    dateOfBirth: formatDateDMY(d.dateOfBirth),
    bloodGroup: d.bloodGroup,
    phone: d.phone,
    emergencyPhone: d.emergencyPhone,
    address: d.address,
    photoUrl: d.photoUrl,
    qrValue: `${school}|${d.admissionNo}|${d.name}`,
  };
}

/** Students › ID Card Generator (design image 8). Pre-selects ?ids=. */
export function StudentIdCardsPage() {
  const [params] = useSearchParams();
  const presetIds = useMemo(() => (params.get("ids") ?? "").split(",").filter(Boolean), [params]);
  const theme = useTheme();
  const brand = useBranding();
  const academics = useStudentAcademics();
  const preset = useStudents({ ids: presetIds, page: 1, pageSize: presetIds.length || 1 }, { enabled: presetIds.length > 0 });
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>(presetIds);
  const [index, setIndex] = useState(0);
  const [face, setFace] = useState<FaceMode>("front");
  const [flipDir, setFlipDir] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [template, setTemplate] = useState<IdCardTemplate>("classic");
  const [orientation, setOrientation] = useState<IdCardOrientation>("vertical");
  const [showQr, setShowQr] = useState(true);
  const [showBlood, setShowBlood] = useState(true);
  const [showSignature, setShowSignature] = useState(true);
  const [accent, setAccent] = useState(theme.primaryColor);
  const [perPage, setPerPage] = useState(8);
  const { printing, print } = usePrint();

  // Filter the list to the pre-selected students' class.
  useEffect(() => {
    const first = preset.data?.rows[0];
    if (first && !classId) {
      setClassId(first.classId);
      setSectionId(first.sectionId ?? "");
    }
  }, [preset.data, classId]);

  // With ?ids=, wait for the pre-selected students' class before listing (no flash of the whole school).
  const presetSettled = presetIds.length === 0 || !!classId || preset.isError || (preset.isSuccess && preset.data.rows.length === 0);
  const list = useStudents(
    { classId: classId || undefined, sectionId: sectionId || undefined, search: search || undefined, page: 1, pageSize: 200, sort: { key: "roll", dir: "asc" }, tab: "active" },
    { enabled: presetSettled },
  );
  const rows = list.data?.rows ?? [];
  const cards = useIdCardData(selected);
  const data = cards.data ?? [];
  const current = data[Math.min(index, data.length - 1)];
  const year = academics.data?.years.find((y) => y.isCurrent)?.name ?? "";
  const school: IdCardSchool = { name: brand.name, location: brand.location, website: brand.website, logoUrl: brand.logo, signatureUrl: principalSignature(), validTill: year.split(/[–-]/)[0] ? String(Number(year.split(/[–-]/)[0]) + 1) : "—" };
  const swatches = [{ id: "theme", label: "Theme colour", hex: theme.primaryColor }, ...CARD_COLORS];
  const allSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const sections = (academics.data?.sections ?? []).filter((s) => s.classId === classId);

  const cardProps = { school, template, orientation, accent, showQr, showBloodGroup: showBlood, showSignature };
  const changeFace = (f: FaceMode) => {
    setFlipDir(f === "back" ? 1 : -1);
    setFace(f);
  };
  const doPrint = (pdf: boolean) => {
    if (!data.length) return toast.error("Select at least one student.");
    if (pdf) toast.info("Choose “Save as PDF” as the printer to download a PDF.");
    print();
  };

  // A4 pages: each selected student yields front, back or both.
  const items = data.flatMap((d) => (face === "both" ? (["front", "back"] as const) : [face]).map((f) => ({ d, f })));
  const pages = Array.from({ length: Math.ceil(items.length / perPage) }, (_, i) => items.slice(i * perPage, (i + 1) * perPage));

  return (
    <div className="space-y-6">
      <PageHeader
        size="display"
        breadcrumbs={[{ label: "Students", to: "/students/list" }, { label: "ID Cards" }]}
        title="ID Card Generator"
        description="Design, preview and print student ID cards"
        actions={
          <>
            <Button variant="outline-primary" size="lg" shape="pill" onClick={() => doPrint(true)}>
              <Download aria-hidden />
              Download PDF
            </Button>
            <Button size="lg" shape="pill" onClick={() => doPrint(false)}>
              <Printer aria-hidden />
              Print Cards
            </Button>
          </>
        }
      />

      <div className="grid gap-grid lg:grid-cols-2 2xl:grid-cols-id-cards">
        {/* Select students */}
        <Card title="Select Students" icon={Users} iconStyle="tile" className="h-full">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <PremiumSelect
                aria-label="Class"
                value={classId}
                onChange={(v) => {
                  setClassId(v);
                  setSectionId("");
                }}
                options={[{ value: "", label: "All classes" }, ...(academics.data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))]}
                size="pill"
              />
              <PremiumSelect
                aria-label="Section"
                value={sectionId}
                onChange={setSectionId}
                options={[{ value: "", label: "All sections" }, ...sections.map((s) => ({ value: s.id, label: `Section ${s.name}` }))]}
                size="pill"
                disabled={!classId}
              />
            </div>
            <SearchField value={search} onChange={setSearch} placeholder="Search students…" label="Search students" />
            <label className="flex items-center gap-3 px-1 text-sm font-medium text-fg">
              <Checkbox
                disabled={!rows.length}
                checked={allSelected ? true : rows.some((r) => selected.includes(r.id)) ? "indeterminate" : false}
                onCheckedChange={() =>
                  setSelected((cur) => (allSelected ? cur.filter((id) => !rows.some((r) => r.id === id)) : [...new Set([...cur, ...rows.map((r) => r.id)])]))
                }
              />
              Select all{list.isSuccess ? ` (${rows.length})` : ""}
            </label>
            {list.isError ? (
              <ErrorState compact onRetry={() => void list.refetch()} retrying={list.isFetching} />
            ) : list.isPending ? (
              <ListSkeleton rows={6} trailing={false} />
            ) : rows.length === 0 ? (
              <EmptyState compact title="No students found" icon={Users} />
            ) : (
              <ul className={cn("-mx-2 max-h-[28rem] space-y-1 overflow-y-auto px-2 transition-opacity duration-normal", list.isPlaceholderData && "opacity-60")}>
                {rows.map((r) => {
                  const on = selected.includes(r.id);
                  return (
                    <li key={r.id}>
                      <label className={cn("flex cursor-pointer items-center gap-3 rounded-tile px-3 py-2 transition-colors duration-fast", on ? "bg-primary-soft/60" : "hover:bg-surface-muted")}>
                        <Checkbox checked={on} onCheckedChange={() => setSelected((cur) => (on ? cur.filter((x) => x !== r.id) : [...cur, r.id]))} />
                        <PersonAvatar name={r.name} src={r.photoUrl} size="md" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-fg">{r.name}</span>
                          <span className="block text-xs text-fg-muted">Roll No. {r.roll ?? "—"}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* Preview */}
        <Card title="Preview" icon={Eye} iconStyle="tile" className="h-full" bodyClassName="flex flex-col">
          <div className="flex min-h-[34rem] flex-1 items-center justify-center overflow-auto rounded-tile bg-surface-muted p-6 [perspective:1200px]">
            {cards.isError ? (
              <ErrorState onRetry={() => void cards.refetch()} retrying={cards.isFetching} />
            ) : cards.isPending && selected.length > 0 ? (
              <Skeleton className="h-[26rem] w-[17rem] rounded-card" />
            ) : !current ? (
              <EmptyState title="No students selected" description="Tick students on the left to preview their cards." icon={CreditCard} />
            ) : (
              <AnimatePresence mode="wait" initial={false} custom={flipDir}>
                <motion.div
                  key={`${current.id}-${face}-${orientation}`}
                  custom={flipDir}
                  variants={cardFlip}
                  initial="hidden"
                  animate="show"
                  exit="exit"
                  className="flex flex-wrap items-center justify-center gap-6"
                >
                  {(face === "both" ? (["front", "back"] as const) : [face]).map((f) => (
                    <IdCard key={f} person={toPerson(current, school.name)} face={f} scale={zoom} {...cardProps} />
                  ))}
                </motion.div>
              </AnimatePresence>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              options={[
                { value: "front" as const, label: "Front" },
                { value: "back" as const, label: "Back" },
                { value: "both" as const, label: "Both" },
              ]}
              value={face}
              onChange={changeFace}
              size="sm"
              ariaLabel="Card side"
            />
            <div className="flex items-center gap-2">
              <IconButton icon={Minus} label="Zoom out" variant="outline" size="sm" disabled={zoom <= ZOOM.min} onClick={() => setZoom((z) => Math.max(ZOOM.min, Math.round((z - ZOOM.step) * 10) / 10))} />
              <span className="w-12 text-center text-sm font-medium tabular text-fg" aria-live="polite">{Math.round(zoom * 100)}%</span>
              <IconButton icon={Plus} label="Zoom in" variant="outline" size="sm" disabled={zoom >= ZOOM.max} onClick={() => setZoom((z) => Math.min(ZOOM.max, Math.round((z + ZOOM.step) * 10) / 10))} />
            </div>
            <div className="flex items-center gap-1 rounded-pill border border-border bg-surface px-1">
              <IconButton icon={ChevronLeft} label="Previous student" size="sm" disabled={index <= 0} onClick={() => setIndex((i) => i - 1)} />
              <span className="px-1 text-sm font-medium tabular text-fg">{data.length ? `${Math.min(index, data.length - 1) + 1} of ${data.length}` : "0 of 0"}</span>
              <IconButton icon={ChevronRight} label="Next student" size="sm" disabled={index >= data.length - 1} onClick={() => setIndex((i) => i + 1)} />
            </div>
          </div>
        </Card>

        {/* Settings */}
        <Card title="Card Settings" icon={Settings2} iconStyle="tile" className="h-full lg:col-span-2 2xl:col-span-1">
          <div className="space-y-6">
            <section>
              <h4 className="mb-3 text-base font-semibold text-fg">Template</h4>
              <TemplatePicker
                label="Card template"
                options={TEMPLATES}
                value={template}
                onChange={setTemplate}
                renderThumb={(id) => <IdCard person={toPerson(current ?? PLACEHOLDER, school.name)} face="front" {...cardProps} template={id} orientation="vertical" scale={THUMB_SCALE} flat />}
              />
            </section>
            <section>
              <h4 className="mb-3 text-base font-semibold text-fg">Orientation</h4>
              <SegmentedControl
                options={[
                  { value: "vertical" as const, label: "Vertical" },
                  { value: "horizontal" as const, label: "Horizontal" },
                ]}
                value={orientation}
                onChange={setOrientation}
                semantics="radio"
                variant="surface"
                size="md"
                stretch
                ariaLabel="Orientation"
              />
            </section>
            <section className="space-y-4">
              {[
                { id: "qr", label: "Show QR code", on: showQr, set: setShowQr },
                { id: "blood", label: "Show blood group", on: showBlood, set: setShowBlood },
                { id: "sign", label: "Show signature", on: showSignature, set: setShowSignature },
              ].map((o) => (
                <div key={o.id} className="flex items-center gap-4">
                  <Switch id={`id-card-${o.id}`} size="md" checked={o.on} onCheckedChange={o.set} />
                  <label htmlFor={`id-card-${o.id}`} className="text-sm text-fg">{o.label}</label>
                </div>
              ))}
            </section>
            <section className="border-t border-border pt-5">
              <h4 className="mb-3 text-base font-semibold text-fg">Color Theme</h4>
              <ColorSwatchPicker swatches={swatches} value={accent} onChange={setAccent} size="lg" ariaLabel="Card colour" />
            </section>
            <section className="flex items-center justify-between gap-3">
              <label className="text-sm font-medium text-fg" id="per-page-label">Cards per A4 page:</label>
              <PremiumSelect
                aria-label="Cards per A4 page"
                className="w-24"
                value={String(perPage)}
                onChange={(v) => setPerPage(Number(v))}
                options={PER_PAGE.map((n) => ({ value: String(n), label: String(n) }))}
                size="pill"
              />
            </section>
          </div>
        </Card>
      </div>

      {printing && (
        <PrintSheet title={`ID cards ${new Date().toISOString().slice(0, 10)}`}>
          {pages.map((page, i) => (
            <div key={i} className={cn("grid content-start justify-items-center gap-[4mm] [break-after:page] last:[break-after:auto]", orientation === "horizontal" ? "grid-cols-2" : "grid-cols-3")}>
              {page.map(({ d, f }) => (
                <IdCard key={`${d.id}-${f}`} person={toPerson(d, school.name)} face={f} print {...cardProps} />
              ))}
            </div>
          ))}
        </PrintSheet>
      )}
    </div>
  );
}

/** Sample person for the template thumbnails before any student is selected. */
const PLACEHOLDER: IdCardData = {
  id: "sample", name: "Student Name", className: "Class 8", section: "A", roll: 12, admissionNo: "A2025-0000", dateOfBirth: "2012-01-01",
  bloodGroup: "B+", phone: "+977 98XXXXXXXX", emergencyPhone: "+977 98XXXXXXXX", address: "Kathmandu, Nepal", photoUrl: null,
};
