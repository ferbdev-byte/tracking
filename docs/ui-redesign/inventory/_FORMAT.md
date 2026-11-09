# Feature Inventory — shared format (read before writing your section)

Goal: a complete, source-verified inventory of one area of `apps/web-admin` (Next.js, `src/app`, `src/components`, `src/lib`, `src/hooks`) so a redesign can be checked for 100% feature parity. Nothing may be dropped because it is "rarely used" or "cluttered". Anything unclear is marked `CLARIFY`, never skipped.

## Rules
- READ-ONLY on the repository. Your only write is your own output file in `docs/ui-redesign/inventory/`. Do not edit source, run builds/servers, touch any database, commit, push, reset or clean.
- Read the actual source (page, every component it renders, helper libs, API calls). Follow each `authFetch`/`fetch`/`operationalFetch` to the backend route in `apps/api-server/src/routes/*.ts` + its controller, and record the backend role guard. Do not describe a feature from its label alone.
- Include features hidden by role, flag, env var, query string, URL hash, keyboard shortcut, `devOnly`, localStorage state, feature gates, long-press/hover/right-click, and responsive-only variants (mobile bottom bar vs desktop rail).
- Cite `path:line` for every row. Prefer exact Vietnamese labels as written in the UI (quote them).
- Be exhaustive over tidy. A 600-row file is fine. Do not summarise away controls.

## Row ID
`<PREFIX>-NNN` sequential in your file (prefix is given in your task). Never reuse IDs.

## Required sections (in this order)
1. **Scope** — files read (list), files skipped and why.
2. **Routes & entry points** — every URL/query/hash this area handles, how a user reaches it (nav item, link, command palette, deep link, notification click), redirects.
3. **Navigation & tabs** — every tab, segmented control, menu, breadcrumb, with who sees it.
4. **Feature table** — one row per user-visible capability or action. Columns:
   `ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled (loading/empty/error/permission/offline) | Notes`
   Granularity: every button, link, menu item, toggle, input that causes behaviour, keyboard shortcut, auto-refresh/polling/realtime subscription, and every export/import/upload/download.
5. **Forms & validation** — per form: fields, required/optional, formats, client validation messages (quote), server errors surfaced, submit side effects.
6. **Tables & lists** — columns, sort, filter, search, pagination, row actions, bulk actions, selection, empty text.
7. **Dialogs / drawers / modals / toasts / confirmations** — trigger, content, actions, destructive confirmations, undo.
8. **Import / export / upload / download / print / copy** — formats, size limits, column mappings, file names produced.
9. **Role view** — a matrix: rows = roles `SUPER_ADMIN, ADMIN, MANAGER, ACCOUNTANT, IT, EMPLOYEE` (+ developer flag if relevant), columns = what that role can see/do in this area (frontend AND backend; note mismatches where frontend hides but backend allows, or vice versa).
10. **Hidden / conditional / legacy** — dead-looking code, flags, env-gated, devOnly, unreachable-but-present UI, components imported nowhere (state it; do not decide it is removable).
11. **Business-logic touchpoints** — places where UI embeds calculations/rules the redesign must not change (status derivation, totals, rounding, date windows, privacy rules).
12. **CLARIFY list** — anything whose business purpose or ownership is unclear. Each with the question to ask.
13. **Test coverage found** — existing tests under `apps/web-admin/tests` (or elsewhere) that touch this area (file names + what they assert). Say what is NOT covered.

## Style
Markdown tables, no prose padding. Final message back to the coordinator: ≤150 words — file path, row count, top 5 risks/surprises, CLARIFY count. Do not paste the inventory into the message.
