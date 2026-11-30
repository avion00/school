import type { ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CalendarDays,
  Clock,
  CreditCard,
  Lightbulb,
  Mail,
  MonitorSmartphone,
  QrCode,
  ScanFace,
  ShieldCheck,
  Sparkles,
  TreePalm,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { AIInsightCard } from "@/components/ai/AIInsightCard";
import { HolidayList } from "@/components/attendance/HolidayList";
import { AsyncContent } from "@/components/ui/AsyncContent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DayPills } from "@/components/ui/DayPills";
import { FormField } from "@/components/ui/form-field";
import { IconTile } from "@/components/ui/IconTile";
import { Input } from "@/components/ui/input";
import { ListSkeleton } from "@/components/ui/ListItem";
import { RuleToggleRow } from "@/components/ui/RuleToggleRow";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ThresholdSlider } from "@/components/ui/ThresholdSlider";
import { TimeRangeBar } from "@/components/ui/TimeRangeBar";
import { TimeSelect } from "@/components/ui/TimeSelect";
import { useHolidays } from "@/hooks/attendance/useAttendance";
import { useRulesRecommendation } from "@/hooks/attendance/useAttendanceAi";
import { formatTime, fromMinutes, toMinutes, WEEKDAY_LABEL, WEEKDAY_ORDER } from "@/lib/attendance";
import { highlightFlash } from "@/lib/motion";
import type { AttendanceRules, Channel } from "@/types/attendance";

export type RulesPatch = (update: (r: AttendanceRules) => AttendanceRules) => void;
type Hours = AttendanceRules["hours"];
type HourErrors = Partial<Record<keyof Hours, string>>;

const LinkAction = ({ to, children }: { to: string; children: ReactNode }) => (
  <Button asChild variant="link" size="sm" className="px-0">
    <Link to={to}>{children}</Link>
  </Button>
);

/* ── School hours ─────────────────────────────────────────────────────── */

const HOUR_FIELDS: { key: keyof Hours; label: string; from: string; to: string }[] = [
  { key: "schoolStart", label: "School Start", from: "06:00", to: "12:00" },
  { key: "gateOpens", label: "Gate Opens", from: "05:30", to: "11:00" },
  { key: "lateAfter", label: "Late After", from: "06:00", to: "12:00" },
  { key: "absentAfter", label: "Mark Absent After", from: "06:00", to: "13:00" },
  { key: "schoolEnds", label: "School Ends", from: "11:00", to: "18:00" },
];

export function SchoolHoursCard({ rules, patch, errors, flash }: { rules: AttendanceRules; patch: RulesPatch; errors: HourErrors; flash: number }) {
  const h = rules.hours;
  const absentEnd = fromMinutes(Math.min(toMinutes(h.absentAfter) + 30, toMinutes(h.schoolEnds) - 5));
  return (
    <Card title="School Hours" icon={CalendarClock}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {HOUR_FIELDS.map((f) => (
            <div key={f.key} className="relative isolate">
              {f.key === "lateAfter" && flash > 0 && (
                <motion.span key={flash} aria-hidden variants={highlightFlash} initial="hidden" animate="show" className="pointer-events-none absolute -inset-2 -z-10 rounded-tile bg-ai-light" />
              )}
              <FormField label={f.label} error={errors[f.key]}>
                <TimeSelect
                  value={h[f.key]}
                  from={f.from}
                  to={f.to}
                  onChange={(v) => patch((r) => ({ ...r, hours: { ...r.hours, [f.key]: v } }))}
                  invalid={Boolean(errors[f.key])}
                  aria-label={f.label}
                />
              </FormField>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-fg">Working Days:</span>
          <DayPills
            label="Working days"
            days={WEEKDAY_ORDER.map((d) => ({ value: d, label: WEEKDAY_LABEL[d] }))}
            value={rules.workingDays}
            onChange={(workingDays) => patch((r) => ({ ...r, workingDays: WEEKDAY_ORDER.filter((d) => workingDays.includes(d)) }))}
          />
        </div>
        {Object.keys(errors).length === 0 && (
          <TimeRangeBar
            title="The school day"
            segments={[
              { label: "Early Entry", from: h.gateOpens, to: h.schoolStart, tone: "early" },
              { label: "On Time", from: h.schoolStart, to: h.lateAfter, tone: "present" },
              { label: "Late", from: h.lateAfter, to: h.absentAfter, tone: "late" },
              { label: "Absent", from: h.absentAfter, to: absentEnd, tone: "absent" },
              { label: "School Hours", from: absentEnd, to: h.schoolEnds, tone: "rest" },
            ]}
            markers={[
              { time: h.gateOpens, caption: "(Gate Opens)", tone: "present" },
              { time: h.schoolStart, caption: "(School Starts)", tone: "brand" },
              { time: h.lateAfter, caption: "(Late After)", tone: "late", highlight: flash > 0 },
              { time: h.absentAfter, caption: "(Absent After)", tone: "absent" },
              { time: h.schoolEnds, caption: "(School Ends)", tone: "present" },
            ]}
          />
        )}
      </div>
    </Card>
  );
}

/* ── Methods ──────────────────────────────────────────────────────────── */

const METHOD_ROWS: { key: keyof AttendanceRules["methods"]; icon: LucideIcon; title: string; description: string }[] = [
  { key: "face", icon: ScanFace, title: "Face Recognition", description: "AI-powered face recognition at gates" },
  { key: "rfid", icon: CreditCard, title: "RFID Cards", description: "Use RFID cards for quick check-in" },
  { key: "qr", icon: QrCode, title: "QR Code", description: "Scan QR codes from the parent app" },
  { key: "manual", icon: Users, title: "Teacher Manual Marking", description: "Mark attendance manually" },
  { key: "periodWise", icon: Clock, title: "Period-wise Attendance", description: "Track attendance for each period" },
];

export function MethodsCard({ rules, patch }: { rules: AttendanceRules; patch: RulesPatch }) {
  return (
    <Card title="Attendance Methods" icon={MonitorSmartphone} className="h-full" actions={<LinkAction to="/attendance/live">Manage →</LinkAction>}>
      {METHOD_ROWS.map((m) => (
        <RuleToggleRow
          key={m.key}
          icon={m.icon}
          iconTone="neutral"
          title={m.title}
          description={m.description}
          checked={rules.methods[m.key]}
          onCheckedChange={(on) => patch((r) => ({ ...r, methods: { ...r.methods, [m.key]: on } }))}
        />
      ))}
    </Card>
  );
}

/* ── Automatic actions ────────────────────────────────────────────────── */

export function AutomaticActionsCard({ rules, patch, onConfigure }: { rules: AttendanceRules; patch: RulesPatch; onConfigure?: () => void }) {
  const rows: { key: keyof AttendanceRules["actions"]; icon: LucideIcon; tone: "neutral" | "present" | "late" | "absent"; title: string; description: string }[] = [
    { key: "autoMarkAbsent", icon: Bell, tone: "neutral", title: `Auto-mark absent at ${formatTime(rules.hours.absentAfter)}`, description: "Students not present will be marked absent automatically" },
    { key: "notifyParents", icon: Mail, tone: "neutral", title: "Notify parents on absence", description: "Send notification to parents" },
    { key: "excuseApprovedLeave", icon: ShieldCheck, tone: "present", title: "Convert absent to excused when leave approved", description: "Automatically update status" },
    { key: "flagAtRisk", icon: AlertTriangle, tone: "absent", title: `Flag students below ${rules.atRiskThreshold}%`, description: "Mark as at-risk for intervention" },
  ];
  return (
    <Card
      title="Automatic Actions"
      icon={Sparkles}
      className="h-full"
      actions={
        onConfigure && (
          <Button variant="link" size="sm" className="px-0" onClick={onConfigure}>
            Configure Rules →
          </Button>
        )
      }
    >
      {rows.map((a) => (
        <RuleToggleRow
          key={a.key}
          icon={a.icon}
          iconTone={a.tone}
          title={a.title}
          description={a.description}
          checked={rules.actions[a.key]}
          onCheckedChange={(on) => patch((r) => ({ ...r, actions: { ...r.actions, [a.key]: on } }))}
        />
      ))}
      <ThresholdSlider className="pt-4" label="At-risk below" min={50} max={95} value={rules.atRiskThreshold} onChange={(v) => patch((r) => ({ ...r, atRiskThreshold: v }))} />
    </Card>
  );
}

/* ── Holidays ─────────────────────────────────────────────────────────── */

export function HolidaysCard({ limit = 2 }: { limit?: number }) {
  const q = useHolidays();
  return (
    <Card title="Holidays" icon={TreePalm} className="h-full" actions={<LinkAction to="/attendance/students?view=calendar">View Calendar →</LinkAction>}>
      <p className="mb-1 text-sm font-medium text-fg">Next Holidays</p>
      <AsyncContent query={q} skeleton={<ListSkeleton rows={limit} />} empty={{ title: "No holidays coming up", icon: CalendarDays }}>
        {(list) => <HolidayList holidays={list.slice(0, limit)} />}
      </AsyncContent>
    </Card>
  );
}

/* ── AI recommendation ────────────────────────────────────────────────── */

export function RulesRecommendationCard({ onApply }: { onApply: (patch: Partial<Hours>) => void }) {
  const q = useRulesRecommendation();
  const rec = q.data;
  return (
    <AIInsightCard
      title="AI Recommendation"
      loading={q.isPending}
      error={q.isError ? { onRetry: () => void q.refetch() } : undefined}
      emptyText="Your rules look right for how students arrive."
      illustration={<IconTile icon={Lightbulb} tone="late" size="lg" round className="h-16 w-16 [&_svg]:size-8" />}
      items={
        rec
          ? [
              {
                id: "rules-rec",
                icon: Sparkles,
                text: rec.text,
                actionLabel: "Apply",
                doneLabel: "Applied",
                onAction: () => onApply(rec.patch),
              },
            ]
          : []
      }
    />
  );
}

/* ── Other sections ───────────────────────────────────────────────────── */

export function GeneralCard({ rules, patch }: { rules: AttendanceRules; patch: RulesPatch }) {
  return (
    <Card title="General" icon={CalendarDays}>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Academic year">
          <Input value={rules.general.academicYear} readOnly />
        </FormField>
        <FormField label="Lock registers after (days)" hint="Older registers can only be changed by the principal.">
          <Input type="number" min={0} max={60} value={rules.general.registerLockDays} onChange={(e) => patch((r) => ({ ...r, general: { ...r.general, registerLockDays: Math.max(0, Math.min(60, Number(e.target.value) || 0)) } }))} className="w-32" />
        </FormField>
      </div>
      <RuleToggleRow
        className="mt-2"
        divided={false}
        title="Teachers can edit their own registers"
        description="Within the lock window above."
        checked={rules.general.allowTeacherEdits}
        onCheckedChange={(on) => patch((r) => ({ ...r, general: { ...r.general, allowTeacherEdits: on } }))}
      />
      <p className="mt-3 text-xs text-fg-muted">
        Weekly days off for monthly sheets are also in <Link to="/settings/attendance" className="text-primary hover:underline">Settings › Attendance</Link>.
      </p>
    </Card>
  );
}

export function LateAbsentCard({ rules, patch }: { rules: AttendanceRules; patch: RulesPatch }) {
  return (
    <Card title="Late & Absent Rules" icon={AlertTriangle}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <FormField label="Grace period (minutes)" hint="Check-ins within this are still on time.">
          <Input type="number" min={0} max={30} value={rules.late.graceMinutes} onChange={(e) => patch((r) => ({ ...r, late: { ...r.late, graceMinutes: Math.max(0, Math.min(30, Number(e.target.value) || 0)) } }))} className="w-32" />
        </FormField>
        <FormField label="Alert class teacher after (absences)">
          <Input type="number" min={1} max={10} value={rules.teacherAlertAfter} onChange={(e) => patch((r) => ({ ...r, teacherAlertAfter: Math.max(1, Math.min(10, Number(e.target.value) || 1)) }))} className="w-32" />
        </FormField>
        <FormField label="Chronic absentee after (days in 30)">
          <Input type="number" min={3} max={30} value={rules.late.chronicAfterDays} onChange={(e) => patch((r) => ({ ...r, late: { ...r.late, chronicAfterDays: Math.max(3, Math.min(30, Number(e.target.value) || 3)) } }))} className="w-32" />
        </FormField>
      </div>
      <RuleToggleRow
        className="mt-2"
        title="Late counts as half a day"
        description="Two late arrivals count as one absence in reports."
        checked={rules.late.lateCountsAsHalfDay}
        onCheckedChange={(on) => patch((r) => ({ ...r, late: { ...r.late, lateCountsAsHalfDay: on } }))}
      />
      <ThresholdSlider className="pt-4" label="At-risk below" min={50} max={95} value={rules.atRiskThreshold} onChange={(v) => patch((r) => ({ ...r, atRiskThreshold: v }))} />
      <ThresholdSlider className="pt-4" label="Escalate below" min={40} max={90} value={rules.escalateBelow} onChange={(v) => patch((r) => ({ ...r, escalateBelow: v }))} />
    </Card>
  );
}

const CHANNELS: { value: Channel; label: string }[] = [
  { value: "sms", label: "SMS" },
  { value: "app", label: "Parent app" },
  { value: "email", label: "Email" },
  { value: "call", label: "Automated call" },
];

export function NotificationsCard({ rules, patch }: { rules: AttendanceRules; patch: RulesPatch }) {
  const n = rules.notifications;
  return (
    <Card title="Notifications" icon={Bell}>
      <div className="space-y-5">
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-fg">Send through</legend>
          <div className="flex flex-wrap gap-4">
            {CHANNELS.map((c) => (
              <label key={c.value} className="flex items-center gap-2 text-sm text-fg">
                <Checkbox
                  checked={n.channels.includes(c.value)}
                  onCheckedChange={(v) => patch((r) => ({ ...r, notifications: { ...r.notifications, channels: v === true ? [...r.notifications.channels, c.value] : r.notifications.channels.filter((x) => x !== c.value) } }))}
                />
                {c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Quiet hours from">
            <TimeSelect value={n.quietHoursFrom} from="17:00" to="23:30" step={30} onChange={(v) => patch((r) => ({ ...r, notifications: { ...r.notifications, quietHoursFrom: v } }))} aria-label="Quiet hours from" />
          </FormField>
          <FormField label="Quiet hours until">
            <TimeSelect value={n.quietHoursTo} from="05:00" to="09:00" step={30} onChange={(v) => patch((r) => ({ ...r, notifications: { ...r.notifications, quietHoursTo: v } }))} aria-label="Quiet hours until" />
          </FormField>
          <FormField label="Language">
            <SegmentedControl
              options={[
                { value: "en", label: "English" },
                { value: "ne", label: "नेपाली" },
              ]}
              value={n.language}
              onChange={(language) => patch((r) => ({ ...r, notifications: { ...r.notifications, language } }))}
              semantics="radio"
              ariaLabel="Message language"
              size="sm"
            />
          </FormField>
        </div>
      </div>
    </Card>
  );
}

export function PermissionsCard({ rules, patch }: { rules: AttendanceRules; patch: RulesPatch }) {
  const rows: { key: keyof AttendanceRules["permissions"]; title: string; description: string }[] = [
    { key: "teachersCanMarkPast", title: "Teachers can mark past days", description: "Otherwise only today's register is editable for teachers." },
    { key: "teachersCanExcuse", title: "Teachers can mark Excused", description: "Otherwise only approved leave makes a day excused." },
    { key: "parentsSeeDaily", title: "Parents see daily attendance", description: "Shown in the parent app as soon as it's marked." },
  ];
  return (
    <Card title="Permissions" icon={ShieldCheck}>
      {rows.map((p) => (
        <RuleToggleRow key={p.key} title={p.title} description={p.description} checked={rules.permissions[p.key]} onCheckedChange={(on) => patch((r) => ({ ...r, permissions: { ...r.permissions, [p.key]: on } }))} />
      ))}
    </Card>
  );
}
