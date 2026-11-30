# Multi-tenancy progress

Resume from here. All paths are under `frontend/` unless noted.

## Baseline (before any change, 2026-11-30)
`npm run typecheck` ✓ · `npm run lint` ✓ · `vitest` 334 passed, 15 skipped.
The repo has no commits; a copy of the original `src/` is in the session scratchpad.

## Findings that shape the work
- A Django backend exists (`backend/`) although the task says there is none. It is untouched.
  Real-API mode (`VITE_USE_MOCKS=false`) keeps its behaviour; tenancy is built for mock mode.
- Mock mode used to sign in against that backend; it now uses mock identities.
- Mock mode uses the staff frame for every school role, narrowed by permission (the
  parent / student / teacher portals call the server).

## Design decisions
1. Ambient, scoped tenant: `withTenant` / `getTenantClient`. `mockRequest` captures the school at
   call time. Other `await`s and timers use `captureSchool` / `bindTenant`.
2. One store helper (`lib/tenancy/tenantStore.ts`): `createTenantStore`, `tenantState`, `tenantMap`, `tenantSet`.
3. School id is prefixed into every query hash (`queryKeyHashFn`, main.tsx); hooks are not edited.
4. `scopedService` (services/tenantClient.ts) wraps each service: read/write by name, unknown = write.
5. Class/section ids (`c8-A`) are per-school natural keys; people and record ids are unique per school.
6. Role "super-admin" → "school-admin". Platform role is "platform-super-admin".

## Batches
| Batch | Status | Notes |
|---|---|---|
| 1 Plan | done | |
| A Tenancy core | done | types, context, stores, guard, sequences, storage, migration, modules |
| B Data layer + 3 schools | done | counts below; smoke test reads every module in 3 demo + 1 new school |
| C Identity, roles, rename, modules, limits | done | limit warning banners still to place |
| D Sign-in, routing, settings split | done | |
| E Support, audit, notifications, console, dev panel | in progress | dev panel + isolation check left |
| F Docs, tests, verification | todo | |

## Migrated stores / call sites
- Per-school state (28 modules): accessRequestService, accessSession, accessStore, attendanceService (3 slots),
  auditLogService, auditService (one hash chain per school), backupService, commStore, examService,
  financeStore, financeService (in-flight), accountService, dashboard, linkTokens, messagingService,
  notificationService, notificationStream, offlineQueue, recentRoutes, reportService, scheduleStore,
  searchService, secretVault, settingsStore, systemAutomation, teacherService, timetableService (4 slots),
  student/directory, student/mockSource.
- Services wrapped by `scopedService` (24); aiService, auditService, notificationService, searchService are internal.
- Mock generators seeded per school (13): students, teachers, attendance, timetable, exams, finance,
  communication, access, accessRoles, reports, settings, dashboard/*.
- Sequences (`nextSequence(schoolId, key)`): admission, employee, receipt:{FY}, invoice:{FY},
  certificate:{type}:{FY}, link-token.
- Storage keys now `sms:{schoolId}:{module}` / `sms:platform:{key}`.
