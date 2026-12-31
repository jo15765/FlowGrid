# FlowGrid

**As of 12/31/2026 (Eastern Time)**

FlowGrid is a **free, MIT-licensed alternative to Asana**. It is a self-hosted work-management app: tasks, projects, inbox, my tasks, portfolios, goals, and an Enterprise-style admin console. There are no seats, invoices, or billing screens.

It is **not** Asana. Chrome, layout, and feature names follow Asana’s 2026 Work product so the product feels familiar. Trademarks stay with their owners.

Dates and times display in **Eastern Time (America/New_York, EST/EDT)** by default. Change the zone under the account menu (avatar) → **Time zone**. The choice is stored in this browser.

---

## What it does

FlowGrid is a local Docker stack for teams that want Asana-like work tracking without a SaaS bill.

| Area | What you get |
| --- | --- |
| **Home** | Greeting and date in the selected time zone, my tasks (upcoming / overdue / completed), people |
| **Inbox** | Activity grouped into Today / Yesterday / Older using Eastern (or your chosen zone) |
| **My tasks** | List and board of work assigned to you |
| **Projects** | List, board, calendar, timeline, dashboard, notes; custom fields; subtasks; comments |
| **Portfolios & goals** | Group projects and track goal progress |
| **Enterprise Work** | Forms, rules, workload, reporting, templates, timesheets, proofing, table, Gantt |
| **Rail** | Work, Agents, Strategy, Knowledge, People, Clients |
| **Admin console** | Identity (Entra / Google), email/SMTP, members (roles, pause/inactive), SAML, SCIM, MFA, audit log, sandboxes, AI usage caps |
| **Auth** | First-visit admin setup, password login, Microsoft Entra ID (Azure AD) OIDC, Google OAuth |
| **Mail** | Invites and comment notifications via SMTP or Gmail send |

The first person to open the app creates the super-admin account. After that, **Admin console → Identity** writes Entra and Google credentials into `.env.local`, and **Admin console → Email** writes SMTP. Secrets on those screens show only the last four characters.

Workspace data lives as JSON in Postgres and saves as you work. Theme (`flowgrid-theme`) and time zone (`flowgrid-timezone`) stay in the browser.

---

## License

FlowGrid is free software under the **MIT License**. See [LICENSE](LICENSE).

You may use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies, provided the copyright notice and permission notice remain in all copies.

There is no paid tier. Admin, SSO, SCIM, audit log, workload, forms, rules, and sandboxes are included.

---

## Run it in Docker

You need Docker Desktop (or Docker Engine + Compose v2) and a copy of this repo.

### 1. Environment file

```bash
cd FlowGrid
cp .env.example .env.local
```

Edit `.env.local` and set at least:

| Variable | Required | Notes |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | yes | Postgres user `flowgrid` |
| `SESSION_SECRET` | yes | Long random string for cookies |
| `PUBLIC_URL` | yes | Default `http://127.0.0.1:8452` — must match the URL you open |

Leave Azure and Google empty until you save them in Admin → Identity. Leave SMTP empty until Admin → Email.

Do **not** create a `.env` file for Compose. Only `.env.local` is mounted into the API container. If `.env.local` is missing, Docker can create a **directory** named `.env.local` and the API will fail to write settings.

### 2. Build and start

```bash
docker compose --env-file .env.local up --build
```

That starts three containers:

| Service | Image / build | Publishes |
| --- | --- | --- |
| `db` | `postgres:17-alpine` | internal only |
| `api` | `Dockerfile.api` (Node 26, Express) | `5089` on the Compose network |
| `web` | `Dockerfile.web` (Webpack build + nginx) | **http://127.0.0.1:8452** |

Wait until `web` is healthy, then open **http://127.0.0.1:8452**.

Health check:

```bash
curl -s http://127.0.0.1:8452/api/health
# { "ok": true, "service": "flowgrid" }
```

### 3. First visit

1. Create the admin name, email, and password.
2. You land on **Admin console → Identity**. Add Entra ID and/or Google (optional). Redirect URIs:
   - `{PUBLIC_URL}/api/auth/azure/callback`
   - `{PUBLIC_URL}/api/auth/google/callback`
3. Open **Admin console → Email** for SMTP (host, port, user, password, from). Use **Send test** to confirm.
4. **Admin console → Members** to add people, set role (`super_admin`, `admin`, `member`, `guest`, `view_only`), and pause/inactivate accounts.

### 4. Everyday commands

```bash
docker compose --env-file .env.local up --build    # start / rebuild
docker compose --env-file .env.local up -d         # detached
docker compose logs -f api web db                  # logs
docker compose down                                # stop (keeps the Postgres volume)
docker compose down -v                             # stop and wipe workspace data
```

Postgres data is the named volume `flowgrid-pg`. Wiping it (`down -v`) returns a blank workspace; the next visit runs first-admin setup again.

### 5. Identity and mail (optional)

| Variable | Purpose |
| --- | --- |
| `AZURE_AD_CLIENT_ID` / `AZURE_AD_CLIENT_SECRET` / `AZURE_AD_TENANT_ID` | Microsoft Entra ID OIDC (`tenant` often `common`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `GOOGLE_GMAIL_SEND=true` | Request Gmail send so invites go from the signed-in Google account |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM` `SMTP_STARTTLS` | Outbound mail |

The Admin UI writes these into `.env.local` and into `process.env`. Empty secret fields keep the value already saved.

---

## Dates and times

As of 12/31/2026, every on-screen date and time uses IANA `America/New_York` unless you change it.

| Surface | Behavior |
| --- | --- |
| Home kicker and greeting | Long date and morning/afternoon/evening from Eastern (or selected zone) |
| Due dates | “Today” / “Yesterday” / “Tomorrow” relative to that zone |
| Inbox groups | Today / Yesterday / Older from the notification timestamp in that zone |
| Comments and audit log | Timestamp with zone abbreviation (e.g. `Dec 31, 2026, 9:50 AM EST`) |
| Calendar | Current month in the selected zone; “today” highlighted |

**Change it:** avatar (bottom of the left rail) → **Time zone**. Options include Eastern, Central, Mountain, Pacific, Arizona, Alaska, Hawaii, UTC, London, Central Europe, India, Tokyo, and Sydney. Stored as `localStorage.flowgrid-timezone`.

---

## Project structure

```
FlowGrid/
├── LICENSE                 MIT license
├── README.md               this file
├── package.json            app + pinned latest packages
├── package-lock.json
├── docker-compose.yml      web :8452, api, Postgres 17
├── Dockerfile.web          Node 26 build → nginx:stable-alpine
├── Dockerfile.api          Node 26, Express API
├── nginx.conf              SPA + /api/ proxy to api:5089
├── nginx.main.conf         nginx master (non-root)
├── webpack.config.mjs      Webpack 5 + Babel (JSX, no TypeScript, no Vite)
├── .env.example            template (no secrets)
├── .env.local              local secrets; mounted into the API
├── frontend/
│   ├── index.html
│   ├── public/favicon.svg
│   └── src/
│       ├── main.jsx        React 19 mount
│       ├── App.jsx         Work chrome, routes, task pane
│       ├── Login.jsx       first-admin setup and sign-in
│       ├── enterprise.jsx  Admin console and Enterprise views
│       ├── store.js        workspace helpers, due-date labels
│       ├── timezone.js     Eastern default + zone picker helpers
│       ├── theme.js        dark / light / system
│       ├── api.js          cookie fetch to /api
│       ├── icons.jsx
│       └── styles.css      tokens sampled from Asana Work chrome
├── backend/src/
│   ├── index.js            Express 5 process
│   ├── routes.js           HTTP API
│   ├── auth.js             sessions, password, OIDC callbacks
│   ├── db.js               Postgres pool, migrate
│   ├── env.js              .env.local load / write (secrets masked)
│   ├── mail.js             nodemailer SMTP / Gmail
│   └── idp.js              Entra / Google settings
└── shared/
    └── seed.js             blank workspace (DATA_VERSION 4)
```

### Frontend (`frontend/src`)

React 19 JSX only (no TypeScript). Webpack 5 compiles `main.jsx` to hashed assets in `dist/`. nginx serves them and reverse-proxies `/api/` to the API container.

- `App.jsx` — shell: rail, sidebar, Home, Inbox, My tasks, projects (list/board/calendar), portfolios, goals, task pane.
- `enterprise.jsx` — Admin (identity, email, members, security, audit, SCIM/SAML), forms, rules, workload, reporting, templates, timesheets, agents, knowledge, strategy, people, clients, table, Gantt, proofing.
- `store.js` — lookups, `formatDue` / `dueClass` against “today” in the selected zone.
- `timezone.js` — default `America/New_York`, picker list, `todayIso`, `formatDateTime`, `calendarMonth`.

### Backend (`backend/src`)

| File | Role |
| --- | --- |
| `index.js` | Listen `0.0.0.0:5089` in Docker, CORS, cookies, `/api` router |
| `routes.js` | Auth, setup, workspace CRUD, admin users/IdP/mail, invite, SCIM stubs |
| `auth.js` | HttpOnly session cookie, password hash, OIDC |
| `db.js` | `users`, `sessions`, `workspace`, `app_settings` |
| `env.js` | Read/write `.env.local`; last-four masking for secrets |
| `mail.js` | Invites and comment mail |
| `idp.js` | Persist Entra/Google from Admin → Identity |

### Shared

`shared/seed.js` is the blank slate. If stored `dataVersion` is not `4`, the API replaces the workspace with an empty seed (no sample projects or users).

### Compose networking

```
browser  →  127.0.0.1:8452  (web / nginx)
                │
                ├── static /assets, index.html
                └── /api/*  →  api:5089  →  db:5432
```

The API is not published on the host. Use the web URL. `FLOWGRID_BEHIND_PROXY=true` so cookies and redirects honor `PUBLIC_URL`.

---

## HTTP API (`/api`)

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | public | `{ ok, service }` |
| GET | `/setup/status` | public | first-admin needed? |
| POST | `/setup` | public once | create super_admin |
| GET | `/auth/providers` | public | which IdPs are configured |
| POST | `/auth/login` | public | email/password |
| GET | `/auth/azure` `/auth/google` | public | start OIDC |
| GET | `/auth/azure/callback` `/auth/google/callback` | public | OIDC return |
| POST | `/auth/logout` | session | clear cookie |
| GET | `/auth/me` | session | current user |
| GET/PUT | `/workspace` | session | load/save workspace JSON |
| POST | `/workspace/reset` | session | blank seed |
| POST | `/invite` | session | email invite |
| POST | `/notify/comment` | session | comment mail |
| GET/PUT | `/admin/idp` | admin | Entra / Google → `.env.local` |
| GET/PUT | `/admin/mail` | admin | SMTP → `.env.local` |
| POST | `/admin/mail/test` | admin | send a test message |
| POST | `/admin/users` | admin | add member |
| PATCH | `/admin/users/:id` | admin | role, pause/inactive |
| GET | `/audit-log` | session | audit rows |
| GET | `/org/export` | session | export |
| GET | `/scim/v2/Users` `/scim/v2/Groups` | session | SCIM-shaped lists |

---

## Packages (current latest as of 12/31/2026 EST)

Pinned in `package.json`. Images use **Node 26**. Engine: Node **≥ 22.18**. No Vite.

**Runtime**

| Package | Version |
| --- | --- |
| `react` / `react-dom` | 19.3.1 |
| `express` | 5.3.0 |
| `pg` | 8.23.1 |
| `nodemailer` | 11.4.1 |
| `cookie-parser` | 1.4.7 |
| `cors` | 2.8.6 |

**Build / lint**

| Package | Version |
| --- | --- |
| `webpack` | 5.114.5 |
| `webpack-cli` | 8.0.0 |
| `webpack-dev-server` | 6.5.0 |
| `@babel/core` | 8.1.9 |
| `@babel/preset-react` | 8.1.5 |
| `babel-loader` | 10.1.1 |
| `css-loader` | 7.1.5 |
| `style-loader` | 4.0.0 |
| `mini-css-extract-plugin` | 2.10.2 |
| `copy-webpack-plugin` | 14.0.0 |
| `oxlint` | 1.100.0 |

**Compose images:** `node:26-alpine`, `nginx:stable-alpine`, `postgres:17-alpine`.

To refresh pins later:

```bash
npm outdated
npm update
```

---

## Local webpack (optional, without Docker web)

The supported way to run FlowGrid is Docker. For UI-only iteration you still need the API and Postgres:

```bash
docker compose --env-file .env.local up db api
npm ci
npm run dev
```

`npm run build` writes `dist/` the same way `Dockerfile.web` does. `npm run lint` is oxlint with `--deny-warnings`.

---

## Data model (workspace JSON)

Stored in Postgres table `workspace`. Shape from `shared/seed.js`:

`users`, `projects` (sections, custom fields), `tasks` (assignee, dueOn, subtasks, likes, blockers), `comments`, `inbox`, `portfolios`, `goals`, `pages`, `forms`, `rules`, `templates`, `timesheets`, `auditLog`, `serviceAccounts`, `org` (SAML, SCIM, MFA, HIPAA flags, AI caps), `sandboxes`, `clients`.

User roles: `super_admin`, `admin`, `member`, `guest`, `view_only`. `paused: true` is inactive (cannot sign in).

---

## Security notes

- Bind is `127.0.0.1:8452` so the UI is not on all interfaces by default.
- Session cookie is HttpOnly; `SESSION_SECRET` signs it.
- Admin identity/mail screens never echo full secrets — last four characters only.
- nginx sends `X-Frame-Options: DENY`, `nosniff`, and a restrictive CSP.
- Do not commit `.env.local`.

---

## License (short)

Copyright (c) 2026 FlowGrid contributors. MIT. Free to use as a self-hosted Asana alternative, with no warranty. Full text in [LICENSE](LICENSE).
