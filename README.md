# Subscription & Licence Management Panel

Admin panel for **Venturing Digitally** to run the subscription side of the Project Management Software (PMS): register client companies, assign plans, generate and email activation keys, control licences, and handle billing.

Built with Next.js 16 (App Router, JavaScript), React 19 and MUI 9.

> **Status:** frontend complete against a local in-memory demo API. It is not connected to a real backend yet. The demo API (`demo/server.mjs`) is also the reference for the real backend; see [API_CONTRACT.md](API_CONTRACT.md).

## What it does

| Area | Screens |
|---|---|
| Dashboard | KPIs, subscription trend, companies by plan, upcoming renewals |
| Companies | List, add/edit, company details (subscription, usage, billing, activity) |
| Subscriptions | Plans (create, edit, duplicate), assign subscription (3-step wizard), renewals and upgrade/downgrade suggestions |
| Licences & Activation | Generate activation key and delivery page, all/active/expired/suspended licences, activation history, licence settings |
| Billing & Payments | Billing dashboard, invoices (incl. drafts, reminders), payments (record, update status, history, receipts), payment settings |
| Usage & Limits | Usage dashboard, company usage, usage reports |
| Notifications | Dashboard, all notifications, settings, email templates (rich-text editor), scheduled reminders |
| Reports | Reports dashboard, subscription, revenue and licence reports (CSV export) |
| Admin & Access | Users, roles and permissions, company access, IP restrictions, login and session policy, two-factor, access policy, activity logs |
| Settings | Settings dashboard, company and platform, integrations, system configuration, data and maintenance, domain and white-label, API keys and webhooks, user defaults |

Refunds and payment verification/reconciliation are intentionally **not** part of this panel.

## How the licence flow works

1. An admin registers a company and assigns a plan (Companies, Subscriptions).
2. The panel generates a unique key (`VD-PM-XXXX-XXXX-XXXX`) and emails it to the company.
3. The client enters the key in the PMS. The PMS calls this system's public licence API (`POST /public/licence/validate`, then `/activate`).
4. The licence service checks the company, validity, licence status, bindings and activation limit, then activates, and the client creates their administrator account.
5. Afterwards the PMS re-checks the licence regularly. Suspending, expiring, renewing or upgrading here changes what the client can do.

## Quick start

Requires Node.js 20+.

```bash
npm install
npm run demo        # starts the demo API (port 8788) and the panel (port 5180)
```

Open <http://localhost:5180> and sign in with one of the demo accounts below.

To run the two parts separately:

```bash
npm run demo:api    # demo API on http://localhost:8788
npm run dev         # panel on http://localhost:5180
```

The demo API keeps everything in memory, so data resets when it restarts. `POST /__reset` on the API resets it without restarting.

### Demo accounts

| Email | Role |
|---|---|
| `admin@vd.demo` | Super Admin |
| `billing@vd.demo` | Billing |
| `support@vd.demo` | Support |
| `viewer@vd.demo` | Viewer (read-only) |

The shared demo password is the `DEMO_PASSWORD` constant at the top of `demo/server.mjs`. These accounts exist only in the demo API.

## Configuration

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Base URL of the backend API used by the browser | `http://localhost:8000/api` |

`.env.development` points `npm run dev` at the demo API. For a real backend create `.env.local` with `NEXT_PUBLIC_API_URL=https://your-api/api` (use HTTPS in production). See `.env.example`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Panel in development mode (port 5180) |
| `npm run build` / `npm start` | Production build and server |
| `npm run demo` | Demo API and panel together |
| `npm run demo:api` | Demo API only |
| `npm test` | Tests for the demo API business rules (Vitest) |
| `npm run lint` | ESLint |
| `npm run check` | Lint, tests and build |

## Project structure

```
src/
  app/(panel)/      all panel screens, one folder per sidebar area
  app/login/        sign-in page
  components/       shared UI (tables, pager, date range, forms, layout)
  config/nav.js     sidebar structure and permissions
  contexts/         authentication and permissions
  hooks/            useApi, useConfig, useStore
  lib/              formatting and alert helpers
  theme/            design tokens and MUI theme
demo/
  server.mjs        in-memory demo API (also the API contract)
  seeds/            demo data and default settings
tests/              business-rule tests for the demo API
```

## Connecting a real backend

The frontend works with any API that follows [API_CONTRACT.md](API_CONTRACT.md): endpoints, fields, statuses, error format, permissions and the public licence API. Set `NEXT_PUBLIC_API_URL` and the screens use it with no frontend changes.

The backend must enforce permissions and business rules itself (the screens only hide actions a role cannot use), send the real emails, and run the reminder schedules. The demo simulates emails, the two-factor code, scheduled backups and webhooks.

## Known limitations

- Tables load whole lists and page in the browser. Add server-side paging and search before using large data.
- Some stored settings are not enforced by the demo: logout on browser close, time-zone and holiday rules, maintenance mode, API-key authentication.
- Client usage counts (users, projects, storage, documents) are demo data. A real PMS must report its counts to the backend.
- Login tokens are kept in browser storage. Prefer secure server-set cookies in production.
