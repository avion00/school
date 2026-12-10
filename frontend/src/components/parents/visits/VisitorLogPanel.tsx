import { useEffect, useState } from "react";
import { LogOut, Printer, UserPlus } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";

import { ActionDialog } from "@/components/academics/shared";
import { SchoolEmblem } from "@/components/exams/SchoolEmblem";
import { PrintSheet } from "@/components/print/PrintSheet";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/DateInput";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PremiumSelect } from "@/components/ui/PremiumSelect";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/StatusChip";
import { useToolWrite, useVisitorLog } from "@/hooks/parents/useParentTools";
import { useFormat } from "@/hooks/useFormat";
import { usePrint } from "@/hooks/usePrint";
import { useSchoolDocumentProfile } from "@/hooks/useSchoolDocumentProfile";
import { schoolCode } from "@/services/branding";
import { parentToolsService } from "@/services/parentToolsService";
import { schoolProfileNow } from "@/services/schoolProfileService";
import type { VisitorLogEntry } from "@/types/parents";

/** A half-page pass the visitor carries while inside; the QR is checked at the gate on the way out. */
export function VisitorPassSlip({ v }: { v: VisitorLogEntry }) {
  const format = useFormat();
  const school = useSchoolDocumentProfile().data ?? schoolProfileNow();
  return (
    <PrintSheet title={`Visitor pass ${v.passCode}`}>
      <div className="print-a5">
        <article aria-label={`Visitor pass ${v.passCode}`} className="space-y-4 text-fg">
          <header className="flex items-center gap-3 border-b border-border pb-3">
            <SchoolEmblem src={school.logoUrl} className="h-10 w-10 shrink-0" />
            <div>
              <p className="text-base font-semibold">{school.name}</p>
              <p className="text-xs text-fg-muted">{school.contactLine ?? school.address}</p>
            </div>
          </header>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-fg-muted">Visitor pass</p>
              <p className="text-2xl font-semibold">{v.visitorName}</p>
              <p className="text-sm">{v.relation ?? "Visitor"} · to see {v.host}</p>
              <p className="text-sm text-fg-muted">{v.purpose}</p>
            </div>
            <QRCodeSVG aria-hidden="true" value={`${schoolCode()}-VISIT:${v.passCode}:${v.checkInAt}`} size={96} fgColor="currentColor" bgColor="transparent" level="M" />
          </div>
          <dl className="grid grid-cols-3 gap-3 border-t border-border pt-3 text-sm">
            <div>
              <dt className="text-xs text-fg-muted">Pass</dt>
              <dd className="font-semibold tabular">{v.passCode}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">Date</dt>
              <dd className="font-semibold">{format.date(v.checkInAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">In at</dt>
              <dd className="font-semibold">{format.time(v.checkInAt)}</dd>
            </div>
          </dl>
          <p className="text-xs text-fg-muted">Please wear this pass while on campus and hand it back at the gate when you leave.</p>
        </article>
      </div>
    </PrintSheet>
  );
}

/** "New visitor" (also the header's Visitor Pass button): log them in and print the pass. */
export function NewVisitorDialog({ open, onClose, hosts }: { open: boolean; onClose: () => void; hosts: string[] }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [purpose, setPurpose] = useState("");
  const [host, setHost] = useState("");
  const [idLast4, setIdLast4] = useState("");
  const [printed, setPrinted] = useState<VisitorLogEntry | null>(null);
  const { printing, print } = usePrint();
  const save = useToolWrite(parentToolsService.newVisitor);
  useEffect(() => {
    if (open) {
      setName("");
      setPhone("");
      setPurpose("");
      setHost("");
      setIdLast4("");
    }
  }, [open]);
  return (
    <>
      <ActionDialog
        open={open}
        onClose={onClose}
        title="New visitor"
        description="Logs them in and prints a pass. The person they're here to see is told."
        confirm="Check in and print pass"
        busy={save.isPending}
        disabled={!name.trim() || !purpose.trim() || !host}
        onConfirm={() =>
          save.mutate(
            { name, phone, purpose, host, idLast4 },
            {
              onSuccess: (v) => {
                toast.success(`${v.visitorName} checked in. Pass ${v.passCode}.`);
                setPrinted(v);
                print();
                onClose();
              },
              onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't check in."),
            },
          )
        }
      >
        <FormField label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Phone" hint="Optional">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98XXXXXXXX" />
          </FormField>
          <FormField label="ID, last 4 digits" hint="Optional">
            <Input value={idLast4} onChange={(e) => setIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" />
          </FormField>
        </div>
        <FormField label="Here to see">
          <PremiumSelect aria-label="Here to see" value={host} onChange={setHost} placeholder="Choose a person" options={hosts.map((h) => ({ value: h, label: h }))} />
        </FormField>
        <FormField label="Purpose">
          <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Collect transfer certificate" />
        </FormField>
      </ActionDialog>
      {printing && printed && <VisitorPassSlip v={printed} />}
    </>
  );
}

/** Today's visitors (or any day's): who is inside, who came to see whom. */
export function VisitorLogPanel({ today, onNew }: { today: string; onNew: () => void }) {
  const format = useFormat();
  const [date, setDate] = useState(today);
  const log = useVisitorLog(date);
  const out = useToolWrite(parentToolsService.checkOut);
  const [slip, setSlip] = useState<VisitorLogEntry | null>(null);
  const { printing, print } = usePrint();
  const isToday = date === today;

  return (
    <Card
      title={isToday ? "Visitors today" : `Visitors on ${format.date(date)}`}
      subtitle={log.data ? `${format.number(log.data.rows.length)} visits · ${format.number(log.data.inside)} still inside` : undefined}
      wrapHeader
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <DatePicker value={date} onChange={setDate} max={today} label="Day" />
          <Button size="sm" shape="pill" onClick={onNew}>
            <UserPlus aria-hidden />
            New visitor
          </Button>
        </div>
      }
    >
      <AsyncContent
        query={log}
        compact
        skeleton={<div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 rounded-control" />)}</div>}
        isEmpty={(d) => !d || !d.rows.length}
        empty={{ title: isToday ? "No visitors yet today" : "No visitors that day", description: "Parents checked in from appointments appear here automatically." }}
      >
        {(d) => (
          <ul className="divide-y divide-border">
            {d.rows.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="w-20 shrink-0 text-sm tabular">
                  <p className="font-semibold text-fg">{format.time(v.checkInAt)}</p>
                  <p className="text-xs text-fg-muted">{v.checkOutAt ? `out ${format.time(v.checkOutAt)}` : "inside"}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">
                    {v.visitorName}
                    {v.appointmentId && <StatusChip tone="brand" className="ml-2 align-middle">Appointment</StatusChip>}
                  </p>
                  <p className="truncate text-xs text-fg-muted">
                    {v.relation ?? "Visitor"} · to see {v.host} · {v.purpose}
                    {v.phone ? ` · ${v.phone}` : ""}
                  </p>
                </div>
                <span className="text-xs tabular text-fg-muted">{v.passCode}</span>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    shape="pill"
                    aria-label={`Print pass for ${v.visitorName}`}
                    onClick={() => {
                      setSlip(v);
                      print();
                    }}
                  >
                    <Printer aria-hidden />
                  </Button>
                  {!v.checkOutAt && (
                    <Button
                      size="sm"
                      variant="outline"
                      shape="pill"
                      disabled={out.isPending}
                      onClick={() => out.mutate(v.id, { onSuccess: () => toast.success(`${v.visitorName} checked out.`), onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't check out.") })}
                    >
                      <LogOut aria-hidden />
                      Check out
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </AsyncContent>
      {printing && slip && <VisitorPassSlip v={slip} />}
    </Card>
  );
}
