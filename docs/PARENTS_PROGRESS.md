# Parents module: progress

## Part 1 of 4: foundation, Overview, All Parents (frontend only)

| Step | What | Status |
|---|---|---|
| 1 | Types `src/types/parents.ts` (model, Part 2–4 placeholders, view models) | Done |
| 2 | Engine `src/lib/parents/` (phone, families, contacts, duplicates, engagement) + 21 tests | Done |
| 3 | Store `parentsStore`, service `parentsService`, hooks `useParents`; every module migrated | Done |
| 4 | Permissions, roles, route guard, sidebar (PEOPLE group), routes, command palette | Done |
| 5 | Overview `/parents` | Done |
| 6 | All Parents `/parents/list` | Done |
| 7 | Motion (existing Stagger / CountUp / chart grow-in), COMPONENTS.md, this file, checks | Done |

### Seed (per school, from that school's students)

| School | Guardians | Families | Duplicate pairs | No verified phone | Parent app accounts |
|---|---|---|---|---|---|
| Sunrise | 1,960 | 1,090 | 35 | 60 | 1,402 (71.5%) |
| Himalayan | 662 | 368 | 12 | 20 | 355 |
| Everest | 251 | 140 | 4 | 8 | 135 |

About 39% of Sunrise parents prefer Nepali. Tags: PTA member, Staff parent, Scholarship family. A few links carry a
restricted-custody legal note (visible only with `parents.sensitive.view`).

### Consumers moved onto the parents store

| Module | File | Now reads |
|---|---|---|
| Students | `services/student/directory.ts` | father/mother names, main guardian name, relation and phone |
| Students | `services/student/mockSource.ts` | guardians on profiles and lists; create / edit / import write links (`syncStudentGuardians`); delete removes links; sibling key |
| Communication | `services/commStore.ts`, `lib/communication/audience.ts` | parent contacts are guardians (secondary guardians reachable by name, not by broadcasts); bad numbers = unverified phones |
| Users & Access | `services/accessStore.ts`, `mocks/access.ts` | `guardianRecords()`, account `linkedRecord` = guardian id, second parent's name / phone |
| Finance | `services/financeStore.ts`, `mocks/finance.ts` | payer from the main guardian; sibling discount order = child's place in the family |
| Attendance | `services/attendanceService.ts` | absence alerts go to the main guardian's phone |
| Academics / Exams | `academicsService`, `academicsFacts`, `academicsLearningService`, `examService`, `mocks/exams` | sibling key = family id |

### Permissions

`parents.view/create/edit/delete/export` plus `parents.contacts.view`, `parents.sensitive.view`, `parents.merge`,
`parents.meetings.manage`, `parents.consents.manage`, `parents.pickup.manage`, `parents.requests.manage`,
`parents.committees.manage`.

- School Admin, Principal: everything.
- Class teacher: their class's parents, phones masked, notes (class-teacher visibility) and meetings.
- Accountant: view and export (family fees).

### Notes and open points

- **Families with dues shows 303, not 312.** It is computed from Finance's real defaulters grouped by family, so it
  stays true when fees change. Forcing 312 would need a change to the finance seed; left as is.
- Link requests (7), pending consents (214) and overdue requests (3) are fixed figures, scaled by school size, until
  Parts 2–4 add those stores.
- `/parents/:id`, `/parents/new`, `/parents/:id/edit` and the Families, Links, Meetings, Consents, Pickup, Requests,
  Engagement and Committees pages show "Coming next". Rows open a quick-view drawer instead.
- The old server-backed pages (`routes/ParentsPage`, `ParentDetailsPage`, `ParentFormPage`, `api/parents.ts`) are
  no longer routed. The profile and form are rebuilt in Part 2; `api/parents.ts` stays as the future server source.
- Parent import shows a notice; parents still arrive with their children through Students › Bulk Import.
- Plans have no "parents" module; `/parents` follows the "students" plan module.
- Not browser-checked: signed in as a class teacher (the masking and scope are covered by the service code paths and
  the permission tables).

## Part 2: profile, form, families, links & duplicates (next)
## Part 3: meetings, consents, pickup & safety
## Part 4: requests, app & engagement, PTA & committees

## Part 6 of 6: visits, volunteers, financial aid, app preview (frontend only)

Built on its own: Parts 2–5 have not been built yet (only Part 1 exists). Agreed beforehand: build what stands
alone and log what needs the missing parts.

### Pages

| Page | Route | Permission | Status |
|---|---|---|---|
| Overview | `/parents` | parents.view | Part 1; now also lists appointment requests, aid waiting for approval, open shifts |
| All Parents | `/parents/list` | parents.view | Part 1 |
| Visits & Appointments | `/parents/visits` (`?tab=appointments\|visitors\|availability`, `?a=<id>`) | parents.visits.manage | Done |
| Volunteers & Skills | `/parents/volunteers` (`?tab=volunteers\|shifts\|skills`) | parents.volunteers.manage | Done |
| Financial Aid | `/parents/aid` (`?tab=submitted\|review\|info\|decided\|all`, `?rules=1`) | parents.aid.review | Done |
| Aid application | `/parents/aid/:id` | parents.aid.review | Done |
| Parent App Preview | `/parents/app-preview` (`?parent=<guardianId>&screen=…`) | parents.view | Done |
| Families, Links, Meetings, Consents, Pickup, Requests, Engagement, Committees, profile, new, edit | `/parents/…` | — | "Coming next" (Parts 2–5) |

### Step by step

| Step | Status | Notes |
|---|---|---|
| 1. Data and engine | Done | Types in `types/parents.ts`; `lib/parents/appointments.ts`, `volunteers.ts`, `aid.ts` with tests; store `parentToolsStore`, service `parentToolsService`, hooks `useParentTools` |
| 2. Visits & Appointments | Done | KPIs 8 / 27 / 4 / 3; week grid (drag to move, checked against hours, leave days, daily maximum and clashes); requests (Confirm / Suggest / Decline); drawer (Check in → visitor entry, Complete with outcome, No-show, Cancel with message, follow-ups); visitor log with A5 pass and QR; availability editor |
| 3. Volunteers & Skills | Done | KPIs 146 / 1,280 / 9 / 38; table with skill filter, thank-you message and certificates; shifts by event with needed vs assigned, auto-match preview, ask, check-in and close; skills with parents per skill and "Invite to an event" |
| 4. Financial Aid | Done | KPIs 64 / 9 / 38 / Rs 8,40,000 of Rs 12,00,000; tabs and filters; detail with editable rubric, family, budget impact; recommend → approve by a second person; approval previews the invoice change, creates the Fees concession and tells the family; Needs info with checklist; Aid Rules drawer |
| 5. Parent App Preview | Done | Parent search; feature flags with their source (Role Preferences); large phone with 7 screens; "What's hidden and why". "Open full view as this parent" reuses Users & Access › View as (needs users.edit and the 2-step code) |
| 6. Wiring | Done, except what is blocked below | Routes and sidebar; command palette (appointments, today's visitors, volunteers, aid applications, permission-aware); reports; Communication audiences; notifications; help articles |
| 7. Verification | Done | See below |

### Wiring

- **Notifications** (`lib/notifications/rules.ts`, module "parents"): appointment requested (to staff who manage
  visits), appointment reminder (to the host, today / tomorrow), visitor arrived (to the host), volunteer shift (to the
  parents asked), aid waiting for approval (to approvers; can't be muted).
- **Messages to families** go through `toPeople` (the outbox): confirmations, suggestions, cancellations, reminders,
  meeting summaries, shift requests, thank-yous, aid decisions and "needs info" checklists.
- **Communication audiences:** All volunteers, Volunteers · <skill>, Aid recipients (internal, only offered to people
  with parents.aid.review), Parents with appointments tomorrow.
- **Reports:** Visitor Log (daily), Appointments Summary (monthly), Volunteer Hours and Aid Decisions & Budget
  (year-end), Contact Verification Status (anytime).
- **Audit:** every write records module "parents" (aid also records Fees through `grantAidConcession`); opening an aid
  application and the app preview are logged as views.
- **Permissions:** parents.visits.manage (Principal, School Admin, Accountant, Staff), parents.volunteers.manage,
  parents.aid.review (Accountant), parents.aid.approve (Principal). Aid permissions are marked sensitive; household
  income shows only with parents.sensitive.view or parents.aid.approve.

### Blocked (needs Parts 2–5) or left out

- **Parent Profile tabs** (Appointments, Volunteering, Aid on the profile): Part 2 (profile) doesn't exist.
- **Documents & Verification, Onboarding**, the **Document Expiry** and **Onboarding Status** reports and the
  "documents expiring" notification: Part 5.
- **Gate-pass reuse** for the visitor pass: Part 3 (pickup & safety). The visitor log prints its own pass slip.
- **Consents in the app preview:** Part 3; the preview lists none yet.
- **Requests from the requests module:** Part 4; appointment requests come from the parent app instead.
- **Staff leave and timetable in availability:** leave isn't joined yet; class teachers' hours are set after lessons.
- **The 21-page check:** only the 7 pages that exist could be checked.
- Seeded approved aid has no concession in Fees (it was "decided before linking"); only new approvals create one.

### Verification (26 Nov 2025 demo clock, Sunrise, principal)

- Type-check clean; lint clean across `src`; `vitest run src`: 460 passed, 15 skipped (44 files).
- Engine tests in `lib/parents/__tests__` (appointments, volunteers, aid); Communication parent-group audience test.
- Isolation (`tenancy.isolation.test.ts › parent tools`): another school can't read or change appointments, visitors
  or aid; the person who recommends can't approve; a second person's approval creates an active Fees concession.
- Browser (Playwright): every new page at 390, 1280, 1440 and 1920 px with no sideways scroll and no console errors.
- End-to-end flows, all passing:
  1. Book with the office → Check in → Complete with outcome → the parent shows in the Visitor Log as "Appointment".
  2. Confirm a parent-app request → requests waiting 4 → 3.
  3. New visitor → pass printed → Check out.
  4. Auto-match preview → ask 20 parents → open shifts 9 → 0; thank-you to two volunteers.
  5. Aid: Start review → Recommend → the same person is not offered Approve ("A second person has to approve").
  6. App preview: find a parent → Home, Fees, Results, Messages, Events screens → "What's hidden and why".
- Fixed during checks: overlapping appointments now share the slot side by side; the calendar has the full width
  below 1600 px with requests underneath; reminder notifications say "Today" or "Tomorrow" correctly and show
  formatted dates; finished volunteer events sort last.

## Meetings (`/parents/meetings`) — done

- Types `types/meetings.ts`; service `services/meetingsService.ts` (tenant store, 300–600 ms mock delay, audited writes):
  overview (KPIs, PTM day, requests, follow-ups, ✨ assistant), list by day / week, detail, staff for a child, suggested
  times from free slots, create, reschedule, cancel, no-show, confirm request, remind, notes, summary, follow-ups, settings.
- Sunrise seed: 8 meetings today (3 online, 5 in person, 10:15 live), 27 this week, 4 requests, 5 follow-ups; PTM day
  from the school calendar event.
- Page + Schedule panel + Meeting Details panel (Brief / Notes / Summary) + Settings panel; mock AI in `aiService`.
- Checked: type-check, lint, tests; browser flows (open, notes, summary send, confirm, remind, schedule from ✨, validation,
  settings, phone width) with no console errors.

## Removed pages (on request)

Families, Consents, Pickup & Safety, Requests, App & Engagement, PTA & Committees and Parent App Preview were removed:
routes, sidebar items, the App Preview page and its service / hook, and their help article. Old links to them
redirect to `/parents`. Links on the Overview that pointed at them were taken out (the "families" chip, the engagement
and families card arrows, the consent / overdue-request attention rows and the consent / PTA "upcoming" items). The
placeholder types for consents, pickup, requests and committees are gone; `PhonePreview` lost its `size="lg"` option.
Meetings, Links & Duplicates, Visits & Appointments, Volunteers & Skills and Financial Aid stay. Anything above that
mentions the removed pages (Part 6 step 5, the 7-screen preview flow) is history only.
