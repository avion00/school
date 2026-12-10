/**
 * Parents › Visits, Volunteers, Financial Aid and contacts, read from the
 * parents and parent-tools stores (the pages show the same figures).
 */
import { formatCount, formatMoney } from "@/lib/format";
import { budgetStatus } from "@/lib/parents/aid";
import { dateOf } from "@/lib/parents/appointments";
import { hoursTotals } from "@/lib/parents/volunteers";
import { toolsData } from "@/services/parentToolsStore";
import { fullName, linksOfGuardian, parentsData } from "@/services/parentsStore";
import type { ReportDefinition } from "@/types/reports";

import { col, dateFilter, directory, monthFilter } from "./shared";

const guardianName = (id: string) => {
  const g = parentsData().guardians.get(id);
  return g ? fullName(g) : "Parent";
};
const time = (iso: string) => iso.slice(11, 16);
const ROLE: Record<string, string> = { principal: "Principal", office: "Office", accountant: "Accountant", "class-teacher": "Class teacher", counsellor: "Counsellor" };
const AID_STATUS: Record<string, string> = { approved: "Approved", "partially-approved": "Partly approved", rejected: "Not approved" };

export const parentReports: ReportDefinition[] = [
  {
    id: "visitor-log",
    name: "Visitor Log",
    description: "Everyone who came in on a day: who they saw, when they came and left.",
    occasion: "daily",
    area: "students",
    icon: "clock",
    permissions: ["parents.visits.manage"],
    filters: [dateFilter("attendance")],
    layout: "portrait",
    source: "Parents › Visits & Appointments",
    keywords: ["visitors", "visitor book", "gate register", "who came"],
    columns: () => [col("in", "In", "text", "label"), col("out", "Out"), col("name", "Visitor"), col("host", "To see"), col("purpose", "Purpose", "text", "none", true), col("pass", "Pass", "text", "none", true)],
    run: (f) =>
      toolsData()
        .visitors.filter((v) => v.checkInAt.startsWith(f.date))
        .sort((a, b) => a.checkInAt.localeCompare(b.checkInAt))
        .map((v) => ({ id: v.id, to: "/parents/visits?tab=visitors", cells: { in: time(v.checkInAt), out: v.checkOutAt ? time(v.checkOutAt) : "Inside", name: v.visitorName, host: v.host, purpose: v.purpose, pass: v.passCode }, tones: v.checkOutAt ? undefined : { out: "warning" } })),
    summary: (rows) => [
      { label: "Visitors", value: formatCount(rows.length) },
      { label: "Still inside", value: formatCount(rows.filter((r) => r.cells.out === "Inside").length), tone: "warning" },
    ],
  },
  {
    id: "appointments-summary",
    name: "Appointments Summary",
    description: "Parent meetings in a month for each member of staff: booked, held, missed and cancelled.",
    occasion: "monthly",
    area: "students",
    icon: "calendar",
    permissions: ["parents.visits.manage"],
    filters: [monthFilter("attendance")],
    layout: "portrait",
    source: "Parents › Visits & Appointments",
    keywords: ["appointments", "parent meetings", "no-shows", "principal meetings"],
    columns: () => [col("host", "Staff", "text", "label"), col("role", "Role"), col("booked", "Booked", "number", "sum"), col("held", "Held", "number", "sum"), col("noShow", "No-show", "number", "sum"), col("cancelled", "Cancelled", "number", "sum")],
    run: (f) => {
      const t = toolsData();
      const inMonth = t.appointments.filter((a) => dateOf(a.start).startsWith(f.month) && a.status !== "requested");
      return t.staff.map((s) => {
        const mine = inMonth.filter((a) => a.withStaffId === s.staffId);
        const n = (st: string) => mine.filter((a) => a.status === st).length;
        return { id: s.staffId, to: `/parents/visits?staff=${s.staffId}`, cells: { host: s.name, role: ROLE[s.role] ?? s.role, booked: mine.length, held: n("completed") + n("checked-in"), noShow: n("no-show"), cancelled: n("cancelled") }, tones: n("no-show") ? { noShow: "danger" } : undefined };
      });
    },
    summary: (rows) => {
      const sum = (k: string) => rows.reduce((n, r) => n + Number(r.cells[k] ?? 0), 0);
      return [
        { label: "Appointments", value: formatCount(sum("booked")) },
        { label: "Held", value: formatCount(sum("held")), tone: "success" },
        { label: "No-shows", value: formatCount(sum("noShow")), tone: "danger" },
      ];
    },
  },
  {
    id: "volunteer-hours",
    name: "Volunteer Hours",
    description: "Every parent volunteer, their skills and the hours they gave this year.",
    occasion: "year-end",
    area: "students",
    icon: "star",
    permissions: ["parents.volunteers.manage"],
    filters: [],
    layout: "portrait",
    source: "Parents › Volunteers & Skills",
    keywords: ["volunteers", "volunteer hours", "parent helpers", "appreciation"],
    columns: () => [col("name", "Volunteer", "text", "label"), col("children", "Children", "text", "none", true), col("skills", "Skills", "text", "none", true), col("hours", "Hours", "number", "sum")],
    run: () => {
      const t = toolsData();
      const list = [...t.volunteers.values()];
      const hours = hoursTotals(list, t.shifts);
      const dir = new Map(directory().map((s) => [s.id, s]));
      return list
        .map((v) => ({
          id: v.guardianId,
          to: "/parents/volunteers",
          cells: { name: guardianName(v.guardianId), children: linksOfGuardian(v.guardianId).map((l) => dir.get(l.studentId)?.name.split(" ")[0] ?? "").filter(Boolean).join(", "), skills: v.skills.join(", "), hours: hours.get(v.guardianId) ?? 0 },
        }))
        .sort((a, b) => b.cells.hours - a.cells.hours || a.cells.name.localeCompare(b.cells.name));
    },
    summary: (rows) => [
      { label: "Volunteers", value: formatCount(rows.length) },
      { label: "Hours", value: formatCount(rows.reduce((n, r) => n + Number(r.cells.hours ?? 0), 0)) },
    ],
  },
  {
    id: "aid-decisions",
    name: "Aid Decisions & Budget",
    description: "Financial aid decided this year: who got what, and how much of the budget is used.",
    occasion: "year-end",
    area: "fees",
    icon: "wallet",
    permissions: ["parents.aid.review"],
    filters: [],
    layout: "landscape",
    source: "Parents › Financial Aid",
    keywords: ["financial aid", "scholarship", "fee support", "concession", "aid budget"],
    columns: () => [col("number", "Application", "text", "label"), col("family", "Family"), col("status", "Decision", "status"), col("percent", "Off tuition"), col("amount", "Per year", "money", "sum"), col("approvedBy", "Approved by", "text", "none", true)],
    run: () =>
      toolsData()
        .aid.filter((a) => a.status in AID_STATUS)
        .map((a) => ({
          id: a.id,
          to: `/parents/aid/${a.id}`,
          cells: {
            number: a.number,
            family: parentsData().families.get(a.familyId)?.name ?? "Family",
            status: AID_STATUS[a.status],
            percent: a.status === "rejected" || !a.decision ? "—" : `${a.decision.percent}%`,
            amount: a.status === "rejected" || !a.decision ? 0 : a.decision.amount * 100,
            approvedBy: a.reviewers.find((r) => r.step === "approve")?.name ?? "—",
          },
          tones: { status: a.status === "rejected" ? "danger" : "success" },
        })),
    summary: () => {
      const t = toolsData();
      const b = budgetStatus(t.rules.budget, t.aid.filter((a) => a.decision && (a.status === "approved" || a.status === "partially-approved")).map((a) => a.decision!.amount));
      return [
        { label: "Budget used", value: `${formatMoney(b.used * 100)} of ${formatMoney(b.budget * 100)}`, tone: b.over ? "danger" : "brand" },
        { label: "Left", value: formatMoney(b.left * 100) },
      ];
    },
  },
  {
    id: "contact-verification",
    name: "Contact Verification Status",
    description: "Parents whose phone number isn't verified yet, so school messages may not reach them.",
    occasion: "anytime",
    area: "students",
    icon: "shield",
    permissions: ["parents.contacts.view"],
    filters: [],
    layout: "portrait",
    source: "Parent records",
    keywords: ["unverified phone", "wrong number", "contact check", "reachable parents"],
    columns: () => [col("name", "Parent", "text", "label"), col("children", "Children"), col("phone", "Phone"), col("status", "Status", "status")],
    run: () => {
      const dir = new Map(directory().map((s) => [s.id, s]));
      return [...parentsData().guardians.values()]
        .filter((g) => g.status !== "archived")
        .filter((g) => !g.phones.some((p) => p.verified))
        .map((g) => {
          const primary = g.phones.find((p) => p.isPrimary) ?? g.phones[0];
          return {
            id: g.id,
            to: `/parents/list?q=${encodeURIComponent(fullName(g))}`,
            cells: { name: fullName(g), children: linksOfGuardian(g.id).map((l) => dir.get(l.studentId)?.label ?? "").filter(Boolean).join(", "), phone: primary?.number ?? "None", status: primary ? "Not verified" : "No phone" },
            tones: { status: primary ? "warning" : "danger" },
          };
        });
    },
    summary: (rows) => [
      { label: "Not reachable for sure", value: formatCount(rows.length), tone: rows.length ? "warning" : "success" },
      { label: "No phone at all", value: formatCount(rows.filter((r) => r.cells.status === "No phone").length), tone: "danger" },
    ],
  },
];
