# Utility layer: progress

Notifications, activity & audit logs, system pages, global search, help.
Restart rule: continue from the first batch that is not ✅. All batches are done.

## Baseline (end of the Settings work)
type-check ✅ · lint ✅ · tests 292 passed, 15 skipped · build ✅

## Design direction (from the three reference images)
Every utility page follows them, with existing components and theme tokens (never the images' own colours):
- `PageHeader size="display"`, pill buttons (primary + outline), then a `KpiCard` row with the first card
  `highlighted` (green wave) and ↗ arrows that filter the page.
- Lists: square icon tile, title + status pill, one detail line, round chevron to expand; date tiles on a
  timeline rail; pill-shaped person rows with a round action.
- Side cards: `LollipopChart` beside a headline figure, `BarcodeStat` columns, `dark-pattern` card.
- System pages: one large rounded card with a wave header, icon tile, pill buttons, extras as list rows.

## Batches
| Batch | Section | Status | Notes |
|---|---|---|---|
| A | Tokens, permissions, engines + tests, audit hardening, search engine, stores, routes, topbar | ✅ | 42 new tests |
| B | Notifications UI: bell, toasts, page, inline actions | ✅ | old server screens moved to `components/notifications/server/` |
| C | Event wiring, mock removal, escalation / digest / retention | ✅ | `services/notify` called from module stores |
| D | My Activity, Audit Log, RecordHistory, view / export logging | ✅ | |
| E | System pages, access requests, drafts, offline, empty states | ✅ | |
| F | Command palette, Help panel, What's new | ✅ | |
| G | Final verification, docs | ✅ | results below |

## Wired event call sites (notifications)
| Module | Events |
|---|---|
| teacherService | leave requested / approved / rejected |
| attendanceService | student leave requested / decided, absence (class teacher; parents via Communication), at-risk |
| timetableService | substitution, lesson changed, new version published |
| examService | paper submitted / approved / redo / overdue, marks flagged / returned / approved / reminder, routine, results |
| financeStore, financeService | payment received, refund / void / discount / expense requested and decided, overdue reminder, reconciliation |
| notificationService | cash-closing reminder (after 16:00), escalation, digest, snooze, archive |
| commStore, calendarService, inboxService | notice published, low SMS credits, event reminder, incoming message |
| scheduleStore, systemAutomation, integrationService | report ready, backup done / failed, integration failing |
| accessStore, accessService, accessRequestService, settingsService | account locked, new device, access changed / requested / decided, maintenance |

Seeded only (the mock never produces them live): payment failed, scheduled report failed, fee due, marks overdue.
The exam and timetable stores keep their own activity lists (module history, not user notifications).

## Audit
- New entries: student and teacher profile changes, leave decisions, attendance registers, question papers,
  marks, results, timetable publish, notices, support requests, access requests, page errors, integrity checks.
- Sensitive views: finance overview, payments, dues, a student's fees, parent list, student list with phones.
- Exports / printouts: finance overview, payment lists, finance reports, report library (incl. mark ledger),
  results, mark ledger, certificates, student list, users list, audit log.
- History tab / card: student profile, teacher profile, user details, receipt / invoice preview, paper review,
  notice detail; settings sections link to Change History.

## Empty states and skeletons added
- Tables (34): grade bands, subject setup, report blocks, theme sample, latest admissions, import mapping,
  student marks (2), teacher performance (2), accounts to create, role users, automations and outbox,
  campaigns, holidays, results, invigilators, fee assignment, dues, expenses, fee structure, finance reports (2),
  payments (4 tabs), reconciliation, certificates, report builder, sign-ins, leave balances, audit table.
- Charts (8): column, bar, horizontal bar, donut, area trend, radar, heatmap, class heatmap (`ChartEmpty`).
- Errors with no connection say "You're offline" (`ErrorState`).

## Verification results
Browser = Playwright, dev server, demo data, sign-in faked (no backend). School date pinned to Wed 25 Nov 2026
for the runs that need a school day.

| Check | Result | How |
|---|---|---|
| Teacher leave → bell → approve → teacher and substitute told, resolved for all | ✅ 6/6 | Browser |
| Refund approved elsewhere shows "Done by", no actions | ✅ | Browser |
| Absence: class teacher in app, parent through Communication | ✅ | Browser |
| Urgent escalation → SMS in outbox | ✅ | Browser |
| Quiet hours, digest grouping, dedupe, retention, backup approver | ✅ | Unit tests only |
| Mute → saved in My Notifications, no new ones | ✅ | Browser |
| Void → plain words, before / after, receipt history, My Activity, accountant sees finance only, export audited, verify passes, tamper found | ✅ 11/11 | Browser |
| 404, offline, feature-off, expired link | ✅ | Browser (feature-off opened by URL, not by flipping a flag) |
| 403 → request 7 days → approve → opens → ends after the period | ✅ 6/6 | Browser; expiry evaluated for a later date |
| Session expiry keeps and restores a form | ✅ | Browser (student edit) |
| Page error → code, report form, retry, audit entry | ✅ | Browser |
| Offline attendance → queued → synced | ✅ | Browser (attendance; marks and notice drafts and the conflict dialog not run) |
| Maintenance page and banner | ✅ | Browser |
| Search and commands; Teacher and Parent see only their own students | ✅ | Browser |
| Help article, What's new badge | ✅ | Browser |
| Phone width: no sideways scroll, bell and search full screen | ✅ 7/7 | Browser |
| Earlier Settings checks (regression) | ✅ 54/54 | Browser (one test selector updated: the maintenance wording now also appears in a notification) |
| 39 module pages and 17 settings pages: no crash, no console errors | ✅ | Browser; the sweep's tab crashed once under low memory, those pages passed alone; memory stayed at 32–39 MB |
| Lint, type-check, production build | ✅ | |
| Unit tests | ✅ 334 passed, 15 skipped | Needs `--maxWorkers=2` and a longer timeout on this machine; the parallel run timed out under load |
| Playwright e2e suite, server mode | not run | Need the Django backend |

Known console errors: the Parents page reads the real server and fails against the faked sign-in.

## Fixed during verification
Search palette stayed over the app after closing; the signed-in account missed live notifications; substitutes
were not told when the timetable loaded during approval; the demo "Teacher" changed after access was granted;
a data refresh overwrote restored form values; "collect fee for …" used the wrong student list.

## Limits (demo data)
- Notifications, audit entries and access requests live in memory and reset on reload.
- With a real server (`VITE_USE_MOCKS=false`) the old notification page stays; the new screens need demo data.
- Session expiry is simulated; a real 401 still goes to the sign-in page.
- Offline queue covers attendance, marks and notice drafts.
- Students without a full demo profile open their class register from search; a parent's open the student list.
