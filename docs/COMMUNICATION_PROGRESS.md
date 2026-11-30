# Communication: progress

Code lives in `frontend/src` (see COMPONENTS.md › Communication module). The repo has no commits yet.

## Decisions
- Mock "today" is 26 Nov 2025 (`COMM_TODAY` = `FINANCE_TODAY`). The communication clock (`commNow()` in
  `services/commStore.ts`) starts at 10:30 AM and runs in real time, so sends, reads and fallbacks progress.
- One store (`services/commStore.ts`): outbox, recipients, notices, conversations, templates, automations,
  events, holidays, closures, surveys. Services are thin (`messagingService`, `noticeService`, `calendarService`,
  `holidayService`, `inboxService`, `templateService`, `surveyService`, `automationRules` in `automationService`).
- People come from the attendance roster (parents de-duplicated across siblings), teachers and finance dues.
- Figures are computed from the data. Where the images disagree, the computed figure wins
  (e.g. ~16,100 messages this month vs 12,840 in the design; read rate 87% matches).
- The old `/notices` and `/messages/*` screens (server-backed) are out of the admin sidebar and still work by URL.
- Images are AI-generated: existing components and tokens win; images give content and layout.

## Batches
| Batch | Scope | Status |
|---|---|---|
| A | tokens, types, engine + tests, mocks, store/services, hooks, routes/nav | done |
| B | Hub, Compose, Notice Board | done |
| C | Calendar, Event Details, Holidays | done |
| D | Inbox, Campaigns, Automations, Surveys | done |
| E | migrations, Attendance Alerts on shared rules/templates, Dashboard widgets, visual pass | done |

## Pages
| # | Page | Route | Status | Notes |
|---|---|---|---|---|
| 1 | Hub | `/communication` | done | Emergency alert: typed "SEND", every channel, bypasses quiet hours |
| 2 | Notice Board | `/communication/notices?tab=&n=` | done | Display Mode (school TV), print, edit/correct, SMS reminder to non-readers |
| 3 | Compose | `/communication/compose?type=&draft=&to=&title=&body=` | done | App + SMS with fallback sends SMS only to no-app / unread parents |
| 4 | School Calendar | `/communication/calendar?view=&date=&cats=&aud=&bs=` | done | Month (bars, hatching, popover, keyboard), Week, Agenda; .ics download; AI conflict review |
| 5 | Event Details | `/communication/events/:id` | done | Effects read from the timetable store (event days synced from the calendar) and holiday store |
| 6 | Holidays | `/communication/holidays?year=&all=` | done | Impact preview, government list import (CSV/XLSX), unplanned closure (typed CLOSE) |
| 7 | Inbox | `/communication/inbox?tab=&q=&c=` | done | Live arrivals (scripted, ~1/min) + sidebar badge; phones: list → chat |
| 8 | Campaigns & Delivery | `/communication/campaigns?id=&tab=&buy=` | done | Buy credits is a placeholder (demo top-up only) |
| 9 | Templates & Automations | `/communication/automations?tab=automations\|templates\|logs&id=` | done | Same rule store as Attendance › Alerts (Batch E) |
| 10 | Surveys & Feedback | `/communication/surveys?id=&create=` | done | ✨ summary → Compose prefilled |

## Migrations (Batch E)
| Module | Now |
|---|---|
| Attendance | Absence alerts, follow-ups, teacher alerts and its message dialog go to the outbox. Rules (notify parents, class-teacher alert, weekly summary, escalation, custom rules) and templates are the shared automation / template stores; the duplicate attendance stores are gone. Holidays come from the holiday store. |
| Finance | Manual reminders, receipts and the morning's scheduled reminders go to the outbox; new invoices' due dates move past holidays and Saturdays. |
| Exams | `notify()` also sends through the outbox (results / routine map to their automations); holiday checks read the holiday store. |
| Timetable | Publish and substitution notices go to the outbox; event days come from the calendar; holidays have no lessons. |
| Teachers | Check-in reminders go to the outbox. |
| Dashboard | Upcoming Events and the Notice Board read the calendar and notices stores; the old mocks are deleted. |

## Open issues (need the backend or a decision)
- BS dates come from a month-length lookup (`lib/communication/bs.ts`, BS 2081–2084); lengths after 2082 repeat
  2082's pattern. The design images' BS labels (e.g. "1 Dec = 17 Kartik") are wrong; the lookup is used.
- Attendance, timetable and exam mocks run on the live clock; holidays are seeded for 2025–26 and projected by
  whole years for other ranges (`holidaysInRange`).
- Delivery is simulated (`lib/communication/delivery.ts`); nothing is sent. Buy SMS Credits is a placeholder.
- Everything is in memory: a reload resets communication data.
- Timetable event days now come from the calendar (seeded Sports Day / Science Exhibition removed from the timetable
  mock). The timetable runs on the live clock, so calendar events are projected by whole 52-week periods.
- Exam notices go to everyone in the role (all parents / students); the exam store doesn't carry class lists yet.
- Seeded finance invoices keep their dates; only new invoices are moved past holidays.
- Attendance templates now use the shared variables ({student_name}, {class}, {date}…); old {student} text was replaced.
- Inbox "Assign Rules" are kept in the dialog only (no rule engine for routing yet).
- The iCal subscribe link is a placeholder until the backend serves it; the .ics download works.
