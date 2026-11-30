# School Management SaaS

A modern, multi-tenant school management platform. This repository implements the
blueprints in [`docs/BLUEPRINT-PREMIUM.md`](docs/BLUEPRINT-PREMIUM.md) (commercial/SaaS layer)
and the core `school.md` spec.

> **Status: core school operations complete on the backend.** Multi-tenant data model,
> RBAC (roles, permissions, per-user overrides, class-scoped access), JWT-over-HttpOnly-cookie
> auth, audit logging with field diffs, and these modules:
>
> - **Academics**: years, classes (medium/shift/rooms), sections with capacity, subjects
>   with marking schemes, per-year curriculum, syllabus units
> - **Students & guardians**: several guardians per student, lifecycle history
>   (status changes, promotions), CSV export
> - **Teachers**: profiles, class assignments, staff attendance
> - **Attendance**: holiday calendar, edit window, registers, monthly sheets, reports
> - **Exams**: schedule with clash detection, component marks, results engine (grade,
>   GPA, ranks), report cards, admit cards
> - **Fees**: bulk billing, two-person discount approval, overdue tracking, ledger, reports
> - **Portals**: students (`/me/…`), parents (`/me/children/…`), teachers (`/me/teacher/…`)
>
> Every module is tenant-isolated, RBAC-guarded, soft-deleted and audit-logged through the
> shared `TenantModelViewSet`. Remaining work is tracked in
> [`docs/BACKEND-ROADMAP.md`](docs/BACKEND-ROADMAP.md).

## Tech Stack

| Layer | Choice |
|---|---|
| Backend | Django 5.2 + Django REST Framework |
| Auth | SimpleJWT in HttpOnly cookies, refresh rotation + blacklist, Argon2 hashing |
| HTTP serving | `runserver` in dev; gunicorn (workers × threads) in production |
| Realtime | Django Channels + Daphne, a separate service in production (in-memory layer in dev; Redis via `REDIS_URL` in production) |
| DB | SQLite by default (dev); PostgreSQL-ready via `DATABASE_URL` |
| API docs | drf-spectacular (OpenAPI 3 + Swagger UI) |
| Frontend | React 18 + Vite + TypeScript (TSX), React Router, TanStack Query |
| UI | Tailwind CSS + shadcn/ui components |

## Repository Layout

```
backend/                 Django project
  config/settings/       base / dev / prod settings
  apps/
    core/                base model mixins, tenant scoping, middleware, permissions
    accounts/            Organization / School / Branch + custom User + auth API
    rbac/                Permission / Role / assignments + permission resolution
    audit/               append-only AuditLog + record_audit()
    academics/ students/ guardians/ teachers/ attendance/ exams/ fees/
                         domain modules (models, serializers, views, services)
    portal/              student / parent / teacher self-service endpoints
    reports/             dashboard aggregates
  tests/                 pytest suite (two-tenant fixtures)
frontend/                React + Vite SPA
  src/
    lib/                 api client (axios+refresh), auth provider
    components/ui/        shadcn/ui components
    routes/              LoginPage, DashboardPage
```

## Prerequisites

- Python 3.12–3.14 (3.13 is what CI and Docker use; 3.15 can't yet build `autobahn`, a Channels dependency) and Node 18+ (tested on Node 22)
- PostgreSQL optional (SQLite is the default for local dev)

One virtualenv per machine, always at `backend/.venv` (it is git-ignored). A virtualenv made in
WSL can't be used from Windows and vice versa; run the project natively (see `dev.ps1`).

## Backend — run

```bash
cd backend
py -3.13 -m venv .venv                                              # Windows (python3 -m venv .venv elsewhere)
.venv/Scripts/python.exe -m pip install -r requirements/dev.txt     # Windows
# source .venv/bin/activate && pip install -r requirements/dev.txt  # macOS/Linux

cp .env.example .env            # adjust if needed (SQLite works out of the box)
python manage.py migrate
python manage.py seed_demo      # demo org, roles, users
python manage.py seed_rich      # optional: ~60 students, invoices, attendance, marks
python manage.py seed_exams     # optional: grade scale, exam rooms, paper timetable
python manage.py seed_finance   # optional: fee structures, vendors, expenses, payroll
python manage.py runserver 127.0.0.1:8000
```

Background jobs run in the `scheduler` container in production (`python manage.py run_scheduler`:
scheduled notices and emails every minute; overdue invoices, late fees, orphaned uploads and
expired tokens nightly). Locally, run everything once with `python manage.py run_scheduler --once`.

### Tests and lint
```bash
pip install -r requirements/dev.txt
pytest                      # uses config.settings.test (in-memory SQLite)
ruff check .
python manage.py spectacular --validate --fail-on-warn --file /dev/null   # OpenAPI health
```

API base: `http://127.0.0.1:8000/api/v1/` · Swagger: `http://127.0.0.1:8000/api/docs/`
· Messaging WebSocket: `ws://127.0.0.1:8000/ws/messaging/` (`runserver` serves ASGI via Daphne)
· Django admin: `http://127.0.0.1:8000/admin/`

### Use PostgreSQL instead of SQLite
Set in `backend/.env`:
```
DATABASE_URL=postgres://user:password@localhost:5432/school_saas
```

## Frontend — run

```bash
cd frontend
npm install
npm run dev        # http://127.0.0.1:5173
```

`frontend/.env` points the SPA at the API (`VITE_API_URL=http://127.0.0.1:8000/api/v1`).

### Checks
```bash
npm run lint         # ESLint (zero warnings allowed)
npm run typecheck    # TypeScript
npm test             # unit tests (Vitest)
npm run e2e          # browser tests (Playwright) against a seeded backend; see playwright.config.ts
```
The browser tests open every screen for every role and walk the core journeys (sign-in, the
students list, billing a student and recording a payment, the parent portal, a page that fails
to load). They need a backend with `seed_demo` + `seed_rich` data; CI starts one itself.


## Demo accounts

All demo passwords: `Passw0rd!2024`

| Email | Role | Scope |
|---|---|---|
| `principal@demo.school` | Principal (all permissions) | Greenwood Group |
| `teacher@demo.school` | Teacher (subset) | Greenwood High |
| `accountant@demo.school` | Accountant (fees) | Greenwood High |
| `student@demo.school` | Student portal (Liam Smith) | Greenwood Group |
| `parent@demo.school` | Parent portal (Robert Smith: Liam, Noah) | Greenwood Group |
| `admin@platform.test` | Platform admin (superuser) | all tenants |

Create your own superuser: `python manage.py createsuperuser`.

## Auth flow

1. `POST /api/v1/auth/login/` → sets `access_token` (15 min) + `refresh_token` (7 d)
   HttpOnly cookies, returns the user with resolved roles + permissions.
2. The SPA reads the session via `GET /api/v1/auth/me/`.
3. On a 401, the axios interceptor calls `POST /api/v1/auth/refresh/` once and replays
   the request (refresh tokens rotate and old ones are blacklisted).
4. `POST /api/v1/auth/logout/` blacklists the refresh token and clears cookies.

## Production

Deploy with Docker Compose on one Linux server. See [docs/DEPLOY.md](docs/DEPLOY.md) for setup, the
customer bootstrap (`bootstrap_school`), backups and restore, and the go-live checklist.

## Security notes (current foundation)

- Passwords hashed with **Argon2**; JWTs in **HttpOnly** cookies (not localStorage).
- Permission checks enforced **server-side** (RBAC); the SPA only hides/shows UI.
- Tenant scoping via `organization` on records; **PostgreSQL Row-Level Security** is
  the planned hardening layer (see `docs/BLUEPRINT-PREMIUM.md` §1.1) once on Postgres.
- **Several schools per organization** (`apps/core/tenancy.py`): a role can be bound to
  one school, and then grants its permissions only there. Records carry their school
  (inherited from their parent: an invoice from its student, a section from its class),
  and every tenant query is narrowed to the schools the user may see, automatically, in
  generic and hand-written views alike. Staff with several schools pick one in the header
  (`X-School-ID`). Each school has its own timezone, which decides "today".
- **Sign-in protection without lockout** (`apps/accounts/login_guard.py`): failures are
  counted per device and network, not per account, so nobody can lock a colleague out;
  browsers that signed in before keep working during an attack; unknown and known emails
  get identical answers (no account enumeration).
- CSRF is enforced on cookie-authenticated writes; signing out a device closes its live
  WebSocket too.
- `prod.py` enables HSTS, SSL redirect, secure cookies, and security headers.
- `npm audit` reports advisories in dev-only tooling (Vite/esbuild) — not shipped to
  production; review before a release.

## Secrets and integrations

**Payment, SMS, email and device secrets must be stored and used only on the backend.** The Settings ›
Integrations screens currently run on mock data: the frontend holds placeholder values in memory
(`frontend/src/services/secretVault.ts`) so that masking, the 2-step reveal and the audit trail can be
tried out. Do not type real keys into them. When the real API is added:

- the server stores secrets encrypted and calls the gateways itself; the browser never receives a saved
  secret, only whether one is set and a masked hint;
- revealing or replacing a secret is checked on the server (permission and 2-step);
- logs, the audit trail and backups record that a key changed, never its value;
- never put a secret in a `VITE_*` variable: those are compiled into the public bundle.

## Next modules (roadmap)

Per `docs/BLUEPRINT-PREMIUM.md` §10: SaaS billing + entitlements → Students/Academics →
Attendance → Admissions + CRM → Online payments → Exams → Integrations.

