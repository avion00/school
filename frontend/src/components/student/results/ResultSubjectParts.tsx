/**
 * One subject in one exam (`/student/results/:examId/:subjectId`): marks over
 * time, chapter-wise performance, class tests, homework and a practice plan
 * the student can add to My Tasks.
 */
import { useState } from "react";
import { ArrowRight, BookOpenText, ChartLine, CheckCircle2, ClipboardList, House, Info, Plus, Target } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { PillBarChart } from "@/components/charts/ColumnChart";
import { HorizontalBarChart } from "@/components/charts/HorizontalBarChart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useSelfTasks } from "@/hooks/student/useStudentHome";
import { useFormat } from "@/hooks/useFormat";
import type { SubjectResultView } from "@/lib/student/results";
import { cn } from "@/lib/utils";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60";

/* ── Marks over time ──────────────────────────────────────────────────── */

export function MarksOverTimeCard({ view }: { view: SubjectResultView }) {
  const points = view.timeline;
  if (points.length < 2) return null;
  const current = points.find((p) => p.current);
  const withAvg = points.some((p) => p.average !== null);
  const data = points.map((p) => ({ label: p.label, you: p.you, average: p.average }));
  return (
    <Card as="section" title="Marks over time" icon={ChartLine} iconStyle="tile" className="h-full">
      <AreaTrendChart
        title={`${view.name}: your marks${withAvg ? " and the class average" : ""} over time (%)`}
        data={data}
        xKey="label"
        height={250}
        dots
        yDomain={[0, 100]}
        yTicks={[0, 20, 40, 60, 80, 100]}
        formatValue={(v) => String(Math.round(v))}
        reference={current ? { x: current.label, label: `${current.label} · ${current.you}` } : undefined}
        series={[{ key: "you", label: "Your marks" }, ...(withAvg ? [{ key: "average" as const, label: "Class average", dashed: 0 }] : [])]}
      />
      <p className="sr-only">{points.map((p) => `${p.label}: ${p.you}%${p.average !== null ? `, class average ${p.average}%` : ""}.`).join(" ")}</p>
    </Card>
  );
}

/* ── Chapters ─────────────────────────────────────────────────────────── */

const chapterFill = (p: number) => (p >= 80 ? "bg-primary" : p >= 60 ? "bg-primary/60" : p >= 50 ? "bg-warning" : "bg-danger");

export function ChapterPerformanceCard({ chapters }: { chapters: NonNullable<SubjectResultView["chapters"]> }) {
  return (
    <Card as="section" title="Chapter-wise performance" icon={BookOpenText} iconStyle="tile" className="h-full" bodyClassName="flex flex-col">
      <HorizontalBarChart title="Your marks by chapter (class tests)" max={100} data={chapters.map((c) => ({ id: String(c.number), label: c.title, value: c.percentage, fillClassName: chapterFill(c.percentage) }))} formatValue={(v) => `${v}%`} />
      <p className="mt-auto flex items-center justify-center gap-2 pt-5 text-sm text-fg-muted">
        <Info aria-hidden className="h-4 w-4" /> Based on your class tests by chapter
      </p>
    </Card>
  );
}

/* ── Class tests ──────────────────────────────────────────────────────── */

export function SubjectTestsCard({ tests }: { tests: SubjectResultView["classTests"] }) {
  const format = useFormat();
  if (!tests.length) return null;
  return (
    <Card as="section" title="Class Tests" icon={ClipboardList} iconStyle="tile" className="h-full">
      <table className="w-full text-left text-base">
        <caption className="sr-only">Your class tests in this subject</caption>
        <thead>
          <tr className="border-b border-border/60 text-sm text-fg-muted">
            <th scope="col" className="py-2 pr-3 font-medium">Date</th>
            <th scope="col" className="py-2 pr-3 font-medium">Test</th>
            <th scope="col" className="py-2 text-right font-medium">Marks</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {tests.slice(0, 5).map((t) => (
            <tr key={t.id}>
              <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-fg">{format.date(t.date, { style: "dayMonth" })}</td>
              <td className="py-2.5 pr-3 text-fg">{t.topic.replace(/ test$/i, "")} <span className="text-sm text-fg-muted">· {t.kind}</span></td>
              <td className="whitespace-nowrap py-2.5 text-right font-semibold tabular-nums text-fg">
                {t.marks} / {t.maxMarks}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/* ── Homework ─────────────────────────────────────────────────────────── */

export function SubjectHomeworkCard({ homework, subjectId }: { homework: NonNullable<SubjectResultView["homework"]>; subjectId: string }) {
  return (
    <Card
      as="section"
      title="Homework"
      icon={House}
      iconStyle="tile"
      className="h-full"
      actions={
        <Link to={`/student/homework?subject=${subjectId}`} aria-label="Open this subject's homework" className={cn("grid h-9 w-9 place-items-center rounded-pill border border-border text-fg hover:bg-surface-muted", focusRing)}>
          <ArrowRight className="h-4 w-4" />
        </Link>
      }
    >
      <p className="text-lg font-semibold text-fg">
        {homework.submitted} of {homework.total} submitted
        {homework.average !== null && <span className="font-normal text-fg-muted"> · average {homework.average}/10</span>}
      </p>
      {homework.points.length > 1 && (
        <PillBarChart
          className="mt-3"
          title="Marks for your last checked homework, out of 10"
          data={homework.points.map((p) => ({ label: p.label, value: p.value, fullLabel: p.title }))}
          max={10}
          height={120}
          formatValue={(v) => String(v)}
          reference={homework.average !== null ? { value: homework.average, label: "Avg" } : undefined}
          tone={(d) => ((d.value ?? 0) >= (homework.average ?? 0) ? "primary" : "light")}
        />
      )}
    </Card>
  );
}

/* ── Practice plan ────────────────────────────────────────────────────── */

export function PracticePlanCard({ view, today }: { view: SubjectResultView; today: string }) {
  const format = useFormat();
  const navigate = useNavigate();
  const [tasks, add] = useSelfTasks();
  const added = new Set(tasks.map((t) => t.id));
  const open = view.practice.filter((p) => !added.has(p.id));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(view.practice.map((p) => p.id)));
  if (!view.practice.length) return null;
  const chosen = open.filter((p) => picked.has(p.id));

  const addChosen = () => {
    const n = add(chosen.map((p) => ({ id: p.id, title: p.title, subject: { name: view.name, colorIndex: view.colorIndex }, due: p.due, to: p.to })));
    if (n) toast.success(`${n} ${n === 1 ? "task" : "tasks"} added to My Tasks`, { action: { label: "Open Home", onClick: () => navigate("/student") } });
  };

  return (
    <Card as="section" id="practice" title="Practice Plan" icon={Target} iconStyle="tile" className="h-full scroll-mt-24" bodyClassName="flex flex-col">
      <ul className="divide-y divide-border/60">
        {view.practice.map((p) => {
          const inTasks = added.has(p.id);
          const id = `practice-${p.id}`;
          return (
            <li key={p.id} className="flex items-center gap-3 py-2.5">
              {inTasks ? (
                <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-success" />
              ) : (
                <Checkbox
                  id={id}
                  checked={picked.has(p.id)}
                  onCheckedChange={(on) =>
                    setPicked((s) => {
                      const next = new Set(s);
                      if (on) next.add(p.id);
                      else next.delete(p.id);
                      return next;
                    })
                  }
                />
              )}
              <label htmlFor={inTasks ? undefined : id} className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-base text-fg">{p.title}</span>
                <span className="block text-sm text-fg-muted">{[p.detail, p.due > today ? format.date(p.due, { style: "weekdayDay" }) : null, inTasks ? "In My Tasks" : null].filter(Boolean).join(" · ")}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-4">
        {open.length ? (
          <Button variant="primary" size="lg" className="w-full rounded-pill" disabled={!chosen.length} onClick={addChosen}>
            <Plus className="h-5 w-5" /> Add to My Tasks
          </Button>
        ) : (
          <Button asChild variant="outline" size="lg" className="w-full rounded-pill">
            <Link to="/student">See My Tasks on Home</Link>
          </Button>
        )}
      </div>
    </Card>
  );
}
