/**
 * The new year rollover: preview every step, then carry them out in order on
 * one confirmation. Each step records that it ran, so running the rollover
 * again never creates anything twice.
 */
import { captureSchool } from "@/lib/tenancy/context";
import { scopedService } from "@/services/tenantClient";
import { currentYear, followingYear, nextYear } from "@/lib/settings/academicYear";
import { diffPatch } from "@/lib/settings/diff";
import { validateYears } from "@/lib/settings/validate";
import { annualTotal } from "@/lib/finance/invoicing";
import { sumMoney } from "@/lib/finance/money";
import { houseData } from "@/services/academicsFacts";
import { academicData, activeClasses, activeSections, touchAcademics } from "@/services/academicsStore";
import { assertCan } from "@/services/accessSession";
import { db as financeDb } from "@/services/financeStore";
import { SettingsError, settingsRequest } from "@/services/settingsService";
import { commitSettings, getSettingsState, logSettings, schoolSetting } from "@/services/settingsStore";
import { rolloverPromotions, studentYearId } from "@/services/student/mockSource";
import { getTimetableFacts, timetableService } from "@/services/timetableService";
import type { Paisa } from "@/types/finance";
import type { AcademicYearSetting, RolloverStepId } from "@/types/settings";

export const ROLLOVER_STEPS: { id: RolloverStepId; label: string }[] = [
  { id: "year", label: "Next year" },
  { id: "structure", label: "Classes" },
  { id: "promotions", label: "Promotions" },
  { id: "fees", label: "Fees" },
  { id: "timetable", label: "Timetable" },
  { id: "archive", label: "Switch" },
];

export interface RolloverPlan {
  from: AcademicYearSetting;
  to: AcademicYearSetting;
  structure: { classes: number; sections: number; subjects: number; curriculum: number; chapters: number; houses: number };
  promotions: { classId: string; className: string; promote: number; retain: number; leave: number }[];
  fees: { lines: number; alreadyThere: number; classes: { classId: string; annual: Paisa }[]; total: Paisa };
  timetable: { version: number | null; hasDraft: boolean };
  done: RolloverStepId[];
  finishedAt: string | null;
}

/** The year being closed and the one being prepared (a rollover that finished is found again by its target). */
function pair(targetId?: string) {
  const years = schoolSetting("academic.years");
  const progress = schoolSetting("academic.rollover");
  const target = targetId ? years.find((y) => y.id === targetId) : undefined;
  if (target && progress[target.id]?.finishedAt) {
    const from = [...years].filter((y) => y.start < target.start).sort((a, b) => b.start.localeCompare(a.start))[0];
    if (from) return { from, to: target };
  }
  const from = currentYear(years);
  if (!from) throw new SettingsError("Set the current academic year first.");
  return { from, to: nextYear(years) ?? target ?? followingYear(from) };
}

const structuresOf = (year: string) => financeDb().structures.filter((s) => s.academicYear === year);

function feePreview(from: AcademicYearSetting, to: AcademicYearSetting): RolloverPlan["fees"] {
  const source = structuresOf(from.name);
  const categories = financeDb().categories;
  const byClass = new Map<string, Record<string, Paisa>>();
  // Later entries replace earlier ones: the amounts in force at the end of the year.
  for (const s of [...source].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))) {
    byClass.set(s.classId, { ...byClass.get(s.classId), [s.categoryId]: s.amount });
  }
  const classes = [...byClass].map(([classId, amounts]) => ({ classId, annual: annualTotal(categories, amounts) })).sort((a, b) => Number(a.classId.slice(1)) - Number(b.classId.slice(1)));
  const lines = [...byClass.values()].reduce((n, a) => n + Object.keys(a).length, 0);
  return { lines, alreadyThere: structuresOf(to.name).length, classes, total: sumMoney(classes.map((c) => c.annual)) };
}

/** What the new year starts with. */
function structureOf() {
  const data = academicData();
  return {
    classes: activeClasses().length,
    sections: activeSections().length,
    subjects: data.subjects.filter((s) => s.status === "active").length,
    curriculum: data.curriculum.length,
    chapters: data.chapters.filter((c) => c.status === "active").length,
    houses: data.houses.length,
  };
}

function plan(draft?: AcademicYearSetting): RolloverPlan {
  const base = pair(draft?.id);
  const from = base.from;
  const to = draft ?? base.to;
  const progress = schoolSetting("academic.rollover")[to.id];
  const timetable = getTimetableFacts().status();
  return {
    from,
    to,
    structure: structureOf(),
    promotions: rolloverPromotions(studentYearId(from.start), studentYearId(to.start), false),
    fees: feePreview(from, to),
    timetable: { version: timetable.published?.number ?? null, hasDraft: timetable.hasDraft },
    done: progress?.done ?? [],
    finishedAt: progress?.finishedAt ?? null,
  };
}

const save = (patch: Record<string, unknown>) => commitSettings(diffPatch(getSettingsState(), patch), { silent: true });

function markDone(yearId: string, step: RolloverStepId, finishedAt: string | null = null) {
  const progress = schoolSetting("academic.rollover");
  const now = progress[yearId] ?? { done: [], finishedAt: null };
  save({ "academic.rollover": { ...progress, [yearId]: { done: now.done.includes(step) ? now.done : [...now.done, step], finishedAt: finishedAt ?? now.finishedAt } } });
}

const log = (label: string, after: string) => logSettings({ section: "academic", action: "rollover", label: `New year rollover: ${label}`, after, revertable: false });

export interface RolloverInput {
  to: AcademicYearSetting;
  /** Move students to their suggested classes now (they can be reviewed afterwards). */
  applyPromotions: boolean;
}

export const rolloverService = scopedService({
  getPlan: (draft?: AcademicYearSetting) => settingsRequest(() => plan(draft)),

  async run({ to, applyPromotions }: RolloverInput) {
    assertCan("settings.academic.edit");
    const { from } = pair(to.id);
    const done = () => schoolSetting("academic.rollover")[to.id]?.done ?? [];
    if (schoolSetting("academic.rollover")[to.id]?.finishedAt) return settingsRequest(() => ({ ran: [] as RolloverStepId[], plan: plan(to) }));

    const others = schoolSetting("academic.years").filter((y) => y.id !== to.id);
    const problems = validateYears([...others, { ...to, status: "next" }]);
    if (problems.length) throw new SettingsError(problems[0]);

    const ran: RolloverStepId[] = [];
    // Every step runs in the school the rollover was started in.
    const here = captureSchool();
    const step = async (id: RolloverStepId, run: () => void | Promise<void>) => {
      if (here(done).includes(id)) return;
      await here(run);
      here(() => markDone(to.id, id));
      ran.push(id);
    };

    await settingsRequest(() => undefined);
    await step("year", () => {
      const years = schoolSetting("academic.years");
      const next = { ...to, status: "next" as const };
      save({ "academic.years": [next, ...years.filter((y) => y.id !== to.id)].sort((a, b) => b.start.localeCompare(a.start)) });
      log("year created", `${to.name} with ${to.terms.length} terms`);
    });
    await step("structure", () => {
      // Opening the new year's records makes its copy (no choices, progress or points).
      houseData();
      academicData(to.id);
      touchAcademics();
      log("classes copied", "Classes, streams, sections, subjects, curriculum, optional groups, chapters and houses carried over");
    });
    await step("promotions", () => {
      if (!applyPromotions) return void log("promotions", "Left for review in Student Promotion");
      const rows = rolloverPromotions(studentYearId(from.start), studentYearId(to.start), true);
      const total = rows.reduce((n, r) => n + r.promote, 0);
      log("promotions", `${total} students promoted, ${rows.reduce((n, r) => n + r.retain, 0)} repeating, ${rows.reduce((n, r) => n + r.leave, 0)} leaving`);
    });
    await step("fees", () => {
      const store = financeDb();
      if (!structuresOf(to.name).length) {
        const latest = new Map(structuresOf(from.name).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).map((s) => [`${s.classId}|${s.categoryId}`, s]));
        store.structures.push(...[...latest.values()].map((s, i) => ({ ...s, id: `fs-${to.id}-${i + 1}`, academicYear: to.name, effectiveFrom: to.start.slice(0, 7) })));
        store.version++;
      }
      log("fee structure", `${structuresOf(to.name).length} fee lines copied to ${to.name}`);
    });
    await step("timetable", async () => {
      const after = captureSchool();
      await timetableService.copyAsDraft();
      after(() => log("timetable", "Copied as a draft; publish it when ready"));
    });
    await step("archive", () => {
      const years = schoolSetting("academic.years").map((y) => (y.id === to.id ? { ...y, status: "current" as const } : { ...y, status: "archived" as const }));
      save({ "academic.years": years });
      log("current year switched", `${from.name} archived · ${to.name} is now current`);
    });
    return here(() => {
      markDone(to.id, "archive", new Date().toISOString());
      return { ran, plan: plan(to) };
    });
  },

});
