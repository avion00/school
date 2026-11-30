# Reports & Analytics: progress

Plan: `~/.claude/plans/pasted-content-id-d1e8-task-tranquil-glade-of-7dcd78d7-1877-46fa-ba8b-75071ac51162.md`.
Designs: `docs/reports-design/` (1 Overview, 2 Academics, 3 Library, 4 Mark Ledger, 5 Builder, 6 Certificates, 7 My Reports).
No design for the Students, Fees and Staff tabs: they follow the Overview / Academics layout.

Baseline before the work: type check ✓ · lint ✓ · 196 tests passed, 15 skipped. The repo has no commits.

Decisions
- Images give content and layout only; build with existing components.
- Real module data wins over image data (6 exam subjects, only First Terminal published).
- Exam mock seed tuned (Class 8A kept) so First Terminal gives 94.2% pass, GPA 3.12 everywhere.
- Module clocks differ (attendance real, finance 26 Nov 2025, exams 25 Nov 2025): see `lib/reports/periods.ts`.
- Sidebar: Reports & Analytics → Overview · Reports Library · My Reports (General group).

| Batch | Page / part | Status |
|---|---|---|
| 0 | Baseline, designs, this file | done |
| A | Tokens, types, lib + tests, registry (33 reports), services, hooks, routes, sidebar | done |
| B | Overview: Overview, Students, Academics, Fees, Staff | done |
| C | Reports Library, Run Report (Mark Ledger), exports, Letterhead | done |
| D | Custom builder, Certificates & Letters, My Reports | done |
| E | Unified schedules, one CSV writer, early-warning rules, module pages linked, visual and flow checks | done |

## Open issues
- Report cards (Exams) and receipts keep their own headers; only reports, `PrintTable` and certificates use `Letterhead`.
- Mock limits: fee bills per student start November 2025; staff check-ins cover recent weeks only.
- Saved, shared, downloaded and issued records are in memory (reset on reload), like the other mock stores.
- Not checked on a real printer or a real phone (Chromium print-to-PDF and emulated sizes only).
- The `e2e/` Playwright suite (needs the Django backend) was not run and has no Reports cases yet.
