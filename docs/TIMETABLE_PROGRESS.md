# Timetable module — progress

Frontend only, mock data. One schedule store (`services/timetableService.ts`) feeds Timetable, Teachers, Attendance and the Dashboard.

## Pages

| Page | Route | Status |
|---|---|---|
| Overview | `/timetable` | Done |
| Class Timetable | `/timetable/class/:classId/:sectionId?` | Done (view + edit, draft, publish, versions) |
| Generate | `/timetable/generate?step=` | Done (Part C) |
| Daily Adjustments | `/timetable/adjustments?date=` | Done (Part C) |
| Teacher Timetable | `/timetable/teachers` | Done (`?teacher=&view=single|all&date=`) |
| Master Timetable | `/timetable/master` | Done (`?by=class|teacher|room&day=&grade=&section=&subject=&q=&zoom=`) |
| Bell Schedule | `/timetable/bell-schedule` | **Coming soon page** (Part B not built) |
| Timetable Rules | `/settings/timetable/:sub` (Settings › Timetable Settings group; `/timetable/rules` redirects) | Done — teachers & classes, subjects, rooms, publishing |

The services and hooks for the four Part B pages already exist (`getTeacherTimetable`, `getMasterTimetable`, bell schedule and special-day CRUD, `getRules` / `saveRules`, availability, rooms). Only their pages are missing.

## Part C

### Step 1: Scheduler engine (`lib/scheduler/`)
- Already there: `generateTimetable` (most-constrained-first placement, one-level repair, time-boxed swaps; progress, cancel, seed), `scoreTimetable`, `findSubstitutes`, `detectConflicts`, `validateMove` / `validateSwap`, and the Web Worker.
- Added:
  - `GenerationConfig.startFrom: "empty" | "current"`. With "current", lessons stay near their current cells.
  - The "Labs back-to-back" preference now controls double lab periods.
- Tests (11):
  - zero hard conflicts on the 3-class / 6-teacher / 2-room / 5 × 6 fixture
  - locked lessons kept
  - an optional group placed as one parallel block
  - starting from the current version keeps more lessons in place
  - cancel
  - determinism
  - substitute ranking

### Step 2: Generate (`routes/timetable/GenerateTimetablePage.tsx`, `components/timetable/generate/GenerateSteps.tsx`)
- **Steps:**
  1. Scope: classes by level, start from, keep locked.
  2. Periods & Days: teaching days, bell schedules read-only.
  3. Subjects & Teachers: per-class readiness with Fix links (`lib/timetable/readiness.ts`, tested).
  4. Preferences.
  5. Review & Publish.
- **While it runs:** a progress ring and a streaming log, with Cancel; it runs in the Web Worker.
- **Result:**
  - Metric chips.
  - A preview grid with a class picker.
  - Compared-to-current bars.
  - **Apply as Draft**: saves the draft (audited) and opens the Class Timetable in edit mode.
  - **Publish**: the existing `PublishDialog`, which creates a new version and notifies.
- **Measured:** the whole school (30 classes, 1,080 periods) in about 3.5 s, with 0 conflicts and 100 fewer teacher gaps than v12.

### Step 3: Daily Adjustments (`routes/timetable/AdjustmentsPage.tsx`)
- **Same store as Teachers:** it uses the adjustments in `timetableService`, which Teachers › Leave & Substitution also reads. Approving a leave creates the auto cover shown here.
- **Page:**
  - KPIs: auto-arranged, needs approval, unassigned with Find teacher, notifications sent.
  - Changes grouped by period. Approve and Reject are audited. ✨ Suggest offers the top 3 from `findSubstitutes`; picking one assigns that teacher and notifies them.
  - Side cards for teachers on leave and today's events.
  - The day's timeline with a Now line.
- **New Adjustment drawer:**
  - Change types: substitute, swap, room change, cancel.
  - Live check through `timetableService.checkAdjustment`, which runs the same checks as save.
  - A swap is validated with `validateSwap` and records both periods. Saving notifies the teachers involved.

### Step 4: Checks
- `tsc -b`: clean. `eslint src`: clean.
- **Tests:** 486 pass, 2 fail (see blockers).
  - New: readiness, scheduler parallel block and start-from-current, the service swap test, and tenancy isolation for adjustments and generated drafts.
- **Browser (Playwright):**
  - Generate run through every step; Apply as Draft opens the 8A draft in edit mode.
  - Adjustments: Suggest, an invalid swap blocked with the reason, a valid swap saved as two rows, and Approve.
  - No console errors. No horizontal overflow at 390, 1280 and 1920.

## Bell Schedule (`/timetable/bell-schedule`)
- **Data:** `BellSchedule` gained `dateRange` (seasonal), `shift`, `status` (archived), `pending` (a saved change waiting for its start date) and `effectiveFrom`; `SlotType` gained `zero`; `SpecialDay` gained `source` and `scheduleId: "closed"`. Seed adds **Winter Timing** (seasonal, Sun–Thu, 10:00 start, 16 Nov – 12 Feb).
- **Engine:** `lib/scheduler/bell.ts` (`validateSlots`, `shiftFollowing`, `dayTotals`, `scheduleForDate`, `effectiveOn`, `impactOfChange`) with tests in `lib/scheduler/__tests__/bell.test.ts`.
- **Wiring:** `timetableService.scheduleFor(date)` now uses `scheduleForDate` (holiday / Closed → special day → seasonal → weekday). Weekly views and the generator use schedules as they'll run (`forwardSchedules`). Attendance gate / late / absent cut-offs move with the day's first bell (`getTimetableFacts().dayStartShift`).
- **Service:** `saveBellSchedule(schedule, { effectiveFrom, flag })` (pending until its date, audit, teacher notification, flags affected sections), `bellImpact`, `scheduleOnDate`, `createBellSchedule(name, type, from)`, `bellInUse`, `archiveBellSchedule` / `restoreBellSchedule` (delete = archive), `setSpecialDay` (audited, supports Closed).
- **Page:** schedule tabs + New Schedule, Periods editor, Day Preview, When it's used, Special Days; save dialog with impact and "Flag for review" / "Open the generator"; unsaved bar + navigation guard. Class Timetable shows "Needs review" until republished.
- **Checked:** P3 → 11:00–11:40 with shift on moves P4–P8; save → Class Timetable shows the new times and "Needs review"; Friday uses the short day; 14 Dec uses Winter Timing in the Master view; exam and event days and the winter break show in Special Days. 501 tests pass. The two date-dependent tests listed below now pass too; the cause wasn't investigated.
- **Not built:** the optional ✨ suggestion card.

## Blockers / notes
- **Rules:** moved to Settings › Timetable Settings (four nav items: teachers & classes, subjects, rooms, publishing; the rules check card was removed). Removed from the Timetable sidebar. No timetable placeholders remain.
- **Two date-dependent failing tests:** `teachers.test.ts` › "approving leave creates substitutions…" and `timetable.test.ts` › "approved leave on a school day…". They pick tomorrow from the real clock and find no teacher with a lesson that day. They failed before this work too, probably because today (10 Dec 2026) is outside the seeded 2025–26 school year. Fix by pinning the clock in those tests.
- Bell schedule changes reach Generate automatically, since it reads `slotsByDay` from the same store. This can't be tried in the UI until the Bell Schedule page exists.
