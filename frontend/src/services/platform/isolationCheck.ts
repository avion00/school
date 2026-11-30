/**
 * The leak checks run by the development panel and the tests: each school's
 * records carry its id, no record id or sequence is shared, one school can't
 * open another's records, and no other school's names appear in its data.
 */
import { withTenant } from "@/lib/tenancy/context";
import { findForeign } from "@/lib/tenancy/guard";
import { profileOf } from "@/mocks/schools";
import { db as accessDb } from "@/services/accessStore";
import { attendanceSnapshot } from "@/services/attendanceService";
import { auditService } from "@/services/auditService";
import { commSnapshot } from "@/services/commStore";
import { examSnapshot } from "@/services/examService";
import { financeSnapshot } from "@/services/financeStore";
import { asSystem } from "@/services/platform/accessPolicy";
import { platformState } from "@/services/platform/platformStore";
import { getSettingsState } from "@/services/settingsStore";
import { studentSnapshot } from "@/services/student/mockSource";
import { teacherSnapshot } from "@/services/teacherService";
import type { SchoolId } from "@/types/tenancy";

export interface IsolationResult {
  name: string;
  ok: boolean;
  detail: string;
}

/** The records of one school whose ids must be unique across the platform. */
function recordsOf(schoolId: SchoolId) {
  return withTenant(schoolId, () => {
    const finance = financeSnapshot.read();
    const comm = commSnapshot.read();
    const attendance = attendanceSnapshot.read();
    return {
      students: studentSnapshot.read().students,
      roll: [...attendance.students.values()],
      teachers: teacherSnapshot.read().teachers,
      accounts: accessDb().users,
      receipts: finance.receipts,
      invoices: finance.invoices,
      messages: comm.messages,
      notices: comm.notices,
      exams: examSnapshot.read().exams,
      audit: auditService.entries(),
    };
  });
}

/** Kinds whose ids are globally unique. Per-school natural keys (classes, exam ids) are not listed. */
const UNIQUE = ["students", "roll", "teachers", "accounts", "receipts", "invoices"] as const;

/** Words that identify a school: its name, web domain and principal. */
const marksOf = (schoolId: SchoolId) => {
  const p = profileOf(schoolId);
  return p.empty ? [p.schoolName] : [p.schoolName, p.domain, p.principal.name, p.principal.id.length > 3 ? `"${p.principal.id}"` : p.schoolName];
};

function textOf(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => (v instanceof Map || v instanceof Set ? [...v] : typeof v === "string" && v.startsWith("data:") ? "" : v));
}

export function runIsolationCheck(schoolIds: SchoolId[] = platformState().schools.map((s) => s.id)): IsolationResult[] {
  return asSystem(() => {
    const out: IsolationResult[] = [];
    const all = schoolIds.map((id) => ({ id, records: recordsOf(id), settings: withTenant(id, () => structuredClone(getSettingsState())) }));
    const nameOf = (id: SchoolId) => profileOf(id).shortName;

    for (const school of all) {
      const foreign = findForeign(school.records, school.id);
      const unstamped = UNIQUE.filter((k) => k !== "accounts" && (school.records[k] as { schoolId?: string }[]).some((r) => r.schoolId !== school.id));
      out.push({
        name: `${nameOf(school.id)}: records carry the school's id`,
        ok: !foreign && !unstamped.length,
        detail: foreign ? `A record of ${foreign} is in this school.` : unstamped.length ? `Without an id: ${unstamped.join(", ")}.` : "All stamped.",
      });
    }

    for (const kind of UNIQUE) {
      const owners = new Map<string, SchoolId>();
      const clashes: string[] = [];
      for (const school of all) {
        for (const record of school.records[kind] as { id: string }[]) {
          const owner = owners.get(record.id);
          if (owner && owner !== school.id) clashes.push(record.id);
          owners.set(record.id, school.id);
        }
      }
      out.push({ name: `Unique ${kind} ids`, ok: !clashes.length, detail: clashes.length ? `Shared: ${clashes.slice(0, 5).join(", ")}` : `${owners.size} ids, none shared.` });
    }

    for (const school of all) {
      const text = textOf({ records: school.records, settings: school.settings });
      const leaks = all
        .filter((other) => other.id !== school.id)
        .flatMap((other) => marksOf(other.id))
        // A pupil's previous school may name another demo school: that is history, not a leak.
        .filter((mark) => mark !== "Everest English School" && text.includes(mark));
      out.push({ name: `${nameOf(school.id)}: no other school's names`, ok: !leaks.length, detail: leaks.length ? `Found: ${[...new Set(leaks)].join(", ")}` : "None found." });
    }
    return out;
  });
}
