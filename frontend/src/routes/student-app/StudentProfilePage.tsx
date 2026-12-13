/** Student app › My ID & Profile (`/student/profile`): the digital ID card and my details (read-only). */
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeCanvas } from "qrcode.react";
import { Download, Expand, MessageSquareWarning, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import { idCardPerson, idCardValidTill } from "@/components/students/idCardPerson";
import { HouseDot, StudentPageTitle } from "@/components/student/StudentBits";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Drawer } from "@/components/ui/drawer";
import { IdCard, type IdCardFace, type IdCardSchool } from "@/components/ui/IdCard";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { Textarea } from "@/components/ui/textarea";
import { useMyIdCard, useStudentContext } from "@/hooks/student/useStudentApp";
import { useFormat } from "@/hooks/useFormat";
import { useT } from "@/hooks/useT";
import { cardFlip } from "@/lib/motion";
import { idCardPng } from "@/lib/student/idCardPng";
import { principalSignature } from "@/services/branding";
import { studentAppService } from "@/services/student/studentApp";

/** "Pulchowk, Lalitpur, Nepal" → "•••, Lalitpur, Nepal": enough to recognise, not to find the house. */
const maskAddress = (address: string) => {
  const parts = address.split(",").map((x) => x.trim()).filter(Boolean);
  return parts.length > 1 ? ["•••", ...parts.slice(-2)].join(", ") : address ? "•••" : "—";
};

/** Bright, high-contrast card for scanning at the gate or library. Keeps the screen awake while open. */
function FullScreenCard({ open, onOpenChange, children }: { open: boolean; onOpenChange: (o: boolean) => void; children: (scale: number) => ReactNode }) {
  const [scale, setScale] = useState(1.4);
  useEffect(() => {
    if (!open) return;
    setScale(Math.max(1, Math.min((window.innerWidth * 0.9) / 270, (window.innerHeight * 0.78) / 430)));
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    void nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    return () => void lock?.release().catch(() => undefined);
  }, [open]);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-4 text-black focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0">
          <DialogPrimitive.Title className="sr-only">My ID card, full screen</DialogPrimitive.Title>
          {children(scale)}
          <DialogPrimitive.Close asChild>
            <Button variant="outline" shape="pill" size="lg" className="border-black text-black">
              <X aria-hidden /> Close
            </Button>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 text-sm">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="text-right font-medium text-fg">{value || "—"}</dd>
    </div>
  );
}

export function StudentProfilePage() {
  const ctx = useStudentContext();
  const card = useMyIdCard();
  const format = useFormat();
  const t = useT();
  const [face, setFace] = useState<IdCardFace>("front");
  const [full, setFull] = useState(false);
  const [asking, setAsking] = useState(false);
  const [detail, setDetail] = useState("");
  const [sending, setSending] = useState(false);
  const qrRef = useRef<HTMLCanvasElement>(null);
  const me = ctx.student;
  const b = ctx.branding;

  if (!me || card.data === undefined) {
    return (
      <div aria-busy="true" aria-label="Loading your ID card" className="space-y-4 pt-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="mx-auto h-[430px] w-[270px] rounded-card" />
      </div>
    );
  }

  const school: IdCardSchool = { name: b.name, location: b.location, website: b.website, logoUrl: b.logo, signatureUrl: principalSignature(), validTill: idCardValidTill(me.academicYear) };
  const person = card.data ? idCardPerson(card.data, school.name) : null;

  const download = async () => {
    if (!person) return;
    try {
      const blob = await idCardPng(person, school, { house: me.house?.name }, qrRef.current);
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement("a"), { href: url, download: `ID-${me.admissionNo}.png` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success("ID card saved as a picture.");
    } catch {
      toast.error("Couldn't save the picture. Try again.");
    }
  };

  const send = async () => {
    setSending(true);
    try {
      await studentAppService.requestCorrection(detail.trim());
      toast.success("Sent to the school office. They'll check it.");
      setAsking(false);
      setDetail("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send it.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <StudentPageTitle title={t("student.myId")} subtitle="Show this card at the gate or the library." />
      <div className="grid items-start gap-grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card className="flex flex-col items-center gap-4 p-card">
          {person ? (
            <div className="[perspective:1200px]">
              <AnimatePresence mode="wait" initial={false} custom={face === "back" ? 1 : -1}>
                <motion.div key={face} variants={cardFlip} custom={face === "back" ? 1 : -1} initial="hidden" animate="show" exit="exit">
                  <IdCard person={person} school={school} face={face} />
                </motion.div>
              </AnimatePresence>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-fg-muted">Your ID card isn't ready yet.</p>
          )}
          {me.house && <HouseDot name={me.house.name} color={me.house.color} />}
          {person && (
            <div className="grid w-full grid-cols-2 gap-2">
              <Button shape="pill" size="lg" onClick={() => setFull(true)} className="col-span-2">
                <Expand aria-hidden /> Show full screen
              </Button>
              <Button variant="outline" shape="pill" size="lg" onClick={() => setFace((f) => (f === "front" ? "back" : "front"))}>
                <RefreshCw aria-hidden /> {face === "front" ? "Back" : "Front"}
              </Button>
              <Button variant="outline" shape="pill" size="lg" onClick={() => void download()}>
                <Download aria-hidden /> Save PNG
              </Button>
            </div>
          )}
          {/* The PNG's QR code: the same payload as the card. */}
          {person && <QRCodeCanvas ref={qrRef} value={person.qrValue} size={260} level="M" className="hidden" aria-hidden />}
        </Card>

        <div className="space-y-grid">
          <Card title="About me">
            <dl className="divide-y divide-border/60">
              <Row label="Name" value={me.name} />
              <Row label="Class" value={`${me.className} · Section ${me.section}${me.roll !== null ? ` · Roll ${me.roll}` : ""}`} />
              {me.stream && <Row label="Stream" value={me.stream.name} />}
              <Row label="Admission no." value={me.admissionNo} />
              <Row label="Date of birth" value={me.dateOfBirth ? format.date(me.dateOfBirth) : ""} />
              <Row label="Blood group" value={me.bloodGroup} />
              <Row label="House" value={me.house ? <HouseDot name={me.house.name} color={me.house.color} className="text-fg" /> : ""} />
              <Row label="Class teacher" value={me.classTeacher?.name} />
              {me.optionalSubjects.length > 0 && (
                <Row
                  label="Optional subjects"
                  value={
                    <span className="flex flex-wrap justify-end gap-1.5">
                      {me.optionalSubjects.map((s) => (
                        <StatusChip key={s} tone="neutral" size="sm">{s}</StatusChip>
                      ))}
                    </span>
                  }
                />
              )}
            </dl>
          </Card>
          <Card title="Family and address">
            <dl className="divide-y divide-border/60">
              <Row label="Father" value={me.fatherName} />
              <Row label="Mother" value={me.motherName} />
              <Row label="Address" value={maskAddress(me.address)} />
            </dl>
          </Card>
          <Card className="flex flex-wrap items-center justify-between gap-3 p-card">
            <div className="min-w-0">
              <p className="font-semibold text-fg">Something wrong?</p>
              <p className="text-sm text-fg-muted">Tell the school office and they'll fix it.</p>
            </div>
            <Button variant="outline" shape="pill" size="lg" onClick={() => setAsking(true)}>
              <MessageSquareWarning aria-hidden /> Request a correction
            </Button>
          </Card>
        </div>
      </div>

      <FullScreenCard open={full} onOpenChange={setFull}>
        {(scale) => person && <IdCard person={person} school={school} face="front" scale={scale} />}
      </FullScreenCard>

      <Drawer
        open={asking}
        onOpenChange={setAsking}
        side="bottom"
        title="Request a correction"
        description="What should be changed? The office checks it with your records."
        footer={
          <Button shape="pill" size="lg" className="w-full" loading={sending} disabled={detail.trim().length < 3} onClick={() => void send()}>
            Send to the office
          </Button>
        }
      >
        <div className="px-5 py-4">
          <label htmlFor="correction" className="mb-1.5 block text-sm font-medium text-fg">
            What's wrong?
          </label>
          <Textarea id="correction" rows={4} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="For example: my blood group should be O+." />
        </div>
      </Drawer>
    </div>
  );
}
