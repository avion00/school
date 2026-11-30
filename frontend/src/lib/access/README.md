# Access model

Plain TypeScript: no React, no browser APIs.

**Frontend checks are for user experience only.** Hiding a button or a page
does not protect anything. The backend must enforce the same permissions, data
scopes and security rules on every request. This model is written so it can be
shared with (or ported to) the server.

| File | What it holds |
|---|---|
| `permissions.ts` | Modules × actions, plain-language labels, `sensitive` flags |
| `roles.ts` | Built-in roles (locked, with fixed permissions), copying, change rules |
| `scope.ts` | Data scopes (all, classes taught, own class, own subjects, own record, own children) and field visibility |
| `evaluate.ts` | `can()`, `filterByScope()`, role union, temporary roles, blocked accounts |
| `security.ts` | Passwords, lockout, session timeout, allowed hours, 2-step, security score |
| `routes.ts` | What each page needs |
| `legacy.ts` | The backend's older permission codes mapped onto this model |

In the app:

- The current user lives in `services/accessSession.ts` (services read it to filter data).
- React code uses `useCurrentUser()`, `useCan()`, `<Can>` and `<RequirePermission>` from `components/access`.
- Role definitions can change at runtime, so pass the session's role list (`options.roles`).
