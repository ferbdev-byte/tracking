Title: Calm Enterprise web-admin redesign + financial P0 backend + M2 direct-post fix

## Summary
- **web-admin**: every screen moved to the Calm Enterprise design with full feature parity — same URLs/query params, API calls, client role rules, polling, socket and storage keys. Each of the 1,985 parity-matrix rows is mapped to code in `docs/ui-redesign/implementation/0N-*.md`; acceptance in `docs/ui-redesign/implementation/99-ACCEPTANCE.md`.
- **api-server**: the backend work that was uncommitted on `fix/financial-p0` (auth sessions, payroll adjustments, internal accounting, bank/SePay polling, M2 posting) plus the **M2 direct-post fix**: migration `20261108090000_accounting_direct_post_check` and a single-statement POST update (see `docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md`).
- **docs/designs**: inventory, parity matrix, target IA, design system, 39-artboard prototype, financial audit trail.

## Behaviour changes (intentional, display only)
- Screens a role cannot use show a "Không có quyền" state instead of a blank page. Permissions are unchanged.
- `/reports`: API rows (`id/name/employeeCode`) are mapped to `key/label/code` on load — fixes blank names, search, Excel labels and the crash on "Tên A–Z".
- Navigation order/grouping changed (same items and role arrays).

## ⚠️ Before merging
- `render.yaml` runs `prisma migrate deploy` on deploy: this PR adds **13 migrations** that were never committed before (`20261028…` to `20261108…`). Check them against the production schema first.
- Not included in this PR (still uncommitted locally): `apps/mobile`, root `scripts/`, `.agent/`, root `package.json` override, a few root docs.

## Test plan
- [x] web-admin `npx tsc --noEmit -p .` — 0 errors
- [x] web-admin `npm run test:all` — 59/59 files pass
- [x] web-admin `npx next build` — 26 routes
- [x] api-server `npx tsc --noEmit -p .` — 0 errors
- [x] PGlite suites `accounting`, `accounting-workflow`, `accounting-bank`, `accounting-payroll-authority`, new `accounting-direct-post-check` — pass
- [x] Browser E2E on a throwaway DB: 17 routes, ~590 controls clicked, 258 links; roles SUPER_ADMIN / ADMIN / ACCOUNTANT / IT+developer; 375 px mobile
- [ ] Submit/save buttons of remaining forms per role (in progress)
- [ ] `npm run lint` (environment missing `eslint-visitor-keys`, pre-existing)

🤖 Generated with [Claude Code](https://claude.com/claude-code)
