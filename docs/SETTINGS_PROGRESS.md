# Settings module: progress

Restart rule: continue from the first row that is not ✅.

## Baseline (before any change)
type-check ✅ · lint ✅ · tests 251 passed, 15 skipped

## Plan

**Reuse / extend:** SettingsLayout (grouped nav, nav search slot), PageHeader, Card, KpiCard, StatGroup, SegmentedControl,
FilterBar, DataTable, FormField, Input, Textarea, PremiumSelect, DateInput, TimeSelect, DayPills, Switch, NumberStepper,
PhoneInput, PhotoUpload, FileDropzone, Stepper, ConfirmDialog, Drawer, UnsavedChangesBar, Timeline, StatusChip, EmptyState,
PageSkeleton, PhonePreview, Letterhead, IdCard, ReportCard, ReceiptDocument, RuleToggleRow, ColorSwatchPicker, RingChart,
auditService, access model + `withTwoStep`, exportTable.

**New components:** SettingRow, SourceBadge, SettingsSearch, ColorPicker, FormatPreviewStrip, ThemePreview,
ChecklistProgress, SecretField, ConnectionStatus.

**New code:** `lib/settings/` (schema, resolve, validate, diff, search, calendar), `lib/format/` (single formatter source),
`types/settings.ts`, `mocks/settings.ts`, `services/settingsStore|settingsService|…`, `hooks/settings/`,
`routes/settings/*`, `components/settings/module/*`.

**Decisions**
- Dependencies added: `@fontsource/mukta`, `@fontsource/hind`, `@fontsource-variable/noto-sans-devanagari` (self-hosted fonts).
- AD↔BS: embedded month-length table (BS 2070–2095), no runtime dependency. 2070–2090 match `nepali-date-converter`;
  2091–2095 are projected. Verify against an official calendar.
- With `VITE_USE_MOCKS=false` the old server-backed settings screens stay in place (same pattern as Users & Access).

## Batches
| Batch | Section | Status | Notes |
|---|---|---|---|
| A | Engine, formatters, store, permissions, routes, home, layout, search | ✅ | lint, tsc, 290 tests |
| B | Profile, Security, Notifications, Preferences | ✅ | lint, tsc |
| C | Setup, School Profile, Regional, Appearance | ✅ | lint, tsc, tests; branding wired early |
| D | Academic + Rollover, Role Preferences | ✅ | lint, tsc, tests |
| E | Messaging, Integrations, Modules, Data, History, System | ✅ | lint, tsc, 292 tests; maintenance guard in the shell |
| F | Wiring, migration, automation, cleanup | ✅ | lint, tsc, all test files pass |
| G | Final verification, docs | ✅ | lint, tsc, 292 tests (15 skipped), production build; results below |

## Migrated call sites

**Formatting** (`lib/format/` is the only formatter; 176 files import it, about 685 calls)
- 100 inline `toLocale…` calls in 75 files replaced (syntax-aware codemod; the 2 server keys and the invoice
  billing period stay English on purpose).
- `formatMoney` moved from `lib/finance/money` in 42 files; old `lib/format.ts` replaced by the library.
- Module helpers now delegate: `attendance/meta`, `students/meta`, `teachers/meta`, `exams/meta`, `reports/meta`,
  `communication/meta`, `lib/finance/calendar`, `lib/attendance`, `lib/teachers`, `lib/reports/periods|filters`,
  CalendarStrip, MonthCalendar, SessionTimeline, HolidayList, ReportCard, attendance / report services.
- Fixed "Rs" / "NPR" text replaced with the currency setting in 19 files; SMS template previews follow it too.
- Printed digits (English / Nepali): `PrintSheet`.

**Branding** (49 files): sidebar, sign-in page, browser tab and icon, letterhead, receipts, invoices, report cards,
certificates, ID cards, routines, seat plans, paper watermark, calendar print, notice board, parent phone
previews, SMS sender ID and sign-offs, calendar feed. `config/branding.ts` removed; `schoolProfileService` is a
wrapper over the settings store.

**Academic year / terms:** Finance (fee structure, billing months, yearly fees), Exams (session after a rollover),
Reports (terms, session start), Teachers (term names), Communication › Holidays (years and dates), Timetable hub,
Student promotion years. Working days and school hours stay in Attendance Rules (display only in Settings).

**Fiscal year:** receipt / invoice numbers and certificate serials use Regional › fiscal year start. Finance's own
"fiscal year" and "AD / BS month names" settings were removed.

**Messaging:** quiet hours, emergency override, SMS fallback delay (and the matching automation), default channels
and language, sender name / ID, low-credit alert, personal channel choices and quiet hours.

**Theme:** `ThemeProvider` reads the store (school → role → person). The dev panel's colour / font / size controls
were removed as redundant; its light / dark switch writes the person's preference. Colours and font can be set per
school or role, not per person.

**Role preferences:** dashboard widgets, landing page, personalisation controls, parent / student feature flags.

**Security:** password rules, lockout and 2-step requirements are read from Users & Access (no second store).

**Maintenance mode:** guard and banner in the app shell.

**Added during verification:** exports (payments, expenses, users, security activity, exam schedule, report
date columns), times on class routine, exam schedule, marks entry and portal timetables, the payments date
range, and the school logo on admit cards.

## Verification results

Browser = Playwright on the dev server in mock mode, sign-in stubbed (no backend). Service = temporary
Vitest checks against the services (13/13 passed, then removed).

| Check | Result | How |
|---|---|---|
| Logo and name: sidebar, tab, sign-in, receipt, report card, certificate, ID card, admit card, report print sheet, parent phone preview | ✅ | Browser |
| BS / Both: attendance register, receipts, exam routine, calendar, CSV export, printouts; Nepali print digits | ✅ | Browser |
| Rs ↔ NPR and lakh ↔ international: preview, Finance, Reports, revert | ✅ | Browser; formatter unit tests. Charts and the SMS template preview were not asserted separately |
| Colour, font (Devanagari), size, density apply at once; contrast warning; Nepali text | ✅ | Browser |
| Teacher sees allowed preferences with source badges; Parent does not | ✅ | Browser |
| Role home page and dashboard widgets | ✅ | Browser |
| Password rules, other sessions signed out, 2-step and recovery codes, audit | ✅ | Service (not clicked through in the browser) |
| Rollover: preview, confirm, new-year checklist | ✅ | Browser |
| Rollover run twice makes no duplicates; old year archived, copies made | ✅ | Service |
| Integrations: test success / failure, 2-step reveal, Accountant sees payments only | ✅ | Browser |
| Secrets never stored, logged or backed up | ✅ | Service |
| Backup, then restore with typed name and 2-step | ✅ | Browser; identical data by service check |
| History revert restores the format | ✅ | Browser |
| Maintenance mode: screen for others, banner for admin | ✅ | Browser |
| Search: logo, date format, SMS, password, font | ✅ | Browser |
| Section visibility per role | ✅ | Browser (Accountant, Teacher, Parent); Principal by service check |
| Phone layout, 4 settings pages: no sideways scroll | ✅ | Browser |
| 17 settings pages and 28 other pages: no crash, no console errors | ✅ | Browser |
| Lint, type-check, unit tests, production build | ✅ | 292 passed, 15 skipped |
| Playwright e2e suite (`npm run e2e`) | not run | Needs the seeded Django backend |
| Server mode (`VITE_USE_MOCKS=false`) | not run | Keeps the old settings screens |

**Fixed during verification:** internal settings showing in search; dropdowns opening behind rows; narrow
search box; collapsed status colours showing; a React warning on Role Preferences; long amounts spilling out
of KPI cards; history cards overlapping on phones; "Room Room" on admit cards; a timetable test that failed
when the next Friday was a special day.

## Open before real use
- Check the projected BS years 2091–2095 against an official calendar.
- Integrations hold placeholders only; secrets belong on the backend (see the root README).
- Backup file contents last only for the browser session in mock mode.
