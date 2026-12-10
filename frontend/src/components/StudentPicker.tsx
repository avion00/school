import { useQuery } from "@tanstack/react-query";
import { Loader2, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { get, type Schemas } from "@/api/http";
import type { ListParams } from "@/api/paged";
import { mapStudent, useStudentSearch } from "@/api/students";
import type { Student } from "@/api/types/students";
import { cn } from "@/lib/utils";

export function studentLabel(s: Pick<Student, "name" | "admissionNo" | "className" | "section">) {
  return `${s.name} — ${s.admissionNo} (${s.className}${s.section ? `-${s.section}` : ""})`;
}

/**
 * Search-as-you-type student chooser. Asks the server for the first matches
 * (name, admission / registration / roll number, guardian), so it works the same
 * for a school of 50 students or 50,000.
 */
export function StudentPicker({
  value, onChange, params, placeholder = "Search students by name or admission no…", invalid, id, disabled,
}: {
  value: string;
  onChange: (student: Student | null) => void;
  /** Extra server filters, e.g. { status: "active" }. */
  params?: ListParams;
  placeholder?: string;
  invalid?: boolean;
  id?: string;
  disabled?: boolean;
}) {
  const listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const results = useStudentSearch(text, params);
  const rows = results.data?.rows ?? [];

  // Label for a preselected id (e.g. an invoice opened from a student's page).
  const selected = useQuery({
    queryKey: ["students", value, "picker"],
    queryFn: async () => mapStudent(await get<Schemas["StudentList"]>(`/students/${value}/`)),
    enabled: !!value,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    function close(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function choose(s: Student) {
    onChange(s);
    setText("");
    setOpen(false);
  }

  const showValue = value && !open;
  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid || undefined}
        disabled={disabled}
        value={showValue ? (selected.data ? studentLabel(selected.data) : "Loading…") : text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, rows.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && open && rows[active]) { e.preventDefault(); choose(rows[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className={cn(
          "flex h-9 w-full rounded-md border bg-background py-1 pl-8 pr-8 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-60",
          invalid ? "border-rose-500" : "border-input",
        )}
      />
      {value && !disabled && (
        <button type="button" aria-label="Clear student" onClick={() => { onChange(null); setText(""); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <ul id={listId} role="listbox"
          className="absolute z-50 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
          {results.isFetching && rows.length === 0 && (
            <li className="flex items-center gap-2 px-2.5 py-2 text-[0.75rem] text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…</li>
          )}
          {!results.isFetching && rows.length === 0 && (
            <li className="px-2.5 py-2 text-[0.75rem] text-muted-foreground">No students match “{text}”.</li>
          )}
          {rows.map((s, i) => (
            <li key={s.id} role="option" aria-selected={s.id === value}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }}
              onMouseEnter={() => setActive(i)}
              className={cn("cursor-pointer rounded-md px-2.5 py-1.5 text-[0.8125rem]", i === active ? "bg-accent text-accent-foreground" : "text-foreground")}>
              {studentLabel(s)}
            </li>
          ))}
          {(results.data?.count ?? 0) > rows.length && (
            <li className="px-2.5 py-1.5 text-[0.6875rem] text-muted-foreground">
              Showing {rows.length} of {results.data?.count}. Keep typing to narrow down.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
