# 08 — Backend RBAC and unexposed API (cross-check for the redesign)

Row prefix: `RB`. IDs are numbered sequentially across the whole file (role rows, permission rows, endpoints, events, tests, etc.). Nothing in this file is a recommendation to remove anything.

## 0. Scope

**Conventions.** Backend paths are relative to `apps/api-server/src/`; web paths relative to `apps/web-admin/src/`; mobile paths relative to `apps/mobile/`. `{P}` = `/api/v1`. `CHAIN` = `authenticate` (`routes/index.ts:74`) → `loadAuthContext` (`:75`) → `requireAuthSession` (`:76`); it protects every route registered after line 76 of `routes/index.ts` (everything except `/auth/login`, `/auth/mobile-identity`, `/files/local/*`, `/dev/*`, `/bank-webhooks/*`, `/`, `/health`). `RP('x')` = `requirePermission('x')`.

**Snapshot caveat (important).** `git status` shows 381 modified/untracked entries on branch `fix/financial-p0`. These untracked backend files are NOT in HEAD: `controllers/terms.ts`, `controllers/payrollRun.ts`, `controllers/mobileIdentity.ts`, `controllers/mySessions.ts`, `controllers/pushTokens.ts`, `controllers/developerGpsPrivacy.ts`, `middleware/authSession.ts`, `routes/accounting.ts`, `routes/bankIntegration.ts`, `routes/bankWebhook.ts`, `services/accounting/*`, `services/bank/*`. Everything below describes the **working tree**, not the last commit. Two of those untracked controllers are not mounted by any router yet (see §4.2).

**Files read (full or the relevant parts):** `routes/index.ts`, `routes/admin.ts`, `routes/dev.ts`, `routes/payroll.ts`, `routes/accounting.ts`, `routes/bankIntegration.ts`, `routes/bankWebhook.ts`, `src/index.ts`, `middleware/{auth,authorization,authSession,requireDeveloper,apiSecurity}.ts`, `services/{AuthorizationService,SocketService,AuthSessions}.ts`, `utils/{developerAccess,accountAuthority,authCache,auditLogger,payrollAudit,liveTrackingPrivacy,trackingPolicy,shiftPrivacy}.ts`, `jobs/cron.ts`, `controllers/{auth,audit,leave,exemptDays,notifications,tracking,pushTokens,dev,developerGpsPrivacy,payrollRun,settings,mySessions}.ts`, `controllers/admin/{accounts,maintenance}.controller.ts` + function indexes of every controller, `prisma/schema.prisma` (RBAC models), `prisma/seed.ts`, `scripts/{seed-and-backfill,sync-org-permissions,assign_perms,seed-leave-report-permissions,seed-schedule-permissions}.*`, `scripts/assign-*.sql`, migrations that INSERT permissions, test files (assert lines / titles), web-admin callers (`lib/*Api.ts`, nav components, pages with `authFetch`/`operationalFetch`/`devFetch`), mobile callers (`App.tsx`, `src/api`, `src/services`, `src/screens`).

**Skipped:** bodies of `timesheet-reports.controller.ts` / `tracking-history.controller.ts` beyond guards and scope calls (≈1 000 lines of calculation), `PayrollService.ts` beyond audit/permission lines, `services/bank/{providers,secrets,poller,ingest}.ts` internals, `scripts/audit-sync-permissions.js` and other one-off DB scripts (names only), web-admin UI details (covered by sections 01–07 of this inventory).

---

## 1. Role model

### 1.1 Role strings that exist in code

Effective role at request time = `user.rbacRole.name` if the user has a `roleId`, else the legacy column `user.role` (`middleware/authorization.ts:76`; same rule in `controllers/auth.ts:21,133`). The JWT carries the same string (`controllers/auth.ts:23`), 365-day expiry (`auth.ts:26`). `loadAuthContext` rejects non-SUPER_ADMIN users without `roleId`/`rbacRole` (`authorization.ts:55`).

| ID | Role string | Where it comes from | What the backend does with it (path:line) | Web-admin login |
|---|---|---|---|---|
| RB-001 | `SUPER_ADMIN` | Legacy `User.role`; may have **no** `rbacRole` (`authorization.ts:55,75` falls back to `roleId='SYSTEM_SUPER_ADMIN'`). A `Role` row of this name is only assumed by seed scripts (`seed-leave-report-permissions.ts:27`). | `hasPermission` always true (`services/AuthorizationService.ts:44`); `resolveScope` org-wide (`:71`); in `ACCOUNTING_ROLES` (`services/accounting/rules.ts:2`); only role passing `requirePayrollAdmin` (`routes/payroll.ts:60`); only role allowed to create accounts / list roles / change role / set tracking-without-shift (`controllers/admin/accounts.controller.ts:26,85,372,379,541`); decides account `bookTreatment` (`services/accounting/accounts.ts:118`); only role passing `adminOnly` on bank connections (`routes/bankIntegration.ts:25`); only role that can approve/reject payroll adjustments (`services/PayrollService.ts:2319`); audit-log scope = business + account + all payroll actions (`controllers/audit.ts:272`); governs every role incl. IT (`utils/accountAuthority.ts:5`). Socket auth uses the **legacy** `user.role === 'SUPER_ADMIN'` branch (`services/SocketService.ts:176-188`). | Yes (`app/login/page.tsx:104`, `lib/auth.ts:35`) |
| RB-002 | `ADMIN` | System `Role` (isSystem, orgId null) created by `scripts/seed-and-backfill.js:42`. | Permissions come from `RolePermission` rows; scope org-wide (`AuthorizationService.ts:71`); audit-log limited to 7 business actions (`audit.ts:274`); cannot touch `IT`/`SUPER_ADMIN` accounts (`accountAuthority.ts:10`); may only delete / lock / reset an account **it created** (`accounts.controller.ts:199-206,260-266,319-325`); joins socket `admins` room (`SocketService.ts:66`). | Yes |
| RB-003 | `MANAGER` | System `Role` created by `seed-and-backfill.js:43`. | Scope = own record + users in departments/teams listed in `ManagerAssignment` (`AuthorizationService.ts:76-136`); socket rooms per assigned dept/team (`SocketService.ts:70-86`); cannot assign/revoke own scope (`controllers/managers.ts:42,102`); mobile manager dashboard calls `/admin/employees` + `/admin/dashboard` (`apps/mobile/src/screens/ManagerDashboardScreen.tsx:50-51`). | **No** — `app/login/page.tsx:104` and `lib/auth.ts:35` reject it |
| RB-004 | `EMPLOYEE` | System `Role` created by `seed-and-backfill.js:44`. Shown as **`USER`** in account UI (`accounts.controller.ts:14`, `app/accounts/page.tsx:590`). | `resolveScope`: self-only (`AuthorizationService.ts:138-150`); mobile self-registration binds exactly this role (`controllers/mobileIdentity.ts:31-35`). | No |
| RB-005 | `USER` | Legacy `User.role` default (`prisma/schema.prisma:166`); also written by self-registration (`mobileIdentity.ts:46`) and used as the assignable name for EMPLOYEE (`accounts.controller.ts:13`). | Treated like EMPLOYEE in `resolveScope` (`AuthorizationService.ts:138`). Included in roster `role IN (...)` filters (`tracking-history.controller.ts:35`, `timesheet-reports.controller.ts:53`). | No |
| RB-006 | `STAFF` | Only appears inside legacy filters `role IN ['USER','STAFF',…]` (`timesheet-reports.controller.ts:53,324,436,1080`, `tracking-history.controller.ts:35`). No code path creates it. | Roster filter value only. | No |
| RB-007 | `ACCOUNTANT` | **Not seeded anywhere** — migration note says create the Role manually (`prisma/migrations/20261024000000_add_accountant_role_salary_profile_manual_override/migration.sql:72-74`). | In `ACCOUNTING_ROLES` (`rules.ts:2`) → passes `requireAccounting` (`routes/accounting.ts:23`), `requirePayrollOrAccountant` (`routes/payroll.ts:74`), bank-integration read/sync (`routes/bankIntegration.ts:19`). Cannot read audit log (`audit.ts:243`). Not assignable through the UI (`ASSIGNABLE_ROLES=['USER','MANAGER','ADMIN']`, `accounts.controller.ts:13`; `account-role-assignment.test.ts:14`). **Falls into `resolveScope` default-deny** (`AuthorizationService.ts:152-158`) so every scoped read (`/admin/dashboard`, `/admin/employees`, `/admin/timesheet-range`, `/leaves`, …) is empty/403 for it even if the permission row exists. | Yes (`app/login/page.tsx:104`) |
| RB-008 | `IT` | **Not seeded anywhere** (created by hand in DB). | `hasPermission` always true → passes **every** `requirePermission` (`AuthorizationService.ts:44`); org-wide scope (`:71`); exempt from the 07:30-08:15 attendance-start window (`utils/trackingPolicy.ts:5`); excluded from `ACCOUNTING_ROLES` (no payroll/accounting/bank); account management limited to non-privileged targets (`accountAuthority.ts:8`); sees all non-financial audit rows (`audit.ts:296-306`); owner of `/admin/system/overview` and `/admin/sessions/*` (`systemOverview.ts:84`, `sessions.ts:31,179,208`); required (plus developer flag) for `/dev/*` (`utils/developerAccess.ts:2`). | Yes |
| RB-009 | custom org roles | `Role.organizationId` non-null is allowed by schema (`prisma/schema.prisma:87-99`). `scripts/sync-org-permissions.js:20-35` copies permissions from system roles to non-system roles by name prefix (`ADMIN*`, `MANAGER*`/`MGR*`, `EMPLOYEE*`/`EMP*`). | Any other `rbacRole.name` hits `resolveScope` default-deny and only works for permission-only routes. `assign_perms.js:6` hard-codes one role id `5abeb6b1-7862-4d1f-a2ca-88a91fe2b7a7`. | Only if name ∈ {ADMIN, IT, SUPER_ADMIN, ACCOUNTANT} |
| RB-010 | `isDeveloper` (flag, not a role) | Computed, never stored: `DEV_TOOLS_ENABLED==='true'` **and** role `IT` **and** `username==='vongoccuong'` **and** user id ∈ `DEV_USER_IDS` (`utils/developerAccess.ts:1-5`). Returned as `user.isDeveloper` by `/auth/login` and `/auth/me` (`auth.ts:37,143`). | `requireDeveloper` re-reads the DB every call and ignores the 30-s cache (`middleware/requireDeveloper.ts:20-42`); `devToolsEnabled` answers 404 when the env is off (`:14-18`); `developerGpsPrivacy*` re-check the literal username (`controllers/developerGpsPrivacy.ts:11,31`); `workMetrics.ts:5` hard-codes the same username; web nav `devOnly` items read it via `components/providers/DeveloperAccessProvider.tsx:20-22`. | n/a |

### 1.2 Permission keys (DB tables `Permission`, `RolePermission`, `Role`)

Tables: `Role` (`prisma/schema.prisma:87`), `Permission.action` unique (`:116`), `RolePermission(roleId,permissionId)` (`:124`), `ManagerAssignment(userId, departmentId XOR teamId)` (`:135`). `hasPermission` = `rolePermission.count` for `user.roleId`, cached 30 s per `roleId:action` (`AuthorizationService.ts:46-64`, `utils/authCache.ts:38`). SUPER_ADMIN and IT skip the table.

| ID | Permission key | Enforced at (path:line) | Seeded by (repo) | Granted by repo seeds to | Remark |
|---|---|---|---|---|---|
| RB-011 | `users.view` | `routes/admin.ts:60`; scope calls `tracking-history.controller.ts:27-30` | `scripts/seed-and-backfill.js:24` | ADMIN, MANAGER (`:69`) | roster |
| RB-012 | `users.manage` | `routes/admin.ts:69-76,80-82,85`; scope/IDOR calls `accounts.controller.ts:49,186,247,306,356,511` | `seed-and-backfill.js:24` | ADMIN (`:68`) | also guards **data retention purge** (`routes/admin.ts:85`) |
| RB-013 | `tracking.view` | `controllers/tasks.ts:19` | `seed-and-backfill.js:25` | ADMIN, MANAGER, EMPLOYEE | no route-level use |
| RB-014 | `tracking.live` | **nowhere in `src/`** | `seed-and-backfill.js:25` | ADMIN, MANAGER | seeded but unenforced; only mentioned in `components/ui/LucianPermissionMatrix.tsx` |
| RB-015 | `tracking.history` | `routes/admin.ts:61-63`; `controllers/checkins.ts:366`; `tracking-history.controller.ts:306,400,549` | `seed-and-backfill.js:25` | ADMIN, MANAGER | |
| RB-016 | `checkin.view` | **nowhere in `src/`** | `seed-and-backfill.js:26` | ADMIN, MANAGER, EMPLOYEE | seeded but unenforced |
| RB-017 | `checkin.create` | `routes/index.ts:97-98`; `checkins.ts:40,232` | `seed-and-backfill.js:26` | ADMIN, EMPLOYEE | |
| RB-018 | `attendance.view` | **nowhere in `src/`** | `seed-and-backfill.js:27` | ADMIN, MANAGER, EMPLOYEE | seeded but unenforced |
| RB-019 | `reports.view` | `routes/admin.ts:59,64-66`; scopes in `timesheet-reports.controller.ts:45-48,319-321,429-432,1074-1076` | `seed-and-backfill.js:28` | ADMIN, MANAGER | admin dashboards/timesheets |
| RB-020 | `leave.create` / `leave.view` / `leave.approve` | `routes/index.ts:108-112`; `controllers/leave.ts:81,122,208,237` | `scripts/seed-leave-report-permissions.ts:11-13`, `scripts/assign-leave-report-permissions.sql` | SUPER_ADMIN/ADMIN/MANAGER all three; EMPLOYEE create+view only (`seed-leave-report-permissions.ts:61-80`) | MANAGER can approve by default ("for MVP", `:35` comment) |
| RB-021 | `report.create` / `report.view` | `routes/index.ts:115-116`; `controllers/report.ts:66` | same as above (`:14-15`) | ADMIN/MANAGER/SUPER_ADMIN; EMPLOYEE both | daily reports (singular `report.*`, not `reports.view`) |
| RB-022 | `schedule.manage` | `routes/admin.ts:135-138` | migration `20261014000000_add_schedule_models` (INSERT + grant), `scripts/seed-schedule-permissions.ts`, `scripts/assign-schedule-permissions.sql` | SUPER_ADMIN, ADMIN (by role **name**) | |
| RB-023 | `system.manage` | `routes/admin.ts:88-119` (organization, roles, departments, teams, manager-assignments, geofences, settings) | **NOT seeded by any migration/script** — only test files create it (`tests/gap004-org-crud.test.ts:70-74`) | none in repo | ADMIN access to `/admin/organization|departments|teams|manager-assignments|geofences|settings` depends on a row created outside the repo. Web `app/organization/page.tsx:161,478` has a "missing system.manage" fallback screen. |
| RB-024 | `attendance.exempt.manage` | `accounts.controller.ts:98,395` (create/profile with `attendanceMode`/note) | migration `20261014140000_add_exempt_day_off` (permission row only) | nobody (SUPER_ADMIN/IT pass by bypass) | admin exempt-day endpoints (`routes/admin.ts:80-82`) check only `users.manage`, not this key |

### 1.3 How roles / permissions get seeded or synced

| ID | Mechanism | What it does | Source |
|---|---|---|---|
| RB-025 | Base RBAC seed | Default org "Default Organization"; permissions list of 9; system roles ADMIN/MANAGER/EMPLOYEE; role→permission links; backfills `organizationId`/`roleId` (legacy `ADMIN`→ADMIN, `USER`→EMPLOYEE). Run manually; refuses non-local DB. | `scripts/seed-and-backfill.js:1-136` |
| RB-026 | Leave/report permissions | Upserts 5 keys, grants to SUPER_ADMIN/ADMIN/MANAGER (+ EMPLOYEE subset). | `scripts/seed-leave-report-permissions.ts`, `scripts/assign-leave-report-permissions.sql` |
| RB-027 | Schedule permission | Upserts `schedule.manage`; grants SUPER_ADMIN/ADMIN. | migration `20261014000000_add_schedule_models`, `scripts/seed-schedule-permissions.ts`, `scripts/assign-schedule-permissions.sql` |
| RB-028 | Exempt permission | Inserts key only. | migration `20261014140000_add_exempt_day_off/migration.sql:34-36` |
| RB-029 | Org-role sync | Copies missing permissions from system roles to non-system org roles by name prefix. | `scripts/sync-org-permissions.js:5-55` |
| RB-030 | One-off grant | Grants every permission (except names containing `_17`) to a hard-coded role id. | `scripts/assign_perms.js:6-24` |
| RB-031 | Demo seed | Creates `user1`/`admin` with legacy role only (`USER`/`ADMIN`, password `password123`), one task. | `prisma/seed.ts:15-68` |
| RB-032 | Runtime caches | `authUserCache` and `permissionCache`, 30-s TTL, 1 000 entries; `invalidateAuthUserCache(id)` called on lock/delete/role change (e.g. `accounts.controller.ts:276`); no invalidation of `permissionCache` after seeding scripts. | `utils/authCache.ts:37-38`, `middleware/authorization.ts:7` |
| RB-033 | **Gap** | No migration/script/API creates the `IT`, `ACCOUNTANT`, `SUPER_ADMIN` `Role` rows or the `system.manage` permission. There is **no endpoint to create/edit roles or permissions** (only `GET /admin/roles`, `routes/admin.ts:91`). The "Vai trò & Phân quyền" screen mentioned in the migration comment does not exist in web-admin; `components/ui/LucianPermissionMatrix.tsx` (rendered in `app/accounts/page.tsx:419`) is a **static documentation table** (columns SUPER_ADMIN/ADMIN/MANAGER/IT/EMPLOYEE, no ACCOUNTANT, `:195-201`). | — |

### 1.4 Middleware chain and guard helpers

| ID | Layer | Applies to | Behaviour | Source |
|---|---|---|---|---|
| RB-034 | Global stack | every request | helmet → CORS (`CORS_ORIGIN`) → bank-webhook router (raw body) → dev body parser (16 kb) for `/api/v1/dev` → JSON 10 MB → `sanitizeInput` (strips `__proto__`/NUL) → request log → metrics → `/` and `/health` → user-aware limiter (`RATE_LIMIT_API`, default 400 / 15 min per user id or IP) → `{P}` routes | `src/index.ts:65-122`, `middleware/apiSecurity.ts:11-62,114-125` |
| RB-035 | `loginLimiter` | `POST /auth/login`, `/auth/mobile-identity` | `RATE_LIMIT_LOGIN` (default 10) / 15 min | `routes/index.ts:59-68` |
| RB-036 | `devToolsEnabled` (pre-auth) | `/admin/system/health`, `/admin/system/overview`, `/admin/sessions/active` | 404 unless `DEV_TOOLS_ENABLED==='true'`, executed **before** auth | `routes/index.ts:27`, `requireDeveloper.ts:14-18` |
| RB-037 | `authenticate` | CHAIN | Bearer JWT, HS256, sets `req.user{userId,role,iat,exp}` | `middleware/auth.ts:8-31` |
| RB-038 | `loadAuthContext` | CHAIN | DB load with 30-s cache; 401 if user missing / session revoked (`sessionsRevokedAt` > `iat`); 403 if inactive, no org, or (non-SUPER_ADMIN) no role; builds `req.authUser{id,username,organizationId,roleId,role,departmentId,teamId,allowTrackingWithoutShift}` | `middleware/authorization.ts:20-93` |
| RB-039 | `requireAuthSession` | CHAIN, `/dev/*` | Only active when `AUTH_SESSIONS_ENABLED==='true'`; verifies token hash against `AuthSession` row (revoked/expired → 401 `SESSION_REVOKED`); unknown legacy tokens are auto-registered | `middleware/authSession.ts:6-18`, `services/AuthSessions.ts:5-30` |
| RB-040 | `requirePermission(action)` | admin/leave/report/checkin routes | `AuthorizationService.hasPermission`; 403 `Forbidden: Missing required permission` | `middleware/authorization.ts:99-119` |
| RB-041 | `requireDeveloper` | `/dev/*`, 3 admin paths | Fresh DB read; `isDeveloper()` | `middleware/requireDeveloper.ts:21-42` |
| RB-042 | `requireAdmin` | **unused** (no importer in `src/` or `tests/`) | ADMIN/IT/SUPER_ADMIN gate | `middleware/auth.ts:33-44` |
| RB-043 | `requirePayrollOrAccountant` | whole `adminPayrollRouter` (router-level `use`) | role ∈ `ACCOUNTING_ROLES` else 403 `PAYROLL_ACCOUNTANT_REQUIRED` | `routes/payroll.ts:74-86,108` |
| RB-044 | `requirePayrollAdmin` | period create/update/delete/publish/revoke/reopen, slip delete, adjustment approve/reject | role === `SUPER_ADMIN` else 403 `PAYROLL_ACCESS_DENIED` | `routes/payroll.ts:53-68,131-138,143-144` |
| RB-045 | `requireAccounting` | whole `/accounting` router | role ∈ `ACCOUNTING_ROLES`; plus 120 req/min per org:user, `Cache-Control: no-store` | `routes/accounting.ts:23-52` |
| RB-046 | bank-integration guard + `adminOnly` | whole `/bank-integration` router; `adminOnly` for create/activate/status/share-scope/inbox-process | ACCOUNTING_ROLES; SUPER_ADMIN only for `adminOnly` | `routes/bankIntegration.ts:19-26` |
| RB-047 | `BANK_WEBHOOKS_ENABLED` gate | `/bank-webhooks/*` | 404 unless env true; per-connection HMAC check inside `receiveWebhook` | `routes/bankWebhook.ts:13-14`, `services/bank/ingest.ts:21` |
| RB-048 | Inline role checks inside controllers | single endpoints | `audit.ts:243` (IT/SUPER_ADMIN/ADMIN), `sessions.ts:31,179,208` (IT; target not IT), `systemOverview.ts:84` (IT), `accounts.controller.ts` (SUPER_ADMIN/IT/creator rules), `PayrollService.ts:2319,2365` (adjustments), `payrollRun.ts:66` (unrouted: SUPER_ADMIN/ACCOUNTANT/**IT**) | as listed |
| RB-049 | Other limiters | per route | `employeePayrollLimiter` 60/15 min/user (`routes/payroll.ts:92-100`); `webReadLimiter` 30/min/user (`routes/index.ts:128`); `checkinUploadLimiter` 120/10 min (`apiSecurity.ts:69`); accounting documents 10/min (`accounting.ts:515-523`); dev router 120/min and snapshot POST 2/min (`dev.ts:12,21`); webhook 300/min per connection (`bankWebhook.ts:17`); change-password 5 tries/10 min in-process Map (`auth.ts:247-266`) | as listed |
| RB-050 | Upload parsers | per route | multer memory 5 MB (`index.ts:30`, `payroll.ts:43`), accounting 2 MB/1 file (`accounting.ts:511`), avatar disk 5 MB (`index.ts:50`, `admin.ts:43`). **`POST /admin/accounts/:id/avatar` runs `upload.single` BEFORE `requirePermission`** (`routes/admin.ts:76`), so an authenticated user without `users.manage` still gets the file written to `uploads/avatars/<:id>-avatar.<ext>` before the 403. | as listed |

### 1.5 Scoping helpers (manager / team / department)

| ID | Helper | Behaviour | Source |
|---|---|---|---|
| RB-051 | `resolveScope(user, action, resource)` | Always starts with `organizationId`. ADMIN / SUPER_ADMIN / IT → org-wide. MANAGER → own rows OR rows whose user is in an assigned department/team (`ManagerAssignment`; resource `User` includes self). EMPLOYEE / USER → own rows (`assignedTo`/`userId`/`id` via `resourceMappings`). **Any other role (incl. ACCOUNTANT, custom) → `{id:'DENY_UNKNOWN_ROLE'}`.** Throws if the resource has no mapping. | `services/AuthorizationService.ts:24-39,67-159` |
| RB-052 | `canAccessResource(user, action, resource, id)` | `hasPermission` AND `count(model where id AND resolveScope)>0`. Used for IDOR checks on `User` / `LeaveRequest`. | `AuthorizationService.ts:179-208` |
| RB-053 | `canManageAccountRole(actor, target)` | SUPER_ADMIN any; IT only non-(SUPER_ADMIN/ACCOUNTANT/IT); others never IT/SUPER_ADMIN. | `utils/accountAuthority.ts:2-11` |
| RB-054 | Manager assignment rules | XOR department/team; cannot self-assign or self-revoke; creating/removing an assignment force-disconnects the manager's sockets so rooms are recomputed. | `controllers/managers.ts:24-110` |
| RB-055 | Socket rooms | `org:<org>:user:<id>` (everyone), `org:<org>:admins` (ADMIN/SUPER_ADMIN/IT), `org:<org>:department:<id>` / `:team:<id>` (MANAGER assignments), `auth-session:<id>`. ACCOUNTANT and EMPLOYEE only get their own user room. | `services/SocketService.ts:58-89,182` |
| RB-056 | Org-only (no per-user scope) controllers | `departments`, `teams`, `geofences`, `settings`, `organization`, `schedule`, admin exempt-days filter by `organizationId` only — guard is the permission key. | `controllers/{departments,teams,geofences,settings,organization,schedule}.ts` |

### 1.6 Environment switches that change what an endpoint does

| ID | Env var | Effect | Source |
|---|---|---|---|
| RB-057 | `DEV_TOOLS_ENABLED` | off ⇒ `/dev/*`, `/admin/system/*`, `/admin/sessions/active` return 404; `isDeveloper` always false | `requireDeveloper.ts:16,22`, `developerAccess.ts:2` |
| RB-058 | `DEV_USER_IDS` | comma list of allowed developer ids | `developerAccess.ts:3` |
| RB-059 | `DEV_SNAPSHOTS_ENABLED` | off ⇒ `/dev/devices`, `/dev/devices/:id/snapshots`, `POST /dev/snapshots` return 404 (not `/dev/overview`, not `/dev/gps-privacy*`) | `routes/dev.ts:18` |
| RB-060 | `AUTH_SESSIONS_ENABLED` | off ⇒ `/auth/me/sessions*` and `/auth/logout` return 503 `SESSION_FEATURE_DISABLED`; `requireAuthSession` becomes a no-op | `services/AuthSessions.ts:5`, `controllers/mySessions.ts:10,22` |
| RB-061 | `SELF_REGISTRATION_ENABLED` + `_ORGANIZATION_ID` + `_ROLE_ID` + `FIREBASE_AUTH_PROJECT_ID` | all required, else `/auth/mobile-identity` → 503 | `controllers/mobileIdentity.ts:13-17` |
| RB-062 | `BANK_WEBHOOKS_ENABLED` | off ⇒ `/bank-webhooks/*` 404 | `routes/bankWebhook.ts:13` |
| RB-063 | `BANK_WORKER_ENABLED`, `BANK_POLLING_ENABLED`, `BANK_POLL_SECONDS`, `BANK_LIVE_ENABLED` | bank cron/poller toggles and live-vs-sandbox switch | `jobs/cron.ts:184,200`, `services/bank/poller.ts:22`, `services/bank/connections.ts:18` |
| RB-064 | `LOCATION_RETENTION_ENABLED` / `_DAYS` | nightly GPS purge, default OFF / 90 days | `jobs/cron.ts:101-102` |
| RB-065 | `RATE_LIMIT_LOGIN`, `RATE_LIMIT_API`, `CORS_ORIGIN`, `OVERTIME_START_WINDOW_MIN`, `TEST_MODE_MOCK_STORAGE` | limits, CORS allow-list, overtime window, local-disk storage | `routes/index.ts:61`, `src/index.ts:31,118`, `utils/shiftExpiry.ts:57`, `src/index.ts:133` |

---
## 2. Endpoint table

Columns: `ID | Method | Full path | Middleware / role guard (path:line) | Controller fn (path:line) | Mutates data? | Audit event written | Called from web-admin | Called from mobile`.
"Audit" = row in `AuditLog` unless stated; accounting entry events go to `AccountingHistory` (per-entry ledger, not `AuditLog`). `NONE` = no caller found by grep of `apps/web-admin/src` (also template-literal / `${API_URL}` / `${API}` forms) or `apps/mobile/{App.tsx,src}`.

### 2A. App-level (outside `{P}`)

| ID | Method | Full path | Middleware / role guard | Controller fn | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-066 | GET | `/` | none (before limiter) `src/index.ts:101` | inline | N | none | NONE | `App.tsx:121` (cold-start warm-up ping) |
| RB-067 | GET | `/health` | none, no rate limit `src/index.ts:105` | inline, DB `SELECT 1` → 200/503 | N | none | NONE | NONE (used as readiness probe by `tests/gap004-*.test.ts`) |

### 2B. `routes/index.ts` (mounted at `{P}`)

| ID | Method | Full path | Middleware / role guard | Controller fn | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-068 | POST | `{P}/auth/login` | `loginLimiter` `routes/index.ts:67`; public | `controllers/auth.ts:60 login` | Y: upgrades legacy plaintext password to bcrypt (`auth.ts:94-98`); registers `AuthSession` when enabled (`auth.ts:30`) | none | `app/login/page.tsx:88` | `src/screens/LoginScreen.tsx:137` |
| RB-069 | POST | `{P}/auth/mobile-identity` | `loginLimiter` `routes/index.ts:68`; public; env gate `mobileIdentity.ts:13` | `controllers/mobileIdentity.ts:12 exchangeMobileIdentity` | Y: creates a `USER`/EMPLOYEE account bound to a Firebase UID; issues session | none | NONE | `src/services/MobileIdentity.ts:44` |
| RB-070 | GET | `{P}/files/local/:bucket/*` | none — URL is the capability (`routes/index.ts:71`) | `controllers/checkins.ts:397 serveLocalFile` | N | none | `app/gallery/page.tsx:90` (rewrites stored local URL) | NONE |
| RB-071 | GET | `{P}/auth/me/sessions` | CHAIN; 503 if `AUTH_SESSIONS_ENABLED` off (`mySessions.ts:10`) | `controllers/mySessions.ts:8 getMySessions` | N | none | `components/MySessionsDialog.tsx:14` | `src/services/AccountSessions.ts:11` |
| RB-072 | DELETE | `{P}/auth/me/sessions/:id` | CHAIN; own sessions only (`mySessions.ts:27`) | `controllers/mySessions.ts:20 revokeMySession` | Y: `AuthSession.revokedAt`; emits `force_logout` to `auth-session:<id>` | `AUTH_SESSION_REVOKE` (`mySessions.ts:34`) | `components/MySessionsDialog.tsx:25` | `src/services/AccountSessions.ts:18` |
| RB-073 | POST | `{P}/auth/logout` | CHAIN (same handler, id = current session) `routes/index.ts:81` | `controllers/mySessions.ts:20 revokeMySession` | Y (as above) | `AUTH_SESSION_REVOKE` | `lib/auth.ts:137` (`logoutCurrentSession`) | `src/services/AccountSessions.ts:22` |
| RB-074 | GET | `{P}/auth/me` | CHAIN | `controllers/auth.ts:112 getMe` | N | none | `components/providers/DeveloperAccessProvider.tsx:20` | `App.tsx:61,97`; `src/hooks/useDeveloperAccess.ts:16`; `src/screens/ProfileScreen.tsx:67`; `src/screens/TrackingScreen.tsx:364` |
| RB-075 | PUT | `{P}/auth/me` | CHAIN | `controllers/auth.ts:168 updateProfile` | Y: own profile | none | NONE | `src/screens/EditProfileModal.tsx:70` |
| RB-076 | POST | `{P}/auth/me/avatar` | CHAIN; multer disk 5 MB image/* (`routes/index.ts:50-57`) | `controllers/auth.ts:219 uploadMyAvatar` | Y: file + `User.avatarUrl` | none | NONE | `src/screens/EditProfileModal.tsx:86` |
| RB-077 | POST | `{P}/auth/me/push-token` | CHAIN | `controllers/pushTokens.ts:12 savePushToken` (re-exported `auth.ts:241`) | Y: `User.pushToken`, steals token from other accounts under advisory lock | none | NONE | `src/services/PushNotifications.ts:25` |
| RB-078 | DELETE | `{P}/auth/me/push-token` | CHAIN | `controllers/pushTokens.ts:30 removePushToken` | Y | none | NONE | `src/services/PushNotifications.ts:25` (method variable) |
| RB-079 | POST | `{P}/auth/password/change` | CHAIN; in-process 5 tries / 10 min (`auth.ts:243-266`) | `controllers/auth.ts:245 changePassword` | Y: password; **does not revoke other sessions** | none | NONE | `src/screens/ProfileScreen.tsx:115` |
| RB-080 | GET | `{P}/files/checkins/:checkinId/url` | CHAIN; org check `checkins.ts:363`; `canAccessResource('tracking.history','User',owner)` `:366` | `controllers/checkins.ts:345 getCheckinUrl` | N (signed URL) | none | `app/gallery/page.tsx:95`; `components/CheckinPhotoModal.tsx:33` | NONE |
| RB-081 | GET | `{P}/tasks/:userId` | CHAIN; `canAccessResource('tracking.view','User',userId)` `tasks.ts:19` | `controllers/tasks.ts:7 getTasks` | N | none | NONE | `src/services/TaskQueue.ts:34` |
| RB-082 | PUT | `{P}/tasks/:taskId/status` | CHAIN; ownership 403 `tasks.ts:58` | `controllers/tasks.ts:38 updateTaskStatus` | Y: `Task.status` | none | NONE | `src/services/TaskQueue.ts:140` |
| RB-083 | PUT | `{P}/tasks/points/:pointId/status` | CHAIN; ownership 403 `tasks.ts:94` | `controllers/tasks.ts:71 updateTaskPointStatus` | Y: `TaskPoint.status` | none | NONE | `src/services/TaskQueue.ts:142` |
| RB-084 | POST | `{P}/location/batch` | CHAIN; self-only (`locations.ts:32`); GPS-pause/privacy window filters | `controllers/locations.ts:13 processLocationBatch` | Y: `Location` rows; emits `user_location_update`, `user_locations_batch`, `geofence_violation` | none | NONE | `src/services/SyncService.ts:357,589` |
| RB-085 | POST | `{P}/checkins` | CHAIN → `checkinUploadLimiter` → multer memory 5 MB → `RP('checkin.create')` `routes/index.ts:97`; controller scope `checkins.ts:40`, 403 "Ngoài giờ check-in" outside the 07:30-11:30 / 13:00-17:30 VN window for every role `:35`, `GPS_PRIVACY_PAUSED` `:51` | `controllers/checkins.ts:16 processCheckin` | Y: `Checkin`, `Activity`, photo upload; emits `new_checkin`, `new_activity`, `user_location_update` | none | NONE | `src/screens/TrackingScreen.tsx:1462`; `src/services/SyncService.ts:813` |
| RB-086 | POST | `{P}/checkins/batch` | CHAIN → `RP('checkin.create')` `routes/index.ts:98`; per-item scope `checkins.ts:232` | `controllers/checkins.ts:213 processCheckinBatch` | Y (as above, batched) | none | NONE | `src/services/SyncService.ts:755` |
| RB-087 | GET | `{P}/attendance/current` | CHAIN (own shift) | `controllers/attendance.ts:11 getCurrentShift` | N | none | NONE | `src/screens/TrackingScreen.tsx:331`; `src/services/ShiftRestore.ts:36` |
| RB-088 | POST | `{P}/attendance/start` | CHAIN; `userId` mismatch 403 `attendance.ts:66`; 422 outside 07:30-08:15 VN unless role `IT` (`attendance.ts:99`, `utils/trackingPolicy.ts:5`) | `controllers/attendance.ts:47 startShift` | Y: `Attendance`; emits `new_activity`, `user_location_update` | none | NONE | `src/screens/TrackingScreen.tsx:881`; `src/services/SyncService.ts:233` |
| RB-089 | POST | `{P}/attendance/end` | CHAIN; mismatch 403 `attendance.ts:182` | `controllers/attendance.ts:164 endShift` | Y; emits `new_activity` | none | NONE | `src/screens/TrackingScreen.tsx:1032`; `src/services/SyncService.ts:235` |
| RB-090 | POST | `{P}/attendance/break/start` | CHAIN | `controllers/attendance.ts:267 startBreak` | Y: `AttendanceBreak`; emits `new_activity` | none | NONE | `src/screens/TrackingScreen.tsx:1138` |
| RB-091 | POST | `{P}/attendance/break/end` | CHAIN | `controllers/attendance.ts:370 endBreak` | Y; emits `new_activity` | none | NONE | `src/screens/TrackingScreen.tsx:1184`; `src/services/SyncService.ts:234` |
| RB-092 | POST | `{P}/attendance/overtime/start` | CHAIN | `controllers/attendance.ts:482 startOvertime` | Y: shift → OVERTIME; emits `new_activity` | none | NONE | **NONE** (no mobile caller either; `SyncService.ts:231-235` only maps START/RESUME/END) |
| RB-093 | POST | `{P}/tracking/heartbeat` | CHAIN | `controllers/tracking.ts:6 processHeartbeat` | Y: `Attendance.lastHeartbeatAt`; emits `user_heartbeat_update` | none | NONE | `src/services/HeartbeatService.ts:24` |
| RB-094 | POST | `{P}/leaves` | CHAIN → `RP('leave.create')` `routes/index.ts:108` | `controllers/leave.ts:21 createLeave` | Y: `LeaveRequest` PENDING | none | NONE | `src/screens/LeaveScreen.tsx:121` |
| RB-095 | GET | `{P}/leaves` | CHAIN → `RP('leave.view')` `:109`; `resolveScope('leave.view','LeaveRequest')` `leave.ts:81` | `controllers/leave.ts:74 getLeaves` | N | none | `app/leaves/page.tsx:129`; polled by `components/Sidebar.tsx:40`, `components/navigation/LucianSideRail.tsx:117,140`, `LucianBottomTabBar.tsx:46,69`, `components/dashboard/AlertAssistant.tsx:92`, `DashboardAnalyticsSection.tsx:70`, `components/NotificationCenter.tsx:277` | `src/screens/LeaveScreen.tsx:90` |
| RB-096 | POST | `{P}/leaves/bulk-decision` | CHAIN → `RP('leave.approve')` `:110`; `hasPermission` `leave.ts:208`; scope `:237` | `controllers/leave.ts:203 bulkUpdateLeaveStatus` | Y: many `LeaveRequest` | `LEAVE_BULK_APPROVED` / `LEAVE_BULK_REJECTED` (`leave.ts:315-319`, direct `auditLog.create`) | `app/leaves/page.tsx:283` | NONE |
| RB-097 | PUT | `{P}/leaves/:id/status` | CHAIN → `RP('leave.approve')` `:111`; `canAccessResource` `leave.ts:122` | `controllers/leave.ts:108 updateLeaveStatus` | Y | `LEAVE_APPROVE` / `LEAVE_REJECT` (`leave.ts:151`) | `app/leaves/page.tsx:154,187` | NONE |
| RB-098 | POST | `{P}/leaves/:id/cancel` | CHAIN → `RP('leave.create')` `:112`; owner only `leave.ts:184` | `controllers/leave.ts:171 cancelLeave` | Y | none | NONE | `src/screens/LeaveScreen.tsx:185` |
| RB-099 | POST | `{P}/reports` | CHAIN → `RP('report.create')` `:115` | `controllers/report.ts:16 createDailyReport` | Y: upsert `DailyReport` (VN date) | none | NONE | `src/screens/ReportScreen.tsx:111` |
| RB-100 | GET | `{P}/reports` | CHAIN → `RP('report.view')` `:116`; `resolveScope('report.view','DailyReport')` `report.ts:66` | `controllers/report.ts:60 getDailyReports` | N | none | `app/reports/page.tsx:133,281`; `components/dashboard/AlertAssistant.tsx:93`; `components/NotificationCenter.tsx:278` | `src/screens/ReportScreen.tsx:69` |
| RB-101 | GET | `{P}/exempt-days/my` | CHAIN (self) | `controllers/exemptDays.ts:44 getMyExemptDays` | N | none | NONE | `src/screens/ExemptDaysModal.tsx:40` |
| RB-102 | POST | `{P}/exempt-days/my` | CHAIN; only `attendanceMode==='EXEMPT'` users (`exemptDays.ts:135`), current/previous month only | `controllers/exemptDays.ts:121 createMyExemptDay` | Y: `ExemptDayOff` | `EXEMPT_DAY_OFF_CREATE` (`exemptDays.ts:183`) | NONE | `src/screens/ExemptDaysModal.tsx:87` |
| RB-103 | DELETE | `{P}/exempt-days/my/:date` | CHAIN (self) | `controllers/exemptDays.ts:209 deleteMyExemptDay` | Y | `EXEMPT_DAY_OFF_DELETE` (`exemptDays.ts:241`) | NONE | `src/screens/ExemptDaysModal.tsx:113` |
| RB-104 | GET | `{P}/notifications/my` | CHAIN (self) | `controllers/notifications.ts:55 getMyNotifications` | N | none | `components/NotificationCenter.tsx:281` | `src/api/payroll.ts:81` |
| RB-105 | POST | `{P}/notifications/web/read-state` | CHAIN (self; ≤100 keys, key-pattern whitelist `notifications.ts:9`) | `controllers/notifications.ts:17 getWebNotificationReadState` | N (POST used as query) | none | `components/NotificationCenter.tsx:514` | NONE |
| RB-106 | POST | `{P}/notifications/web/read` | CHAIN → `webReadLimiter` 30/min `routes/index.ts:128` | `controllers/notifications.ts:36 markWebNotificationsRead` | Y: `Notification` rows of type `WEB_READ_RECEIPT` (private read receipts) + `isRead` | none | `components/NotificationCenter.tsx:600` | NONE |
| RB-107 | PUT | `{P}/notifications/:id/read` | CHAIN (self) | `controllers/notifications.ts:77 markNotificationAsRead` | Y | none | NONE | `src/api/payroll.ts:91` |
| RB-108 | POST | `{P}/notifications/read-all` | CHAIN (self) | `controllers/notifications.ts:107 markAllNotificationsAsRead` | Y | none | NONE | **NONE** |

### 2C. `routes/admin.ts` (mounted at `{P}/admin`, after `routes/payroll.ts` `/admin/payroll` mount — `routes/index.ts:135,138`)

All rows are behind CHAIN. Account rows additionally rely on `canAccessResource`/`canManageAccountRole` inside the controller (see §1.5).

| ID | Method | Full path | Middleware / role guard | Controller fn | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-109 | GET | `{P}/admin/dashboard` | `RP('reports.view')` `routes/admin.ts:59`; scope `timesheet-reports.controller.ts:45-48` | `controllers/admin/timesheet-reports.controller.ts:27 getDashboard` | N | none | `hooks/useRealtimeTracking.ts:116`; `components/NotificationCenter.tsx:279` | `src/screens/ManagerDashboardScreen.tsx:51` |
| RB-110 | GET | `{P}/admin/employees` | `RP('users.view')` `:60`; scope `tracking-history.controller.ts:27-30`; roster `role IN (USER,STAFF,ADMIN,SUPER_ADMIN,IT)` `:35` | `controllers/admin/tracking-history.controller.ts:14 getEmployees` | N | none | `hooks/useRealtimeTracking.ts:115`; `app/gallery/page.tsx:45`; `components/TimesheetExportModal.tsx:43` | `src/screens/ManagerDashboardScreen.tsx:50`; `src/screens/StaffScreen.tsx:44` |
| RB-111 | GET | `{P}/admin/employees/:id/history` | `RP('tracking.history')` `:61`; `canAccessResource` `tracking-history.controller.ts:306` | `tracking-history.controller.ts:296 getEmployeeHistory` | N | none | `app/employees/[id]/page.tsx:197`; `app/gallery/page.tsx:68`; `components/EmployeeDetailModal.tsx:135` | NONE |
| RB-112 | GET | `{P}/admin/employees/:id/route` | `RP('tracking.history')` `:62`; scope `:400` | `tracking-history.controller.ts:394 getEmployeeRoute` | N | none | `app/employees/[id]/page.tsx:198` | NONE |
| RB-113 | GET | `{P}/admin/employees/:id/locations` | `RP('tracking.history')` `:63`; scope `:549` | `tracking-history.controller.ts:539 getEmployeeLocationsPaginated` | N | none | `components/LocationDataTable.tsx:46` | NONE |
| RB-114 | GET | `{P}/admin/reconciliation` | `RP('reports.view')` `:64` | `timesheet-reports.controller.ts:308 getDailyReconciliation` | N | none | `components/payroll/DailyReconciliation.tsx:68` | NONE |
| RB-115 | GET | `{P}/admin/timesheet-range` | `RP('reports.view')` `:65` | `timesheet-reports.controller.ts:403 getTimesheetRange` | N | none | `components/payroll/WorkPayWorkspace.tsx:60`; `components/TimesheetExportModal.tsx:115` | NONE |
| RB-116 | GET | `{P}/admin/reports/summary` | `RP('reports.view')` `:66`; in-memory result cache (`timesheet-reports.controller.ts:1014`) | `timesheet-reports.controller.ts:1025 getPeriodReportSummary` | N | none | `app/reports/page.tsx:121,207`; `components/dashboard/DashboardAnalyticsSection.tsx:71`; `components/ui/LucianBarChart.tsx:135-136` | NONE |
| RB-117 | GET | `{P}/admin/accounts` | `RP('users.manage')` `:69`; `resolveScope` `accounts.controller.ts:49` | `controllers/admin/accounts.controller.ts:46 getAccounts` | N | none | `app/accounts/page.tsx:22`; `app/audit-log/page.tsx:151`; `app/employees/[id]/page.tsx:232`; `lib/organizationApi.ts:231`; `components/payroll/TimesheetImportModal.tsx:102` | NONE |
| RB-118 | POST | `{P}/admin/accounts` | `RP('users.manage')` `:70`; **SUPER_ADMIN only** `accounts.controller.ts:85`; roles USER/MANAGER/ADMIN only `:87`; EXEMPT needs `attendance.exempt.manage` `:98` | `accounts.controller.ts:82 createAccount` | Y: `User` | `USER_CREATE` (`:164`) | `app/accounts/page.tsx:155` | NONE |
| RB-119 | PUT | `{P}/admin/accounts/:id/status` | `RP('users.manage')` `:71`; IDOR + role authority `:247-257`; non-SA/IT must be creator `:260-266` | `accounts.controller.ts:233 updateAccountStatus` | Y: `isActive`; disconnects sockets | `USER_LOCK` / `USER_UNLOCK` (`:283`) | `app/accounts/page.tsx:204,226` | NONE |
| RB-120 | PUT | `{P}/admin/accounts/:id/reset-password` | `RP('users.manage')` `:72`; same authority rules `:306-325` | `accounts.controller.ts:296 resetPassword` | Y: password (**existing JWTs/sessions stay valid**) | `USER_PASSWORD_RESET` (`:337`) | `app/accounts/page.tsx:306` | NONE |
| RB-121 | DELETE | `{P}/admin/accounts/:id` | `RP('users.manage')` `:73`; self-delete 400; authority + creator rule `:186-206` | `accounts.controller.ts:177 deleteAccount` | Y: hard delete (409 `P2003` if history exists); disconnects sockets | `USER_DELETE` (`:215`) | `app/accounts/page.tsx:279` | NONE |
| RB-122 | PUT | `{P}/admin/accounts/:id/profile` | `RP('users.manage')` `:74`; role/roleId change SUPER_ADMIN only `:372`; not for IT/SUPER_ADMIN targets `:373`; `allowTrackingWithoutShift` SUPER_ADMIN only `:379`; no self attendance-mode edit `:385`; `attendance.exempt.manage` `:395` | `accounts.controller.ts:350 updateProfile` | Y: profile, dept/team, role, attendanceMode | `USER_ATTENDANCE_MODE_CHANGE` (`:458`), `USER_ROLE_CHANGE` (`:477`) | `app/employees/[id]/page.tsx:139`; `components/AccountAssignmentEditor.tsx:20` | NONE |
| RB-123 | PUT | `{P}/admin/accounts/:id/tracking-without-shift` | `RP('users.manage')` `:75`; **SUPER_ADMIN only** `accounts.controller.ts:541` | `accounts.controller.ts:538 updateTrackingWithoutShift` | Y: `allowTrackingWithoutShift` | `USER_TRACKING_WITHOUT_SHIFT_CHANGE` (`:574`) | `app/accounts/page.tsx:246` | NONE |
| RB-124 | POST | `{P}/admin/accounts/:id/avatar` | `upload.single('avatar')` runs **before** `RP('users.manage')` `routes/admin.ts:76`; authority `accounts.controller.ts:513` | `accounts.controller.ts:502 uploadAvatarController` | Y: file + `avatarUrl` | none | `app/employees/[id]/page.tsx:167` | NONE |
| RB-125 | GET | `{P}/admin/users/:userId/exempt-days` | `RP('users.manage')` `:80` only (no per-user scope, no `attendance.exempt.manage`) | `controllers/exemptDays.ts:264 getAdminUserExemptDays` | N | none | `components/EmployeeDetailModal.tsx:58` | NONE |
| RB-126 | POST | `{P}/admin/users/:userId/exempt-days` | `RP('users.manage')` `:81` | `controllers/exemptDays.ts:344 createAdminUserExemptDay` | Y | `EXEMPT_DAY_OFF_ADMIN_CREATE` (`:407`) | `components/EmployeeDetailModal.tsx:83` | NONE |
| RB-127 | DELETE | `{P}/admin/users/:userId/exempt-days/:date` | `RP('users.manage')` `:82` | `controllers/exemptDays.ts:434 deleteAdminUserExemptDay` | Y | `EXEMPT_DAY_OFF_ADMIN_DELETE` (`:471`) | `components/EmployeeDetailModal.tsx:107` | NONE |
| RB-128 | DELETE | `{P}/admin/data/retention?days=` | `RP('users.manage')` `:85` (comment: "placeholder" permission) | `controllers/admin/maintenance.controller.ts:6 cleanOldData` | **Y: permanently deletes `Location` rows older than N days for the org** | **none** | `app/accounts/page.tsx:336` | NONE |
| RB-129 | GET | `{P}/admin/organization` | `RP('system.manage')` `:88` | `controllers/organization.ts:5 getOrganization` | N | none | `lib/organizationApi.ts:106` | NONE |
| RB-130 | PUT | `{P}/admin/organization` | `RP('system.manage')` `:89` | `controllers/organization.ts:23 updateOrganization` | Y | none | `lib/organizationApi.ts:111` | NONE |
| RB-131 | GET | `{P}/admin/roles` | `RP('system.manage')` `:91`; **SUPER_ADMIN only** `accounts.controller.ts:26` | `accounts.controller.ts:23 getRoles` (returns only USER/MANAGER/ADMIN, EMPLOYEE shown as USER) | N | none | `app/employees/[id]/page.tsx:235` | NONE |
| RB-132 | GET | `{P}/admin/departments` | `RP('system.manage')` `:93` | `controllers/departments.ts:5 getDepartments` | N | none | `lib/organizationApi.ts:121` | NONE |
| RB-133 | GET | `{P}/admin/departments/:id` | `RP('system.manage')` `:94` | `departments.ts:19 getDepartment` | N | none | **NONE** | NONE |
| RB-134 | POST | `{P}/admin/departments` | `RP('system.manage')` `:95` | `departments.ts:39 createDepartment` | Y | none | `lib/organizationApi.ts:126` | NONE |
| RB-135 | PUT | `{P}/admin/departments/:id` | `RP('system.manage')` `:96` | `departments.ts:62 updateDepartment` | Y | none | `lib/organizationApi.ts:134` | NONE |
| RB-136 | DELETE | `{P}/admin/departments/:id` | `RP('system.manage')` `:97` | `departments.ts:91 deleteDepartment` | Y (blocked when children exist — `tests/gap004-delete-safety`) | none | `lib/organizationApi.ts:142` | NONE |
| RB-137 | GET | `{P}/admin/teams` | `RP('system.manage')` `:99` | `controllers/teams.ts:5 getTeams` | N | none | `lib/organizationApi.ts:151` | NONE |
| RB-138 | GET | `{P}/admin/teams/:id` | `RP('system.manage')` `:100` | `teams.ts:19 getTeam` | N | none | **NONE** | NONE |
| RB-139 | POST | `{P}/admin/teams` | `RP('system.manage')` `:101` | `teams.ts:39 createTeam` | Y | none | `lib/organizationApi.ts:156` | NONE |
| RB-140 | PUT | `{P}/admin/teams/:id` | `RP('system.manage')` `:102` | `teams.ts:74 updateTeam` | Y | none | `lib/organizationApi.ts:164` | NONE |
| RB-141 | DELETE | `{P}/admin/teams/:id` | `RP('system.manage')` `:103` | `teams.ts:103 deleteTeam` | Y | none | `lib/organizationApi.ts:172` | NONE |
| RB-142 | GET | `{P}/admin/manager-assignments` | `RP('system.manage')` `:105` | `controllers/managers.ts:6 getManagerAssignments` | N | none | `lib/organizationApi.ts:181` | NONE |
| RB-143 | POST | `{P}/admin/manager-assignments` | `RP('system.manage')` `:106`; no self-assign `managers.ts:42` | `managers.ts:24 createManagerAssignment` | Y; **force-disconnects the manager's sockets** (`managers.ts:80`) | none | `lib/organizationApi.ts:214` | NONE |
| RB-144 | DELETE | `{P}/admin/manager-assignments/:id` | `RP('system.manage')` `:107`; no self-revoke `managers.ts:102` | `managers.ts:88 deleteManagerAssignment` | Y; force-disconnect (`:109`) | none | `lib/organizationApi.ts:222` | NONE |
| RB-145 | GET | `{P}/admin/geofences` | `RP('system.manage')` `:109` | `controllers/geofences.ts:6 getGeofences` | N | none | `components/GeofenceLayer.tsx:35`; `hooks/useRealtimeTracking.ts:117,320`; `components/NotificationCenter.tsx:280` | NONE |
| RB-146 | POST | `{P}/admin/geofences` | `RP('system.manage')` `:110` | `geofences.ts:20 createGeofence` | Y | `GEOFENCE_CREATE` (`:44`) | `components/GeofenceLayer.tsx:76` | NONE |
| RB-147 | PUT | `{P}/admin/geofences/:id` | `RP('system.manage')` `:111` | `geofences.ts:57 updateGeofence` | Y | `GEOFENCE_UPDATE` (`:84`) | **NONE** | NONE |
| RB-148 | DELETE | `{P}/admin/geofences/:id` | `RP('system.manage')` `:112` | `geofences.ts:97 deleteGeofence` | Y | `GEOFENCE_DELETE` (`:112`) | **NONE** | NONE |
| RB-149 | GET | `{P}/admin/settings` | `RP('system.manage')` `:118` | `controllers/settings.ts:85 getSettings` | N | none | `components/SettingsModal.tsx:104` | NONE |
| RB-150 | PUT | `{P}/admin/settings` | `RP('system.manage')` `:119`; accepts **any key** (no whitelist) | `settings.ts:108 updateSettings` | Y: `SystemSetting` upserts; emits `settings:updated` to room `org_<id>` that no socket joins (§5) | none | `components/SettingsModal.tsx:157` | NONE |
| RB-151 | GET | `{P}/admin/system/health` | `devToolsEnabled` pre-auth `routes/index.ts:27` + `requireDeveloper` `admin.ts:120` | `settings.ts:9 getSystemHealth` | N | none | `components/SettingsModal.tsx:86` (`devFetch`) | NONE |
| RB-152 | GET | `{P}/admin/system/overview` | `devToolsEnabled` + `requireDeveloper` `admin.ts:123`; role `IT` inside `systemOverview.ts:84` | `controllers/systemOverview.ts:81 getSystemOverview` | N | none | `app/system-health/page.tsx:179` | NONE |
| RB-153 | GET | `{P}/admin/audit-logs` | CHAIN only; role ∈ IT/SUPER_ADMIN/ADMIN inside controller `audit.ts:243`; ACCOUNTANT 403 | `controllers/audit.ts:235 getAuditLogs` | N | none (DEV_* rows hidden unless developer, `audit.ts:341-346`) | `app/audit-log/page.tsx:212` | NONE |
| RB-154 | GET | `{P}/admin/sessions/active` | `devToolsEnabled` + `requireDeveloper` `admin.ts:130`; role `IT` `sessions.ts:31` | `controllers/sessions.ts:24 getActiveSessions` | N | none | `app/sessions/page.tsx:141` | NONE |
| RB-155 | POST | `{P}/admin/sessions/:userId/revoke` | CHAIN only — **no `requireDeveloper`/`devToolsEnabled`**; role `IT` `sessions.ts:179`; target must not be IT `:208` | `sessions.ts:172 revokeSession` | Y: `User.sessionsRevokedAt`; disconnects sockets | `USER_FORCE_LOGOUT` (`:232`) | `app/sessions/page.tsx:205` | NONE |
| RB-156 | GET | `{P}/admin/schedule/availability` | `RP('schedule.manage')` `:135` | `controllers/schedule.ts:21 getWeeklyAvailability` | N | none | `components/ui/LucianWeeklyAvailability.tsx:80` | NONE |
| RB-157 | PUT | `{P}/admin/schedule/availability` | `RP('schedule.manage')` `:136` | `schedule.ts:65 updateWeeklyAvailability` | Y | `SCHEDULE_AVAILABILITY_UPDATE` (`:146`) | `components/ui/LucianWeeklyAvailability.tsx:170` | NONE |
| RB-158 | GET | `{P}/admin/schedule/shifts` | `RP('schedule.manage')` `:137` | `schedule.ts:170 getWorkShifts` | N | none | `components/ui/LucianScheduleConflictResolver.tsx:72` | NONE |
| RB-159 | PUT | `{P}/admin/schedule/shifts/:id/reschedule` | `RP('schedule.manage')` `:138`; 409 on conflict | `schedule.ts:271 rescheduleWorkShift` | Y | `SHIFT_RESCHEDULE` (`:408`) | `components/ui/LucianScheduleConflictResolver.tsx:162,203` | NONE |

### 2D. `routes/dev.ts` (mounted at `{P}/dev`, **before** the global auth chain — `routes/index.ts:28`)

Router-wide chain: `devToolsEnabled` → `authenticate` → `requireDeveloper` → `requireAuthSession` (`routes/dev.ts:10`) → 120 req/min (`:12`). `/devices`, `/devices/:id/snapshots`, `POST /snapshots` additionally need `DEV_SNAPSHOTS_ENABLED` (`:18`).

| ID | Method | Full path | Guard | Controller fn | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-160 | GET | `{P}/dev/overview` | chain above; role `IT` `systemOverview.ts:84` | `controllers/systemOverview.ts:81 getSystemOverview` | N | none | `app/dev/page.tsx:31` | `src/services/DeveloperTools.ts:38` |
| RB-161 | GET | `{P}/dev/gps-privacy` | chain above; literal username `vongoccuong` `developerGpsPrivacy.ts:11` | `controllers/developerGpsPrivacy.ts:9 developerGpsPrivacy` (read) | N | none | NONE | `src/services/DeveloperGpsPrivacy.ts:46` |
| RB-162 | GET | `{P}/dev/gps-privacy/audit` | chain above; username `:31` | `developerGpsPrivacy.ts:29 developerGpsAudit` (last 20 DEV_GPS_* rows of self) | N | none | NONE | **NONE** |
| RB-163 | POST | `{P}/dev/gps-privacy` | chain above; username `:11` | `developerGpsPrivacy.ts:9` (command `{paused, pausedSince?}`) | Y: pause/resume GPS ingestion for the developer's own account; emits `user_tracking_privacy` | `DEV_GPS_PAUSE` / `DEV_GPS_RESUME` (`services/DeveloperGpsPrivacy.ts:60`) | NONE | `src/services/DeveloperGpsPrivacy.ts:43,46` |
| RB-164 | GET | `{P}/dev/devices` | chain + snapshots flag | `controllers/dev.ts:48 getDevices` | N (but writes audit) | `DEV_VIEW` (`dev.ts:33`) | `app/dev/page.tsx:32` | NONE |
| RB-165 | GET | `{P}/dev/devices/:deviceId/snapshots` | chain + snapshots flag | `controllers/dev.ts:63 getSnapshots` | N (but writes audit) | `DEV_VIEW` | `app/dev/page.tsx:44` | NONE |
| RB-166 | POST | `{P}/dev/snapshots` | chain + snapshots flag + 2 req/min/user `dev.ts:21` | `controllers/dev.ts:36 createSnapshot` | Y: `DevDiagnosticSnapshot` (7-day TTL) | none | NONE | `src/services/DeveloperSnapshots.ts:44` |

### 2E. Payroll (`routes/payroll.ts`)

`adminPayrollRouter` is mounted twice: `{P}/admin/payroll/*` (`routes/index.ts:135`) and alias `{P}/payroll/admin/*` (`routes/payroll.ts:167`). Router-wide guard `requirePayrollOrAccountant` (ACCOUNTANT + SUPER_ADMIN) `routes/payroll.ts:108`; "SA" = additionally `requirePayrollAdmin` (SUPER_ADMIN only). Web paths below are the `/admin/payroll` form; no web or mobile code uses the `/payroll/admin` alias.

| ID | Method | Path under `{P}/admin/payroll` | Guard | Controller fn | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-167 | GET | `/periods` | ACCOUNTANT+SA `payroll.ts:111` | `controllers/payroll.ts:56 getAdminPeriods` | N | none | `lib/payrollApi.ts:215` | NONE |
| RB-168 | GET | `/periods/:id` | ACCOUNTANT+SA `:112` | `payroll.ts:100 getAdminPeriodDetail` | N | none | `lib/payrollApi.ts:233` | NONE |
| RB-169 | GET | `/slips/:slipId` | ACCOUNTANT+SA `:113` | `payroll.ts:228 getAdminSlipDetail` | N (but audits the read) | `PAYROLL_SLIP_VIEW` (`payroll.ts:242`) | `lib/payrollApi.ts:338` | NONE |
| RB-170 | GET | `/slips/:slipId/salary-file-url` | ACCOUNTANT+SA `:114` | `payroll.ts:539 getAdminSalaryFileUrl` | N (audits the read) | `PAYROLL_SALARY_FILE_PREVIEW` (`payroll.ts:549`) | `lib/payrollApi.ts:539` | NONE |
| RB-171 | POST | `/periods/:id/publish-salary` | ACCOUNTANT+SA `:117` | `payroll.ts:424 publishAdminSalaryPeriod` | Y: salary slips → PUBLISHED, notifications + push | `PAYROLL_PERIOD_PUBLISH_SALARY` (`PayrollService.ts:2487`) | `lib/payrollApi.ts:546` | NONE |
| RB-172 | GET | `/salary-profiles` | ACCOUNTANT+SA `:120` | `payroll.ts:691 getAdminSalaryProfiles` | N | none | `lib/payrollApi.ts:632` | NONE |
| RB-173 | POST | `/salary-profiles/import` | ACCOUNTANT+SA `:121` (same handler as bulk-upsert) | `payroll.ts:717 importAdminSalaryProfiles` | Y | `SALARY_PROFILES_IMPORT` (`PayrollService.ts:1819`) | **NONE** (web uses `/bulk-upsert`) | NONE |
| RB-174 | POST | `/salary-profiles/bulk-upsert` | ACCOUNTANT+SA `:122` | `payroll.ts:717 importAdminSalaryProfiles` | Y | `SALARY_PROFILES_IMPORT` | `lib/payrollApi.ts:642` | NONE |
| RB-175 | POST | `/salary-profiles/preview` | ACCOUNTANT+SA `:123` | `payroll.ts:740 previewAdminSalaryProfiles` | N | none | `lib/payrollApi.ts:652` | NONE |
| RB-176 | DELETE | `/salary-profiles/:userId` | ACCOUNTANT+SA `:124` | `payroll.ts:760 deleteAdminSalaryProfile` | Y | `SALARY_PROFILE_DELETE` (`PayrollService.ts:2038`) | `lib/payrollApi.ts:667` | NONE |
| RB-177 | PATCH | `/slips/:slipId/items/:itemId/override` | ACCOUNTANT+SA `:127` | `payroll.ts:778 overrideAdminPayrollItem` | Y: manual item amount (row-locked) | `PAYROLL_ITEM_MANUAL_OVERRIDE` (`PayrollService.ts:2120`) | `lib/payrollApi.ts:679` | NONE |
| RB-178 | DELETE | `/slips/:slipId/items/:itemId/override` | ACCOUNTANT+SA `:128` | `payroll.ts:806 resetAdminPayrollItemOverride` | Y | `PAYROLL_ITEM_OVERRIDE_RESET` (`:2186`) | `lib/payrollApi.ts:690` | NONE |
| RB-179 | POST | `/periods` | **SA** `:131` | `payroll.ts:75 createAdminPeriod` | Y | `PAYROLL_PERIOD_CREATE` (`PayrollService.ts:578`) | `lib/payrollApi.ts:225` | NONE |
| RB-180 | PUT | `/periods/:id` | **SA** `:132` | `payroll.ts:122 updateAdminPeriod` | Y | `PAYROLL_PERIOD_UPDATE` (`:614`) | `lib/payrollApi.ts:241` | NONE |
| RB-181 | DELETE | `/periods/:id` | **SA** `:133` | `payroll.ts:143 deleteAdminPeriod` | Y | `PAYROLL_PERIOD_DELETE` (`:651`) | `lib/payrollApi.ts:249` | NONE |
| RB-182 | POST | `/periods/:id/slips` | ACCOUNTANT+SA `:134` (guard relaxed from SA in working tree) | `payroll.ts:163 upsertAdminSlip` | Y | `PAYROLL_SLIP_UPSERT` (`:794`) | `lib/payrollApi.ts:330` | NONE |
| RB-183 | POST | `/periods/:id/publish` | **SA** `:135` | `payroll.ts:284 publishAdminPeriod` | Y: timesheet publish | `PAYROLL_PERIOD_PUBLISH` (`:958`) | `lib/payrollApi.ts:261` | NONE |
| RB-184 | POST | `/periods/:id/revoke` | **SA** `:136` | `payroll.ts:310 revokeAdminPeriod` | Y | `PAYROLL_PERIOD_REVOKE` (`:1067`) | `lib/payrollApi.ts:281` | NONE |
| RB-185 | POST | `/periods/:id/reopen` | **SA** `:137` | `payroll.ts:336 reopenAdminPeriod` | Y | `PAYROLL_PERIOD_REOPEN` (`:1125`) | `lib/payrollApi.ts:301` | NONE |
| RB-186 | DELETE | `/slips/:slipId` | **SA** `:138` | `payroll.ts:263 deleteAdminSlip` | Y | `PAYROLL_SLIP_DELETE` (`:876`) | `lib/payrollApi.ts:343` | NONE |
| RB-187 | POST | `/slips/:slipId/adjustments` | ACCOUNTANT+SA `:140` | `payroll.ts:827 createAdminAdjustment` | Y: adjustment request on a published slip | `PAYROLL_ADJUSTMENT_REQUEST` (`:2290`) | **NONE** | NONE |
| RB-188 | GET | `/slips/:slipId/adjustments` | ACCOUNTANT+SA `:141` | `payroll.ts:838 listAdminAdjustments` | N | none | **NONE** | NONE |
| RB-189 | GET | `/adjustments` | ACCOUNTANT+SA `:142` | `payroll.ts:838 listAdminAdjustments` | N | none | **NONE** | NONE |
| RB-190 | POST | `/adjustments/:id/approve` | **SA** `:143`; requester ≠ approver `PayrollService.ts:2319` | `payroll.ts:860 approveAdminAdjustment` | Y (no payment created) | `PAYROLL_ADJUSTMENT_APPROVE` (`:2346`) | **NONE** | NONE |
| RB-191 | POST | `/adjustments/:id/reject` | **SA** `:144` | `payroll.ts:861 rejectAdminAdjustment` | Y | `PAYROLL_ADJUSTMENT_REJECT` (`:2346`) | **NONE** | NONE |
| RB-192 | POST | `/adjustments/:id/cancel` | ACCOUNTANT+SA `:145`; requester only `PayrollService.ts:2365` | `payroll.ts:864 cancelAdminAdjustment` | Y | `PAYROLL_ADJUSTMENT_CANCEL` (`:2372`) | **NONE** | NONE |
| RB-193 | POST | `/import-timesheet` | ACCOUNTANT+SA `:146` (relaxed from SA) | `payroll.ts:199 importTimesheet` | Y: slips from Excel rows | `PAYROLL_TIMESHEET_IMPORT` (`:1556`) | `lib/payrollApi.ts:445` | NONE |
| RB-194 | POST | `/periods/:id/salary-files` | ACCOUNTANT+SA `:147`; multer memory ≤100 files × 5 MB | `payroll.ts:450 uploadAdminSalaryFiles` | Y: temp storage | `PAYROLL_SALARY_FILES_UPLOAD` (`payroll.ts:465`) | `lib/payrollApi.ts:499` | NONE |
| RB-195 | POST | `/periods/:id/assign-salary-file` | ACCOUNTANT+SA `:148` | `payroll.ts:490 assignAdminSalaryFile` | Y | `PAYROLL_SALARY_FILE_ASSIGN` (`:2940,3049`) | **NONE — web calls `/periods/:id/salary-files/assign` (`lib/payrollApi.ts:516`), a path that does not exist (§4.2)** | NONE |
| RB-196 | POST | `/periods/:id/salary-slips` | ACCOUNTANT+SA `:149` | `payroll.ts:566 saveAdminSalarySlip` | Y | `PAYROLL_SALARY_SLIP_SAVE` (`:2716`) | **NONE** | NONE |
| RB-197 | POST | `/periods/:id/salary-slips/batch` | ACCOUNTANT+SA `:150` | `payroll.ts:589 saveAdminSalarySlipsBatch` | Y | `PAYROLL_SALARY_SLIPS_BATCH_SAVE` (`payroll.ts:604`) | **NONE** | NONE |
| RB-198 | POST | `/slips/:slipId/salary-file` | ACCOUNTANT+SA `:151`; multer memory 5 MB | `payroll.ts:512 replaceAdminSalarySlipFile` | Y | `PAYROLL_SALARY_FILE_REPLACE` (`:3104`) | `lib/payrollApi.ts:529` | NONE |
| RB-199 | GET | `{P}/payroll/my-slips` | CHAIN → `employeePayrollLimiter` 60/15 min (`payroll.ts:159`); **no role check — any authenticated role, own slips only** | `payroll.ts:361 getMyPayrollSlips` | N (audits read) | `PAYROLL_MY_SLIPS_VIEW` (`:369`) | NONE | `src/api/payroll.ts:63` |
| RB-200 | GET | `{P}/payroll/my-slips/:id` | same `:160` | `payroll.ts:387 getMyPayrollSlipDetail` | N (audits read) | `PAYROLL_MY_SLIP_DETAIL_VIEW` (`:402`) | NONE | `src/api/payroll.ts:72` |
| RB-201 | GET | `{P}/payroll/my-salary-slips` | same `:163` | `payroll.ts:629 getMySalarySlips` | N (audits read) | `PAYROLL_MY_SALARY_SLIPS_VIEW` (`:637`) | NONE | `src/api/payroll.ts:169` |
| RB-202 | GET | `{P}/payroll/my-salary-slips/:id` | same `:164` | `payroll.ts:655 getMySalarySlipDetail` | N (audits read) | `PAYROLL_MY_SALARY_SLIP_DETAIL_VIEW` (`:669`) | NONE | `src/api/payroll.ts:178` |
| RB-203 | — | `PAYROLL_CHANGE_REJECTED` | Not a route: written by the shared error handler when a write hits a published slip (409 `PAYROLL_*` code) | `controllers/payroll.ts:16-18` | — | `PAYROLL_CHANGE_REJECTED` | — | — |

### 2F. Accounting (`routes/accounting.ts`, mounted at `{P}/accounting` — `routes/index.ts:77`)

Router-wide: `requireAccounting` (ACCOUNTANT + SUPER_ADMIN) `routes/accounting.ts:35`, 120 req/min per org:user `:36-48`, `Cache-Control: no-store` `:49-52`. All handlers wrapped by `safe()` (errors → `AccountingError` status or 409 duplicate / 503 "Chưa xác nhận xử lý"). Web calls go through `authFetch(`${API}/api/v1/accounting${path}`)`.

| ID | Method | Path under `{P}/accounting` | Extra guard / rule | Handler (path:line) | Mutates? | Audit / history | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-204 | GET | `/context` | — | inline `accounting.ts:114` → `{id,role,selfApproval:false}` | N | none | `components/accounting/AccountingWorkspace.tsx:156` | NONE |
| RB-205 | GET | `/entries?month&module&filter&page&search` | modules overview/cash/advances/debts/payroll; filters ALL/DRAFT/REVIEW/PAYMENT/SETTLEMENT/OVERDUE/RECONCILE | inline `accounting.ts:120`; SQL `overview()` `:106` | N | none | `AccountingWorkspace.tsx:189` | NONE |
| RB-206 | GET | `/summary?month` | — | inline `accounting.ts:165` | N | none | `AccountingWorkspace.tsx:191` | NONE |
| RB-207 | GET | `/tasks` | "Việc của tôi" read-only groups (cap 5/group); `canReviewPayrollAdjustment` = SUPER_ADMIN `:185` | inline `accounting.ts:229` | N (test asserts zero writes) | none | `components/accounting/TaskInbox.tsx:92` | NONE |
| RB-208 | GET | `/accounts?all=1` | — | inline `:335` → `services/accounting/accounts.ts:122 list` | N | none | `AccountCatalog.tsx:46`; `BankConnectionsPanel.tsx:48`; `BankReconciliation.tsx:17`; `StatementImportPanel.tsx:56` | NONE |
| RB-209 | POST | `/accounts` | `bookTreatment` other than UNDECIDED needs SUPER_ADMIN (`accounts.ts:118`) | inline `:341` → `accounts.ts:129 create` | Y | `ACCOUNTING_ACCOUNT_CREATE` (`accounts.ts:137`) | `AccountCatalog.tsx:88` | NONE |
| RB-210 | PUT | `/accounts/:id` | optimistic `version`; treatment change SUPER_ADMIN only | inline `:348` → `accounts.ts:141 update` | Y | `ACCOUNTING_ACCOUNT_UPDATE` (`:158`) | `AccountCatalog.tsx:88,107` | NONE |
| RB-211 | GET | `/parties?q&limit` | — | inline `:356` → `parties.ts:136 searchParties` | N | none | `EntryWizard.tsx:226`; `BankWorklist.tsx:60` | NONE |
| RB-212 | POST | `/parties` | duplicate-name confirm (`confirmDistinct`) | inline `:364` → `parties.ts:106 createParty` | Y | `ACCOUNTING_PARTY_CREATE` (`parties.ts:112`) | `EntryWizard.tsx:247` | NONE |
| RB-213 | PUT | `/parties/:id` | optimistic version | inline `:371` → `parties.ts:116 updateParty` | Y | `ACCOUNTING_PARTY_UPDATE` (`:128`) | **NONE** | NONE |
| RB-214 | GET | `/categories` | — | inline `:378` → `parties.ts:186 categories` | N | none | `EntryWizard.tsx:349` | NONE |
| RB-215 | GET | `/entries/duplicate-check` | — | inline `:382` → `parties.ts:173 duplicateCheck` | N | none | `EntryWizard.tsx:414` | NONE |
| RB-216 | GET | `/payroll-sources?month` | PUBLISHED salary slips with net > 0 (max 500) | inline `:398` | N | none | `AccountingWorkspace.tsx:193` | NONE |
| RB-217 | GET | `/entries/:id` | — | inline `:409` | N | none | `AccountingWorkspace.tsx:231` | NONE |
| RB-218 | GET | `/entries/:id/history?offset` | — | inline `:451` | N | none | `AccountingWorkspace.tsx:424` | NONE |
| RB-219 | POST | `/entries` | idempotent via request hash | inline `:475` → `workflow.ts:131 create` | Y | `AccountingHistory: CREATE` (`workflow.ts:167`) | `AccountingWorkspace.tsx:330` | NONE |
| RB-220 | PUT | `/entries/:id` | creator only, DRAFT/REJECTED `workflow.ts:174` | inline `:484` → `workflow.ts:170 edit` | Y | `AccountingHistory: EDIT` (`:191`) | `AccountingWorkspace.tsx:330` | NONE |
| RB-221 | POST | `/entries/:id/transition` | actions SUBMIT / POST / APPROVE / REJECT / CANCEL / REFRESH_PAYROLL / RESTORE; payroll entries need another approver (`requireOtherActor` `:240`) | loop `accounting.ts:493-510` → `workflow.ts:193 transition` | Y | `AccountingHistory: SUBMIT/POST_DIRECT/APPROVE/REJECT/CANCEL/PAYROLL_SOURCE_REFRESH/RESTORE` (`workflow.ts:278,297`) | `AccountingWorkspace.tsx:352` (via `startAction`, lines 1326/1343) | NONE |
| RB-222 | POST | `/entries/:id/payments` | records money out-of-system; no bank transfer | loop → `workflow.ts:319 pay` | Y: `AccountingMovement` | `AccountingHistory: PAYMENT` (`:353`) | `AccountingWorkspace.tsx:352` (line 1420) | NONE |
| RB-223 | POST | `/entries/:id/settlements` | advances expense/return | loop → `workflow.ts:362 settle` | Y: `AccountingSettlement` (+ movement) | `AccountingHistory: SETTLEMENT` (`:409`) | `AccountingWorkspace.tsx:352` (line 1443) | NONE |
| RB-224 | POST | `/entries/:id/reconcile` | — | loop → `workflow.ts:420 reconcile` | Y: `reconciledVersion` | `AccountingHistory: RECONCILE` (`:432`) | `AccountingWorkspace.tsx:352` (line 1462) | NONE |
| RB-225 | POST | `/entries/:id/adjustments` | request correction of a recorded money row | loop → `workflow.ts:434 adjustment` | Y: `AccountingAdjustment` | `AccountingHistory: ADJUSTMENT_REQUEST` (`:455`) | `AccountingWorkspace.tsx:352` (lines 1139/1201) | NONE |
| RB-226 | POST | `/entries/:id/adjustment-decision` | requester ≠ decider | loop → `workflow.ts:462 decideAdjustment` | Y: reversal movement / voided settlement | `AccountingHistory: ADJUSTMENT_APPROVE/REJECT` (`:511`) | `AccountingWorkspace.tsx:352` (lines 1261/1276) | NONE |
| RB-227 | POST | `/entries/:id/documents` | `documentLimiter` 10/min; multer 2 MB × 1; magic-byte check PDF/PNG/JPEG; ≤5 per entry | inline `accounting.ts:524-582` | Y: `AccountingDocument` blob + version bump | `AccountingHistory: DOCUMENT_ADD` (`:573`) | `AccountingWorkspace.tsx:386` | NONE |
| RB-228 | GET | `/documents/:id` | org-scoped; returns attachment | inline `:583` | N, **but writes a history row** | `AccountingHistory: DOCUMENT_VIEW` (`:594`) | `AccountingWorkspace.tsx:402` | NONE |
| RB-229 | GET | `/bank?month&from&to&state&search&account&accountId&direction&classification&page&candidatePage&export=1` | only `visibility='SHARED'` & non-sandbox lines; export ≤10 000 rows, range ≤366 days; RepeatableRead txn | inline `:604` | N | none | `BankReconciliation.tsx:24,27` (list + export) | NONE |
| RB-230 | POST | `/bank/import/preview` | max 500 rows | inline `:629` → `bankStatements.ts:141 previewImport` | N | none | `StatementImportPanel.tsx:88` | NONE |
| RB-231 | POST | `/bank/import` | needs `accountId` once any BANK account is declared (`ACCOUNT_REQUIRED`) | inline `:630` → `bankStatements.ts:157 importForAccount` (or legacy `bank.ts:6 importStatement`) | Y: `AccountingBankTransaction` + import record | `ACCOUNTING_BANK_IMPORT` (`bankStatements.ts:180`); legacy path: none seen | `StatementImportPanel.tsx:164` | NONE |
| RB-232 | GET | `/bank/imports?accountId` | — | inline `:638` → `bankStatements.ts:184 listImports` | N | none | `StatementImportPanel.tsx:48` | NONE |
| RB-233 | POST | `/bank/classify` | label ∈ UNCLASSIFIED/FUNDING/REVENUE/EXPENSE/PURCHASE/ADVANCE/INTERNAL_TRANSFER | inline `:639` → `bankStatements.ts:193 classify` | Y | `ACCOUNTING_BANK_CLASSIFY` (`:214`) | `BankReconciliation.tsx:29`; `BankWorklist.tsx:105,125` | NONE |
| RB-234 | GET | `/bank/worklist?accountId` | read-only | inline `:640` → `services/bank/cofounder.ts:21 worklist` | N | none | `BankWorklist.tsx:60` | NONE |
| RB-235 | POST | `/bank/:id/create-entry` | account must be SUPER_ADMIN-declared COMPANY book (`bankPosting.ts:50-52`) | inline `:641` → `bankPosting.ts:29 createEntryFromLine` | Y: entry + movement + match | `ACCOUNTING_BANK_CREATE_ENTRY` (`bankPosting.ts:81`) + `AccountingHistory: CREATE/POST_DIRECT/PAYMENT/BANK_MATCH` | `BankWorklist.tsx:137` | NONE |
| RB-236 | GET | `/bank/:id/candidates` | — | inline `:642` → `bankPosting.ts:87 candidatesFor` | N | none | `BankWorklist.tsx:124` | NONE |
| RB-237 | POST | `/bank/:id/match` | body `{movementId, note, confirm}` | inline `:643` → `bank.ts:21 matchMovement` | Y: links statement line ↔ movement | `AccountingHistory: BANK_MATCH` (`bank.ts:36`) | `BankReconciliation.tsx:37`; `BankWorklist.tsx:172` | NONE |

### 2G. Bank integration (`routes/bankIntegration.ts`, mounted at `{P}/bank-integration` — `routes/index.ts:78`)

Router-wide guard: ACCOUNTANT + SUPER_ADMIN (`routes/bankIntegration.ts:19-24`); `adminOnly` = SUPER_ADMIN (`:25`).

| ID | Method | Path under `{P}/bank-integration` | Guard | Handler | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-238 | GET | `/connections` | router guard `:39` | `services/bank/connections.ts:88 listConnections` (never selects ciphertext) | N | none | `components/accounting/BankConnectionsPanel.tsx:48`; `CashflowLive.tsx:56` | NONE |
| RB-239 | POST | `/connections` | `adminOnly` `:40` | `connections.ts:103 createConnection` | Y | `BANK_CONNECTION_CREATE` (`:128`) | `BankConnectionsPanel.tsx:153` | NONE |
| RB-240 | POST | `/connections/:id/activate` | `adminOnly` `:41`; requires owner-grant evidence | `connections.ts:144 activate` | Y: stores encrypted token/secret | `BANK_CONNECTION_ACTIVATE` (`:186`) | `BankConnectionsPanel.tsx:213` | NONE |
| RB-241 | POST | `/connections/:id/status` | `adminOnly` `:42` (pause/resume/revoke) | `connections.ts:190 setStatus` | Y | `BANK_CONNECTION_PAUSE`/`RESUME`/`REVOKE` (`:204`) | `BankConnectionsPanel.tsx:136,137,254` | NONE |
| RB-242 | POST | `/connections/:id/share-scope` | `adminOnly` `:43` | `connections.ts:209 setShareScope` | Y: releases/holds lines | `BANK_CONNECTION_SHARE_SCOPE` (`:219,220`) | `BankConnectionsPanel.tsx:266` | NONE |
| RB-243 | POST | `/connections/:id/sync` | router guard (ACCOUNTANT too) `:44` | inline `:44-62` → `poller.ts:54 pollConnection` or `ingest.ts:155 syncConnection` | Y: pulls provider events | none | `BankConnectionsPanel.tsx:131` | NONE |
| RB-244 | POST | `/inbox/process` | `adminOnly` `:63` | `ingest.ts:114 processInbox` | Y: drains webhook inbox | none | **NONE** | NONE |
| RB-245 | GET | `/flow/summary?from&to&sandbox` | router guard `:65` | `services/bank/funding.ts:184 flowSummary` | N | none | `CashflowLive.tsx:56` | NONE |
| RB-246 | GET | `/cofounder/summary?from&to` | router guard `:72` | `services/bank/cofounder.ts:96 cofounderSummary` | N | none | `components/accounting/CofounderDashboard.tsx:52` | NONE |
| RB-247 | GET | `/funding/suggestions?includeWeak&sandbox` | router guard `:79` | `funding.ts:43 suggestions` | N | none | `CashflowLive.tsx:56` | NONE |
| RB-248 | GET | `/funding/transfers?sandbox` | router guard `:80` | `funding.ts:168 listTransfers` | N | none | `CashflowLive.tsx:56` | NONE |
| RB-249 | POST | `/funding/confirm` | router guard `:81` | `funding.ts:97 confirm` | Y | `BANK_FUNDING_CONFIRM` (`:129`) | `CashflowLive.tsx:82` | NONE |
| RB-250 | POST | `/funding/:id/complete` | router guard `:82` | `funding.ts:134 complete` | Y | `BANK_FUNDING_CONFIRM` (`:153`) | **NONE** | NONE |
| RB-251 | POST | `/funding/:id/dissolve` | router guard `:83` | `funding.ts:158 dissolve` | Y | `BANK_FUNDING_REJECT` (`:164`) | **NONE** | NONE |

### 2H. Bank webhook (`routes/bankWebhook.ts`, mounted at `/api/v1/bank-webhooks` in `src/index.ts:74`, before the JSON parser)

| ID | Method | Full path | Guard | Handler | Mutates? | Audit | Web-admin caller | Mobile caller |
|---|---|---|---|---|---|---|---|---|
| RB-252 | POST | `/api/v1/bank-webhooks/:connectionId` | **public**; 404 unless `BANK_WEBHOOKS_ENABLED==='true'` (`bankWebhook.ts:13-14`); 300 req/min per connection; raw body ≤256 kb; signature must verify against that connection's secret | `services/bank/ingest.ts:21 receiveWebhook`, then `processInbox` + `verifyAllPending` via `setImmediate` (`bankWebhook.ts:25`) | Y: inbox event stored only if authenticated | none | NONE (UI only builds the URL to paste at the provider: `components/accounting/connectionsLogic.ts:58`) | NONE |

---
## 3. Endpoints with NO web-admin caller ("hidden" capabilities)

Grouped by risk to the redesign. "Guess" is inferred from the controller/service, not from product documentation; `CLARIFY` = purpose or ownership unclear.

### 3A. Admin-capable endpoints with no web UI at all (and no mobile caller) — need a UI home or an explicit decision

| ID | Endpoint | Backend guard | Guess of purpose | Status |
|---|---|---|---|---|
| RB-253 | `POST /admin/payroll/slips/:slipId/adjustments` | ACCOUNTANT + SUPER_ADMIN (`routes/payroll.ts:140`) | Request a correction ("điều chỉnh") to an already-published payroll slip; delta computed server-side, original slip untouched | Whole adjustment workflow has **no web UI**: only the accounting `TaskInbox` shows two groups "Điều chỉnh lương chờ duyệt" / "Điều chỉnh lương bạn đã gửi" and they are **not clickable** (`components/accounting/TaskInbox.tsx:109-111,170` handles only `ENTRY` and `BANK`). SUPER_ADMIN therefore cannot approve from the UI. |
| RB-254 | `GET /admin/payroll/slips/:slipId/adjustments`, `GET /admin/payroll/adjustments` | ACCOUNTANT + SUPER_ADMIN (`:141-142`) | List adjustments per slip / org-wide (filter status PENDING/APPROVED/REJECTED/CANCELLED) | same as above |
| RB-255 | `POST /admin/payroll/adjustments/:id/approve` and `/reject` | SUPER_ADMIN only, requester ≠ decider (`:143-144`, `PayrollService.ts:2319`) | Decide an adjustment; reject needs ≥5-char reason (`PayrollService.ts:2321`); no payment is created | same as above — **highest-priority hidden capability** |
| RB-256 | `POST /admin/payroll/adjustments/:id/cancel` | ACCOUNTANT + SUPER_ADMIN, requester only (`:145`, `PayrollService.ts:2365`) | Requester withdraws own pending adjustment | same as above |
| RB-257 | `POST /admin/payroll/periods/:id/salary-slips`, `POST /admin/payroll/periods/:id/salary-slips/batch` | ACCOUNTANT + SUPER_ADMIN (`:149-150`) | Create/replace accounting salary slips (single / batch) from structured data | **CLARIFY** — not used by `lib/payrollApi.ts`; likely superseded by Excel import + `prepare-salary` (which is itself unrouted, §4.2) |
| RB-258 | `POST /admin/payroll/periods/:id/assign-salary-file` | ACCOUNTANT + SUPER_ADMIN (`:148`) | Attach an uploaded salary file (PDF/image) to an employee slip | UI exists but calls the wrong URL (§4.2 row 1) |
| RB-259 | `POST /admin/payroll/salary-profiles/import` | ACCOUNTANT + SUPER_ADMIN (`:121`) | Alias of `/bulk-upsert` (same handler `importAdminSalaryProfiles`) | Alias only; web uses `/bulk-upsert` |
| RB-260 | `/api/v1/payroll/admin/*` (whole `adminPayrollRouter` alias) | same guards (`routes/payroll.ts:167`) | Second mount path for the admin payroll API | Alias only |
| RB-261 | `PUT /admin/geofences/:id`, `DELETE /admin/geofences/:id` | `RP('system.manage')` (`routes/admin.ts:111-112`); audits `GEOFENCE_UPDATE/DELETE` | Edit / remove a "vùng chấm công" | Web `components/GeofenceLayer.tsx:35,76` only lists and creates. Audit-log UI offers filters for these events (`app/audit-log/page.tsx:70-72`) so edits/deletes are expected to exist somewhere. |
| RB-262 | `GET /admin/departments/:id`, `GET /admin/teams/:id` | `RP('system.manage')` (`:94,:100`) | Single-record read | Web uses the list endpoints only; low risk |
| RB-263 | `PUT /accounting/parties/:id` | ACCOUNTANT + SUPER_ADMIN (`routes/accounting.ts:371`) | Rename / edit partner (tax code), versioned; audits `ACCOUNTING_PARTY_UPDATE` | No edit-partner UI (`EntryWizard.tsx` only searches and creates). **CLARIFY** whether an edit screen is planned. |
| RB-264 | `POST /bank-integration/inbox/process` | SUPER_ADMIN (`routes/bankIntegration.ts:63`) | Manually drain the webhook inbox | Cron already does it every minute (`jobs/cron.ts:190`); manual trigger has no UI |
| RB-265 | `POST /bank-integration/funding/:id/complete`, `POST /bank-integration/funding/:id/dissolve` | ACCOUNTANT + SUPER_ADMIN (`:82-83`) | Complete the missing leg of a one-sided pending funding transfer / dissolve (unlink) a confirmed one; audits `BANK_FUNDING_CONFIRM` / `BANK_FUNDING_REJECT` | `CashflowLive.tsx:82` only calls `/funding/confirm`. Un-linking a wrong funding match has no UI. |
| RB-266 | `GET /dev/gps-privacy/audit` | developer only (`routes/dev.ts:15`) | Last 20 DEV_GPS_PAUSE/RESUME rows of the developer's own account | No caller anywhere (web or mobile) |
| RB-267 | `POST /attendance/overtime/start` | CHAIN (self) | Start overtime inside the 30-minute window before 17:30 | No caller in web **or mobile** (`SyncService.ts:231-235` maps only START/RESUME/END). **CLARIFY** whether overtime start is wired through another path (e.g. the shift state machine) or is unused. |
| RB-268 | `POST /notifications/read-all` | CHAIN (self) | Mark all in-app notifications read | No caller in web or mobile |
| RB-269 | `GET /` and `GET /health` | public | Uptime / DB ping | Infra only (mobile pings `/` to wake the Render dyno, `App.tsx:121`) |
| RB-270 | `POST /bank-webhooks/:connectionId` | public, HMAC per connection | Receive bank-provider events | By design called by the provider; web only prints the URL (`connectionsLogic.ts:58`) |

### 3B. Self-service endpoints that exist only for the mobile app (the web admin has no equivalent screen)

These are expected to be mobile-only, but the redesign should know the web-admin user has **no UI** for them even though the same JWT could call them (backend does not distinguish clients).

| ID | Endpoint(s) | Mobile caller | Note |
|---|---|---|---|
| RB-271 | `PUT /auth/me`, `POST /auth/me/avatar` | `EditProfileModal.tsx:70,86` | Web has no "edit my profile / avatar" screen (web edits others via `/admin/accounts/:id/profile`) |
| RB-272 | `POST /auth/password/change` | `ProfileScreen.tsx:115` | **Web-admin has no change-own-password UI** |
| RB-273 | `POST/DELETE /auth/me/push-token` | `PushNotifications.ts:25` | device-only |
| RB-274 | `POST /auth/mobile-identity` | `MobileIdentity.ts:44` | Firebase self-registration, env-gated |
| RB-275 | `GET /tasks/:userId`, `PUT /tasks/:taskId/status`, `PUT /tasks/points/:pointId/status` | `TaskQueue.ts:34,140,142` | Web has no task UI at all (tasks are read by mobile only) — **CLARIFY** who creates `Task`/`TaskPoint` (no create endpoint exists in any router; only seeded by `prisma/seed.ts:43-68`) |
| RB-276 | `POST /location/batch`, `POST /checkins`, `POST /checkins/batch`, `GET /attendance/current`, `POST /attendance/{start,end,break/start,break/end}`, `POST /tracking/heartbeat` | `SyncService.ts`, `TrackingScreen.tsx`, `HeartbeatService.ts`, `ShiftRestore.ts` | Field-staff data capture |
| RB-277 | `POST /leaves`, `POST /leaves/:id/cancel`, `POST /reports` | `LeaveScreen.tsx:121,185`, `ReportScreen.tsx:111` | Web only reads/decides |
| RB-278 | `GET/POST/DELETE /exempt-days/my` | `ExemptDaysModal.tsx:40,87,113` | Web edits on behalf of users via `/admin/users/:userId/exempt-days` (`EmployeeDetailModal.tsx:58-107`) |
| RB-279 | `PUT /notifications/:id/read` | `src/api/payroll.ts:91` | Web uses `/notifications/web/read*` receipts instead |
| RB-280 | `GET /payroll/my-slips`, `/my-slips/:id`, `/my-salary-slips`, `/my-salary-slips/:id` | `src/api/payroll.ts:63,72,169,178` | Employee payslips; no role gate beyond login (any role incl. IT can call; returns own data only) |
| RB-281 | `GET /files/local/:bucket/*` | web `app/gallery/page.tsx:90` builds this URL; no mobile caller | capability URL, unauthenticated |
| RB-282 | `/dev/overview`, `/dev/gps-privacy` (GET/POST), `/dev/snapshots` | `DeveloperTools.ts:38`, `DeveloperGpsPrivacy.ts:43,46`, `DeveloperSnapshots.ts:44` | developer-only; web `app/dev/page.tsx` uses overview/devices/snapshots reads |

---

## 4. Role mismatches and contract mismatches

### 4.1 Frontend hides something the backend allows / shows something the backend rejects

| ID | Area | Frontend (path:line) | Backend (path:line) | Direction | Consequence for the redesign |
|---|---|---|---|---|---|
| RB-283 | **MANAGER in the web nav** | `components/Sidebar.tsx:19-20`, `navigation/LucianSideRail.tsx:48-49`, `LucianCommandPalette.tsx:184-185` list `MANAGER` for "Đơn nghỉ phép" and "Báo cáo", `NotificationCenter.tsx:273` treats MANAGER as `canManageLeaves` | Login screen refuses the role: `app/login/page.tsx:104`, `lib/auth.ts:35` (`isAuthenticated` also false) vs backend fully supports MANAGER scoping (`AuthorizationService.ts:76-136`, `SocketService.ts:70-86`, mobile manager dashboard) | UI shows a role that can never log in | Manager-scoped web views are unreachable today; redesign must not assume a MANAGER web user, but backend + mobile already serve one (a MANAGER token from the mobile login works against every `/admin/*` route it has permission for) |
| RB-284 | **IT is hidden from pages it can call** | `Sidebar.tsx:19-22`, `LucianSideRail.tsx:48-51`: "Đơn nghỉ phép", "Báo cáo", "Phòng ban & Đội nhóm", "Tài khoản" exclude IT | `AuthorizationService.ts:44` — IT passes **every** `requirePermission` and is org-wide (`:71`): leave approve, reports, organization/departments/teams/manager-assignments/geofences/settings, account lock/unlock/reset/delete (non-privileged targets), schedule, data-retention purge | Backend allows, UI hides | Hidden power: IT can hit these APIs directly. Only `createAccount`, `getRoles`, role change and tracking-without-shift stay SUPER_ADMIN-only inside controllers (`accounts.controller.ts:26,85,372,541`). |
| RB-285 | **IT sees the payroll panel text but is denied** | `components/payroll/PayrollPeriods.tsx:203` says "…Kế toán (ACCOUNTANT), Quản trị cấp cao (SUPER_ADMIN) **hoặc IT được cấp quyền**"; `lib/auth.ts:47-62` excludes IT | `routes/payroll.ts:74-86` rejects IT (also `financial-rbac-p0.test.ts:77`) | Copy says IT is allowed, logic denies | Cosmetic, but wording must match rules |
| RB-286 | **ADMIN and `system.manage`** | `Sidebar.tsx:21-22`, `LucianSideRail.tsx:50-51`: "Phòng ban & Đội nhóm" shown to ADMIN; `app/organization/page.tsx:161,478` has a fallback "Yêu cầu quyền system.manage" | `routes/admin.ts:88-119` requires `system.manage` which no migration/script creates or grants (§1.2) | UI offers, backend may 403 | Whether ADMIN can open Organization / Geofence / Settings depends on manually created DB rows. Redesign must keep the 403 fallback screen. |
| RB-287 | **ADMIN row actions on accounts** | `app/accounts/page.tsx:645,652,662` (row buttons): reset password, lock/unlock, delete rendered for every row | `accounts.controller.ts:196-206,257-266,316-325`: non-SUPER_ADMIN/IT may act only on accounts whose `createdById` equals them; never on IT/SUPER_ADMIN (`accountAuthority.ts:10`); legacy accounts with no `createdById` are refused ("Tài khoản cũ cần được gán người quản lý") | UI shows, backend rejects | ADMIN will see buttons that return 403; consider disabling per-row based on creator/role |
| RB-288 | **ACCOUNTANT lands on pages it cannot load** | `Sidebar.tsx:16,18,27` ("Bảng điều khiển", "Công & Lương", "Thư viện ảnh") have **no `roles`** so ACCOUNTANT sees them; ACCOUNTANT may log in (`login/page.tsx:104`) | Dashboard/employees/history/geofences need `reports.view` / `users.view` / `tracking.history` / `system.manage` (`routes/admin.ts:59-66,109`) **and** `resolveScope` returns default-deny for ACCOUNTANT (`AuthorizationService.ts:153-158`); `/admin/timesheet-range` (used by `WorkPayWorkspace.tsx:60`) is scoped the same way | UI shows, backend 403/empty | **CLARIFY**: what an ACCOUNTANT is supposed to see on "/" and "Thư viện ảnh"; payroll tabs are gated correctly (`canViewPayroll`) |
| RB-289 | **Sessions: web gate vs backend gate** | `/sessions` nav needs `devOnly && role==='IT'` (`Sidebar.tsx:26`) | `GET /admin/sessions/active` needs `requireDeveloper` (`routes/admin.ts:130`), but `POST /admin/sessions/:userId/revoke` (`:131`) needs only role IT (`sessions.ts:179`) and is not hidden by `DEV_TOOLS_ENABLED` | Backend more permissive than UI | Any IT account (not only the developer) can force-logout non-IT users via API even with dev tools off |
| RB-290 | **Audit-log filter vs what the backend can return** | `app/audit-log/page.tsx:36-73` dropdown only has USER_CREATE/LOCK/UNLOCK/ROLE_CHANGE/DELETE (+PASSWORD_RESET for IT), LEAVE_*, GEOFENCE_* | SUPER_ADMIN's default list also returns all `PAYROLL_*`, `SALARY_*`, `ACCOUNTING_*`, `BANK_*` actions with before/after metadata (`audit.ts:272,391-392`); IT sees every non-financial action incl. `EXEMPT_DAY_OFF_*`, `SCHEDULE_*`, `SHIFT_RESCHEDULE`, `AUTH_SESSION_REVOKE`, `USER_FORCE_LOGOUT`, `USER_ATTENDANCE_MODE_CHANGE`, `USER_TRACKING_WITHOUT_SHIFT_CHANGE` | Backend richer than UI | The financial audit trail can't be filtered by action in the UI (only via "ALL"); the redesign should expose payroll/accounting action filters for SUPER_ADMIN |
| RB-291 | **Audit actions written but unreadable by their natural owner** | — | Written: `USER_FORCE_LOGOUT`, `USER_ATTENDANCE_MODE_CHANGE`, `USER_TRACKING_WITHOUT_SHIFT_CHANGE`, `EXEMPT_DAY_OFF_*`, `SCHEDULE_AVAILABILITY_UPDATE`, `SHIFT_RESCHEDULE`, `AUTH_SESSION_REVOKE`, `PAYROLL_MY_*_VIEW`, `ACCOUNTING_BANK_CREATE_ENTRY`, `DEV_*`. SUPER_ADMIN's allow-list is `BUSINESS_ACTIONS + ACCOUNT_ACTIONS + PAYROLL_AUDIT_ACTIONS` (`audit.ts:9-26,272`) which contains none of them; ADMIN sees only 7 leave/geofence actions (`:274`). `BANK_CONNECTION_VERIFY_LIVE` is in the allow-list but no code writes it. | Audit gap | A SUPER_ADMIN cannot see who changed an employee's attendance mode, who force-logged someone out, or who created a ledger entry from a bank line |
| RB-292 | **Permission matrix screen is documentation, not state** | `components/ui/LucianPermissionMatrix.tsx:195-201` columns SUPER_ADMIN/ADMIN/MANAGER/IT/EMPLOYEE (no ACCOUNTANT); lists IT as `VIEW`/`NONE` on rows where code gives IT full pass | `AuthorizationService.ts:44` | UI misdescribes | Static; stale `backendRef` line numbers (e.g. `admin.ts:56-59`). Redesign must not treat it as the source of truth. |
| RB-293 | **Web ignores `force_logout`** | `components/providers/SocketProvider.tsx` and `hooks/useRealtimeTracking.ts` never subscribe to `force_logout`; web logs out only on next 401 (`lib/auth.ts:123-129`) | Server emits `force_logout` on lock/delete/role change/IT revoke/session revoke (§5) | Event unused by web | Locked/revoked admins keep a live dashboard until the next API 401 (≤30-s auth cache) |
| RB-294 | **Role label EMPLOYEE vs USER** | Web shows `USER` (`app/accounts/page.tsx:590`) and `ASSIGNABLE` = USER/MANAGER/ADMIN | DB role name is `EMPLOYEE`; `GET /admin/roles` renames it (`accounts.controller.ts:14,39`) | Naming drift | Keep both names in any new role picker |
| RB-295 | **Roster excludes MANAGER / ACCOUNTANT accounts** | Dashboard/timesheet counts rely on `/admin/employees` and `/admin/timesheet-range` | Roster filters on **legacy** `User.role IN (USER,STAFF,ADMIN,SUPER_ADMIN[,IT])` (`tracking-history.controller.ts:35`, `timesheet-reports.controller.ts:53,324,436,1080`); accounts created with role `MANAGER` store `role='MANAGER'` (`accounts.controller.ts:20`) so they never appear | Backend filter hides role | **CLARIFY**: intentional (managers/accountants don't clock in)? |

### 4.2 Web/mobile calls that have no matching route (contract mismatches, current working tree)

| ID | Caller | Calls | Backend reality | Effect |
|---|---|---|---|---|
| RB-296 | web `lib/payrollApi.ts:516` (`assignSalaryFileApi`) | `POST /admin/payroll/periods/:periodId/salary-files/assign` | Route is `POST /periods/:id/assign-salary-file` (`routes/payroll.ts:148`); no `/salary-files/assign` | 404 — assigning an uploaded salary file to a slip cannot work from the web UI. `tests/financial-rbac-p0.test.ts:104` asserts the backend path only. |
| RB-297 | web `lib/payrollRunApi.ts:54` (`requestSalaryRun`) | `POST /admin/payroll/periods/:periodId/prepare-salary` | `controllers/payrollRun.ts:61 payrollRun` exists (untracked, tested by `tests/payroll-run-api.test.ts`) but is **imported by no router** (`grep payrollRun src/routes` → none) | 404 — the "lập phiếu" preview/save flow in the web UI has no route. Role it would enforce: SUPER_ADMIN, ACCOUNTANT **and IT** (`payrollRun.ts:66`) — conflicts with the rest of payroll which denies IT. |
| RB-298 | web `components/navigation/LucianCommandPalette.tsx:118` | `GET /api/v1/employees` (30-s `operationalFetch`) | No such route; the roster is `GET /api/v1/admin/employees` (`routes/admin.ts:60`) | 404 swallowed (`.catch(() => {})`) — the command palette never lists employees |
| RB-299 | mobile `src/services/TermsService.ts:16,32` (`TermsGate.tsx`) | `GET /api/v1/auth/terms`, `POST /api/v1/auth/terms/accept` | `controllers/terms.ts` `getTerms/acceptTerms` exist (untracked, tested by `tests/terms.test.ts`) but are **not mounted** in `routes/index.ts` | 404. The mobile gate only reuses a cached receipt when the error is network or ≥500 (`TermsService.ts:23`), so with a 404 **the workspace stays closed** for every user who has no cached receipt (`AppNavigator.tsx:240` wraps the whole tab navigator in `TermsGate`). Highest-impact contract break. |
| RB-300 | web `components/SettingsModal.tsx:130` | socket event `settings:updated` | Emitted to room `org_<organizationId>` (`controllers/settings.ts:145`) but sockets only ever join `org:<org>:…` rooms (`SocketService.ts:63-85`) | Event is never delivered; settings changes need a manual refresh |

### 4.3 Backend-only observations that affect redesign decisions

| ID | Observation | Evidence |
|---|---|---|
| RB-301 | `DELETE /admin/data/retention` permanently purges GPS history, guarded only by `users.manage` ("placeholder" per comment) and **not audited**; the UI exposes it on the Accounts page | `routes/admin.ts:84-85`, `maintenance.controller.ts:6-30`, `app/accounts/page.tsx:336` |
| RB-302 | `PUT /admin/settings` accepts arbitrary keys and writes no audit row | `controllers/settings.ts:108-135` |
| RB-303 | Org-structure writes (`departments`, `teams`, `manager-assignments`, `organization`) write no audit row; only geofences, accounts, leave, schedule, exempt days, payroll and accounting do | `controllers/{departments,teams,managers,organization}.ts` contain no `logAuditEvent` |
| RB-304 | Admin password reset and self password change do not revoke existing 365-day JWTs or `AuthSession` rows; only lock/delete (cache invalidation + sockets) and IT force-logout (`sessionsRevokedAt`) do | `accounts.controller.ts:326-346`, `auth.ts:245-299`, `sessions.ts:217-220`, `auth.ts:26` |
| RB-305 | `POST /admin/accounts/:id/avatar` writes the uploaded file to disk before the permission check | `routes/admin.ts:76` |
| RB-306 | Reads that write rows: `GET /accounting/documents/:id` (history `DOCUMENT_VIEW`), `GET /admin/payroll/slips/:slipId` (`PAYROLL_SLIP_VIEW`), `GET …/salary-file-url`, all `/payroll/my-*` (employee view audits), `GET /dev/devices*` (`DEV_VIEW`); `POST /notifications/web/read` writes `Notification` receipt rows | see §2 |
| RB-307 | `attendance.exempt.manage` is checked on create/profile but **not** on `POST/DELETE /admin/users/:userId/exempt-days` (only `users.manage`) | `controllers/exemptDays.ts` (no permission call), `routes/admin.ts:80-82` |
| RB-308 | Accounting ledger events live in `AccountingHistory`, not `AuditLog`, so they never appear in `/admin/audit-logs` (only account/party/bank-import/classify/connection/funding/create-entry events do) | `services/accounting/workflow.ts:89-98` |
| RB-309 | `ADMIN` (and anyone else with `users.manage`) can call `PUT /admin/accounts/:id/profile` to change `attendanceMode` only with `attendance.exempt.manage`; that key is granted to nobody by the repo | §1.2 |

---

## 5. WebSocket events (`services/SocketService.ts`)

Connection: Socket.IO on the same HTTP server; client sends the JWT in `handshake.auth.token`; server verifies HS256, loads the user, rejects inactive / revoked / role-less accounts and (when enabled) `AuthSession` (`SocketService.ts:139-195`). Every incoming packet and a 15-s timer re-validate the session (`:230-245`). Presence is tracked per user across sockets (`:200-228`). Payloads pass through `privateLiveEvent` (coordinates dropped/nulled outside 07:30-11:30 and 13:00-17:30 VN time) and through the developer GPS-pause check (`utils/liveTrackingPrivacy.ts:3-8`, `SocketService.ts:106-116`).

Rooms: `org:<org>:user:<id>` (everyone), `org:<org>:admins` (ADMIN, SUPER_ADMIN, IT), `org:<org>:department:<id>`, `org:<org>:team:<id>` (MANAGER assignments), `auth-session:<sessionId>`. `emitToAuthorizedScope` sends to admins + owner room + the owner's department room + team room (`:98-134`). ACCOUNTANT and EMPLOYEE sockets never receive team/admin events.

| ID | Event | Direction | Receivers | Emitted by (path:line) | Web listener | Mobile listener |
|---|---|---|---|---|---|---|
| RB-310 | `ready` | server→client | the connecting socket only | `SocketService.ts:340` | none | none |
| RB-311 | `client_location_update` | client→server | — | accepted at `SocketService.ts:250` (250-ms rate limit, bounds validation, requires `ALLOWED` tracking window and an open shift) | — | emitted by `src/services/SocketClient.ts:102` |
| RB-312 | `user_location_update` | server→client | admins + owner + dept/team rooms | `SocketService.ts:284` (relay of `client_location_update`); `controllers/attendance.ts:139` (shift start); `controllers/checkins.ts:183`; `controllers/locations.ts:282` | `hooks/useRealtimeTracking.ts:686`; `components/NotificationCenter.tsx:571` | none |
| RB-313 | `user_locations_batch` | server→client | same scope | `controllers/locations.ts:295` | `app/employees/[id]/page.tsx:275` (opens its own socket) | none |
| RB-314 | `geofence_violation` | server→client | same scope (no owner room) | `SocketService.ts:319`; `controllers/locations.ts:249` | `components/NotificationCenter.tsx:573` | none |
| RB-315 | `new_checkin` | server→client | same scope | `controllers/checkins.ts:154,304` | `components/NotificationCenter.tsx:572`; `app/employees/[id]/page.tsx:290` | none |
| RB-316 | `new_activity` | server→client | same scope | `controllers/attendance.ts:123,238,335,446,535` (start/end/break start/break end/overtime start); `controllers/checkins.ts:163,313`; `utils/shiftExpiry.ts:211` (auto-close at 17:30) | `components/NotificationCenter.tsx:574` | none |
| RB-317 | `user_heartbeat_update` | server→client | same scope | `controllers/tracking.ts:45` | `hooks/useRealtimeTracking.ts:687` | none |
| RB-318 | `user_presence` | server→client | admins + dept/team rooms (no owner room) | `SocketService.ts:206,220` (first connect / last disconnect of a user) | `hooks/useRealtimeTracking.ts:689` | none |
| RB-319 | `user_tracking_privacy` | server→client | admins + owner + dept/team | `controllers/developerGpsPrivacy.ts:19` (GPS pause/resume by the developer account) | `hooks/useRealtimeTracking.ts:685` | none |
| RB-320 | `force_logout` | server→client then disconnect | `org:<org>:user:<id>` room or `auth-session:<id>` room | `SocketService.ts:350-354 disconnectUserSockets`, called from `accounts.controller.ts:211,278,450`, `managers.ts:80,109`, `sessions.ts:227`; `mySessions.ts:31` | **none** | `src/services/SocketClient.ts:59` |
| RB-321 | `settings:updated` | server→client | room `org_<id>` — **nobody joins it** | `controllers/settings.ts:145` | `components/SettingsModal.tsx:130` | none |

---

## 6. Cron / background jobs (`jobs/cron.ts`, started by `setupCronJobs()` at `src/index.ts:125`)

All schedules use `node-cron` in `Asia/Ho_Chi_Minh` unless stated. Every API process runs them (no leader election) — see CLARIFY.

| ID | Schedule | Job | Effect | Source |
|---|---|---|---|---|
| RB-322 | `15 * * * *` | `deleteExpiredDevSnapshots` | Deletes `DevDiagnosticSnapshot` rows older than 7 days | `cron.ts:169-171`, `controllers/dev.ts:26` |
| RB-323 | `* * * * *` and once at start-up | `autoCheckoutJob` | For **every** open `Attendance` (all orgs): `pauseForLunch` (adds the `PRIVACY_LUNCH` break at 11:30, status `ON_BREAK`) then `closeExpiredShift` (ends shifts at 17:30 incl. overtime; emits `new_activity`); records `lastAutoCheckoutRun` for the system-overview screen | `cron.ts:21-79,173-181`, `utils/shiftPrivacy.ts:21-29`, `utils/shiftExpiry.ts:150-211` |
| RB-324 | `* * * * *` (unless `BANK_WORKER_ENABLED==='false'`) | bank inbox worker | `processInbox(limit 100)` then `verifyAllPending` — drains webhook events into statement lines and verifies pending ones | `cron.ts:190` |
| RB-325 | `7 * * * *` (no timezone option) | webhook-fallback history sync | `syncConnection` for ACTIVE connections in `WEBHOOK` mode that have an API token | `cron.ts:191-197` |
| RB-326 | `setInterval` every `BANK_POLL_SECONDS` (30–60, default 45) unless `BANK_POLLING_ENABLED==='false'` | `startBankPoller` | GET-only poll of ACTIVE `POLLING` connections with a per-connection lease and overlap window | `cron.ts:200-203`, `services/bank/poller.ts:22-31,128` |
| RB-327 | `0 3 * * *` | `runLocationRetentionJob` | If `LOCATION_RETENTION_ENABLED==='true'` (default **off**): deletes `Location` rows with `serverTime` older than `LOCATION_RETENTION_DAYS` (default 90) in batches of 5 000 with 500-ms pauses; never touches Checkin/Attendance. Otherwise logs "skipped". | `cron.ts:100-165,207-212` |

---
## 7. Existing API tests (`apps/api-server/tests`, plus `src/utils/*.test.ts`)

**Runners.** `package.json` wires only two scripts: `test:financial-p0` (`payroll-p0-hardening` + `financial-rbac-p0`) and `test:financial-p0:realdb` (`payroll-p0-realdb` + `payroll-adjustments-http` + `accounting-tasks-http`) — all via `npx tsx`. There is **no generic `test` script**; `jest.config.js` exists and the `jest.mock` suites (`*.test.ts` using `test()/expect`) are run with jest manually. Tests that use `./helpers/requireTestDb` need a local `TEST_DATABASE_URL` and refuse non-local DBs (`tests/requireTestDb.test.ts`, `db-safety.test.ts`, `smoke-safety.test.ts`). Several `gap*`/`phase*` tests spawn `npx ts-node src/index.ts` on port 4000 and call it over HTTP.

Level legend: **HTTP** = real Express router / server; **ctrl** = controller called with fake req/res + mocked Prisma; **svc** = service/util unit; **static** = inspects router stack or source text.

| ID | File | Level | What it asserts |
|---|---|---|---|
| RB-328 | `account-role-assignment.test.ts` | ctrl | IT/ADMIN/MANAGER/USER/ACCOUNTANT cannot create/grant/change roles; SUPER_ADMIN resolves `roleId`+legacy role together; nobody (even SUPER_ADMIN) grants IT/SUPER_ADMIN/ACCOUNTANT through the form; unchanged `roleId` keeps profile edits harmless; role picker lists only 3 roles |
| RB-329 | `account-security-regression.test.ts` | ctrl | ADMIN cannot self-promote or assign privileged RBAC role; SUPER_ADMIN role assignment forces socket rejoin; foreign/missing role ids rejected; SUPER_ADMIN manages an existing IT account (reset allowed + audited); conflicting name/id refused; `baolongscrap` keeps SUPER_ADMIN on self-profile save |
| RB-330 | `accounting-accounts-http.test.ts` | HTTP | `/accounting/accounts`: 401/403 for IT & EMPLOYEE, defaults, 4-digit last4, duplicates, optimistic version (15 racing edits → one wins), `bookTreatment` SUPER_ADMIN-only, deactivate, tenant isolation, no money side effects |
| RB-331 | `accounting-bank-m1-http.test.ts` | HTTP | `/accounting/bank/import`, `/preview`, `/imports`, `/classify`, `/:id/match`: IT/EMPLOYEE 403, account required/404/400/409, preview never writes, 501-row cap, classification defaults |
| RB-332 | `accounting-m2-http.test.ts` | HTTP | worklist, candidates, match, classify, `create-entry` posting rules, cofounder summary, tasks, settlements/payments through bank lines |
| RB-333 | `accounting-parties-http.test.ts` | HTTP | `/parties` (search, create, update, duplicate confirmation), `/categories`, `/entries/duplicate-check`, entry transitions/payments/reconcile with party ids |
| RB-334 | `accounting-tasks-http.test.ts` | HTTP (real DB) | `/accounting/tasks`: 401; IT/EMPLOYEE 403; review list excludes own records; groups capped at 5 with true totals; tenant isolation; strictly read-only (no row written, incl. audit); no-store; money as strings; demotion applies at once |
| RB-335 | `accounting-workflow.test.cjs`, `accounting.test.cjs`, `accounting-bank.test.cjs`, `accounting-payroll-authority.test.cjs`, `accounting-fixture.cjs` | HTTP on the real router with in-process PGlite (`accounting-fixture.cjs`) / svc | `/context`, `/entries*`, `/summary`, `/payroll-sources`, document upload (IT, ADMIN, MANAGER, USER denied before any DB query), entry workflow state machine, bank import/match invariants; payroll authority (accountants prepare/import, IT and others denied, SUPER_ADMIN-only destructive guards preserved) |
| RB-336 | `api-idor-regression.test.ts` | HTTP (spawned server) | Employee self check-in allowed, other-user check-in/tasks 403; admin `/admin/accounts`, `/admin/employees`, `/admin/employees/:id/history` cross-org/IDOR; `/admin/data/retention?days=30` guard; location/checkin batch ownership |
| RB-337 | `authorization.test.ts`, `authorization-review.test.ts`, `phase-1b-7-regression.test.ts` | svc (real DB) | `AuthorizationService`: ADMIN org-wide, cross-org denied, MANAGER dept/team scope incl. multiple assignments, unassigned manager denied, EMPLOYEE self-only; global system roles have `organizationId=null`; `organizationId` NOT NULL |
| RB-338 | `gap001-auth-me.test.ts`, `gap001-offline-queue-ownership.test.ts` | HTTP | `GET /auth/me` returns only own profile, no password; offline queue replay cannot write for another user (attendance/location/checkin) |
| RB-339 | `gap002a-storage-upload`, `gap002b-idempotency`, `gap002c`, `gap002c-verification` | HTTP | check-in photo upload, org isolation of storage, signed URL authorization (`GET /files/checkins/:id/url`: ADMIN same org ok, MANAGER in/out of scope, cross-org 403), size limit, idempotent event ids, `/admin/dashboard` photo flag |
| RB-340 | `gap004-org-crud`, `gap004-manager-assignment`, `gap004-user-hierarchy`, `gap004-delete-safety` | HTTP | `/admin/organization`, `/departments`, `/teams`, `/manager-assignments`, `/accounts/:id/profile` dept/team hierarchy rules; delete safety (department/team with children/users blocked); `system.manage` required (permission created inside the test) |
| RB-341 | `phase-post-1b-gap-007-regression.test.ts` | HTTP | single/batch check-in matrix incl. cross-org and permission checks |
| RB-342 | `socket-authorization.test.ts`, `socket-presence.test.cjs` | socket | events from an employee check-in reach Admin A, owner, Manager of that department only; blocked for other departments and other orgs; unauthenticated socket rejected; first/last-connection presence |
| RB-343 | `dev-access.test.ts`, `dev-auth-payload.test.ts`, `dev-routes.test.ts`, `dev-metrics.test.ts`, `dev-snapshot-schema.test.ts` | ctrl / HTTP | developer = IT + allow-listed id + username; fresh-DB authority; revoked sessions denied; `/dev/*` 200 dev / 403 other / 404 disabled / 401 invalid; snapshot schema, size and rate limits; 7-day retention; `/auth/login`+`/auth/me` return the computed boolean |
| RB-344 | `developer-gps-ingestion.test.ts`, `developer-gps-privacy.test.ts` | ctrl | paused GPS points discarded incl. delayed upload; pause only for the developer account; target injection rejected; projection hides paused interval; super admin cannot request technical audit |
| RB-345 | `financial-rbac-p0.test.ts` | static + ctrl | `ACCOUNTING_ROLES` exact; `requirePayrollOrAccountant` / accounting router first-guard behaviour for IT, EMPLOYEE, USER, ADMIN, MANAGER, case variants; adjustment routes approve/reject SUPER_ADMIN-only; period ops SUPER_ADMIN-only; IT cannot reset/lock/delete privileged accounts; audit-log scope: SUPER_ADMIN gets payroll actions + before/after, IT never gets payroll rows |
| RB-346 | `payroll-adjustments-http.test.ts` | HTTP (real DB) | `/admin/payroll` adjustments: 401; IT/EMPLOYEE 403; accountant creates (server computes delta); accountant cannot approve/reject; published slip rejects direct edits (409 + audited rejection); approve once; nobody approves own request; only requester cancels; employee API never exposes adjustments; audit-log visibility; demotion effective for issued token |
| RB-347 | `payroll-p0-hardening.test.ts`, `payroll-p0-realdb.test.ts`, `payroll-system.test.ts`, `payroll-publication-notification.test.ts`, `payroll-operator-notification.test.cjs` | svc / real DB | file assign cross-org & key-prefix guards, published-slip immutability, override totals & concurrency (25 rounds, `FOR UPDATE`), exact BIGINT money, adjustment lifecycle & races; salary publication notification+audit in one transaction; operator notification on import/publish; deny-by-default |
| RB-348 | `payroll-run-api.test.ts`, `payroll-run.test.ts` | ctrl / svc | the **unrouted** `payrollRun` controller: auth, preview vs save, revision hash, no recompute of published data, 28-day standard; `prepareRunItems` rounding |
| RB-349 | `bank-provider-http.test.ts`, `bank-polling-http.test.ts`, `bank-security.test.ts`, `bank-preflight.test.ts` | HTTP / svc | `/bank-integration` connections (SUPER_ADMIN-only create/activate/status/share-scope; accountant read/sync), `/inbox/process`, `/funding/{confirm,complete,dissolve,suggestions}`, `/flow/summary`, `/bank-webhooks/:id` (signature, disabled → 404, dedupe), polling lease/backoff; AES-GCM secret storage, GET-only provider helper, no secrets in logs; staging preflight blocks prod hosts |
| RB-350 | `leave-report.test.ts` | ctrl | leave date validation, overlap rejection, VN-timezone report upsert, `getLeaves` calls `resolveScope` |
| RB-351 | `schedule.test.ts` | ctrl | `requirePermission('schedule.manage')` 403/next, cross-org 404, 409 conflict detection on reschedule |
| RB-352 | `exempt-api-security.test.ts`, `exempt-attendance-system.test.ts`, `it-monthly-allocation.test.ts` | svc | `attendance.exempt.manage` semantics for IT/SUPER_ADMIN/EMPLOYEE, self-edit guard, mode validation, 2 days/month rule, exempt overtime/working-day math |
| RB-353 | `attendance-break-api`, `attendance-end-privacy`, `shift-lifecycle-statemachine`, `shift-close-privacy`, `smoke-shift-lifecycle`, `privacy-window`, `live-tracking-privacy`, `work-metrics-overtime`, `tracking-status-location`, `tracking-it-roster`, `dashboard-heartbeat-bucket`, `location-batch-no-shift-retry` | ctrl / svc | break/overtime/lunch/17:30 rules, GPS never captured in private windows, only IT exempt from entry window, coordinates withheld outside work hours, heartbeat bucket, IT roster keeps tenant scope, batch retry semantics |
| RB-354 | `mobile-identity.test.ts`, `terms.test.ts`, `push-token-ownership.test.ts`, `notification-delivery.test.ts`, `web-notification-read.test.cjs`, `auth-sessions.test.cjs` | ctrl | self-registration always USER/EMPLOYEE in server org; terms (**controller only**, route unmounted); push-token ownership transfer; push retry/no duplicates; web read receipts; session revoke/validation |
| RB-355 | `audit-metadata`, `employee-codes`, `requireTestDb`, `db-safety`, `smoke-safety`, helpers (`fakePayrollDb.ts`, `migrateSafety.ts`, `requireTestDb.ts`) | svc | audit redaction/2 KB cap, employee-code normalisation, test-DB safety guards |
| RB-356 | `src/utils/shiftExpiry.test.ts`, `src/utils/trackingPolicy.test.ts` | svc | 17:30 cut-off and tracking policy windows |

### 7.1 Endpoints / behaviours with NO automated test found

Method: grep of `tests/` for the route path, the controller function name, and the service entry point.

| ID | Not covered | Notes |
|---|---|---|
| RB-357 | **No test at all** (route and controller never referenced): `GET /files/local/:bucket/*`; `PUT /auth/me`; `POST /auth/me/avatar`; `POST /auth/password/change`; `PUT /tasks/:taskId/status`; `PUT /tasks/points/:pointId/status`; `GET /attendance/current`; `POST /tracking/heartbeat`; `GET /reports`; `POST /leaves/bulk-decision`; `GET/POST/DELETE /exempt-days/my`; `PUT /notifications/:id/read`; `POST /notifications/read-all` | mostly mobile self-service |
| RB-358 | **Admin reads/writes with no test**: `/admin/reconciliation`, `/admin/timesheet-range`, `/admin/reports/summary`, `/admin/employees/:id/route`, `/admin/employees/:id/locations`, `POST /admin/accounts/:id/avatar`, `/admin/geofences` (all 4), `/admin/settings` (GET/PUT), `/admin/system/health`, `/admin/sessions/active`, `POST /admin/sessions/:userId/revoke`, `/admin/users/:userId/exempt-days` (3), `/admin/system/overview` role gate | the timesheet/report calculation endpoints that drive payroll prep are untested at route level |
| RB-359 | **Payroll admin routes with only service-level or static-guard coverage (no HTTP test)**: periods CRUD, publish/revoke/reopen, `import-timesheet`, `salary-files` upload/assign/replace/url, `salary-slips`(+batch), `salary-profiles` ×5, item override ×2, `publish-salary`, `GET /payroll/my-salary-slips*` | guards verified statically (`financial-rbac-p0`, `accounting-payroll-authority.cjs`); controller-level only for `importTimesheet`/`publish*` (`payroll-operator-notification.test.cjs`) |
| RB-360 | **Accounting / bank**: `GET /bank-integration/funding/transfers`; the `GET /accounting/bank?export=1` Excel export path and the 10 000-row cap; `GET /accounting/entries/:id/history` offset paging | `/context`, `/summary`, `/payroll-sources`, documents are covered by `accounting.test.cjs` (real router on PGlite); `/bank` list filters by `accounting-bank-m1-http.test.ts:248-268` |
| RB-361 | **Dev**: `GET/POST /dev/gps-privacy`, `GET /dev/gps-privacy/audit` have controller-level tests only (no route/guard test) | `developer-gps-privacy.test.ts` |
| RB-362 | **Sockets / cron**: `force_logout`, `settings:updated`, geofence-violation relay, `user_tracking_privacy`; `autoCheckoutJob` as a job (only `closeExpiredShift` is tested), `runLocationRetentionJob`, the hourly webhook catch-up job | `shift-close-privacy.test.ts` covers `closeExpiredShift`; `bank-polling-http.test.ts` covers poller |
| RB-363 | **Contract tests**: nothing checks that every URL called by web-admin or mobile exists as a route (this is how §4.2 mismatches slipped in) | candidate: a static test that greps client URLs against the router stack |

---

## 8. CLARIFY list (questions for the owner)

| ID | Question | Why it matters / evidence |
|---|---|---|
| RB-364 | What is an ACCOUNTANT supposed to see on "Bảng điều khiển", "Công & Lương → timesheet" and "Thư viện ảnh", and which `RolePermission` rows does that Role have in production? | Nav has no role filter for those pages (`Sidebar.tsx:16,18,27`); backend `resolveScope` default-denies ACCOUNTANT (`AuthorizationService.ts:153-158`) |
| RB-365 | Who creates the `IT`, `ACCOUNTANT`, `SUPER_ADMIN` Role rows and the `system.manage` permission in production, and where is the "Vai trò & Phân quyền" screen the migration mentions? | No seed/migration/API in the repo; `GET /admin/roles` is read-only (`routes/admin.ts:91`) |
| RB-366 | Is MANAGER meant to use the web admin? If yes the login gate must change; if no, should MANAGER be dropped from web nav `roles` arrays? | `login/page.tsx:104` vs `Sidebar.tsx:19-20` |
| RB-367 | Should IT keep the blanket `requirePermission` bypass (leave approval, org structure, settings, geofences, data purge) even though the web hides those pages from IT? | `AuthorizationService.ts:44`; `Sidebar.tsx:19-22` |
| RB-368 | `controllers/terms.ts` and `controllers/payrollRun.ts` are untracked and not mounted — are `GET/POST /auth/terms*` and `POST /admin/payroll/periods/:id/prepare-salary` meant to ship together with the mobile/web builds that already call them? In what order? | mobile `TermsGate` fails closed on 404 (`TermsService.ts:23`); web `payrollRunApi.ts:54` |
| RB-369 | `assignSalaryFileApi` posts to `/salary-files/assign` but the backend route is `/assign-salary-file`: which side changes? | `lib/payrollApi.ts:516` vs `routes/payroll.ts:148` |
| RB-370 | `payrollRun` allows IT (`payrollRun.ts:66`) while every other payroll route denies IT — intended? | conflicts with `financial-rbac-p0.test.ts:77` |
| RB-371 | Where should payroll adjustments be requested, approved and cancelled in the UI (SUPER_ADMIN is the only approver)? Should the TaskInbox items "Xem điều chỉnh" become clickable? | §3A; `TaskInbox.tsx:170` |
| RB-372 | Are `POST /admin/payroll/periods/:id/salary-slips` and `/salary-slips/batch` still needed, or superseded by Excel import + file attachments? | no caller in web or mobile |
| RB-373 | Command palette calls `/api/v1/employees`: should it be `/api/v1/admin/employees`? (ACCOUNTANT/IT would then get 403/empty depending on role) | `LucianCommandPalette.tsx:118` |
| RB-374 | Is there a planned UI for editing partners (`PUT /accounting/parties/:id`), editing/deleting geofences, un-linking a funding transfer (`/funding/:id/dissolve`), completing a one-sided transfer, and draining the webhook inbox? | §3A |
| RB-375 | `POST /attendance/overtime/start` has no caller. How does overtime start in practice (mobile screen, state machine, manual)? | `SyncService.ts:231-235`; `OVERTIME_START_WINDOW_MIN` |
| RB-376 | Who creates `Task`/`TaskPoint` rows? There is no create endpoint in any router; the web has no task UI; mobile reads/updates them. | `routes/index.ts:92-94`; `prisma/seed.ts:43-68` |
| RB-377 | Should `POST/DELETE /admin/users/:userId/exempt-days` require `attendance.exempt.manage` (nobody holds it except via SUPER_ADMIN/IT bypass)? | `routes/admin.ts:80-82` |
| RB-378 | Why are MANAGER and ACCOUNTANT accounts excluded from the employee roster and timesheet (`role IN (USER,STAFF,ADMIN,SUPER_ADMIN[,IT])` on the legacy column)? Is `STAFF` still a real value? | `tracking-history.controller.ts:35`, `timesheet-reports.controller.ts:53` |
| RB-379 | Is the hard-coded developer identity (`username === 'vongoccuong'`) permanent? It appears in `developerAccess.ts:2`, `developerGpsPrivacy.ts:11,31`, `workMetrics.ts:5`, `it-monthly-allocation` | needed for any redesign of `/dev`, `/sessions`, `/system-health` |
| RB-380 | Cron jobs (`autoCheckoutJob`, bank inbox worker, poller, nightly retention) run in every API instance. Is production single-instance? | `cron.ts:168-213`; dev router comment "process-local limiters" |
| RB-381 | `settings:updated` is emitted to `org_<id>` but nobody joins that room. Intended room name? | `settings.ts:145`, `SocketService.ts:63-85` |
| RB-382 | Should SUPER_ADMIN be able to see `USER_FORCE_LOGOUT`, `USER_ATTENDANCE_MODE_CHANGE`, `USER_TRACKING_WITHOUT_SHIFT_CHANGE`, `EXEMPT_DAY_OFF_*`, `SCHEDULE_*`, `SHIFT_RESCHEDULE`, `ACCOUNTING_BANK_CREATE_ENTRY` in the audit log? (Today only IT can, or nobody.) | `audit.ts:9-26,272` |
| RB-383 | Org-structure writes, `PUT /admin/settings` and `DELETE /admin/data/retention` write no audit row — intentional? | §4.3 |
| RB-384 | Should admin password reset / self password change revoke existing sessions (JWTs live 365 days)? | `auth.ts:26,245-299`, `accounts.controller.ts:326-346` |
| RB-385 | `POST /admin/accounts/:id/avatar` runs `multer` before the permission check — known/accepted? | `routes/admin.ts:76` |
| RB-386 | `GET /accounting/context` returns `selfApproval:false` and `canApproveNow` is hard-coded `true` ("D-01…D-04 pending"): what will change in the approval rule, and will the UI need role-specific variants? | `routes/accounting.ts:114-119,184` |
| RB-387 | The backend does not distinguish clients: a web token can call every mobile self-service endpoint and a mobile token every admin endpoint it has permission for. Is client-binding (web vs mobile) desired? | §3B, §4.1 row 1 |

---

## 9. Top risks for the redesign (short list)

1. **Mobile will lock out all users if the mobile build with `TermsGate` ships before the backend mounts `/auth/terms*`** — the routes do not exist today (§4.2).
2. **Web payroll flows call two non-existent URLs** (`/salary-files/assign`, `/prepare-salary`) — the redesign must keep the intended behaviours but cannot "preserve" what currently 404s.
3. **Whole payroll-adjustment workflow (6 endpoints, SUPER_ADMIN approval) has no UI**; the accounting inbox shows its items as non-clickable.
4. **RBAC rows are not reproducible from the repo** (`IT`, `ACCOUNTANT`, `SUPER_ADMIN` roles, `system.manage`); ACCOUNTANT is default-denied by `resolveScope`; IT bypasses every permission; MANAGER is supported by backend/mobile but blocked from web login.
5. **Silent powerful endpoints**: data-retention purge (users.manage, unaudited), `sessions/:userId/revoke` (not developer-gated), settings (any key), avatar upload before permission check, and unaudited org-structure writes.
