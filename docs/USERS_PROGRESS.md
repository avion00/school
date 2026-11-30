# Users & Access: progress

Baseline before the work: type check ✓ · lint ✓ · 225 tests passed, 15 skipped. The repo has no commits.

Decisions
- No images: pages copy the layout of the referenced pages, built with existing components.
- `lib/access/` is the one permission model. `lib/auth.hasPermission` maps the old backend codes onto it.
- Demo "today" is 26 Nov 2025 (same as Finance and Communication).
- 30 sections exist, so 36 class teachers = 30 from teacher records + 6 co-class teachers.
- No staff module exists, so staff records live in `mocks/access.ts`.
- Dev "current user" replaces the Finance role switcher; the finance role is derived from the user.
- Roles add up: the "Class Teacher 8A" demo user also teaches 2C, so they see both (Class Teacher alone: 8A only).
- Demo data: Rohan Thapa (7A) is Aarav's brother; one guardian phone number is one parent (also in Communication).
- With demo data, Settings › Users / Roles / Access Control redirect to Users & Access.
- `lib/__tests__/format.test.ts` (navigation) now filters the sidebar by page access instead of old codes.

| Batch | Page / part | Status |
|---|---|---|
| 1 | Read, plan | done |
| A | Tokens, types, lib + tests, auditService, mocks, services, hooks, auth, dev switcher, routes, sidebar | done (types ✓, lint ✓, tests ✓) |
| B | Users list, User details | done (types ✓, lint ✓) |
| C | Add & invite users, automation rules | done (types ✓, lint ✓, tests ✓) |
| D | Roles & Permissions, Security & Activity | done (types ✓, lint ✓) |
| E | Enforcement across modules, mock-user checks, visual pass | done (types ✓, lint ✓, 251 tests ✓, browser checks ✓) |

## Checked in the browser (Chromium, sign-in stubbed)
- All six demo users on 21 pages: sidebar, page access, buttons and data; no console errors.
- Main flows: bulk actions, 2-step, role staging, view-as, matrix keyboard and save, compare, new and delete role,
  alerts, rules, sessions, three ways to add users, login sheet, parent and class-teacher limits, phone width, dark theme.

## Open issues
- Server-backed pages (Classes, Subjects, Parents, Notices, Messages, Billing, Settings forms, My Profile) are hidden or
  guarded by permission, but their data is not narrowed for demo users; My Profile shows the real signed-in account.
- Data narrowing covers Students, Attendance, Exams (marks, results, report cards, papers, class tests), dashboard
  counts and profiles. Hub-level aggregates (dashboard weekly chart, exam hub figures) are still school-wide.
- Mock services refuse unauthorised writes in Users & Access, attendance registers, marks and students only.
- Button gating was applied from a scan of the staff pages; not every action was clicked for every role.
- Automation for class teachers and guardians runs from the mock Teacher and Student modules only.
- `recordSignIn` (lockout, new-device and hours alerts) has no screen: the server would call it.
- The two demo lockouts end about 10–15 minutes after the app loads (15-minute rule on the demo clock).
- Not checked: real phones, a real printer, a screen reader, the Playwright suite that needs the Django backend.
