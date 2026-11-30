# Examinations module: UI rework

Rework of the 12 exam pages to match the 12 reference images. **All 12 pages are done.**
This file holds the final status, what changed per page, the intentional differences, the
checks that were run and the open points. The original gap report is kept at the end.

**Scores:** A = matched at the start · B = close, small fixes · C = poor, layout rework.

## Status

| # | Page | Route | Score at start | Status |
|---|---|---|---|---|
| 1 | Exam Hub | `/exams` | B | done |
| 2 | Exams | `/exams/list` | B | done |
| 3 | Create / Set Up Exam | `/exams/new`, `/exams/:id/setup` | C | done |
| 4 | Class Tests | `/exams/class-tests` | C | done |
| 5 | Exam Routine | `/exams/:id/routine` | C | done |
| 6 | Seating & Invigilation | `/exams/:id/seating` | C | done |
| 7 | Question Papers | `/exams/:id/papers` | C | done |
| 8 | Paper Review | `/exams/:id/papers/:paperId` | C | done |
| 9 | Marks Entry & Approval | `/exams/:id/marks` | C | done |
| 10 | Grading System | `/exams/grading` | B | done |
| 11 | Results & Publish | `/exams/:id/results` | C | done |
| 12 | Report Cards | `/exams/:id/report-cards` | C | done |

## What changed per page

Every page: compact density, "⌂ Exams / …" breadcrumbs and one-row header (`ExamPage`).
Demo date 25 Nov 2025, so the session is 2025–26 and the Second Terminal is 8–18 Dec.

1. **Hub:** four KPI cards without arrows (current exam with countdown, 3 terminal / 46 class tests, paper ring 52 / 64, results published); lifecycle with counts and the stage button; evenly spaced session timeline with Now marker and call-out; action list with tinted icons; performance ring with light class bars; one-line upcoming tests; two-line AI summary.
2. **Exams:** pill tabs and value filters; three exam cards with status icons, lifecycle bar, split action + ⋮ button; ruled subject table; weightage donut beside its legend. Choosing a past session now lists its exams.
3. **Create / Set Up:** stepper with labels below; ruled, edit-in-place subject table; class pills; live summary; paper setters preview beside the rules.
4. **Class Tests:** KPI cards with ring and avatars; ruled week calendar with pending outline; approval queue with the AI note highlighting its row; policy and compliance.
5. **Routine:** one-row info strip; dates × classes grid with one-line blocks, Holiday band, Practical tag; class groups and shift toggle; gaps, bell schedule and parent-phone preview. The report time follows the shift.
6. **Seating:** date pills in the header; four KPI cards; compact seat map; invigilators with suggestion avatars; duty balance columns with the average line; rules.
7. **Question Papers:** progress strip; tinted five-column board with compact cards and "+ View all"; security card and AI check summary.
8. **Paper Review:** A4 document with emblem and ruled exam line, pins and compare; checklist, blueprint, AI review and chat-style comments.
9. **Marks:** KPI cards; class × subject matrix with legend; flagged entries; cell detail with histogram; AI typo strip; marks sheet drawer.
10. **Grading:** section nav; grade band; ruled edit-in-place grade table; Apply To, Result Calculation and Live Preview across the full width; check strip.
11. **Results:** overview strip; table with rank medals and grade chips beside distribution and a podium; subject bars; publish card with progress and success check.
12. **Report Cards:** student list with GPA and generated state; zoomable A4 preview; template thumbnails, toggles, remarks mode and generation progress.

On phones the wide tables become cards (flagged marks, results, grade bands, subject setup,
paper setters), the board becomes status tabs, the routine shows one class at a time and
documents scale to the width.

## Intentional differences from the images

| Difference | Why |
|---|---|
| Sidebar, topbar and page container unchanged | Shared shell, as requested |
| Student, section, room and teacher figures and names come from the shared stores (e.g. 1,245 students and 30 sections, not 642 / 36) | One source of truth across modules |
| Violet is used only for AI / automation actions ("Edit in Grading" is brand outline) | Project rule for the AI accent |
| Where an image's numbers don't add up (paper columns total 70 under "64 Papers"; "9 exam days" over a 10-day grid; subjects repeating in the routine) the computed values are shown | Consistency across pages |
| Routine has 10 exam days | Follows from 8–18 Dec with one Saturday |
| First Terminal is published: the Marks KPI counts sheets, "Return for correction" is disabled, locked sheets are read-only, and Results shows the published state with "Send Report Cards" | Published results are frozen |
| Hub AI summary shows computed figures (e.g. the Math drop) and only the two most pressing points | Figures come from the store; the image shows two rows |
| Subject setup lists Classes 5–10 with "Show all 10 classes" | Matches the image height without hiding data |
| Routine and Marks default to Classes 6–10, with a switch for 1–5 / all | The images show the senior classes |
| Seating: exam switch and "Regenerate seating" are in the seat plan's ⋮ menu | The header holds the date pills |
| Paper Review: version history opens from the "Version N" link; the Class 10 Math paper has 3 pages | No History button in the image |
| Grading: the "Descriptive" tab appears only while that scheme is open (Apply To chips choose the scheme); a "Descriptive up to class" stepper and delete icons are kept | Existing functions stay reachable |
| Set Up Exam keeps that title for an existing exam; the wizard's Back button is phone-only | The image's header has Save Draft and Next |
| Only Exams, Create and Grading fit 1536 × 1024 without scrolling; the other pages scroll by 30–160 px | The shared page header is taller than in the images, and rows keep readable heights |

## Checks run at the end

- Type-check and lint (`--max-warnings 0`) clean; unit tests 137 passed, 15 skipped (the baseline
  was 134 + 15; three tests added for the exam display helpers); production build succeeds.
- Playwright with the backend stubbed: the buttons, tabs, filters, switches and links exercised on
  the 12 pages, no console errors. The publish flow was tested by patching the served mock,
  because the demo data has no exam that is ready to publish.
- Visual: all pages at 1536 and 1440 px, 900 px (tablet), 390 px (phone), dark mode, a rose
  brand colour and an 18 px base size.
- Accessibility scan (axe, WCAG 2.1 A/AA, page content only): the only findings left are colour
  contrast of theme tokens (see Open points). Keyboard paths checked on the board, routine,
  seat map and dialogs.
- Other modules against screenshots taken before the rework, same clock: Dashboard, Student,
  Attendance, Timetable, Teacher and Teacher list look the same. Two figures differ because
  they come from the exam results (see Open points).

## Fixed on the way

- Menus opened from a page header were painted under the cards.
- Switching a Grading section could freeze after using the scheme tabs or editing grades.
- Hidden screen-reader content added empty scroll space (up to 1,900 px on Report Cards).
- The routine's report time stayed 9:30 on the morning shift.
- Typing a duration such as "2h 30m" was ignored, and setter titles were not shortened
  (both introduced during this rework).
- Enter on a board card's title started a drag instead of opening the paper.
- Printing in dark mode produced dark sheets; the report card QR code was inverted.

## Open points

- **Contrast:** several theme tokens are below 4.5 : 1 for small text (warning, danger, info,
  violet and B+ chips on their soft backgrounds, about 3.8–4.3; white on the dark-theme brand
  colour). Left unchanged because the global theme was out of scope.
- **Results-derived figures elsewhere:** the retuned demo results change one student's average
  and rank (75.5% → 73.3%, 27th → 32nd) and one teacher's performance score (4.9 → 4.8, while
  the profile header's rating stays 4.9).
- **Demo date:** the Timetable shows exam days moved by whole weeks, so they can sit a day or
  two from the countdown.
- The shared attendance roster contains some duplicate student names.

## Original gap report (before the rework)

### Gaps shared by every page

- **Too tall.** Each image fits in 1536 × 1024; the pages need 1.2–1.7 screens. Card padding,
  grid gap and a few type sizes are looser than the design.
  - EXTEND: a `density-compact` token scope in `theme.css` used by the exam pages only
    (rem values, so font-size settings still apply).
- **Wrong dates.** The mock dates follow the machine clock, so the pages show 2026–27.
  - Mock data: an exam demo date (25 Nov 2025) → session 2025–26, Second Terminal 8–18 Dec,
    "starts in 13 days". Other modules keep their own clock.
- **Header actions wrap** under the title on Seating, Question Papers and Report Cards.
- Breadcrumbs lack the home icon the images show (EXTEND `Breadcrumbs`).



### 1. Hub (B)
- KPI cards too tall; ↗ arrows the image doesn't have; "Exams This Session" and "Papers Ready" laid out differently (split stats; ring on the left).
- Lifecycle: attention stage shows a warning triangle instead of its icon in a highlighted pill; Seating should read as in progress (blue).
- Timeline: months not evenly spaced, no call-out under the current exam, legend labels differ.
- Last Exam Performance: dark pills for classes 4–10; image has light bars for 6–10 and "By Class".
- Upcoming tests need one line per test; AI card should be two compact rows without badge or footer.
- **Components:** REUSE `KpiCard`, `RingChart`, `PillBarChart`, `AIInsightCard`; EXTEND `KpiCard` (body slot), `Stepper` lifecycle, `SessionTimeline`.
- **Mock:** 64 papers (52 ready), 46 class tests, 3 overdue papers, ~94% pass rate.

### 2. Exams (B)
- Tabs should be separate pills; filters should show values ("Session 2025–26", "Status (All)", "Classes (All)"); extra "Filter" button.
- Cards: status chip icons; ⋮ belongs beside the action button; planned exam needs an empty bar and "Setup opens 1 Feb".
- Subject table needs column rules; setter avatars; status bar without the count column. Donut should sit left of its legend.
- **Components:** EXTEND `ExamCard`, `DataTable` (`bordered`); REUSE `SegmentedControl` pills, `PremiumSelect`, `DonutChart`.

### 3. Create / Set Up Exam (C)
- Stepper labels sit beside the dots; image has them below with long connectors.
- Subject table is a wall of input boxes; image is a ruled table with plain centred values and "3h".
- Rules card is in the side column; image row 2 is [Paper Setters table with Subject/Setter/Deadline/Actions] + [Rules].
- Class pills show check marks and wrap onto two lines.
- **Components:** EXTEND `Stepper` (labels below), `DataTable` (ghost edit cells), `SubjectSetupTable`.

### 4. Class Tests (C)
- KPI cards: no check badge, chevrons or tinted score card; much taller.
- Calendar: no ruled grid, rows out of order, blocks lack the section, pending tests not outlined.
- Approval queue AI note should highlight its row; policy and compliance fall below the fold.
- **Components:** EXTEND `KpiCard`, `TimetableGrid` / `LessonBlock` (centred, ruled, pending outline).
- **Mock:** 46 tests this month, 5 pending, 72% average, 3 teachers behind.

### 5. Routine (C)
- All 10 classes with two-line short blocks; image shows classes 6–10 with one-line "Math · 10:00–1:00 · 75".
- Info strip, legend position, shift toggle and the solid AI "Regenerate" button differ.
- Holiday row has no centred "Holiday"; no practical tag.
- Bottom cards are tall; phone preview should sit beside its toggles.
- **Components:** EXTEND `LessonBlock` (inline), `TimetableGrid` (closed-row label), `PhonePreview`.
- **Mock:** Computer practical papers for classes 7–10.

### 6. Seating (C)
- Date pills and buttons take three rows; image keeps them in the header.
- KPI cards lack ring / icon tiles. Seat map and invigilator list too tall; hover card should be light.
- Duty balance is horizontal bars with every teacher at 4; image is columns with an average line and a visible spread.
- Suggestions should show as avatars in the unassigned row.
- **Components:** EXTEND `ColumnChart` (reference line), `SeatMap`.

### 7. Question Papers (C)
- Column headers not tinted; cards are taller, chips on their own row; no AI coverage chip, "Overdue 1 day", or "+ View all N papers".
- Dev "Simulate" buttons clutter the board (move into the card menu).
- AI Check Summary lacks the illustration and single action.
- **Components:** EXTEND `KanbanBoard` (header tint, footer label, menu extras), `PaperCard`; NEW `AiRobot` illustration (tokens only).
- **Mock:** 64 papers: 46 approved, 6 in review, 4 redo, 4 drafting, 4 not started (3 overdue).

### 8. Paper Review (C)
- Document: no school emblem or ruled exam-info line, toolbar wraps, page 1 ends after Group A.
- Title should be large "Class 10 · Mathematics"; History is an extra button.
- Comments should be a chat thread with a one-line composer; AI review compact with illustration.
- **Components:** EXTEND `DocumentViewer`, `PaperPanels`; REUSE `AiRobot`.

### 9. Marks (C)
- Everything "Approved", no flags: the page looks empty. Matrix is 30 rows tall.
- KPI cards need ring, tints, "on 27 Jul"; detail card needs axis ticks and Return / Approve.
- No AI typo strip visible.
- **Components:** EXTEND `StatusMatrix` (compact, header legend, row highlight), `KpiCard`, `ColumnChart`.
- **Mock:** mixed sheet statuses and 4 open flags for First Terminal.

### 10. Grading (B)
- Input boxes instead of a ruled table; extra scheme chips and a fourth scheme tab.
- Bottom three cards sit inside the content column and below the fold; AI check strip too.
- Weightage chips and live preview styled differently.
- **Components:** EXTEND `SettingsLayout` (full-width footer), `Grades`, `DataTable` (ghost edit).

### 11. Results (C)
- Single column; image is table + right rail (distribution, top 3), then subject performance + publish.
- Table lacks "View" column and full subject names; GPA shows two decimals; 10 rows.
- Podium is flat (1-2-3); image is a stage (2-1-3). Published state has no checklist / audience / schedule.
- **Components:** EXTEND `PodiumCard` (stage), `DataTable`.
- **Mock:** ~94% pass, GPA ~3.1.

### 12. Report Cards (C)
- Header actions below the title; settings column too tall; remark lives in a separate card.
- Preview lacks toolbar (zoom, "5 of 42", Edit remark), photo block, dark table header, column chart,
  remark box with AI tag; list lacks search, GPA chip and "Generated ✓".
- **Components:** EXTEND `ReportCard`, `TemplatePicker`; REUSE `SearchField`, `Dialog`.
- **Mock:** dates of birth.

