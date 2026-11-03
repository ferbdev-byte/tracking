Title: Calm Enterprise web-admin redesign + financial P0 backend + owner decisions 2026-11-03

## Summary
- **web-admin**: every screen moved to the Calm Enterprise design with full feature parity — same URLs/query params, API calls, client role rules, polling, socket and storage keys. Each of the 1,985 parity-matrix rows is mapped to code in `docs/ui-redesign/implementation/0N-*.md`; acceptance in `docs/ui-redesign/implementation/99-ACCEPTANCE.md`.
- **api-server**: the backend work that was uncommitted on `fix/financial-p0` (auth sessions, payroll adjustments, internal accounting, bank/SePay polling, M2 posting) plus the **M2 direct-post fix**: migration `20261108090000_accounting_direct_post_check` and a single-statement POST update (`docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md`).
- **Owner decisions 2026-11-03** (`docs/ui-redesign/DECISIONS-2026-11-03.md`):
  - Standard work days = days in month − 4 (30 → 26, 31 → 27). **Changes payroll amounts** for draft periods; published slips untouched.
  - EXEMPT staff: from 2026-11, days off are the first 4 Sundays; day-off selection closed (403 `EXEMPT_SELECTION_CLOSED`). Earlier months keep the old rule.
  - Payroll adjustment UI on `/payroll/[id]` (existing APIs; SUPER_ADMIN approves, maker cannot approve own request).
  - Bank line unmatch: `POST /api/v1/accounting/bank/:id/unmatch` + "Gỡ khớp".
  - ACCOUNTANT no longer sees Dashboard / Gallery / attendance tab; lands on `/accounting`.
  - `DELETE /admin/data/retention` writes an audit row in the same transaction.
- **docs/designs**: inventory, parity matrix, target IA, design system, 39-artboard prototype, financial audit trail.

## Behaviour changes (intentional)
- Screens a role cannot use show "Không có quyền" instead of a blank page (permissions unchanged).
- `/reports`: API rows (`id/name/employeeCode`) mapped to `key/label/code` on load — fixes blank names, search, Excel labels and the crash on "Tên A–Z".
- Navigation order/grouping changed (same items and role arrays, except ACCOUNTANT as above).

## ⚠️ Before merging
- `render.yaml` runs `prisma migrate deploy` on deploy: this PR adds **13 migrations** never committed before (`20261028…` → `20261108…`). Check them against the production schema first (`npx prisma migrate status` with production credentials, read-only).
- Payroll: draft slips still stored with the old 28/29 standard days are blocked and must be re-imported.
- Mobile: the server enforces the Sunday rule immediately; the app shows the read-only day-off screen only after a new build. Other mobile work stays uncommitted and is not in this PR.

## Test plan
- [x] web-admin `npx tsc --noEmit -p .` — 0 errors; `npm run test:all` — 60/60 files; `npx next build` — OK
- [x] api-server and mobile `tsc` — 0 errors
- [x] PGlite (schema from migrations): `accounting`, `accounting-bank`, `accounting-workflow`, `accounting-payroll-authority`, `accounting-direct-post-check`
- [x] Real PostgreSQL (local `p0test`): payroll-p0-realdb 17/17, payroll-adjustments-http 11/11, accounting-tasks-http 9/9, accounting-m2-http 14/14, accounting-accounts-http 15/15, accounting-bank-m1-http 18/18, accounting-parties-http 21/21, bank-polling-http 15/15, bank-provider-http 36/36, exempt-api-security 14/14; exempt-attendance-system 33/35 (2 need production seed data)
- [x] jest payroll / allocation suites
- [x] Browser E2E on a throwaway DB: ~900 controls and ~350 links clicked across SUPER_ADMIN / ADMIN / ACCOUNTANT / IT+developer, 0 errors; form submissions (account, accounting record + direct post, payroll period, leave approval, department, assignment); 375 px mobile
- [ ] `api-idor-regression` (spawns a server that loads production `.env`) and `payroll-system` (needs a Supabase dev project) — not run
- [ ] `npm run lint` (environment missing `eslint-visitor-keys`, pre-existing)

🤖 Generated with [Claude Code](https://claude.com/claude-code)
