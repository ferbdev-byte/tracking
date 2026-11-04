# 00 — Bản đồ kỹ thuật `apps/web-admin` (Next 16.3.6 / React 19 / Tailwind v4)

Ngày: 2026-11-03. Lập từ source (path:line) để triển khai redesign Calm Enterprise không mất chức năng. Đọc kèm `01-BASELINE.md`.

## 0. Khác biệt Next 16 phải nhớ (`apps/web-admin/node_modules/next/dist/docs/`)
- `params`/`searchParams` của `page`/`layout`/`route` là **Promise** (`01-app/03-api-reference/03-file-conventions/page.md`). Repo chỉ dùng `useParams()`/`useSearchParams()` phía client (`employees/[id]/page.tsx:36,41`, `payroll/[id]/page.tsx:81`); mọi `page.tsx` đều `'use client'`.
- `middleware.ts` đã deprecated → `proxy.ts` (`03-file-conventions/proxy.md`). Repo **không có** `proxy.ts`/`middleware.ts`: gate duy nhất là client (`AppShell`, `DeveloperRouteBoundary`).
- `useSearchParams()` trong Client Component phải bọc `<Suspense>` khi prerender tĩnh, nếu không build fail (`04-functions/use-search-params.md`) — vì thế `payroll/timesheets/reconciliation/page.tsx` bọc `WorkPayWorkspace` trong `<Suspense>`.
- `useParams()` không cần Suspense trừ khi `cacheComponents` bật (không bật trong `next.config.ts`).
- `'use client'` chỉ cần ở entry point.
- `next/font` Geist/Geist Mono qua CSS variable `--font-geist-sans`/`--font-geist-mono` gắn `<html>` (`layout.tsx:7-17,43`).
- `next.config.ts`: `typescript.ignoreBuildErrors: true` (lỗi TS **không chặn build** — chỉ `npx tsc --noEmit -p .` bắt được); `compiler.removeConsole` giữ `error`/`warn`; `experimental.optimizePackageImports` cho lucide-react/three/@react-three/fiber/gsap.
- Không có Route Handler nào trong `src/app`; mọi API gọi thẳng `apps/api-server` qua `fetch`/`authFetch`/`operationalFetch`.

## 1. Khung chung
- `src/app/layout.tsx` (57): Server layout; font; `metadata`/`viewport` (`robots: noindex`); import `./globals.css`; `ToastProvider` → `UndoSnackbarProvider` (`components/ui/LucianUndoSnackbar.tsx`) → `SocketProvider` → `DeveloperAccessProvider` → `AppShell` (44-50).
- `components/AppShell.tsx` (116, client): `PUBLIC_ROUTES=['/login']` (9); hydration-safe `isClient` qua `useSyncExternalStore` (29-33); `isAuthed = isAuthenticated()` (35); redirect `/login` (48-52); `/login` render `<DeveloperRouteBoundary>{children}</DeveloperRouteBoundary>` không shell (55-57); spinner chờ auth (60-78); shell: ambient mouse-light (88-98), `<WelcomeOverlay/>` (100), `<LucianSideRail/>` (101), `<main><Header/>{children}</main>` (102-111), `<LucianBottomTabBar/>` (112), `<LucianCommandPalette/>` (113); `useControlMotion(shellRef, …)` (36).
- `components/Header.tsx` (227, client): `ROUTE_TITLES` (13-30) + `getRouteTitle()` (32-36) — `/accounting/*` con rơi về "Kế toán nội bộ"; state `userInfo` (39-44), profile dropdown (click-outside + Esc 53-70, GSAP 72-77); nút search desktop/mobile dispatch `open-command-palette` (104,119); `<NotificationCenter/>` (136); badge SUPER_ADMIN/IT gradient (148-177); mount `MySessionsDialog`, `SettingsModal`, `SupportModal` (222-224).
- `components/navigation/LucianSideRail.tsx` (324, import `../ui/lucian-040.css`): **`NAV_ITEMS`** (44-58) là nguồn sự thật; nhân bản thủ công ở `LucianCommandPalette.tsx` `navConfigs` (180-194) và `Sidebar.tsx` (chết, 15-29) — 3 bản không đồng bộ. Quy tắc lọc (150-159; BottomTabBar 80-88; Palette 196-199): `devOnly && !isDeveloper` ẩn; `/help` → `canViewHelp`; `roles` → phải chứa `userInfo.role`. `isWide` từ localStorage `fp_siderail_expanded` + sự kiện `storage`/`fp-siderail-toggle` (75-108). Badge nghỉ phép: `operationalFetch(/api/v1/leaves, maxAge 10000)` (113-137) + `leaves-updated` + `useVisibilityInterval(60000)` (139-148). GSAP stagger/tilt (180-207). Render: logo (216-222), nav `aria-current="page"` + badge (226-261), tooltip collapsed (265-273), toggle `aria-expanded={isWide}` (277-291), `<GfxQualitySwitch compact isWide/>` (296), footer avatar + logout (301-318).
- `components/navigation/LucianBottomTabBar.tsx` (224, `lucian-041.css`): cùng lọc vai trò (80-88); `MAX_PRIMARY_TABS=4` + "Thêm" (91-95); sheet `role="dialog"` (170-218) + Đăng xuất riêng.
- `components/navigation/LucianCommandPalette.tsx` (486, `lucian-046.css`): Ctrl/Cmd+K + `open-command-palette` (85-109); khi mở `operationalFetch(/api/v1/employees, 30000)` (112-131 — route không tồn tại, SH-118); nhóm NAVIGATION (180-213), EMPLOYEES (216-237, dispatch `select-dashboard-employee`), ACTIONS: theme (`fp_theme`, 134-151), refresh (`invalidateOperationalCache()` + `refresh-data` + `leaves-updated`, 154-160), mở thông báo (`open-notifications-dropdown`, 163-166, không có listener), đăng xuất (169-173); phím ↑↓Enter (296-309).
- `components/NotificationCenter.tsx` (881) + `.module.css` (`.drawer` 540px): `useSocket()` (202) nghe `connect|user_location_update|new_checkin|geofence_violation|new_activity` (570-581); nguồn `operationalFetch` leaves/reports/dashboard/geofences (277-281) + `authFetch(/api/v1/notifications/my)` (281); đọc-state qua server `POST /notifications/web/read`, `/web/read-state` (514,600) — **không** localStorage (test `notification-feed.test.cjs:12`); click dispatch `select-dashboard-employee` / `notification-open-record` (622,629); reset khi `storage|auth-account-changed|auth-logout` (187-189).
- `SettingsModal.tsx` (601): props `{open,onClose}`, tab `general`; `devFetch(/admin/system/health)` nếu developer (86); `authFetch(/admin/settings)` GET/PUT (104,157); portal + GSAP. `SupportModal.tsx` (118): tĩnh, `BRANDING.supportEmail`. `MySessionsDialog.tsx` (45): `<dialog>` native, `GET/DELETE /auth/me/sessions…`, kiểm `token === getToken()` (17,27). `ConfirmModal.tsx` (137): `requireMatch` (16,58).
- `components/providers/DeveloperAccessProvider.tsx` (40): `useDeveloperAccess()`, `devFetch()` (reset khi 401/403/404), poll `/auth/me` mount + 60 s + visibility + `storage|auth-account-changed|auth-logout`; state ở `lib/developerAccessState.ts` (11, module-level). `SocketProvider.tsx` (79): `useSocket()` `{socket,isConnected}`; reconnect theo `auth-account-changed`/`auth-logout`. `ToastProvider.tsx` (44): `useToast().showToast(message,type,title?,actionLabel?,onAction?)` → `LucianStackingToast`.
- `components/fx/ScrambleText.tsx` (405); `components/three/WelcomeOverlay.tsx` (159): `sessionStorage fp_welcome_shown`, auto-dismiss 1.5 s, `SceneCanvas` dynamic ssr:false.
- `lib/auth.ts` (140): `TOKEN_KEY='admin_jwt_token'`; `getToken/setToken/removeToken` (4-26, dispatch `auth-account-changed`/`auth-logout`); `isAuthenticated()` whitelist `ADMIN,IT,SUPER_ADMIN,ACCOUNTANT` (28-44); `canViewPayroll`/`canPreparePayroll` = ACCOUNTANT, SUPER_ADMIN (50-58); `canManagePayroll` = SUPER_ADMIN (60-62); `getUserInfo()` (64-82); `canViewHelp` = SUPER_ADMIN, IT (88-91); `authFetch()` Bearer + 401 → removeToken + `/login` (107-131); `logoutCurrentSession()` (134-140).
- `hooks/*`: `useControlMotion` (42), `useSurfaceMotion` (42, `SURFACE_MOTION_LIMIT=12`), `useVisibilityInterval` (87), `useTrackingPrivacyClock` (28), `useEmployeeStatuses` (58), `useRouteReplay` (42), `useIllustrationMotion` (59), `useRealtimeTracking` (709, socket+REST+privacy, export `EmployeeDetail`/`LocationData`).
- **File chết nhưng bị test đọc**: `components/Sidebar.tsx` (165; `financial-role-gating.test.ts:26`, `self-sessions.test.cjs:35` readFileSync), `AuthGuard.tsx` (36), `data/changelog.ts` (bản sống `content/changelog.ts`), `ui/card.tsx`, `ui/dropdown-menu.tsx`, `ui/avatar.tsx`, `ui/LucianGlidingTooltip.tsx` (+`lucian-076.css`), `ui/LucianNotificationBell.tsx` (`lucian-074.css` vẫn dùng bởi NotificationCenter — không xóa).

## 2. CSS
| File | Vai trò | Thay bởi Calm? |
|---|---|---|
| `src/app/globals.css` (870) | `@import tailwindcss/leaflet/tw-animate-css/shadcn/lucian-tokens.css`; `:root` `--fp-bg-*`, `--fp-border-*`, `--fp-text-*`, `--fp-accent*`, `--fp-live/recent/stale/offline/attention`, `--fp-shadow-*`, `--fp-radius-*`, `--fp-z-*` (16-82); `@theme inline` → biến shadcn (118-160); badge/button/scrollbar/leaflet utilities; keyframes `fp-ping/fp-spin-slow/fp-fade-up/fp-zoom-in/fp-bell-ring/fpWarp/fpConicRotate/fpPulse*`; `.dark{}` (726-758) chỉ đè biến shadcn; a11y (853-870) | **Có** — nơi đặt token Calm |
| `src/app/workspace.css` (99) | override `.fp-workspace` (WorkPayWorkspace/gallery/login), đè `--fp-bg-*` cục bộ (3-10), override `.u040-*` | rà khi đổi SH-RAIL/HEAD |
| `components/ui/lucian-tokens.css` (102) | theme Lucian `--ux-*` alias `--fp-*`; `[data-theme="light"]` (31-55) có sẵn nhưng không có toggle | giữ làm layer hoặc thay |
| `ui/lucian-040.css` (330) | `LucianSideRail` `.u040-*` 74/240 px | **Có** |
| `ui/lucian-041.css` | BottomTabBar `.u041-*`, z 3000/3100/3200 (test khóa) | Có |
| `ui/lucian-046.css` | CommandPalette `.u046-*` | đổi màu |
| `ui/lucian-074.css` | NotificationCenter + Bell chết | giữ |
| 24 `lucian-0NN*.css` khác | 1:1 với `LucianXxx.tsx` cùng số, độc lập | thay theo component |
| `components/accounting/accounting.css` (1 dòng, `.fp-accounting` tối) + `design-c.css` (79, sáng indigo, scope `.fp-accounting`, alias `--finance-*`; style theo `data-testid="funded/spent/unsettled"` 78-79) | import ở `WorkPayWorkspace.tsx:2-3` và mọi `/accounting/*` qua `AccountingWorkspace.tsx`; `design-c.css` nạp sau nên thắng | **giữ tới màn Kế toán cuối** |
| `NotificationCenter.module.css`, `employees/[id]/RouteWorkspace.module.css`, `dashboard/AlertAssistant.module.css`, `payroll/PayrollGuide.module.css`, `payroll/WorkPayWorkspace.module.css` | CSS Module riêng | rà khi đụng màn |
| Font | Geist/Geist Mono `next/font/google` (`layout.tsx:3-17`), `body{font-family:var(--font-geist-sans)}` (`globals.css:174`) | giữ |

## 3. Từng route (`src/app/**/page.tsx`, tất cả client)
| Route | File (dòng) | Component chính | Data | Query/hash | Guard client |
|---|---|---|---|---|---|
| `/` | `page.tsx` (919) | `MapComponent`/`MapLibreDashboard` (dynamic 52-82), `DashboardAnalyticsSection`, `NetworkTerrainHero`, `KpiStrip`, `EmployeeList`, `ActivityFeed`, `LocationGroupList`, `AlertAssistant`, `CheckinPhotoModal`/`EmployeeDetailModal` | `useRealtimeTracking()`, `findGeofenceForPoint` | `useSearchParams` (160) `?map=`, localStorage `fp_map_engine` (171-199) | không |
| `/employees/[id]` | (899) | `HistoryMap`/`MapLibreRoute`, `CheckinPhotoModal`, `LocationDataTable` | `authFetch` `/profile`,`/history`,`/route`,`/accounts`,`/roles`; **socket thứ 2** `io(API_URL)` (269); đọc `localStorage 'adminToken'` (166, khác TOKEN_KEY — CLARIFY) | `useParams` (36), `useSearchParams` (41) `?date=`, map | `canAssignRole = SUPER_ADMIN` (35) |
| `/timesheets`, `/payroll`, `/reconciliation` | 6 dòng mỗi file | `<Suspense><WorkPayWorkspace initialTab="month|payroll|review"/></Suspense>` | `components/payroll/WorkPayWorkspace.tsx` (122): `PayrollWorkflow`, `DailyReconciliation`, `PayrollPeriods`; `?tab=` qua `resolveWorkPayTab()` (`lib/workPayReview.ts`) | `?tab=` | `canViewPayroll` (9,31,95) |
| `/payroll/[id]` | (1209) | `PayrollPreparation`, `TimesheetImportModal`, `SalaryFilesUploadModal`, `SlipSalaryItemsModal`, `SalaryProfileImportModal`, `PayrollGuide` | nhiều `authFetch` | `useParams` (81) | `isSuperAdmin` (93), `canPreparePayroll` (94), `canViewPayroll` (95) |
| `/leaves` | (738) | `LeaveCalendar`, `ConfirmModal`, `EmptyState3D` | `operationalFetch(/leaves)` (129); `authFetch` approve/reject/bulk (154,187,283) | — | không chặn role trong trang |
| `/reports` | (848) | `ReportReviewTable`, `ReportGuide`, `PeriodTrendsBarChart`, `LucianSlidingTabs`, `LucianPeriodSegmented`, `LucianDateRangeCalendar`, `LucianReportSkeleton` | `operationalFetch` (213,281) | link `/timesheets?month=&tab=review` (352) | `canViewPayroll` chỉ cho link |
| `/organization` | (1388) | `OrganizationGuide`, `Organization3DGraph` | `organizationApi.ts` | tab = state, **không URL** | `isForbidden` khi 403 (72) |
| `/accounts` | (1000) | `AccountAssignmentEditor`, `LucianPermissionMatrix`, `LucianWeeklyAvailability`, `LucianScheduleConflictResolver`, `LucianAuditConfirmModal`, `LucianPasswordStrength`, `LucianSlidingTabs`, `LucianCustomSelect`, `ConfirmModal` | `authFetch`/`operationalFetch(ACCOUNTS_URL)` | — | nhiều `role === 'SUPER_ADMIN'` (401,519,580,596,674) |
| `/audit-log` | (664) | `AuditLogDetailDrawer`, `LucianAuditTableSkeleton`, `LucianEmptySearchState`, `LucianCustomSelect`, `EmptyState` | `authFetch(/admin/audit-logs?…)` | filter nội bộ | `isIt`/`isSuperAdmin` (40-41), nhánh IT (483) |
| `/sessions` | (876) | — | `devFetch` (141,205) | — | `DeveloperRouteBoundary` |
| `/system-health` | (749) | `SystemHealthCharts` | `devFetch` | — | boundary |
| `/dev` | (76) | — | `devFetch(/dev/overview, /dev/devices, …/snapshots)` | cursor nội bộ | `if (!allowed) return null` (49) + boundary |
| `/gallery` | (267) | `LucianFieldProofModal`, `EmptyState` | `authFetch(/admin/employees)`, `/history?date=`, `/files/checkins/:id/url` | — | không |
| `/help` | (961) | `LucianFaqAccordion` | tĩnh `WORKSPACE_HELP` | — | `canViewHelp` (257,292) |
| `/login` | (405) + `login/layout.tsx` (4) | `ScrambleText`, `AnimatedLogo`, `SciFiInput`, `BurstCheckbox`, `CommandCenterGlobeCanvas` | `setToken()` | — | — |
| `/accounting` | `page.tsx` (3) → `AccountingWorkspace` (1851) | — | `request()` nội bộ (118-137) → `/api/v1/accounting/*` | `module/filter/page/search/month` **state nội bộ, không URL** | `allowed` ACCOUNTANT/SUPER_ADMIN (153,462-475) |
| `/accounting/accounts` | (3) | `AccountCatalog` + `BankConnectionsPanel` (SUPER_ADMIN cho quản trị) | | | |
| `/accounting/bank` `/cashflow` `/worklist` `/cofounder` | (2) mỗi file | `BankReconciliation`, `CashflowLive`, `BankWorklist`, `CofounderDashboard` | | | không gate client |
| `/accounting/guide` | (14) | tĩnh, ảnh `/public/accounting-guide/v1/*.png` | | `#chapter-id` | không |
Không có `loading.tsx`; một `error.tsx` root (69).

## 4. Shared UI (`components/ui/*`)
Sống: `LucianActivityRings`(099), `LucianBarChart`(095), `LucianBloomSkeleton`(079, +`LucianReportSkeleton`,`LucianAuditTableSkeleton`), `LucianBulletGauge`(163), `LucianCodeCopyWidget`(109, +CopyButton 008), `LucianCustomSelect`(031), `LucianDateRangeCalendar`(030), `LucianEmptySearchState`(092), `LucianFaqAccordion`(044), `LucianFieldProofModal`(187), `LucianPasswordStrength`(036), `LucianPeriodSegmented`(047), `LucianPermissionMatrix`(184), `LucianPullToRefresh`(085), `LucianRollingNumber`(098), `LucianScheduleConflictResolver`(110-conflict), `LucianSlidingTabs`(039), `LucianStackingToast`(070), `LucianUndoSnackbar`(071), `LucianWeeklyAvailability`(109-avail), `LucianAuditConfirmModal`(110), `EmptyState3D`(+`EmptyState`, dùng nhiều nhất), `TiltCard`/`use3DTilt`, `map.tsx`, shadcn `button/badge/table` (chỉ `LocationDataTable`). Chết: `card`, `dropdown-menu`, `avatar`, `LucianGlidingTooltip`, `LucianNotificationBell`. `lucide-react` import trực tiếp từng file.

## 5. Test harness
- `npm test` chạy **14/44** file bằng `npx tsx` nối `&&`: organization-ui-logic, operational-cache-real, tracking-status-time, siderail-layout, bottom-tab-bar, geo-utils, financial-role-gating, task-inbox-readonly, guide-foundation, entry-wizard, account-catalog, statement-import, cashflow-live, bank-connections. **30 file còn lại không chạy trong `npm test`** — phải chạy tay (`npx tsx tests/x.test.ts` hoặc `node tests/x.test.cjs`). Không có Jest/Vitest/RTL/jsdom/Playwright. `.cjs` tự transpile TSX bằng `typescript` + `vm.runInNewContext`.
- Loại (a) grep nguồn: `siderail-layout.test.ts` (lucian-040.css, LucianSideRail.tsx, Header.tsx: `right: -13px`, `u040-toggle-section` trước `u040-footer`, z-index 3000, `aria-expanded={isWide}`, `md:pl-8`, `u040-head`, `u040-nav-list`); `bottom-tab-bar.test.ts` (z 3000/3100/3200, chuỗi `'(isOpen || activeAction) &&'` ở LucianUndoSnackbar, `'pointer-events-none invisible delay-300 lg:visible lg:delay-0'` ở app/page.tsx, `role="tab"`); `financial-role-gating.test.ts` (grep 3 file nav dòng `/accounting` không có IT; regex role array ở AccountingWorkspace; substring ở login/WorkPayWorkspace); `task-inbox-readonly.test.ts` (`request('/tasks')`, cấm method, 4 chip `dimension=`); đuôi các file `account-catalog, bank-connections, cashflow-live, entry-wizard, statement-import, m2-worklist-cofounder` (`assert.match(src, /…/)` trên component: copy UI, thứ tự `await request()`→`setNotice()`, `disabled={…}` nguyên văn); `illustration-motion.test.cjs` (`data-illustration-art`, `useIllustrationMotion(illustrationScope`); `route-transition-budget.test.cjs` (postcss parse globals.css: `@keyframes fpWarp` 1 lần, chỉ opacity/transform, `.animate-fp-warp` không `forwards|both`, `0.16s`); `payroll-guide.test.cjs:33` cấm `GuideEntry` ở Header/AppShell/help.
- Loại (b) mini-renderer (vm + react giả, duyệt cây `{type,props}` theo text nút/`aria-*`/`type`): account-assignment, gallery-contract, payroll-preparation, payroll-run-parser, payroll-usability, organization-guide, payroll-guide, report-guide, notification-feed, notification-release, self-sessions, salary-profile-contract, route-timeline, tracking-marker-race, tracking-privacy-cutoff, tracking-reconciliation, web-performance, work-pay-review, workspace-motion, login-motion-budget — vỡ khi đổi nhãn nút, `type` node, `aria-haspopup`, cấu trúc `children`.
- Loại (b) logic thuần an toàn: organization-ui-logic, operational-cache-real, geo-utils, guide-foundation, sync-summary, tracking-status-time, shift-lifecycle-web, background-presence, payroll-authority (kỳ vọng IT — stale), developer-access, developer-route-guard (renderToStaticMarkup thật), workspace-ux, report-review.
- Lệnh: typecheck `npx tsc --noEmit -p .`; lint `npm run lint` (hỏng môi trường, xem 01-BASELINE).

## 6. Socket/cache/sự kiện
- `lib/operationalCache.ts` (199): `operationalFetch(url, init?, maxAgeMs?)` chỉ GET; dedupe in-flight; `res.clone()`; TTL 30 s; `currentGeneration`; `peekOperationalCache`; tự nghe `leaves-updated` → invalidate `/leaves`; `auth-logout|auth-account-changed|auth-login` → clear (30-52).
- Sự kiện window: `open-command-palette`, `leaves-updated`, `fp-siderail-toggle`, `refresh-data` (không listener), `open-notifications-dropdown` (không listener), `select-dashboard-employee` `{id}`, `notification-open-record` (actionUrl), `auth-account-changed`, `auth-logout`, `storage`.
- localStorage: `admin_jwt_token`, `adminToken` (employees/[id]:166, lệch), `fp_siderail_expanded`, `fp_theme`, `fp_hero_collapsed`, `fp_map_engine`, `fp.dashboard.activityPanel.v2`, `acct-stmt-map:<accountId>`, `acct-draft:<userId>:<id>`, `acct-draft-latest:<userId>` (TTL 24 h); sessionStorage `fp_welcome_shown`.

## 7. Rủi ro khi đổi markup
1. Test khóa số: z-index 3000/3100/3200 (bottom-tab-bar), 3000 (siderail), `fpWarp` 0.16 s (route-transition-budget) → sửa test song song.
2. 30/44 test ngoài `npm test` → phải chạy tay trước khi coi màn là xong.
3. Chuỗi JSX/className nguyên văn bị grep (mục 5a).
4. `aria-expanded={isWide}`, `role="tab"`, `aria-haspopup="dialog"` (PayrollGuide), `data-illustration-art`, `data-testid="funded|spent|unsettled"` (design-c.css) bị test/CSS phụ thuộc.
5. 3 bản `NAV_ITEMS` không đồng bộ; `financial-role-gating` kiểm cả 3 file.
6. File chết bị test giữ sống (`Sidebar.tsx`).
7. `design-c.css` phụ thuộc class Tailwind cụ thể (`.text-slate-300`, `.border-red-800`, `nav[aria-label="Nghiệp vụ kế toán"]`) → đổi class Kế toán trước thời điểm sẽ rơi về `accounting.css` tối; không test nào bắt.

## 8. Kiến trúc triển khai đề xuất
- Token Calm: `src/app/calm.css` `@import` sau `lucian-tokens.css`; định nghĩa lại **cùng tên** `--fp-*` (không đổi tên) trong scope có chủ đích để màn chưa chuyển vẫn đọc được; `@theme` chỉ cho biến mới cần utility.
- Primitive `src/components/calm/*`: `Rail`, `Header`, `BottomTabBar`, `CommandPalette` (chuyển `NAV_ITEMS` ra `src/config/navItems.ts` dùng chung, xóa 3 bản copy), `SubTabs`, `StateBlock`, `Drawer`/`Sheet`, `Chip`, `DevOnly`.
- Thứ tự an toàn: (1) shell + sửa test grep tương ứng; (2) từng route độc lập (DB → HR → ORG → SYS → PY); (3) `/accounting/*` cuối cùng, giữ `design-c.css` tới lúc đó.

## 9. CLARIFY phát sinh từ bản đồ
1. `employees/[id]/page.tsx:166` đọc `localStorage 'adminToken'` khác `admin_jwt_token` — bug hay cố ý?
2. `/organization` không sync tab lên URL — chuẩn hóa `?tab=` hay giữ?
3. `AccountingWorkspace` giữ `module/filter/page/search/month` nội bộ — khi tách màn KT-* có được thêm query không?
4. Hai socket song song ở `/employees/[id]` — hợp nhất hay giữ?
5. Có đưa 30 test ngoài `npm test` vào script `test` không?
