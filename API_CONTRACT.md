# Subscription Panel – API Contract (for the backend developer)

The panel frontend currently talks to a local demo server (`demo/server.mjs`, port 8788). **That server is the reference implementation of this contract**: if the real backend behaves the same way, the panel works with no frontend changes. To check behaviour for any endpoint, read the matching block in `demo/server.mjs` and the tests in `tests/*.test.mjs` (53 tests describing the business rules).

Base URL is set with `NEXT_PUBLIC_API_URL` (e.g. `https://api.example.com/api`). Use HTTPS in production.

## Conventions
- JSON everywhere. Auth: `Authorization: Bearer <accessToken>` on every route except `/auth/login` and `/public/*`.
- Success: the resource or a plain array (no pagination envelope; list filters are query params matching field names, e.g. `/licences?status=Expired`).
- Errors: HTTP status plus `{ "detail": "message", "errors": { "field": ["message"] } }`.
  - 400 validation, 401 not signed in / session timed out, 403 no permission, 404, 409 conflict, 429 account locked.
- Permissions are per module (`companies, subscriptions, licences, billing, usage, notifications, admin, settings`), each with flags `view, create, edit, delete, manage`. Enforce them **on the server**; the UI only hides buttons.
- Dates `YYYY-MM-DD`; timestamps ISO 8601.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` | `{email,password}` → `{accessToken, user{...,permissions}, session{inactivity_minutes}}`. Lockout after N failures (429), IP rules and session policy come from `config/access-policy`, `config/session-policy`. |
| GET | `/auth/me` | current user + permissions |
| POST | `/auth/logout` | |
| POST | `/auth/change-password` | `{current_password,new_password}` – password policy enforced |

## Core resources (GET list/detail, POST, PATCH, DELETE unless noted)
- `/companies` – name, code (auto, immutable), email, alternate_email, phone, address, city, state, country, gst, cin, industry, status. Delete blocked if it has subscriptions/invoices.
- `/plans` – name, price, billing cycle, limits (users, projects, storage, API calls), modules[], active. Delete blocked while in use. Response includes `companies` count.
- `/subscriptions` – company, plan, start_date, months, limits overrides. `POST /subscriptions/:id/renew`. **Status is derived**: Active / Expiring (≤30 days) / Expired / Suspended.
- `/licences` – list/detail; `POST /licences/generate` `{company, subscription?, key options…, regenerate?}` (409 if a key already exists unless `regenerate:true`); `POST /licences/:id/suspend` (reason), `/reactivate`, `/resend`, `/regenerate`. Key format `VD-PM-XXXX-XXXX-XXXX`. Licence status derived: Awaiting activation / Activated / Suspended / Expired. Events history on each licence.
- `/invoices` – GST 18%, numbering from `payment-settings` prefix/start. `POST /invoices/:id/send` emails it. **Status derived from received payments**: Pending / Partial / Paid / Overdue.
- `/payments` – invoice, amount (>0, cannot exceed balance), mode, date, reference. PATCH to change status Received/Pending. No refunds, no reconciliation module (by design).
- `/usage` – per-company usage vs limits.
- `/admin-users` – plus `POST /admin-users/:id/reset-password`; `/roles` – permission matrix, Super Admin locked, name unique, delete blocked while assigned.
- `/activity-logs` – read only; the server must write an entry for every change and login (code, ip, browser/os, severity, before/after changes).
- `/settings` – `PUT` **merges** per section (do not replace whole sections).
- `POST /notifications/test-email`.

## Generic settings storage
- `GET/PUT /config/<name>` – single settings object (merged on PUT). Names in use: `licence-settings, notification-settings, payment-settings, session-policy, two-factor, access-policy, platform-branding, platform-preferences, platform-domain, platform-legal`.
- `GET/POST /store/<name>`, `GET/PATCH/DELETE /store/<name>/:id` – row lists. Names in use: `notification-templates, notifications (state), usage-history, report-schedules, payment-methods, email templates, ip-rules, …` – the exact list and seed rows are in `demo/seeds/*.mjs`.
- Not all stored settings are enforced yet in the demo (see "Known gaps"); the real backend should enforce them where noted in `demo/seeds`.

## Public licence API (called by the client's PMS software, no auth)
`POST /public/licence/validate` and `POST /public/licence/activate`
Body: `{ key, company_code?, hardware_id?, domain?, admin_name, admin_email, password }` (admin fields only for activate).
Always HTTP 200 with `{ valid:false, code, message }` on rejection. Codes: `INVALID_KEY, SUSPENDED, EXPIRED, KEY_EXPIRED, COMPANY_MISMATCH, HARDWARE_REQUIRED, DOMAIN_REQUIRED, HARDWARE_MISMATCH, DOMAIN_MISMATCH, IP_NOT_ALLOWED, LIMIT_REACHED`.
Success: `{ valid:true, company{name,code,email}, plan{name,modules}, limits{...}, valid_until }` (+ `activated:true, admin{name,email}` on activate). Activate increments the activation count, records the event and writes an activity log.

## Known gaps in the demo (decide with the product owner)
- Email delivery, OTP for 2FA: simulated.
- Not enforced: password expiry, force-password-change, access-policy rules, notification matrix/schedules.
- Not built (excluded or unspecified): refunds, payment verification, Reports module, Integrations / Backup / White-label settings.
