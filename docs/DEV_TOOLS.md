# Developer tools (Prompt E)

Developer tools are separate from employee GPS collection and sync. The product remains usable without this feature.

## Authorization and activation

- No `isDeveloper` database column and no DEV role.
- Server access requires `DEV_TOOLS_ENABLED=true`, an active user with effective RBAC role `IT`, and that user's exact `User.id` in comma-separated `DEV_USER_IDS`.
- Missing/empty configuration denies access. `vongoccuong` is a username, not the UUID to put in the allowlist. Resolve the existing account's ID and RBAC role in the intended environment before configuring it. No API grants developer access.
- Login and GET `/api/v1/auth/me` return `user.isDeveloper`. Existing request/response envelopes remain compatible. Clients treat a missing field as false.
- Dev requests re-read DB authority and session revocation instead of trusting JWT role or the ordinary 30-second auth cache.
- Feature disabled: 404 before authentication. Enabled: missing/invalid session 401; authenticated non-developer 403.
- Keep the environment disabled until the new snapshot migration has been reviewed and applied in a separately authorized operation. This implementation did not apply it or change real environment values.

## Schema and retention

Migration: `apps/api-server/prisma/migrations/20261025120000_add_dev_diagnostic_snapshot/migration.sql`.
Only `DevDiagnosticSnapshot` is added: organization, actor ID, installation ID, server receipt timestamp and validated JSON payload. It does not alter User, Location, Attendance or mobile SQLite schemas.

Reads exclude snapshots older than seven days. An hourly cleanup removes expired rows, including when dev tools are disabled. Physical expiry is therefore up to one cleanup interval later, and cleanup requires a running API process and the applied snapshot migration. Audit records use the existing AuditLog retention policy.

## API contract

All paths below start with `/api/v1/dev`. Responses use `Cache-Control: no-store`.

| Method/path | Input | Output |
| --- | --- | --- |
| GET `/overview` | Optional existing `probe=1` DB probe | Uptime/memory/cache/socket counts, HTTP metrics, cron result, GPS delivery latency sample |
| GET `/devices` | `limit` 1–50, optional UUID device cursor | `{data: [{deviceId, receivedAt, payload}], nextCursor}` |
| GET `/devices/:deviceId/snapshots` | UUID device; `limit`, optional snapshot UUID cursor, ISO `from`/`to` within last seven days | `{data: [{id, deviceId, receivedAt, payload}], nextCursor}` |
| POST `/snapshots` | Strict snapshot object, JSON body <=16 KiB | `201 {id, receivedAt}` |

Snapshot fields: `deviceId`, `capturedAt`, `appVersion`, nullable `runtimeVersion`, `updateId`, `channel`; non-negative `pending`, `synced`, `quarantined`; nullable `oldestPendingAt`, `lastSyncAt`, `lastTaskRunAt`, `lastSyncResult`, `lastErrorStatus`; boolean `backgroundRunning`, `isSyncing`; `dropped` counts with allowed reason codes; optional nullable `taskReceived`.

Unknown fields are rejected. User/organization IDs are server assigned, never accepted from the upload. Capture timestamps must be within 15 minutes of server time. No names, coordinates, tokens, raw logs or free-text errors are uploaded.

Errors: 400 invalid data/query/cursor; 401 invalid session; 403 insufficient authority; 404 disabled feature/missing device; 413 oversized JSON; 429 rate limit; 500 unavailable storage/audit. Uploads allow two requests/minute/user with an additional 120 requests/minute/IP limit on dev routes. Limiters are process-local: use a shared store before running multiple API replicas.

Old `/admin/system/health`, `/admin/system/overview`, `/admin/sessions/active` use the same developer gate. Session revocation remains an existing IT operation. Existing session details include employee identity/location; access is now developer-only and audited before response. New snapshot endpoints do not expose employee locations.

Diagnostic reads await a `DEV_VIEW` audit write; failure returns 500 without diagnostic contents. Developer audit rows are excluded from non-developer audit readers. Local raw diagnostic logs are omitted from Share exports.

## Mobile

- Runtime permission starts false and is refreshed from `/auth/me`; cached flags never grant the UI access.
- Badge, five-tap handler, modal and OTA/runtime debug footer require verified developer access.
- Modal open/refresh can upload a snapshot, at most once/minute while open. There is no additional background task, GPS upload field or persistent telemetry retry queue.
- Token replacement/logout clears developer access synchronously, aborts diagnostic uploads and invalidates stale responses. Logout uses the existing common cleanup and preserves GPS queues.
- Installation IDs are random and cached separately per signed-in user. Diagnostic summaries/logs are cleared on login/logout.
- Drop counts cover the last background task. Detailed drop entries remain capped at 20; full reason counters allow a last-task percentage. This is not a fleet-wide historical drop rate.

## Web

The Dev page provides latest device snapshots and paginated history, latency, batch HTTP errors and cron status, plus the existing server/session screens. Sidebar, Lucian side rail, bottom menu, command palette, Settings server tab and legacy monitoring routes all use server-derived developer permission.

Permission resets on logout/account change, including cross-tab token changes. Missing flags and server 403/404 deny access. The route boundary prevents mounting monitoring pages before permission is verified. Client guards are presentation only; API authorization is mandatory.

## Verification

Use the repository-installed Node, TypeScript, Jest and ts-node. No build/deploy/OTA operation is needed.

From the repository root:

```powershell
node node_modules/typescript/bin/tsc --noEmit --incremental false -p apps/api-server/tsconfig.json
node node_modules/typescript/bin/tsc --noEmit --incremental false -p apps/mobile/tsconfig.json
node node_modules/typescript/bin/tsc --noEmit --incremental false -p apps/web-admin/tsconfig.json
```

From `apps/api-server`:

```powershell
node ../../node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/dev-access.test.ts tests/dev-routes.test.ts tests/dev-auth-payload.test.ts tests/dev-snapshot-schema.test.ts tests/dev-metrics.test.ts tests/account-security-regression.test.ts tests/schedule.test.ts
node ../../node_modules/prisma/build/index.js validate
```

From the root, run each mobile file with:

```powershell
node node_modules/ts-node/dist/bin.js --transpile-only -P apps/mobile/tsconfig.test.json apps/mobile/tests/developer-access.test.ts
```

Other verified mobile files: `developer-snapshots.test.ts`, `diagnostic-counts.test.ts`, `syncLocationsOnly.test.ts`, `shift-lifecycle-mobile.test.ts`, `watchdog.test.ts`.

Web standalone tests:

```powershell
node node_modules/ts-node/dist/bin.js --transpile-only --compiler-options '{"module":"CommonJS","moduleResolution":"node","jsx":"react-jsx"}' apps/web-admin/tests/developer-access.test.ts
node node_modules/ts-node/dist/bin.js --transpile-only --compiler-options '{"module":"CommonJS","moduleResolution":"node","jsx":"react-jsx"}' apps/web-admin/tests/developer-route-guard.test.ts
```

API and mobile tests use mocks/loopback HTTP; no live database migration or production mutation is involved. Mobile sync mocks have existing native SecureStore/SQLite warnings. The watchdog test fixture was corrected to simulate an old heartbeat and verify the 45-second idle / 120-second hard ceiling; runtime thresholds were not changed.

Web lint currently cannot start because `eslint-visitor-keys` is missing in the local dependency tree. Mobile has no ESLint configuration/script. No suppression or dependency change was introduced. Real Android/iOS background GPS, production DB migration/retention, and browser interactions remain to be checked in an authorized staging rollout.

Prompt A privacy stash was not opened or changed. Prompt B GPS policy, shift transitions, Kalman filtering, location queue ownership/retry and location/socket payloads were not changed by Prompt E. Existing uncommitted account/payroll/security work was kept out of these commits.
