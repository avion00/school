# Unified login & automatic credentials — progress

Frontend only, mock data. Paths are under `frontend/src/`. Component notes: `frontend/COMPONENTS.md` ›
Sign-in and credentials.

## Status (2026-11-30): all batches done
| Batch | Status | Contents |
|---|---|---|
| 1 `lib/auth/` + tests | done | identifiers, usernames, index, password, lockout, OTP, temp password, slips, first-login (19 tests) |
| 2 Account store + `authService` | done | `services/auth/*`, `services/authService.ts` |
| 3 One account, one school | done | school code / choose / switch / `?school=` removed; new usernames; two new security rules; suspended demo school |
| 4 Login UI | done | `/login`, 2-step, first login, `/forgot-password`, welcome, session expiry, idle sign-out |
| 5 Credentials UI | done | card, slips, issued host, user details, platform admin accounts, self-service (school and platform) |
| 6 Dev panel, docs, verification | done | quick sign-in, reset to dev defaults |

Checks: type-check ✓ · lint ✓ · vitest 390 passed, 15 skipped · production build ✓ · browser walk-through of the
verification list in Chromium, no console errors or warnings.

## Trying it
Open the dev panel › Quick sign-in. Demo password `School@2026`. 2-step and reset codes appear in a toast.
Special cases: locked, first sign-in, 2-step, phone shared by two schools (`9841000001`), disabled, suspended school.

## Decisions
- School accounts stay the school's `User` records; passwords, lock state and sign-in changes are a
  persisted overlay (`sms:platform:accounts`) so they survive reloads.
- The old sign-in page is kept only for the server mode (`VITE_MOCK_AUTH=false`), as is the header
  school switcher the existing backend uses. Neither appears with demo sign-in.
- SMS and email never contain a password: they carry the username and the sign-in address. Passwords appear
  once, on screen and on printed slips.
- A student's phone is a guardian's, so it is not a login for the student; a student without an email is told to
  contact the school office to reset a password.
- Platform staff manage a school's School Admin / Principal accounts only (permission `platform.schools.edit`).
- "Username already used" is checked across every school; the first check builds every demo school (a second or
  two, once).

## Limits of the mock
- Nothing here is security: the hash is a placeholder, codes are made in the browser, the console's and the
  school's sensitive-action dialog accept any 6 digits. The server must do all of it.
- Demo records live in memory: accounts and schools made in a session don't all survive a reload (schools and
  changed sign-in details do; new users in a school don't).
- No codes are delivered outside development, so a production build of the demo can't finish 2-step or
  forgot-password.

## Left over from the tenancy task
`docs/TENANCY.md`, the tenancy section of `COMPONENTS.md` and a final `TENANCY_PROGRESS.md` update were not written.
