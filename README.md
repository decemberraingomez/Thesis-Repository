# Thesis Repository Search Engine

CSAPPD1 Final Project, University of Baguio, School of Information Technology.

A web app where students, thesis advisers and library admins can search, view, add, edit and delete thesis records, with a thesis status summary and a "needs review" flag.

## Team

- Andrada, Jim Magnus C.
- Gomez, December Rain
- Onos, Jezreel

## Roles and permissions

| Capability | Public User | Admin |
|---|---|---|
| View landing page and stakeholder lifecycle summary (FR7) | Yes | Yes |
| Browse, search, filter, and sort theses (FR3) | Yes | Yes |
| View full thesis details and metadata (FR3) | Yes | Yes |
| Use optional Crossref citation lookup | Yes | Yes |
| Create thesis records (FR2) | No, `401` | Yes |
| Edit/update thesis records (FR4) | No, `401` | Yes |
| Delete thesis records (FR5) | No, `401` | Yes |
| Login/logout and admin session controls | No | Yes |
| Change the admin password at runtime | No | Yes |

Public Users see a read-only interface. Create/Edit routes are protected by an Angular
functional guard, and every mutating API request is protected by the Express
`requireAdmin` middleware.

### Database-backed admin account

Administrators are stored in the MongoDB `AdminUser` collection with a per-user salt and
a `crypto.scrypt` password hash. The `.env` administrator values are a **one-time bootstrap
only**: on startup, if no `AdminUser` exists, the server seeds one from `ADMIN_EMAIL`,
`ADMIN_PASSWORD`, and `ADMIN_NAME`. If an administrator already exists, `.env` credentials
are ignored and MongoDB remains the only login source.

Bootstrap credentials come only from your local, git-ignored `.env`:

```
ADMIN_EMAIL=admin@example.edu
ADMIN_PASSWORD=replace-with-strong-bootstrap-password
ADMIN_NAME=Library Administrator
```

If `ADMIN_EMAIL` or `ADMIN_PASSWORD` is missing, the server skips the bootstrap seed and logs
a clear message instead of creating a default account. No working administrator credentials
are stored in this repository.

Admins can change their password at runtime from the navbar or through
`PUT /api/auth/password`. Changing the password increments the account's `tokenVersion`, so
every previously issued session token is rejected with `401` immediately. For institutional
turnover or a forgotten password, recover the account from the project root:

```bash
npm run admin:reset -- <email> <newPassword>
```

`AUTH_SECRET` is required and signs the HMAC-SHA256 session tokens; the API fails fast on
startup if it is missing or empty. Rotating it in `.env` or the deployment secret manager
immediately invalidates existing sessions.

## Tech stack

| Tier | Technology |
|---|---|
| Frontend | Angular (standalone components, signals, reactive forms, HttpClient) |
| Backend | Node.js + Express REST API |
| Database | MongoDB Atlas through Mongoose |

```
Angular (port 4200)  --HTTP/JSON-->  Express API (port 3000)  --Mongoose-->  MongoDB Atlas
```

### Frontend API configuration

`src/environments/environment.ts` is the production environment and sets `apiBaseUrl` to the
deployed Render API. `src/environments/environment.development.ts` sets it to
`http://localhost:3000/api` for `ng serve` and tests through Angular `fileReplacements`.
Production builds always use the Render URL regardless of the frontend hostname (Vercel
preview URL or custom domain), so no `.vercel.app` hostname sniffing is required.

## Project structure

```
src/app/models/        Thesis interface
src/app/services/      ThesisService (all HTTP calls)
src/app/pages/         page components
src/environments/      Angular production/development API configuration
backend/models/        Mongoose Thesis and AdminUser schemas
backend/seeds/         seed script (10 sample theses)
server/src/auth/       token signing, scrypt password hashing, bootstrap seed
server/src/scripts/    admin password recovery CLI
server/src/server.js   Express server
server/src/routes/     /api/auth and /api/theses routes
```

## Getting started

Run every command from the **project root**, not from inside `server/`.

1. Install the packages:

   ```bash
   npm install
   ```

2. Create your environment file. Copy `.env.example` to `.env` and put your MongoDB Atlas connection string in it:

   ```
   MONGODB_URI=your-mongodb-atlas-connection-string
   PORT=3000
   TRUST_PROXY=0
   ADMIN_EMAIL=admin@example.edu
   ADMIN_PASSWORD=replace-with-strong-bootstrap-password
   ADMIN_NAME=Library Administrator
   AUTH_SECRET=replace-with-a-strong-random-secret
   ALLOWED_ORIGINS=http://localhost:4200,http://127.0.0.1:4200,https://thesis-repository.vercel.app
   ```

   `.env` is git-ignored. Never commit it. Replace every placeholder with your own values;
   the admin values are used only for the one-time MongoDB bootstrap, and `AUTH_SECRET` is
   mandatory. After the first startup, manage the admin through the app or
   `npm run admin:reset -- <email> <newPassword>`.

   Local development with no reverse proxy uses `TRUST_PROXY=0`, matching `.env.example`.
   In production behind Render + Cloudflare the code defaults to `TRUST_PROXY=3` when the
   variable is unset, so no value is needed in the Render dashboard.

  `ALLOWED_ORIGINS` is a comma-separated CORS allowlist. Whitespace and trailing slashes
  are normalized. If it is unset or empty, the API falls back to `http://localhost:4200`,
  `http://127.0.0.1:4200`, and `https://thesis-repository.vercel.app`. Exact entries are
  supplemented automatically by the scoped project preview pattern
  `https://thesis-repository*-rainicie.vercel.app`, so PR review previews work without
  weakening the allowlist to every Vercel site. Set `ALLOWED_ORIGINS` explicitly on Render
  for the deployed frontend domain. Requests without an `Origin` header are allowed for
  same-origin, CLI, and server-to-server health checks.

3. (Optional) Load the 10 sample theses. **This deletes all existing theses first.**

   ```bash
   npm run seed
   ```

4. Start the API (restarts automatically when you save):

   ```bash
   npm run api:dev
   ```

   The API runs at `http://localhost:3000/api/theses`.

5. In a second terminal, start the Angular app:

   ```bash
   npx ng serve
   ```

   Open `http://localhost:4200/`.

## Quality checks

Run these from the project root before opening a pull request:

```bash
npm run build:backend        # compile the Mongoose models and seed script
npm run build                # production Angular build
npm test -- --watch=false    # Angular unit/component tests
npm run test:server          # server unit/integration tests
```

The API listens on `PORT` from `.env` (defaults to `3000`). Render injects its own
`PORT` value at deploy time, so no code change is needed between local and production.

### Reverse proxy and client IP (`TRUST_PROXY`)

The production topology was verified against the live Render deployment on December 2,
2026. A one-time probe of `https://thesis-repository.onrender.com` returned this
`X-Forwarded-For` chain:

```
203.0.113.7, 172.71.124.44, 10.26.252.59
```

That is **three** comma-separated entries: the real client IP (`203.0.113.7`, an RFC 5737
documentation-range placeholder for the tester's public address), the Cloudflare edge
(`172.71.124.44`), and Render's internal hop (`10.26.252.59`). With `TRUST_PROXY=1`,
Express only peeled off Render's internal hop and resolved `req.ip` to `10.26.252.59`
instead of the real client. Counting the observed hops established that
**`TRUST_PROXY=3`** is required so Express resolves `req.ip` to the first untrusted
address (the real client IP when 3 proxy hops precede the app). The API therefore defaults
to `app.set('trust proxy', 3)` (configurable through `TRUST_PROXY`, see
`server/src/config/trustProxy.js`).

> **Warning:** setting `TRUST_PROXY=0` behind Render's reverse proxy makes `req.ip`
> resolve to Render's proxy IP, so every client shares a single login rate-limit bucket
> and 10 failed logins from anyone lock out every user.

> **Fail-open risk:** this setting is only safe while the proxy hop count stays at 3. If a
> deployment ever drops below 3 hops (for example, a custom domain that bypasses
> Cloudflare and reaches Render directly), `TRUST_PROXY=3` fails open: Express would treat
> `X-Forwarded-For[0]` as the client, so an attacker could rotate that header to bypass the
> login rate limiter.

This is what keeps the login rate limiter safe:

- No client header: the edge proxies append the real IP, so with three trusted hops
  `req.ip` is `<real-client-ip>`.
- Client tries to spoof `X-Forwarded-For: 1.2.3.4`: the proxies append the real IP to
  the spoofed prefix, giving `1.2.3.4, <real-client-ip>, <cloudflare-edge>,
  <render-internal>`. With `trust proxy = 3` Express counts from the right and still
  selects `<real-client-ip>`, so the spoofed prefix is ignored and rotating prefixes
  cannot bypass the limiter.
- A genuinely different client IP gets its own bucket and is not locked out by another
  client's failed attempts.

Numeric `TRUST_PROXY` values are coerced to numbers (so `express-rate-limit` never
receives a numeric string); named Express presets such as `loopback` are also accepted.
`TRUST_PROXY=false` maps to `0`, and `TRUST_PROXY=true` is rejected with a descriptive
configuration error because trusting every proxy allows `X-Forwarded-For` spoofing.
Only change the hop count if the proxy topology actually changes. No temporary IP
diagnostic routes or debug logging are shipped; proxy behavior is covered by the
automated tests in `server/src/routes/auth.trustProxy.test.js`.

## API endpoints

| Method | Endpoint | Access | Success | Errors |
|---|---|---|---|---|
| POST | `/api/auth/login` | Public | 200, token + admin profile | 401, 403 (disabled) |
| GET | `/api/auth/me` | Admin | 200, current DB admin profile | 401, 403 |
| PUT | `/api/auth/password` | Admin | 200, password updated in MongoDB | 400, 401, 403 |
| GET | `/api/theses` | Public | 200, list of theses | 500 |
| GET | `/api/theses/:id` | Public | 200, one thesis | 400 (invalid id), 404, 500 |
| POST | `/api/theses` | Admin | 201, the new thesis | 401, 403, 400, 500 |
| PUT | `/api/theses/:id` | Admin | 200, the updated thesis | 401, 403, 400, 404, 500 |
| PATCH | `/api/theses/:id` | Admin | 200, the updated thesis | 401, 403, 400, 404, 500 |
| DELETE | `/api/theses/:id` | Admin | 200, confirmation message | 401, 403, 400 (invalid id), 404, 500 |

Mutating requests must include `Authorization: Bearer <token>` from the login response.
