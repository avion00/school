# Academics module: progress

## Plan

**Master data.** One tenant- and year-scoped store (`services/academicsStore.ts`) holds classes, streams, sections,
subjects, curriculum, optional groups, choices, chapters and syllabus progress. The old mock builders
(`mockSections`, `mockAcademics`, `MOCK_SUBJECTS`) derive from the same seed; each module store re-syncs when the
master version changes. Class teachers stay on the teacher record (one copy, read by both sides).

**Premise corrected.** The app had 10 classes and 30 sections, not 36. Nursery, LKG and UKG were added with two empty
sections each: 13 classes, 36 sections, still 1,245 students. These classes have "daily operations" off, so
attendance, timetable and exam figures do not change.

**What was hard-coded before**

| Consumer | Hard-coded before |
|---|---|
| Student mocks / store | `mockAcademics()` 10 × A–C |
| Teacher mocks / store | `mockSections()`, `MOCK_SUBJECTS` |
| Timetable store | subjects, periods, rooms, colours |
| Exam store | `EXAM_SUBJECTS`, `defaultSetup`, `CHAPTERS` |
| Attendance store / pages | sections, 10-class option lists |
| Finance, Reports, Users, Communication | 10-class option lists |
| Settings rollover / setup checklist | `ALL_SUBJECTS`, counts from students |
| `/classes`, `/subjects` pages (server API) | separate class and subject lists (now redirect) |

**Reuse:** PageHeader, Card, KpiCard, SegmentedControl, FilterBar, DataTable, BulkActionBar, Drawer, ConfirmDialog,
FormField, Switch, NumberStepper, RingChart, PillBarChart, HeatmapGrid, PersonHeroCard, TimetableGrid, EmptyState.
**New:** ClassCard, SectionChip, CapacityBar, CurriculumGrid, ChapterList, SyllabusProgressBar, ChoiceBoard,
HouseCard, HouseLeaderboard.

## Batches

| Batch | Status | Notes |
|---|---|---|
| A. Types, engine, store, services, permissions, routes | done | 13 classes / 36 sections / 1,245 students; lint, types, 408 tests pass. Pages are stubs until B–D. |
| B. Classes, class details, section details | done | Cards/table, setup check, balance/renumber/move/archive, class and section tabs, history. Lint and types pass. |
| C. Subjects & curriculum, optional subjects | done | Subject list, curriculum grid, copy/template with preview, choice board with window, import, allocate and lock. Lint, types, 408 tests pass. |
| D. Syllabus, houses | done | Chapters (reorder, import, copy), progress by section, school-wide heatmap (HeatmapGrid gained `onCellClick`), house cards, leaderboard, append-only ledger. |
| E. Wiring and migration | done | See "Migrated consumers". |
| F. Verification | done | Type check, lint, 409 tests pass (15 skipped), production build succeeds. Browser pass below. End-to-end tests not run. |

## Migrated consumers

| Module | Now reads Academics for |
|---|---|
| Students | pickers; seats free and suggested section on Add Student; optional groups note; house and optional subjects on the profile; list filters (stream, house, optional subject); promotion to the next class by level, keeping the section letter or spreading evenly |
| Teachers | assignment matrix (sections × curriculum, "not taught" cells, `?class=`); profile and insights syllabus progress |
| Timetable | periods per week, rooms, subject colours, parallel optional lessons, "needs regenerating" notice |
| Attendance | sections, class teachers, class and section option lists, alerts |
| Exams | new exam pre-filled from curriculum; marks, results, admit cards respect choices; paper blueprint and checks use chapters |
| Fees | a fee linked to an optional subject is billed only to students who take it |
| Communication | audiences by house, stream and optional subject |
| Reports | Class Strength, Subject Choice List, Curriculum Summary, Syllabus Progress, House Members, House Points Standings |
| Users & Access | class lists; teacher scopes already followed assignments |
| Settings | setup checklist from real completeness; year rollover copies the structure; year and exam settings link here |
| Search and Help | classes, sections, subjects, houses; one help article per Academics page |
| Dashboard | no change needed: it holds no class or subject list of its own |
| Platform | new schools start from the Academics seed (10 classes, 9 subjects, curriculum, no houses). `templates.subjectIds` is not read |

## Verification

Checked in service-level walkthroughs: 13 / 36 / 1,245; adding 8D (filters, attendance, assignment gaps, timetable
notice, audiences, missing teachers); balancing into four sections (history, class-teacher notices); Class 9 Maths
6 → 7 periods; Class 10 Science marks (new exam changes, published exam does not); syllabus progress matching the
teacher profile; houses balanced with siblings together; six reports; Himalayan streams and credit hours; Everest
without houses; class teacher and parent access; search; school isolation.

Checked in a headless browser as School Admin: the Academics pages and the main wired pages at desktop width, twelve
of them at phone width. No console errors, no horizontal page overflow. Not checked in the browser: dark mode and
other appearance settings, drag and drop, dialogs and form submissions, teacher or parent sign-in.

## Known limits

- Nursery, LKG, UKG and Himalayan Class 11–12 are not on daily registers; pre-primary shows setup issues.
- The Student List holds only the detailed sample profiles (60 at Sunrise), not all 1,245 on the roll. The house
  card therefore opens the House Members report, which lists everyone.
- Parallel optional lessons are per section; 9A and 9B are not combined into one block.
- A past year shows a copy of the current structure.
- A new year starts with no subject choices and keeps house membership.
- The old `/classes` and `/subjects` routes redirect here. They used the server API; Academics is mock data only.
  The old page files are kept, unused.
- `e2e/every-page.spec.ts` still visits the old routes and needs a backend to run.
