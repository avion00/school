/**
 * What the draft school profile looks like on real documents, drawn with the
 * app's own receipt, report card, certificate and ID card components.
 */
import { samplePeople } from "@/services/platform/sample";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GraduationCap } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { ReportCardFit } from "@/components/exams/ReportCard";
import { ReceiptDocument } from "@/components/finance/ReceiptSheet";
import { CertificateSheet } from "@/components/reports/CertificateSheet";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { IdCard, type IdCardPerson } from "@/components/ui/IdCard";
import { PhonePreview } from "@/components/ui/PhonePreview";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { fadeIn } from "@/lib/motion";
import type { SettingsPatch } from "@/lib/settings/schema";
import { branding, principalSignature } from "@/services/branding";
import { examService } from "@/services/examService";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { Receipt } from "@/types/finance";
import type { SchoolDocumentProfile } from "@/types/reports";

type Tab = "receipt" | "report" | "certificate" | "id" | "header";

const sampleReceipt = (): Receipt => ({
  id: "preview",
  studentId: "preview",
  method: "cash",
  reference: null,
  amount: 650_000,
  cashierId: "preview",
  cashierName: samplePeople().cashier,
  idempotencyKey: "preview",
  paidAt: "2025-11-26T10:15:00",
  allocations: [],
  advance: 0,
  number: "RCP-2082-004812",
  fiscalYear: 2082,
  studentName: samplePeople().student,
  classLabel: "8A",
  items: [
    { label: "Tuition fee — Mangsir", qty: 1, amount: 500_000 },
    { label: "Computer fee", qty: 1, amount: 150_000 },
  ],
  concession: 0,
  partial: false,
  remarks: "",
  received: null,
  change: null,
  source: "counter",
});

const samplePerson = (): IdCardPerson => ({
  name: samplePeople().student,
  subtitle: "Class 8 · Section A · Roll 12",
  idNo: "08A012",
  dateOfBirth: "14 Mar 2012",
  bloodGroup: "B+",
  phone: "9841000111",
  emergencyPhone: "9851000222",
  address: "Lalitpur",
  photoUrl: null,
  qrValue: "preview",
});

function ReportPreview({ profile, draft }: { profile: SchoolDocumentProfile; draft: SettingsPatch }) {
  const sample = useQuery({ queryKey: ["exams", "settings-sample"], queryFn: examService.getSampleReportCard, staleTime: Infinity });
  if (sample.isPending) return <Skeleton className="aspect-[210/297] w-full rounded-tile" />;
  if (!sample.data) return <EmptyState compact title="No results yet" description="A report card preview appears once an exam has results." />;
  const brand = branding(draft);
  const data = {
    ...sample.data,
    school: { name: brand.name, motto: brand.tagline, code: brand.shortName.toUpperCase(), logoUrl: brand.logo },
    principal: profile.principal,
    signatures: { principal: principalSignature(draft), classTeacher: sample.data.signatures?.classTeacher ?? null },
  };
  return <ReportCardFit data={data} template="modern" display={{ showRank: true, showAttendance: true, showChart: true, showQr: true }} maxHeightRem={40} />;
}

export function BrandingPreview({ draft }: { draft: SettingsPatch }) {
  const [tab, setTab] = useState<Tab>("receipt");
  const signature = JSON.stringify(draft);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the string stands for the draft
  const profile = useMemo(() => schoolProfileNow(draft), [signature]);
  const brand = branding(draft);
  const idSchool = { name: brand.name, location: brand.location, website: brand.website, logoUrl: brand.logo, signatureUrl: principalSignature(draft), validTill: "2026" };

  return (
    <Card title="Live preview" subtitle="With your unsaved changes">
      <SegmentedControl<Tab>
        ariaLabel="Preview document"
        value={tab}
        onChange={setTab}
        size="xs"
        variant="pills"
        options={[
          { value: "receipt", label: "Receipt" },
          { value: "report", label: "Report Card" },
          { value: "certificate", label: "Certificate" },
          { value: "id", label: "ID Card" },
          { value: "header", label: "App header" },
        ]}
      />
      <div className="relative mt-card-body max-h-[44rem] overflow-auto rounded-tile bg-surface-muted p-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {/* A new key on every change cross-fades the old preview into the new one. */}
          <motion.div key={`${tab}-${signature}`} variants={fadeIn} initial="hidden" animate="show" exit={{ opacity: 0 }}>
            {tab === "receipt" && <ReceiptDocument receipt={sampleReceipt()} status="paid" profile={profile} className="rounded-control border border-border bg-surface p-4" />}
            {tab === "report" && <ReportPreview profile={profile} draft={draft} />}
            {tab === "certificate" && (
              <CertificateSheet
                profile={profile}
                doc={{
                  type: "character",
                  serial: "CC-2082-0001",
                  date: "2025-11-26",
                  personName: samplePeople().student,
                  photoUrl: null,
                  fields: { name: samplePeople().student, father: samplePeople().father, mother: samplePeople().mother, admitted: "14 April 2018", class: "Class 8 · A", conduct: "good" },
                  options: { language: "en", photo: false, qr: true, signature: true, conduct: "good", reason: "", allowDues: false },
                }}
                className="text-xs"
              />
            )}
            {tab === "id" && (
              <div className="flex flex-wrap justify-center gap-3">
                <IdCard person={samplePerson()} school={idSchool} face="front" scale={0.7} />
                <IdCard person={samplePerson()} school={idSchool} face="back" scale={0.7} />
              </div>
            )}
            {tab === "header" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <figure aria-label="Sidebar header" className="rounded-card border border-border bg-surface p-5 text-center">
                  {brand.logo ? <img src={brand.logo} alt="" className="mx-auto h-12 w-full max-w-[7rem] object-contain" /> : <GraduationCap aria-hidden className="mx-auto h-11 w-11 text-primary" />}
                  <p className="mt-2 text-xl font-semibold leading-tight text-fg">{brand.name}</p>
                  {brand.tagline && <p className="mt-1 text-xs text-fg-muted">{brand.tagline}</p>}
                </figure>
                <PhonePreview label="Parent app header">
                  <div className="flex flex-col items-center gap-1 py-2">
                    {brand.logo ? <img src={brand.logo} alt="" className="h-8 w-8 object-contain" /> : <GraduationCap aria-hidden className="h-6 w-6 text-primary" />}
                    <span className="text-sm font-semibold text-fg">{brand.name}</span>
                  </div>
                </PhonePreview>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </Card>
  );
}
