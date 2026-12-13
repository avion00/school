/** Student app › Search (`/student/search?q=`): my homework, notices, subjects, exams and the app's pages. */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, ClipboardList, LayoutGrid, Megaphone, NotebookPen, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { StudentPageTitle } from "@/components/student/StudentBits";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyStudentId, useStudentContext } from "@/hooks/student/useStudentApp";
import { useT } from "@/hooks/useT";
import { searchMine, type StudentSearchGroup } from "@/services/student/studentSearch";

const GROUPS: { id: StudentSearchGroup; label: string; icon: typeof Search }[] = [
  { id: "homework", label: "Homework", icon: NotebookPen },
  { id: "notices", label: "Notices", icon: Megaphone },
  { id: "subjects", label: "Subjects", icon: BookOpen },
  { id: "exams", label: "Exams & results", icon: ClipboardList },
  { id: "pages", label: "Pages", icon: LayoutGrid },
];

export function StudentSearchPage() {
  const t = useT();
  const ctx = useStudentContext();
  const id = useMyStudentId();
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get("q") ?? "");
  const [query, setQuery] = useState(text);
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(text);
      setParams(text ? { q: text } : {}, { replace: true });
    }, 200);
    return () => clearTimeout(t);
  }, [text, setParams]);

  const f = ctx.features;
  const results = useQuery({
    queryKey: ["student-app", id, "search", query, f],
    queryFn: () => searchMine(query, { homework: f.homework, notices: f.notices, results: f.results, attendance: f.attendance, timetable: f.timetable }),
    enabled: !!id && query.trim().length >= 2,
    staleTime: 30_000,
  });
  const hits = results.data ?? [];

  return (
    <div className="space-y-4">
      <StudentPageTitle title={t("student.search")} />
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-muted" />
        <Input autoFocus type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Homework, notices, subjects, exams…" aria-label="Search" className="h-12 pl-10 text-base" />
      </div>
      {query.trim().length < 2 ? (
        <p className="text-sm text-fg-muted">Type at least two letters. Search finds your own homework, notices, subjects and exams.</p>
      ) : results.isLoading ? (
        <Skeleton className="h-40 w-full rounded-card" />
      ) : hits.length === 0 ? (
        <EmptyState icon={Search} title={`Nothing found for “${query}”`} description="Try another word, like a subject name." />
      ) : (
        <div className="space-y-4" aria-live="polite">
          {GROUPS.map((g) => {
            const list = hits.filter((h) => h.group === g.id).slice(0, 8);
            if (!list.length) return null;
            const Icon = g.icon;
            return (
              <section key={g.id} aria-label={g.label}>
                <h2 className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fg-muted">
                  <Icon aria-hidden className="h-4 w-4" /> {g.label}
                </h2>
                <ul className="overflow-hidden rounded-card border border-border/60 bg-card shadow-card">
                  {list.map((h) => (
                    <li key={h.id} className="border-b border-border/60 last:border-0">
                      <Link to={h.to} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{h.title}</span>
                          <span className="block truncate text-xs text-fg-muted">{h.subtitle}</span>
                        </span>
                        <ChevronRight aria-hidden className="h-4 w-4 text-fg-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
