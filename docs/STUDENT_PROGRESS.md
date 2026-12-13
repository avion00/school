# Student app: progress

The app a student signs in to, at `/student`. Frontend only, mock data. Students view their own records; the services
refuse anyone else's (own-record scope), and unpublished data (draft timetables, unpublished results) never reaches
the page.

## Part 1 of 2: shell, Home, Timetable, My ID, Notifications, Settings

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Sign-in → `/student`, admin routes refused, Role Preferences → Student, feature toggles, `useStudentContext()` | Done | See decisions 1–3 |
| 2 | Shell `/student/*`: mobile top bar + 5-tab bar, desktop sidebar, More page, pull-to-refresh, offline | Done | More tiles hidden until Part 2 pages exist |
| 3 | Home (Today): greeting, Now/Next, Today strip, attendance, coming up, notices, streak; junior subset | Done | Homework card hidden: no homework store yet |
| 4 | Timetable: Today / Week, date arrows, Live + Now line, breaks, substitutions, exam days, period sheet | Done | Class 11–12 show "not published" |
| 5 | My ID & Profile `/student/profile`: digital card (same QR as printed), full screen, PNG, details, correction | Done | |
| 6 | Notifications (student kinds), bell, `/student/notifications`, `/student/settings` | Done | |
| 7 | Demo students + dev quick sign-in, motion / a11y, tests, COMPONENTS.md, this file | Done | |

Checks: `npm run typecheck` clean, `eslint . --max-warnings 0` clean, full vitest suite passes (605 passed,
15 skipped). Three slow tests timed out once while the full suite ran in parallel and passed on the rerun; they
also pass when run alone.

### Demo students (dev panel → quick sign-in)

| Case | Sunrise | Himalayan | What it shows |
|---|---|---|---|
| Class 8 (full) | Aarav Thapa, 8A (`stu-0001`) | first active Class 8A account | Full app |
| Class 5 (junior) | first active Class 5 account | same | Junior mode: fewer cards, larger targets |
| Class 3 (blocked) | first active Class 3 account | same | "Your parents can see everything in the Parent app" |
| Class 11 Science | — | profile student `stu-h0041`, 11A Science | Stream on the profile; no timetable yet |

The demo picks only students whose account is active and needs no password change, so quick sign-in always works.

### Decisions and blockers

1. **Junior mode defaults to Class 4–6, not 4–8.** The brief says junior mode covers Class 4–8 and also that the
   Class 8A student gets the full app. Both can't be true, so the default range is 4–6 and Class 8 gets the full
   app. A school can change the range in Settings → Role Preferences → Student.
2. **Leave requests are for Class 11–12 only.** The feature toggle exists, but it only applies from Class 11.
3. **Server mode is unchanged.** With real APIs the student still gets the old `/student` portal. The new app is
   available in mock mode only until the backend has student endpoints. In mock mode the new app lives at `/student/*` (it was `/s/*` until the Home upgrade; old links redirect).
4. **Homework store is missing.** Home hides the Homework-due card, and the Homework and Results tabs show a
   friendly "coming in the next update" page. *Resolved in Part 2.*
5. **More page tiles.** Only My ID and Settings are built, so only those show. The other tiles (Exams, Attendance,
   Notices & Events, …) are set up in `config/studentApp.ts` with `built: false` and appear when their pages exist.
   *Resolved in Part 2: Exams, Attendance and Notices & Events are built.*
6. **Class 11–12 have no daily roster or timetable** (`dailyOps` is off for those classes in the mocks). The senior
   demo student was added as a profile student with an account. Their timetable shows "not published yet".
7. **Correction requests** notify the office (`student-profile-correction`). There is no student request inbox yet;
   that comes with the Requests feature.
8. **Messages** from the period sheet ("message your teacher") is deferred to Phase 2. The Messages link is hidden
   in the student shell.
9. **Notification channels.** Student notifications are in-app only. The student app doesn't enforce a separate
   "app only" channel setting.
10. **ID card PNG** is drawn on a canvas (card colours from `--color-primary`, QR from the same payload as the
    printed card). It isn't a pixel copy of the on-screen card.
11. **Async in tests.** `withTenant` covers synchronous code only. Student service tests switch schools with
    `switchTenant`, as the app does.

## Part 2 of 2: Homework, Results, Exams, Attendance, Notices & Events

**Phase 1 is complete.**

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Homework store (per school), `homeworkService` (student + teacher stubs), notifications, 25 demo items for 8A, photo compression, camera | Done | Teacher pages not built: see decision 5 |
| 2 | `/student/homework` (chips, tabs, subject filter, week strip) and `/student/homework/:id` (submit by type, late rules, offline draft + queued submit, success check). Home card + streak | Done | |
| 3 | `/student/results`, `/student/results/:examId`: published only, subjects, strongest / needs practice, compare, class tests, remark, report card print; junior hides rank and % | Done | Decisions 1–2 |
| 4 | `/student/exams`: countdown hero, routine with "Report by", seat + room map, admit card (QR, print, fee hold), syllabus, past exams | Done | Decisions 3–4 |
| 5 | `/student/attendance`: rings, month calendar (AD/BS), day detail, absences, leave (Class 11–12) or "Ask your parent"; junior subset | Done | Decision 6 |
| 6 | `/student/notices`: Notices (pinned, New, attachments, auto read, acknowledge) · Calendar (AD/BS agenda) · Events (detail, RSVP, consent chip, reminders) | Done | Decision 7 |
| 7 | Notifications + reminders, own-scope search `/student/search`, admin Homework card, motion, tests, COMPONENTS.md, this file | Done | Decision 8 |

Checks: `npm run typecheck` clean, `eslint . --max-warnings 0` clean, new tests pass
(`homework.test.ts` 5, `studentPart2.test.ts` 7).

### Try it (Aarav Thapa, 8A)

- Homework: 2 due today, 1 tomorrow, overdue (one still open, one closed), checked, returned, late. Dev panel →
  **Teacher checks homework** marks the latest submission as 80% and sends the notification.
- Results: First Term is published; Half-Yearly results are not, so they never show.
- Exams: Half-Yearly starts 2027-01-05. The routine is published. Seat and admit card show "not out yet" until the
  office confirms seating (Exams → Seating).
- Offline: turn on offline in the dev panel, then submit homework. It is saved as a draft and queued, and it
  sends when you go back online.

### Decisions and blockers

1. **Comparison.** Only one exam per year has published results in the mocks, so "Compared with" falls back to last
   year's Final.
2. **Class tests** store no marks per student, so the page shows the test and the class average only.
3. **Admit card fee hold.** There was no setting, so `roles.studentAdmitHoldDues` was added (default off). When it
   is on and the student has dues, the card says "Contact the office" and never shows an amount.
4. **Exam syllabus** is taken from the chapter plan by term (First Term = term 1 chapters, Final = all). The
   chapter plan has no per-exam syllabus field.
5. **Homework teacher pages are not built.** `homeworkService.create` and `markChecked` exist and notify students;
   the teacher UI comes with the Teacher role. Until then use the dev panel button.
6. **Student leave** (Class 11–12) goes to the class teacher's pending queue like a parent request ("via Student
   App"). The settings have no parent-approval step for student requests.
7. **Event consent** comes from the seeded unsigned list. Parents can't sign it yet, which needs the Parent app.
   Notices support the "optional subject" audience.
8. **Reminders** (admit card ready, exam tomorrow with seat and "Report by", event tomorrow) are sent when the
   app opens, once each. A real backend should schedule them.
9. **Junior scores.** Junior mode hides rank and percentages; `roles.studentJuniorScores` can show them.
10. **Search.** Students don't get the staff search palette. `/student/search` searches only their own homework,
    notices, subjects, exams and pages.

## Home upgrade + `/s` → `/student`

The Home page was rebuilt from the three reference designs: the welcome as in image 2 (no KPI cards, no quick-action
buttons), Upcoming as in image 2 (a 7-day strip with dots), everything else as in image 1; the holiday state as in
image 3.

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Routes `/s/*` → `/student/*` (router, sidebar, tabs, More tiles, links, notification links, search, landing page, tests). Old `/s/*` links redirect, keeping the query and hash | Done | Decision 1 |
| 2 | Relative dates, holiday state, search placeholder, mock school name | Done | Decisions 2–4 |
| 3 | Pure selectors in `lib/student/home.ts` (Now / Next, tasks, glance, upcoming, progress, exam countdown, house and streaks), tested | Done | |
| 4 | New Home layout: desktop 3 columns, phones one column; junior subset | Done | Decision 5 |
| 5 | One skeleton in the page's grid, motion, live updates, a11y, offline copy | Done | |
| 6 | Checks: redirects, time travel states, counts, lint, type-check, tests | Done | |

### Layout

Redesigned after review to follow reference image 6 for the Now / Next card, My Progress and Upcoming.

- **Wide screens (2xl, 3 columns):** Now / Next (two thirds; today's classes as pills under it, or the Holiday Plan
  on holidays) beside Upcoming; then My Tasks · My Progress · Next Exam; then House · class teacher · Streaks. When a
  card is missing (no exam, junior mode) the others in the row widen, so no column is left empty.
- **Laptops and tablets (2 columns):** Now / Next across the top, then the cards paired by height: My Tasks | Next
  Exam, My Progress | Upcoming. Paired cards stretch to the same height; the GPA chart and the tasks summary absorb
  the difference so no card shows a blank block.
- **Phones:** greeting → Now (Next stacked under it) → today's classes as pills → My Tasks → My Progress →
  Upcoming → Next Exam → House → class teacher → Streaks. The Homework tab shows a badge with homework due today.
- **Junior mode:** greeting, Now, classes, My Tasks (homework only), Upcoming (events and holidays only), attendance
  only in My Progress. No GPA, exam countdown, house, note or streak cards.

### Decisions and blockers

1. **Server mode.** The new app is still mock-only; with a server, `/student/*` is the original portal as before
   (`/student` opens its dashboard). In mock mode the old portal's `/student/dashboard`, `/today`, `/assignments`
   and `/account` redirect to the new pages.
2. **Communication dates.** The Communication demo (notices, events, consents) is seeded around 26 Nov 2025, while
   timetable, exams, homework and attendance follow today. The student services now show those records next to
   today: notices keep their age, events keep their weekday (whole weeks), and an event that lands on a holiday is
   left out. Communication's own records don't change. Exam days come only from the exam store, so the
   Communication "Second Terminal Exam" event isn't shown twice.
3. **Exam dates and Winter Break.** The exam demo runs on its own calendar (`VITE_EXAM_DEMO_DATE`), moved to today
   in whole weeks. Near the end of the year that can put the Second Terminal's routine inside Winter Break. The
   routine is admin data, so it stays; the 8A class tests added for Home now skip holidays in school dates.
4. **"Sunrise Academyasdfe"** isn't in the mock data or the code. It was most likely typed into a school name
   setting and saved in this browser; correct it in Settings, or clear the site data to get the seed name back.
5. **No quick actions and no KPI row.** Per your note ("welcome should be image 2"), the header has the greeting,
   date, class chip, house and the glance strip only. My ID, Timetable and Results stay in the sidebar and tabs.
6. **Tasks.** Homework counts match the Homework page (Due today, To do, Overdue). Returned work sits in Today (or
   Overdue when its due date has passed). There is no quiz store, so quizzes are skipped. Revision tasks come from
   class tests in the next 7 days and can be ticked (kept on this device). "Nothing to hand in" homework can be
   ticked, which marks it done with the school. Forms show "Waiting for parent" with no action. The 8A demo
   student's parent has already signed the sports-day consent, so no form shows for them.
7. **Demo data added:** two class tests for 8A (Mathematics in 2 days, Science in 4, on school days) and a class
   teacher's note to 8A ("Lab coats on Wednesday").
8. **House points** are this year's house ledger (small numbers), not a running total from earlier years.
9. **GPA trend** needs two points. This year only one exam is published, so last year's Final (average grade point
   from last year's marks) leads the line, shown as "Last year's Final → First Terminal".
10. **Attendance on a travelled-to date.** The attendance store follows the real date. With dev time travel, Home
   shows "Holiday" on closed days and "not marked" on other days rather than borrowing today's record.

Checks: `npm run typecheck` clean, `eslint . --max-warnings 0` clean, tests pass (`lib/student/home.test.ts`
12, `studentHome.test.ts` 4, `exams.test.ts`, `studentPart2.test.ts`). Checked in the browser at 1920, 1280 and 390 px
on a school day (Now / Next live) and during Winter Break.

## Homework rebuild

Rebuilt from reference images 7 (list), 8 (detail + submit) and 9 (checked). The two mobile images (4 and 5) were
not attached, so the phone camera flow follows the written spec and the app's own phone patterns.

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Data: `Submission.note`, `annotatedPages`; `MyHomework.classAverage`; a demo story for 8A relative to today | Done | Decisions 5–7 |
| 2 | Selectors in `lib/student/homework.ts`, tested (`homeworkSelectors.test.ts`) | Done | |
| 3 | List: header, List \| Calendar, 4 stat cards, tabs with counts, subject chips, sort, groups, side cards, calendar, phone FAB + quick submit, empty states per tab | Done | |
| 4 | Detail: breadcrumb, chips, instructions, Your Submission by type, note, submit / edit / unsubmit, returned banner + Resubmit, Submission rules, offline draft | Done | Decision 3 |
| 5 | Checked: marked pages + viewer, note, Marks, Teacher's Feedback, Practice Next, term chart with average | Done | Decision 4 |
| 6 | Phone submit (`/student/homework/:id/submit`): camera, frame hint, Retake / shutter / Done, add page, crop → compress, note, "Submit n pages"; file picker when the camera is denied | Done | Decision 8 |
| 7 | Wiring: notifications (submitted, checked, returned, due today 8 AM, overdue); Home My Tasks and the tab badge use the same selectors | Done | |
| 8 | Checks | Done | below |

Routes: `/student/homework?tab=todo|submitted|checked&subject=&sort=&view=list|calendar` (tabs, subject and view
push history, so Back / Forward work), `/student/homework/:id`, `/student/homework/:id/submit` (on a wide screen with
a mouse it opens the detail page's submit panel).

### Reused

PageHeader, Breadcrumbs, KpiCard, SegmentedControl, Dropdown, Drawer (bottom sheet), MonthCalendar, RingChart,
PillBarChart, ImageEditor (preset `document`: crop, rotate, compress), Card, StatusChip, IconButton, Button, Input,
FileDropzone, ConfirmDialog, EmptyState, CountUp, OfflineChip, SubmitSuccess, FileComposer and the text composer
(`HomeworkSubmit`), the offline queue, homework drafts, `compressPhoto` / uploads, `useStudentHomework`, the
notification rules engine and the student reminders.

### New

`ui/ImageViewer`; `student/homework/PhotoPages` (PageStrip, PhotoPicker), `CameraCapture`, `HomeworkListParts`,
`HomeworkDetailParts`; `hooks/student/useHomeworkComposer`; `lib/student/subjectIcon`; `mocks/homeworkPages`
(notebook page images). All listed in `COMPONENTS.md`. `HomeworkBits` was removed (nothing used it any more); the
old PhotoComposer, SentWork and TeacherCheck were replaced by the new parts.

### Decisions and blockers

1. **Overdue vs missed.** "Overdue" means past due with the late window still open (it can still be sent, marked
   Late). Past due with no late window, or after it ends, is **Missed** ("Submission closed"): shown in its own
   group at the bottom of To do, not counted as overdue. Home's My Tasks follows the same rule.
2. **Drafts** stay on the device (per school, student and homework); the store has no "draft" status. Text and the
   note autosave; offline, Submit saves the work and it sends itself when the device is back online.
3. **"Ask teacher"** shows only when Messages is enabled *and* built; Messages isn't built yet, so it is hidden.
4. **Practice Next** is the next open homework in the same subject, then "Revise Chapter N" (opens search). There is
   no practice-resource store.
5. **Class average** is an aggregate of at least 3 checked marks, shown only after the student's own work is checked;
   hidden in junior mode with the on-time rate and By Subject.
6. **Marked pages** in the demo are drawn notebook images (ticks, a "-1"), not real teacher uploads.
7. **Demo data** for 8A: a Science answer overdue with the late window open, Social Studies map due today 5 PM,
   Maths 4.2 tomorrow, a returned Nepali grammar exercise, English letter this week, six checked Maths exercises
   (Exercise 4.1: 9/10 with feedback and a note). Repeated template titles are replaced or get "· week N";
   the old "Exercise 4.2: linear equations" template is now "5.1".
8. **No edge detection.** The camera shows a frame and a hint ("Fit the whole page inside the frame"); cropping is
   done in the editor.
9. **Motion** keeps the project's no-stagger rule: a short cross-fade when filters change; reduced motion respected.

Checks: type-check clean, `eslint . --max-warnings 0` clean, 640 tests pass (two tenancy tests time out only in the
full parallel run and pass on their own). In the browser at 1536 and 390 px: grouping and counts, Back / Forward
across tabs, photo upload → crop → 2 pages → keyboard reorder (announced) → submit → under Submitted, Missed item
shows "Submission closed", returned → Resubmit, checked view, calendar, camera-denied fallback; no console errors.

## Results rebuild

Rebuilt from reference images 1 (overview), 2 (exam detail), 3 (subject detail) and 4 (report card), all desktop.
The two mobile images (5 and 6) were not attached, so the phone layouts follow the written spec (2×2 summary,
subject cards, sticky Download bar) and the app's own phone patterns.

| Step | What | Status | Notes |
|---|---|---|---|
| 1 | Data: demo marks for Aarav (8A), last year's Final with marks, per-student class test scores, extra 8A tests | Done | Decisions 1–4 |
| 2 | Selectors in `lib/student/results.ts`, tested (`results.test.ts`) | Done | |
| 3 | Overview: hero, Exams this year + class tests, Subject Strengths, Compared to last exam, Teacher's Remark, Next Goal, school-year picker | Done | |
| 4 | Exam detail: chips, Compare, Download report card, summary strip, subject table (row → subject), Grade Mix, Highlights, comparison chart; phone cards + sticky bar | Done | |
| 5 | Subject detail: Marks over time (dashed class average), Chapter-wise, Class Tests, Homework, Practice Plan → Add to My Tasks | Done | Decisions 5–6 |
| 6 | Report card: shared `ReportCard`, Print / Download PDF, previous report cards | Done | Decision 9 |
| 7 | Wiring: notifications, Home My Progress / Next Exam, search, settings, feature toggle | Done | Decisions 7–8 |
| 8 | Checks | Done | below |

Routes: `/student/results?session=`, `/student/results/:examId`, `/student/results/:examId/:subjectId`,
`/student/results/:examId/report-card`. All sit behind the `student.results` feature: turning it off hides the
pages, the nav item, Home's results figures and the search hits.

### Reused

PageHeader, Breadcrumbs, Card (highlighted), StatGroup, StatusChip / gradeTone, HorizontalBarChart, BarChart,
DonutChart, AreaTrendChart, PillBarChart, DotTrend, ProgressBar, CountUp, PersonAvatar, EmptyState, Skeleton,
Dropdown, Checkbox, toast, ReportCard / ReportCardFit, PrintSheet / usePrint, useCachedQuery (offline "results"),
the grading engine (calculateStudentResult, gradeForGpa, rankStudents), the homework selectors
(getSubjectHomeworkMarks) and the notification rules engine.

### New

`lib/student/results.ts`; `student/results/ResultsOverviewParts`, `ResultDetailParts`, `ResultSubjectParts`;
`StudentSubjectResultPage`, `StudentReportCardPage` (overview and exam detail rewritten); `useResultsFacts`,
`useResultsVisibility`, `useSelfTasks`. All listed in `COMPONENTS.md`. `ResultBits` was removed (nothing used it).

### Decisions and blockers

1. **Figures follow the engine, not the image.** Aarav's First Terminal is GPA 3.40, 82%, up 0.20 from last year's
   Final (3.20). The engine grades GPA 3.40 as **B+** (the image says A), and his rank is **19 of 42** (the image says
   5): 8A's ability curve is pinned for the promotion demo, and raising him to 5th would change those numbers.
2. **Last year's Final** now has marks for every student (from the `previous` % in the seed), so the admin profile and
   parent tools also see it as history. Its report card shows the student's current class.
3. **Class tests** carry per-student scores; ten extra 8A tests sit before this month so the timeline and chapters
   have data. Maths is the needs-practice subject (Linear equations 56%, Quadratic equations 50%).
4. **Published only.** The student facts drop anything not published, and withheld results, at the service; the
   selectors return null for an unpublished exam. Tested: marks entered and approved for the Second Terminal stay
   invisible until Publish. (Admin Exams has no unpublish action, so only the publish direction can be toggled.)
5. **Chapter-wise performance** comes from class test topics that start with a chapter title. There are no
   per-question exam marks.
6. **Add to My Tasks** saves practice tasks on the device (per school and student) and shows them on Home's My Tasks
   (Today or Upcoming by due date). There is no task store on the server.
7. **New settings** (Role Preferences → Student): `roles.studentScoresFrom` (class level from which marks and %
   show), `roles.studentShowRank`, `roles.studentShowClassAverage`. Junior mode hides GPA, rank and class averages
   whatever the settings say.
8. **Notifications:** "Results published" deep links to the exam; new "Report card available" (sent with "Send report
   cards") opens the report card.
9. **Download PDF** uses the browser's print-to-PDF on the shared report card. `ReportCard` now names the year with
   the accurate `bsYearOf` (it was a month early).
10. **"Ask teacher"** shows only when Messages is enabled and built; it is hidden for now.
11. **Encouraging language:** a failed subject shows a "Re-exam" chip with a support hint, never "Fail".

Checks: type-check clean, `eslint . --max-warnings 0` clean, 648 tests pass (the same two tenancy tests time out
only in the full parallel run and pass on their own). In the browser at 1536 and 390 px: overview, exam detail,
subject detail (from a table row), report card print, junior view (grades only), Add to My Tasks → Home, search
hits for results, report cards and subjects; no console errors.
