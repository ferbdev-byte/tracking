# 01 — Global shell, authentication, shared chrome, help, gallery (Feature Inventory, prefix `SH`)

Path convention: all paths are relative to `apps/web-admin/` unless prefixed `api:` (= `apps/api-server/`). Line numbers are from the working tree as read (the tree has uncommitted edits; `Header.tsx` differs from HEAD, `terms.ts` etc. are untracked).
Guard legend used in the feature table:
- **G0** = `router.use(authenticate)` → `loadAuthContext` → `requireAuthSession` (`api:src/routes/index.ts:74-76`). `authenticate` = JWT HS256 verify (`api:src/middleware/auth.ts:9-28`). `loadAuthContext` = user exists, active, has org + role, `sessionsRevokedAt` check (`api:src/middleware/authorization.ts:18-100`). `requireAuthSession` = per-token session row check, **no-op unless env `AUTH_SESSIONS_ENABLED==='true'`** (`api:src/middleware/authSession.ts:6-18`, `api:src/services/AuthSessions.ts:4,7-26`).
- **perm(x)** = `requirePermission('x')` (`api:src/middleware/authorization.ts:106-119`). `SUPER_ADMIN` and `IT` always pass (`api:src/services/AuthorizationService.ts:44`); every other role needs a `RolePermission` DB row.
- "client-only" = no server call; gate exists only in the browser bundle.

---

## 1. Scope

**Files read (fully unless noted)**
- App/layout: `src/app/layout.tsx`, `src/app/error.tsx`, `src/app/login/layout.tsx`, `src/app/login/page.tsx`, `src/app/help/page.tsx`, `src/app/gallery/page.tsx`, `next.config.ts`; `src/app/page.tsx` lines 160-300 only (to verify which dashboard events/query params exist); `src/app/leaves/page.tsx:90-110` and `src/app/reports/page.tsx:143-185` (notification deep-link receivers); `src/app/globals.css:715-760` (`.dark` block, tokens).
- Shell: `src/components/AppShell.tsx`, `AuthGuard.tsx`, `Header.tsx`, `Sidebar.tsx`, `DeveloperRouteBoundary.tsx`, `NotificationCenter.tsx` (+ `NotificationCenter.module.css`), `SettingsModal.tsx`, `SupportModal.tsx`, `MySessionsDialog.tsx`, `ConfirmModal.tsx`, `CheckinPhotoModal.tsx`, `WebPerformance.tsx`.
- Navigation: `src/components/navigation/LucianSideRail.tsx`, `LucianBottomTabBar.tsx`, `LucianCommandPalette.tsx`.
- Providers/UI: `src/components/providers/{SocketProvider,ToastProvider,DeveloperAccessProvider}.tsx`, `src/components/ui/{LucianStackingToast,LucianUndoSnackbar,LucianNotificationBell,LucianFieldProofModal}.tsx`, `src/components/ui/EmptyState3D.tsx` (first 60 lines).
- Login chrome: `src/components/login/SciFiInput.tsx`, `BurstCheckbox.tsx` (first 80 lines), `AnimatedLogo.tsx` (grep only: no click/key handlers, only a visibility listener), `src/components/fx/ScrambleText.tsx` (not opened: decorative text effect).
- 3D/motion: `src/components/three/{WelcomeOverlay,GfxQualitySwitch,SceneCanvas,CommandCenterGlobeCanvas}.tsx`, `three/hooks/{useGfxQuality,useReducedMotion}.ts`, `src/lib/gfx.ts`, `src/lib/motion.ts` (grep of exports), `src/hooks/{useControlMotion,useVisibilityInterval,useTrackingPrivacyClock}.ts`, `scenes/CommandCenterGlobe.tsx` (grep of props only).
- Content/guide: `src/components/guide/{GuidePanel,guideContent,guideState,errorCatalog}`, `src/content/{adminGuide,workspaceHelp,changelog}.ts`, `src/data/changelog.ts`, `src/config/branding.ts`, `src/lib/{auth,notificationFeed,shiftPrivacy,operationalCache,developerAccessState}.ts`, `src/lib/trackingStatusUtils.ts:23-36`, `src/lib/dateUtils.ts:1-8`.
- Backend: `api:src/routes/index.ts`, `routes/admin.ts`, `controllers/{auth,mySessions,notifications,settings,terms,mobileIdentity(first 50 lines),checkins(335-470),leave(74-106),report(60-97)}.ts`, `controllers/admin/tracking-history.controller.ts` (getEmployees/getEmployeeHistory), `middleware/{auth,authSession,authorization,requireDeveloper}.ts`, `services/{AuthSessions,AuthorizationService(1-150),SocketService(130-260)}.ts`, `utils/{developerAccess,validation(74-87)}.ts`, `api:src/index.ts` (rate limiter wiring), seed scripts `api:scripts/{seed-and-backfill,seed-leave-report-permissions,seed-schedule-permissions}`.
- Tests read: see section 13.

**Files skipped and why**
- `src/components/ui/lucian-*.css`, `NotificationCenter.module.css` details, `globals.css` (styling only; z-indexes cited from tests: rail 3000, tabbar 3000, sheet backdrop 3100, sheet 3200).
- `src/app/{page,leaves,reports,organization,accounts,audit-log,timesheets,payroll,reconciliation,accounting,employees,sessions,system-health,dev}/**` — owned by other inventory sections; only their shell entry points and the notification/palette hooks into them are recorded here.
- `public/{accounting,organization,payroll,reports}-guide/**` (illustrated guides owned by their pages), `three/scenes/*` internals, `LucianFaqAccordion.tsx`, `reportSearchText` implementation (`src/lib/reportReview.ts`).
- No `middleware.ts` / `proxy.ts` exists at `apps/web-admin/` or `apps/web-admin/src/` (Next 16 file convention is `proxy.ts`, docs at `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`). **All route protection is client-side** (AppShell). `next.config.ts` has no `redirects()`, `rewrites()` or `headers()` (see SH-309).

---

## 2. Routes & entry points

| URL | Handler | How a user reaches it | Redirects / notes |
|---|---|---|---|
| `/login` | `src/app/login/page.tsx` (+ passthrough `login/layout.tsx:2-4`) | Unauthenticated redirect `AppShell.tsx:48-52`; `authFetch` 401 hard redirect `auth.ts:123-128`; every logout (`Header.tsx:208-210`, `LucianSideRail.tsx:172-175`, `LucianBottomTabBar.tsx:97-101`, `LucianCommandPalette.tsx:169-173`, `MySessionsDialog.tsx:28`, `Sidebar.tsx:147-153` legacy) | Only entry in `PUBLIC_ROUTES` (`AppShell.tsx:9`). Page does **not** redirect an already-authenticated user away. Success → `router.push('/')` after 750 ms (`login/page.tsx:117-119`). |
| `/` | Dashboard (other section) | Nav "Bảng điều khiển"; brand link `LucianSideRail.tsx:216`; Header Home button (mobile) `Header.tsx:83-92`; error boundary "Về Trang chủ" `error.tsx:57-59`; `/help` denied page "Quay lại Bảng điều khiển" `help/page.tsx:304-309`; palette employee action `LucianCommandPalette.tsx:229-231` | Notification URLs `/?employee=<id>` are pushed but **dashboard never reads `employee`** (`app/page.tsx` only reads `?map=`, lines 160-207). Employee selection works only through window event `select-dashboard-employee` (`page.tsx:278-287`) and only inside the GPS display window. |
| `/timesheets` | Công & Lương (other section) | Nav "Công & Lương"; palette; notification `PAYROLL` without period → `/timesheets?tab=payroll` (`NotificationCenter.tsx:510`) | Rail and bottom bar mark it active also for `/payroll*` and `/reconciliation` (`LucianSideRail.tsx:228`, `LucianBottomTabBar.tsx:112`). |
| `/payroll/<periodId>` | other section | Notification `WEB_PAYROLL_*:<periodId>` operator notice (`NotificationCenter.tsx:508-510`) | Header title "Công & Lương" via prefix match `Header.tsx:32-36`. |
| `/reconciliation` | other section | Not in nav; only via in-page links | Header title "Đối soát" (`Header.tsx:28`). |
| `/accounting` (+ `/accounting/{accounts,bank,cashflow,cofounder,guide,worklist}`) | other section | Nav "Không gian Kế toán" (ACCOUNTANT, SUPER_ADMIN) and palette | Header title "Kế toán nội bộ" (differs from nav label). Contains the only `GuidePanel` instances. |
| `/leaves` | other section | Nav "Đơn nghỉ phép" (SUPER_ADMIN, ADMIN, MANAGER); notification `LEAVE_REQUEST` → `/leaves?request=<id>` + window event `notification-open-record` | Page reads `?request=` on mount and also listens to the event (`leaves/page.tsx:96-110`). |
| `/reports` | other section | Nav "Báo cáo"; notification `DAILY_REPORT` → `/reports?tab=daily&date=YYYY-MM-DD&report=<id>` + event | Page parses `tab/date/report` on mount (`reports/page.tsx:170-175`) and via event (`:149-159`). |
| `/organization`, `/accounts`, `/audit-log` | other sections | Nav + palette | — |
| `/gallery` | `src/app/gallery/page.tsx` | Nav "Thư viện ảnh" (all roles), palette, help link | No query/hash handling. |
| `/help`, `/help#<chapterId>`, `/help#sec-<sectionId>`, `/help#<sectionId>` | `src/app/help/page.tsx` | Nav "Hướng dẫn" (SUPER_ADMIN, IT only); palette "Hướng dẫn sử dụng"; SupportModal link "Tài liệu hướng dẫn nội bộ" (**all roles**); notification `SYSTEM_MESSAGE` → `/help#notifications` | Hash handled `help/page.tsx:255-279` after auth check; roles other than SUPER_ADMIN/IT see denied view. |
| `/dev`, `/system-health`, `/sessions` | other sections | Nav (developer flag required; `/system-health` and `/sessions` also role IT) | `DeveloperRouteBoundary.tsx:7-8` blocks `/dev`, `/dev/*`, `/system-health`, `/sessions` unless `isDeveloper`. |
| `/employees/<id>` | other section | Dashboard (not nav) | Header title "Nhân viên". |
| (none) 404 | Next default | any unknown URL | No `not-found.tsx`, `loading.tsx`, `global-error.tsx` in `src/app`. `error.tsx` is the only boundary. |
| (none) | — | No `/forgot-password`, `/register`, `/logout`, `/profile`, `/change-password`, `/terms` routes in web-admin. | Self-service password change exists server-side (`api:routes/index.ts:88`) but no web UI calls it. |

**Window/custom events that connect the shell (producer → consumer)**
| Event | Producer | Consumer | Status |
|---|---|---|---|
| `open-command-palette` | Header search buttons `Header.tsx:104,119` | `LucianCommandPalette.tsx:104` | live |
| `open-notifications-dropdown` | palette action `LucianCommandPalette.tsx:164` | **none** | dead — palette command "Xem thông báo mới" does nothing visible |
| `refresh-data` | palette action `:156` | **none** | dead — only the side effects `invalidateOperationalCache()` + `leaves-updated` take effect |
| `leaves-updated` | palette `:157`; `leaves/page.tsx:169,204,312` | SideRail/BottomBar/Sidebar badge reload; `operationalCache.ts:33-35` | live |
| `select-dashboard-employee` | palette `:233`; NotificationCenter `:622` | `app/page.tsx:278-287` (GPS window only) | live |
| `notification-open-record` | NotificationCenter `:629` | `leaves/page.tsx:103`, `reports/page.tsx:158` | live |
| `auth-account-changed` (on `setToken`) / `auth-logout` (on `removeToken`) | `auth.ts:18,25` | SocketProvider, DeveloperAccessProvider, NotificationCenter, operationalCache, accounting panels | live |
| `auth-login` | nobody | `operationalCache.ts:45` | dead listener |
| `fp-siderail-toggle` | `LucianSideRail.tsx:104` | same file `:78` | live |
| `toggle-activity-feed` | nobody | `app/page.tsx:273` | dead listener |

---

## 3. Navigation & tabs

### 3.1 Which navigation is actually mounted
| Component | Mounted? | Evidence |
|---|---|---|
| `components/navigation/LucianSideRail.tsx` (desktop `md+`, `hidden md:flex`) | **YES** | `AppShell.tsx:13,101` |
| `components/navigation/LucianBottomTabBar.tsx` (mobile `<md`, `md:hidden`) | **YES** | `AppShell.tsx:14,112`; imports `NAV_ITEMS` from SideRail (`LucianBottomTabBar.tsx:15`) |
| `components/navigation/LucianCommandPalette.tsx` | **YES** | `AppShell.tsx:15,113` |
| `components/Sidebar.tsx` (own `navItems`, label "Kế toán nội bộ", `Wallet` icon, no `/accounting` rename) | **NO — dead.** Imported by no `src/` file (grep: only self + 2 tests) | Tests still read it: `tests/self-sessions.test.cjs`, `tests/financial-role-gating.test.ts:26` |
| `components/AuthGuard.tsx` | **NO — dead** (`AppShell` does the gating) | no importer |
| `components/ui/LucianNotificationBell.tsx` | **NO — dead** (generic bell; real bell is inside `NotificationCenter.tsx:636-660`) | no importer |
| `components/WebPerformance.tsx` | **NO — not mounted** in `layout.tsx`/`AppShell` (has a test) | no importer |

Single source of nav truth for rail + bottom bar: `NAV_ITEMS` (`LucianSideRail.tsx:44-58`). The command palette keeps its own copy (`LucianCommandPalette.tsx:180-194`) with different titles/icons. The legacy `Sidebar.tsx` copy differs only in the accounting label/icon (`Sidebar.tsx:17`).

### 3.2 `NAV_ITEMS` (order = rail order = bottom-bar order)
| # | Label (rail / bottom bar) | href | Allowed roles (client) | Other gate | Badge |
|---|---|---|---|---|---|
| 1 | Bảng điều khiển | `/` | all | — | — |
| 2 | Công & Lương | `/timesheets` | all | — | — |
| 3 | Không gian Kế toán | `/accounting` | ACCOUNTANT, SUPER_ADMIN | — | — |
| 4 | Đơn nghỉ phép | `/leaves` | SUPER_ADMIN, ADMIN, MANAGER | — | pending-leave count (red, `99+` cap) |
| 5 | Báo cáo | `/reports` | SUPER_ADMIN, ADMIN, MANAGER | — | — |
| 6 | Phòng ban & Đội nhóm | `/organization` | SUPER_ADMIN, ADMIN | — | — |
| 7 | Tài khoản | `/accounts` | SUPER_ADMIN, ADMIN | — | — |
| 8 | Nhật ký | `/audit-log` | IT, SUPER_ADMIN, ADMIN | — | — |
| 9 | Dev | `/dev` | (no roles → any) | `devOnly` → `isDeveloper` | — |
| 10 | Hệ thống | `/system-health` | IT | `devOnly` | — |
| 11 | Phiên đăng nhập | `/sessions` | IT | `devOnly` | — |
| 12 | Thư viện ảnh | `/gallery` | all | — | — |
| 13 | Hướng dẫn | `/help` | via `canViewHelp`: SUPER_ADMIN, IT | — | — |

Filter logic (identical in rail `:151-159`, bottom bar `:80-88`): `devOnly && !isDeveloper → hide`; `/help → canViewHelp(role)`; no `roles` → show; no userInfo → hide; else `roles.includes(role)`. `isDeveloper` can only be true for role IT (`api:src/utils/developerAccess.ts:1-5`).

### 3.3 Resulting item list per role (non-developer unless stated)
| Role | Desktop rail items (in order) | Mobile bottom bar (4 tabs) | Mobile "Thêm" sheet |
|---|---|---|---|
| SUPER_ADMIN (10) | 1,2,3,4,5,6,7,8,12,13 | Bảng điều khiển, Công & Lương, Không gian Kế toán, Đơn nghỉ phép | Báo cáo, Phòng ban & Đội nhóm, Tài khoản, Nhật ký, Thư viện ảnh, Hướng dẫn, Đăng xuất |
| ADMIN (8) | 1,2,4,5,6,7,8,12 | Bảng điều khiển, Công & Lương, Đơn nghỉ phép, Báo cáo | Phòng ban & Đội nhóm, Tài khoản, Nhật ký, Thư viện ảnh, Đăng xuất |
| ACCOUNTANT (4) | 1,2,3,12 | Bảng điều khiển, Công & Lương, Không gian Kế toán, Thư viện ảnh | **no "Thêm" button** (secondary list empty, `LucianBottomTabBar.tsx:142`) → no mobile logout in bar (Header avatar menu still has it) |
| IT, no developer flag (5) | 1,2,8,12,13 | Bảng điều khiển, Công & Lương, Nhật ký, Thư viện ảnh | Hướng dẫn, Đăng xuất |
| IT + developer flag (8) | 1,2,8,9,10,11,12,13 | Bảng điều khiển, Công & Lương, Nhật ký, Dev | Hệ thống, Phiên đăng nhập, Thư viện ảnh, Hướng dẫn, Đăng xuất |
| MANAGER | would be 1,2,4,5,12 — **unreachable**: web login rejects MANAGER (SH-040, `auth.ts:35`) | — | — |
| EMPLOYEE | would be 1,2,12 — **unreachable** (same) | — | — |

### 3.4 Active-state rules (differ between rail and bottom bar)
- Rail: `/` exact; otherwise `pathname === href` or `startsWith(href + '/')`, and `/timesheets` is also active for any `/payroll*` and exactly `/reconciliation` (`LucianSideRail.tsx:228`).
- Bottom bar tabs: **exact** `pathname === href` (+ same `/timesheets` special case) (`:112,192`); "Thêm" is active only if the pathname **exactly equals** a secondary item (`:95`) — so `/accounting/bank`, `/employees/<id>` highlight nothing on mobile.
- Legacy Sidebar: `startsWith` rule without the `/timesheets` special case (`Sidebar.tsx:105`).

### 3.5 Other tabs / segmented controls / menus
| Control | Location | Visible to | Items |
|---|---|---|---|
| Profile menu (avatar button, `aria-label="Menu tài khoản"`) | `Header.tsx:140-218` | all authed | Cài đặt hệ thống, Hỗ trợ & Tài liệu, Thiết bị & phiên đăng nhập, Đăng xuất |
| Notification center tabs | `NotificationCenter.tsx:689-718` | all authed | "Thông báo", "Hệ thống · Cập nhật" (+ `v2.5.0` chip) |
| Notification group tiles (toggle) | `:722` | all, tab Thông báo | Cần xử lý, Công & Lương, Hoạt động, Hệ thống (+ "Tất cả nhóm"/"Xem tất cả nhóm") |
| Settings modal tabs | `SettingsModal.tsx:234-253` | all authed | Cơ bản, Bản đồ & Geofence, Thông báo, Bảo mật & Phiên, Máy chủ (**developer only**, `:240`) |
| GFX quality popover menu | `GfxQualitySwitch.tsx:176-236` | desktop rail footer | Tự động, Cao, Thấp, Tắt |
| Command palette groups | `LucianCommandPalette.tsx:370-467` | all authed | "Điều hướng trang", "Nhân viên hiện trường", "Hành động an toàn" |
| Help desktop TOC / mobile "Mục lục" drawer | `help/page.tsx:521-609, 612-676` | SUPER_ADMIN, IT | chapters → sections |
| Gallery master/detail (mobile switches between roster and photos) | `gallery/page.tsx:126,180` | all | roster ↔ photo grid |
| Mobile "Thêm" sheet | `LucianBottomTabBar.tsx:163-219` | `<md`, roles with >4 items | see 3.3 |
| Breadcrumb | **none** — Header shows static label "Không gian làm việc" (≥sm) + route title (`Header.tsx:93-97`) | | |

### 3.6 Header route titles (`Header.tsx:13-36`)
`/` Bảng điều khiển · `/accounting` Kế toán nội bộ · `/timesheets` + `/payroll` Công & Lương · `/leaves` Đơn nghỉ phép · `/reports` Báo cáo · `/organization` Phòng ban & Đội nhóm · `/accounts` Tài khoản · `/employees` Nhân viên · `/audit-log` Nhật ký · `/gallery` Thư viện ảnh · `/help` Hướng dẫn · `/sessions` Phiên đăng nhập · `/system-health` Hệ thống · `/reconciliation` Đối soát · `/dev` Dev; fallback = first segment lookup, then "Bảng điều khiển".

---

## 4. Feature table

### 4A. Root layout, providers, gate, token/session library

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-001 | all | Root HTML: `lang="vi"`, Geist Sans/Mono fonts (`display: swap`), body `h-full flex overflow-hidden` | `src/app/layout.tsx:43-44` | none | — | — | — | App is a fixed-viewport shell; pages scroll inside `main`. |
| SH-002 | all | Document metadata: title "FieldPulse - Nền tảng quản lý nhân sự & theo dõi thời gian thực"; description; `robots: noindex,nofollow`; viewport `width=device-width initialScale=1` | `layout.tsx:19-31` | none | — | — | — | Static title on every route (no per-route titles). |
| SH-003 | all | Provider stack order: ToastProvider > UndoSnackbarProvider > SocketProvider > DeveloperAccessProvider > AppShell | `layout.tsx:45-53` | none | — | — | — | Providers wrap `/login` too (socket + `/auth/me` run even unauthenticated). |
| SH-004 | all | `showToast(message, type='info', title?, actionLabel?, onAction?)` context API | `providers/ToastProvider.tsx:9-24,38-44` | none | — | — | throws if used outside provider | Newest toast first; random id. Callers: accounts, leaves, payroll/[id], reports, sessions, palette, payroll modals, Lucian widgets. |
| SH-005 | all | Toast stack region (`aria-label="Thông báo hệ thống"`); types success/error/info/loading with default titles "Thành công" / "Đã xảy ra lỗi" / "Thông báo" / "Đang xử lý..." | `ui/LucianStackingToast.tsx:30-70,205-211` | none | — | — | error → `role=alert`, others `role=status` | Colors via `--ux-*` vars. |
| SH-006 | all | Toast auto-dismiss: 4500 ms default (`durationMs` override); `loading` never auto-dismisses; only the front toast counts down; countdown paused while mouse hovers or focus is inside the region | `LucianStackingToast.tsx:94,113-147,212-223` | none | — | — | progress bar `--left` | Touch pointer does not pause. |
| SH-007 | all | Toast swipe-to-dismiss (pointer drag > 90 px horizontally) | `LucianStackingToast.tsx:150-191` | none | — | — | drag ignored when pressing a button | |
| SH-008 | all | Toast optional action button (`actionLabel`) → runs `onAction` then dismisses | `LucianStackingToast.tsx:274-286` | none | — | — | — | No current caller found passing `actionLabel` (grep of shell only). |
| SH-009 | all | Toast close button `aria-label="Đóng thông báo"` | `LucianStackingToast.tsx:288-300` | none | — | — | — | |
| SH-010 | all | Toast stacking visuals: collapsed stack shows max 4 (items > index 3 opacity 0); hover/focus expands with 76 px spacing | `LucianStackingToast.tsx:225-231` | none | — | — | — | |
| SH-011 | all | Undo snackbar provider: `triggerUndo({message,durationMs=5000,onCommit,onUndo})`, `cancelPending()`; button "Hoàn tác" (`aria-label="Hoàn tác thao tác"`) with countdown ring; commits `onCommit` on expiry; a new trigger commits the previous action immediately; pauses on hover/focus; default text "Đã thực hiện thao tác" | `ui/LucianUndoSnackbar.tsx:22-141` | none | — | — | host not mounted when idle (`:102`) | **`useUndoAction` has no consumer in `src/`** (only the provider is mounted). Test `tests/bottom-tab-bar.test.ts` asserts its host is not rendered when idle. |
| SH-012 | all | Socket client singleton: `io(NEXT_PUBLIC_API_URL ?? http://localhost:4000, {auth:{token}, transports:[websocket,polling], reconnectionDelay 1000, max 5000, autoConnect: !!token})`; reconnect with fresh token on `auth-account-changed`; disconnect on `auth-logout` | `providers/SocketProvider.tsx:16-72` | none | Socket.IO handshake | `api:src/services/SocketService.ts:136-198` (JWT verify, active user, `sessionsRevokedAt`, RBAC role, `resolveAuthSession`; joins `auth-session:<id>` + role rooms); 15 s session re-validation `:243` | `isConnected` state exposed | Web client has **no listener for `force_logout`** (server emits it on session revoke, `api:SocketService.ts:352`, `mySessions.ts:27-28`). Server also disconnects the socket; web only notices at next HTTP 401. |
| SH-013 | all | Developer-access provider: `GET /api/v1/auth/me` on mount, on `auth-account-changed`, on `storage` event for key `admin_jwt_token`, when tab becomes visible, and **every 60 s**; sets `isDeveloper` only when `body.user.isDeveloper === true` | `providers/DeveloperAccessProvider.tsx:13-40` | none | `GET /api/v1/auth/me` | G0 then `getMe` `api:src/controllers/auth.ts:112-166` | failure → `false` | Doubles as a 60 s session heartbeat: any 401 here → `authFetch` clears token and redirects (SH-024). `isDeveloper` = DEV_TOOLS_ENABLED + role IT + username `vongoccuong` + id in `DEV_USER_IDS` (`api:src/utils/developerAccess.ts:1-5`). |
| SH-014 | dev routes | `devFetch()` = `authFetch` with `cache:'no-store'`; resets developer flag on 401/403/404 | `DeveloperAccessProvider.tsx:7-12` | developer | any dev route | `requireDeveloper` (`api:src/middleware/requireDeveloper.ts:21-42`) | — | Used by SettingsModal health call and dev pages. |
| SH-015 | `/dev`, `/dev/*`, `/system-health`, `/sessions` | Route boundary text: "Trang này yêu cầu quyền nhà phát triển đã xác minh." | `DeveloperRouteBoundary.tsx:7-8`; mounted `AppShell.tsx:56,109` | `isDeveloper` | — | — | blocks children render | Client-only; backend routes also 404 unless `DEV_TOOLS_ENABLED=true` (`api:routes/index.ts:27`). |
| SH-016 | all private routes | Route gate: only `/login` is public; any other path requires `isAuthenticated()` else `router.replace('/login')` | `AppShell.tsx:9,25,35,48-52` | all roles must pass SH-023 | — | none (client-only; no `proxy.ts`) | — | Evaluated on render, not on a timer: an expired token is noticed at next navigation/re-render or next API 401. |
| SH-017 | all private routes | Auth-pending screen: spinner + "Đang xác thực..." until hydration and token check complete | `AppShell.tsx:60-78` | — | — | — | loading | Shown for unauthenticated users until the redirect effect fires. |
| SH-018 | all private routes | Authenticated layout: `WelcomeOverlay`, `LucianSideRail`, `<main>` { `Header`, content wrapper keyed by `pathname` }, `LucianBottomTabBar`, `LucianCommandPalette`; content bottom padding `calc(4.5rem + safe-area)` below `md` | `AppShell.tsx:81-115` | — | — | — | — | `key={pathname}` remounts page content on every route change. |
| SH-019 | desktop | Ambient mouse-follow light (radial gradient follows cursor); disabled when GFX tier is `low` or `off` | `AppShell.tsx:39-46,89-98` | — | — | — | — | Pure decoration. |
| SH-020 | all private | Press feedback: delegated pointer/keyboard handler scales any enabled `<button>` to 0.975 (skips `[role=tab]`, `[role=radio]`, map containers, `[data-fp-motion-skip]`, already-transformed buttons); respects reduced motion | `hooks/useControlMotion.ts:6-41`; `AppShell.tsx:36` | — | — | — | — | |
| SH-021 | all | Token storage: key `admin_jwt_token`; `setToken(token, remember=true)` → localStorage (remember) or sessionStorage (not remember), removes the other, fires `auth-account-changed` | `lib/auth.ts:2-19` | — | — | — | — | Session-only login is per-tab: a new tab will require login. |
| SH-022 | all | `removeToken()` clears both stores and fires `auth-logout` | `lib/auth.ts:21-26` | — | — | — | — | Does **not** clear: `fp_siderail_expanded`, `fieldpulse_gfx_setting`, `fp_theme`, `fp_guide_v1:*`, `fp_welcome_shown` (sessionStorage). |
| SH-023 | all | `isAuthenticated()`: token present, JWT payload role ∈ {ADMIN, IT, SUPER_ADMIN, ACCOUNTANT}, `exp` not past | `lib/auth.ts:28-44` | — | — | — | malformed → false | Uses raw `atob` on the payload (no base64url normalisation, unlike `getUserInfo`). MANAGER/EMPLOYEE tokens are treated as logged-out. |
| SH-024 | all | `authFetch(url, opts)`: adds `Authorization: Bearer`, `Content-Type: application/json` unless FormData; on **401** clears token, hard-redirects to `/login`, throws `Unauthorized: redirecting to login` | `lib/auth.ts:107-131` | — | every authed call | 401 from `authenticate` / `loadAuthContext` / `requireAuthSession` (`code: SESSION_REVOKED`) | 403/404/5xx pass through to callers | No refresh-token flow exists; JWT lifetime is 365 days (`api:controllers/auth.ts:25`). |
| SH-025 | all | `getUserInfo()` → `{username, role}` decoded from JWT (defaults `Admin` / `ADMIN` if missing) | `lib/auth.ts:64-82` | — | — | — | decode error → null | Role is read from the token, never re-fetched; a role change on the server is not reflected until re-login. |
| SH-026 | helpers | `canViewPayroll` / `canPreparePayroll` → ACCOUNTANT, SUPER_ADMIN; `canManagePayroll` → SUPER_ADMIN; `canViewHelp` → SUPER_ADMIN, IT; `getAuthHeaders()` | `lib/auth.ts:50-62,88-101` | — | — | — | — | IT deliberately excluded from payroll (test `financial-role-gating.test.ts`). |
| SH-027 | logout | `logoutCurrentSession()`: POST `/api/v1/auth/logout` (Bearer, `keepalive`, 5 s timeout) **and** clears both stores immediately; resolves true on `res.ok` or 401 | `lib/auth.ts:133-140` | — | `POST /api/v1/auth/logout` | G0 → `revokeMySession` (`api:routes/index.ts:81`, `api:controllers/mySessions.ts:20-37`): 503 `SESSION_FEATURE_DISABLED` when `AUTH_SESSIONS_ENABLED!=='true'`; 400 bad id; 404 not found | offline/503 → returns false but local logout still done | Only **Header menu "Đăng xuất"** and MySessionsDialog use this. Rail/bottom-bar/palette logout only call `removeToken()` (SH-077, SH-082, SH-122) → server session stays valid. |
| SH-028 | all | `AuthGuard` component (spinner "Đang xác thực...", redirect to `/login`) | `components/AuthGuard.tsx:7-36` | — | — | — | — | **Dead** (no importer). |

### 4B. Login page (`/login`)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-030 | `/login` | Page renders without shell (no rail/header); full-screen dark card + 3D background | `AppShell.tsx:55-57`; `login/page.tsx:130-403` | public | — | — | — | |
| SH-031 | `/login` | Input "Tên đăng nhập" (placeholder `username`, `autoComplete="username"`, `required`, no client validation: form has `noValidate`) | `login/page.tsx:245-258`; `login/SciFiInput.tsx:310-330` | public | sent in login body | — | red border while `error` set | Server accepts **username OR employee code**, case-insensitive (`api:controllers/auth.ts:67-80`); label does not say so. |
| SH-032 | `/login` | Input "Mật khẩu" (placeholder `••••••••`, `autoComplete="current-password"`) with masked overlay dots + a random "encrypted" glyph flashing 120 ms on each typed char | `login/page.tsx:261-275`; `SciFiInput.tsx:131-152,283-307` | public | sent in login body | — | glyph effect off when tier `off`/reduced motion | Real `<input type=password>` underneath (password managers work). |
| SH-033 | `/login` | Show/hide password eye button (`aria-label` "Hiện mật khẩu" / "Ẩn mật khẩu"), 3D flip animation | `SciFiInput.tsx:353-383` | public | — | — | — | |
| SH-034 | `/login` | Checkbox "Ghi nhớ đăng nhập" (default **checked**) → decides localStorage vs sessionStorage token | `login/page.tsx:36,278-285`; `BurstCheckbox.tsx` | public | — | — | spark burst on check (off for tier low/off/reduced) | `setToken(token, rememberMe)` `login/page.tsx:114`. |
| SH-035 | `/login` | Submit button "Đăng nhập" → "Đang đăng nhập..." (spinner) → "Xác thực thành công"; disabled while `loading \|\| isSuccess`; Enter key submits the form | `login/page.tsx:303-353` | public | `POST /api/v1/auth/login` `{username,password}` | `loginLimiter` 10 req / 15 min (env `RATE_LIMIT_LOGIN`) `api:routes/index.ts:59-67`; zod `loginSchema` `api:utils/validation.ts:74-77` | loading, success, error | Idle sheen sweep every 4.2 s when not minimal-FX. |
| SH-036 | `/login` | Error banner (`role=alert`) shows `data.error` verbatim from server, else "Đăng nhập thất bại" | `login/page.tsx:96-101,288-300` | public | — | server strings are mostly **English**: "Invalid username or password" (401), "Account has been disabled. Please contact your administrator." (403), "Too many login attempts, please try again later." (429), "Internal server error" (500); validation 400 in Vietnamese "Vui lòng nhập tên đăng nhập" / "Vui lòng nhập mật khẩu" (`api:controllers/auth.ts:63,83,87,103,108`) | error | No lockout counter, no CAPTCHA, no "forgot password". Lockout = IP/user rate limit only. |
| SH-037 | `/login` | Network/parse failure message "Không thể kết nối đến máy chủ" | `login/page.tsx:120-124` | public | — | — | catch | Also hit when a proxy returns non-JSON (e.g. 502 HTML). |
| SH-038 | `/login` | Error feedback: card shake 600 ms (`animate-fp-shake`), red input borders, globe arcs turn red | `login/page.tsx:97-100,191-193`; `CommandCenterGlobe.tsx:163,315` | public | — | — | — | |
| SH-039 | `/login` | Success feedback: `isSuccess` → 3D camera "warp", overlay pulse, then `router.push('/')` after **750 ms**; token stored immediately | `login/page.tsx:112-119,180-185` | public | — | — | — | Token is stored before the delay; closing the tab in 750 ms still leaves a session. |
| SH-040 | `/login` | Client role whitelist after successful login: only ADMIN, IT, SUPER_ADMIN, ACCOUNTANT; else error "Bạn không có quyền truy cập FieldPulse Admin" and token is **not** stored | `login/page.tsx:104-110` | — | — | **server does not check role** — it has already created a token + (if sessions enabled) an `AuthSession` row (`api:controllers/auth.ts:106` → `issueAuthSession`) | error | MANAGER and EMPLOYEE cannot use the web app; orphan server session is left behind. |
| SH-041 | `/login` | 3D globe background (`CommandCenterGlobeCanvas`, dynamic import, `ssr:false`, gradient fallback "loading" placeholder); reacts to password focus (faster rings, orange), error (red), success (dive), mouse parallax (ref, no re-render) | `login/page.tsx:16-26,137-150`; `three/CommandCenterGlobeCanvas.tsx`; `three/SceneCanvas.tsx:36-128` | public | — | — | tier `off` or no WebGL → static gradient; pauses when tab hidden / off-screen | Test `login-motion-budget.test.cjs` asserts 1000 pointer events → 0 React state updates. |
| SH-042 | `/login` | Animated logo (tilt follows pointer through GSAP ticker; reacts to focus/success/error) | `components/login/AnimatedLogo.tsx` (grep: only `visibilitychange` listener) | public | — | — | — | Decorative; no handlers. |
| SH-043 | `/login` | Brand text: "FieldPulse" (scramble once, 1200 ms), "ADMIN COMMAND CENTER" (re-scrambles every 7 s), right panel (lg+): badge "VỆ TINH ĐỊA CẦU HOẠT ĐỘNG" and "Hệ thống giám sát nhân sự & ca làm việc thời gian thực." | `login/page.tsx:210-240,384-400` | public | — | — | — | Static copy; the "satellite active" pill is not bound to any status. |
| SH-044 | `/login` | Footer "FieldPulse Admin · Chỉ dành cho Quản trị viên" | `login/page.tsx:375-380` | public | — | — | — | |
| SH-045 | `/login` | Label scramble on focus; typing sparks (2 per key, tier ≥ medium); backspace micro-shake | `SciFiInput.tsx:77-129,194-205` | public | — | — | off for tier `off`/reduced motion (sparks also off for `low`) | |
| SH-046 | `/login` | Form intro stagger (60 ms/item) | `login/page.tsx:51-69` | public | — | — | skipped when minimal FX | |
| SH-047 | `/login` | **Absent flows** (verified): no forgot/reset password, no SSO/Firebase/Google button, no registration, no forced-password-change screen, no terms-acceptance gate, no 2FA, no "already signed in → redirect" | grep of `src/` | — | — | `POST /auth/mobile-identity` (Firebase ID token exchange, env-gated `SELF_REGISTRATION_ENABLED`) exists for mobile only (`api:routes/index.ts:68`, `api:controllers/mobileIdentity.ts:13-20`); `/auth/password/change` (min 8 chars, 5 tries / 10 min in-memory, `api:controllers/auth.ts:245-297`) and `PUT /auth/me`, `POST /auth/me/avatar`, push-token routes exist with no web UI; `controllers/terms.ts` (`getTerms`/`acceptTerms`) is **not mounted in any router** | — | See CLARIFY SH-C07/C08. |

### 4C. Header (top bar)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-050 | all private | Sticky header (h-16, z-4000) | `Header.tsx:80` | all | — | — | — | |
| SH-051 | all private (mobile, not `/`) | Home button (`title`/`aria-label` "Về Trang chủ") → `router.push('/')` | `Header.tsx:83-92` | `md:hidden` | — | — | — | Only way back to `/` on mobile other than bottom bar. |
| SH-052 | all private | Title block: small label "Không gian làm việc" (≥ sm) + current route title (SH table 3.6) | `Header.tsx:93-97` | all | — | — | truncates | |
| SH-053 | all private (desktop) | Search field button "Tìm kiếm nhanh..." with `Ctrl K` hint (lg+), `title="Tìm kiếm nhanh hoặc gõ lệnh (Ctrl+K)"` → dispatches `open-command-palette` | `Header.tsx:102-114` | `hidden md:flex` | — | — | — | |
| SH-054 | all private (mobile) | Search icon button (`title="Tìm kiếm & Điều hướng (Ctrl+K)"`, `aria-label="Mở tìm kiếm nhanh"`) | `Header.tsx:117-125` | `md:hidden` | — | — | — | |
| SH-055 | all private | Static "heartbeat" icon (EKG animation, `title="Hệ thống Real-time đang hoạt động"`) | `Header.tsx:128-133` | all | — | — | **not bound to socket `isConnected`** | Always claims "active". |
| SH-056 | all private | Notification bell (see 4F) | `Header.tsx:136` | all | — | — | — | |
| SH-057 | all private | Profile button (`aria-label="Menu tài khoản"`, `aria-haspopup`, `aria-expanded`): avatar + username + role (name/role text ≥ md). SUPER_ADMIN gets gold gradient + `admin-icon.png`; IT gets blue/purple gradient + `dev-icon.png`; others plain `User` icon | `Header.tsx:140-178` | all | — | — | `userInfo` read once via `useState` initializer (not reactive to account switch) | Falls back to "Admin"/"ADMIN". |
| SH-058 | profile menu | Menu item "Cài đặt hệ thống" → opens SettingsModal | `Header.tsx:183-189` | **all roles see it** | (SH-170 calls) | settings APIs need `system.manage` (SH-170/171) | — | |
| SH-059 | profile menu | Menu item "Hỗ trợ & Tài liệu" → opens SupportModal | `Header.tsx:190-196` | all | — | — | — | |
| SH-060 | profile menu | Menu item "Thiết bị & phiên đăng nhập" → opens MySessionsDialog | `Header.tsx:197-205` | all | (SH-230 calls) | — | — | |
| SH-061 | profile menu | Menu item "Đăng xuất" (red) → `logoutCurrentSession().finally(() => window.location.href='/login')` | `Header.tsx:207-215` | all | `POST /api/v1/auth/logout` | see SH-027 | hard reload to `/login` | The only logout that revokes the server session. |
| SH-062 | profile menu | Menu dismissal: Esc, click outside (mousedown), dropdown enter animation | `Header.tsx:53-77` | all | — | — | — | |

### 4D. Desktop side rail, mobile bottom bar, legacy sidebar

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-070 | desktop `md+` | Side rail container (`aria-label="Điều hướng chính Side Rail"`), expanded 240 px / collapsed 74 px | `LucianSideRail.tsx:209-212` | `hidden md:flex` | — | — | — | Width tokens asserted by `siderail-layout.test.ts`; z-index 3000. |
| SH-071 | rail | Brand link (logo + "FieldPulse") → `/` | `LucianSideRail.tsx:215-222` | all | — | — | — | |
| SH-072 | rail | Nav items per 3.2/3.3, each a `<Link>` with `aria-current="page"` when active; active pill with accent border | `LucianSideRail.tsx:225-262` | per `NAV_ITEMS` | — | — | — | Stagger intro animation once; hover nudges icon 2 px (reduced-motion safe). |
| SH-073 | rail | Pending-leave badge on "Đơn nghỉ phép" (`aria-label="{n} đơn nghỉ phép chờ duyệt"`, `99+` cap) | `LucianSideRail.tsx:229,251-258` | roles that see the item | `GET /api/v1/leaves` (via `operationalFetch`, 30 s cache; 10 s `maxAge` on poll) every 60 s while tab visible + on mount + on `leaves-updated` | G0 + perm(leave.view) (`api:routes/index.ts:109`) → `getLeaves` scoped by role (`api:controllers/leave.ts:74-106`; returns **all** leaves, no pagination) | errors swallowed (badge stays) | Count = `status==='PENDING'` over the returned list. |
| SH-074 | rail (collapsed) | Hover tooltip with item name | `LucianSideRail.tsx:161-173,264-273` | — | — | — | — | |
| SH-075 | rail | Collapse/expand toggle button (`aria-label` "Thu gọn menu điều hướng" / "Mở rộng menu điều hướng", label "Thu gọn"); persists in `localStorage fp_siderail_expanded` ('true'/'false', default expanded); cross-tab sync via `storage` + `fp-siderail-toggle` | `LucianSideRail.tsx:75-108,276-292` | desktop | — | — | storage errors ignored | Preference survives logout. |
| SH-076 | rail | GFX quality popover trigger "3D: {label}" (compact) — see SH-300 | `LucianSideRail.tsx:294-297` | desktop | — | — | — | Mobile has no rail → only reachable via Settings. |
| SH-077 | rail | Footer: avatar icon, `username`, role text, logout icon button (`title`/`aria-label` "Đăng xuất") → `removeToken(); router.push('/login')` | `LucianSideRail.tsx:300-318,172-175` | all | **none** (no server revoke) | — | — | Differs from Header logout (SH-061). |
| SH-078 | mobile `<md` | Bottom tab bar (`aria-label="Điều hướng dưới cùng thiết bị di động"`, `role=tablist`) showing the first 4 visible items | `LucianBottomTabBar.tsx:90-93,105-139` | `md:hidden` | — | — | — | Badge on "Đơn nghỉ phép" tab if among first 4 (SUPER_ADMIN, ADMIN). |
| SH-079 | mobile | Bottom-bar badge data source: same `/leaves` polling as rail (duplicate request deduped by `operationalFetch`) | `LucianBottomTabBar.tsx:41-77` | roles that see tab | `GET /api/v1/leaves` | as SH-073 | — | |
| SH-080 | mobile | "Thêm" button (`aria-haspopup=dialog`, `aria-expanded`) toggles the sheet; rendered only if there are > 4 visible items | `LucianBottomTabBar.tsx:142-158` | roles with > 4 items | — | — | — | Active when current path exactly equals a secondary item. |
| SH-081 | mobile | "Chức năng khác" sheet (`role=dialog aria-modal`, `aria-label="Danh mục chức năng mở rộng"`): handle, close X (`aria-label="Đóng bảng chức năng"`), grid of secondary items, tapping backdrop closes | `LucianBottomTabBar.tsx:163-205` | — | — | — | no Esc handler | Sheet items close the sheet on click. |
| SH-082 | mobile | Sheet button "Đăng xuất" (rose) → `removeToken(); router.push('/login')` | `LucianBottomTabBar.tsx:97-101,207-215` | roles with > 4 items | **none** | — | — | ACCOUNTANT never sees this button (no sheet). |
| SH-083 | legacy | `Sidebar.tsx` (240 px aside / top bar on mobile, items, badge, "Đăng xuất" → `logoutCurrentSession()` then `/login`) | `Sidebar.tsx:32-165` | — | `GET /leaves` poll 60 s | — | — | **Unmounted** (section 10). Included so a redesign does not re-import it by accident. |

### 4E. Command palette (`Ctrl/Cmd + K`)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-100 | all private | Open/close shortcut: `Ctrl+K` / `Cmd+K` toggles (with `preventDefault`, works while typing in inputs); `Esc` closes when open | `LucianCommandPalette.tsx:85-109` | all authed | — | — | — | Also opened by custom event `open-command-palette` (Header buttons). Resets query and selection on open. |
| SH-101 | palette | Dialog `aria-label="Thanh tìm kiếm và điều hướng nhanh"`; search input placeholder "Tìm chức năng, nhân viên hoặc hành động... (Esc để đóng)"; badge "ESC"; backdrop click closes | `:332-362` | — | — | — | focus after 50 ms | |
| SH-102 | palette | Keyboard: `↓` / `↑` move (wrap-around), `Enter` runs selected, mouse hover selects, click runs; selected row scrolled into view; footer hints "Chọn mục / Mở / Đóng" and "FieldPulse Quick Command" | `:296-318,472-480` | — | — | — | — | |
| SH-103 | palette | Empty state `Không tìm thấy kết quả phù hợp cho "<query>"` | `:366-367` | — | — | — | empty | |
| SH-104 | palette | Search/filter: case-insensitive substring over title, subtitle and `keywords` | `:284-293` | — | — | — | — | Keywords for nav = lowercase title + path without slash; actions have Vietnamese-no-accent keywords (`sang`, `toi`, `lam moi`, `thong bao`, `dang xuat`). |
| SH-105 | palette group "Điều hướng trang" | Command "Bảng điều khiển" (sub: Tổng quan giám sát GPS và chấm công) → `/` | `:181` | all | — | — | — | |
| SH-106 | palette | Command "Công & Lương" (id `nav-reconciliation`; sub: Bảng công tháng, cần kiểm tra và phát hành lương) → `/timesheets` | `:182` | all | — | — | — | |
| SH-107 | palette | Command "Không gian Kế toán" (sub: Thu chi, tạm ứng, công nợ và đối soát ngân hàng) → `/accounting` | `:183` | ACCOUNTANT, SUPER_ADMIN | — | — | — | |
| SH-108 | palette | Command "Đơn nghỉ phép" (sub: Quản lý đơn xin nghỉ phép nhân viên) → `/leaves` | `:184` | SUPER_ADMIN, ADMIN, MANAGER | — | — | — | |
| SH-109 | palette | Command "Báo cáo" (sub: Thống kê tổng hợp chấm công và chuyên cần) → `/reports` | `:185` | SUPER_ADMIN, ADMIN, MANAGER | — | — | — | |
| SH-110 | palette | Command "Phòng ban & Đội nhóm" (sub: Cơ cấu phòng ban và đội nhóm) → `/organization` | `:186` | SUPER_ADMIN, ADMIN | — | — | — | |
| SH-111 | palette | Command "Tài khoản" (sub: Quản trị danh sách tài khoản nhân sự) → `/accounts` | `:187` | SUPER_ADMIN, ADMIN | — | — | — | |
| SH-112 | palette | Command "Nhật ký hệ thống" (sub: Audit log kiểm toán toàn bộ thao tác) → `/audit-log` | `:188` | IT, SUPER_ADMIN, ADMIN | — | — | — | Rail label is "Nhật ký". |
| SH-113 | palette | Command "Dev" (sub: Chẩn đoán thiết bị và hệ thống) → `/dev` | `:189` | developer | — | — | — | |
| SH-114 | palette | Command "Hệ thống" (sub: Giám sát tài nguyên máy chủ & kết nối mạng) → `/system-health` | `:190` | IT + developer | — | — | — | |
| SH-115 | palette | Command "Phiên đăng nhập" (sub: Theo dõi phiên truy cập bảo mật) → `/sessions` | `:191` | IT + developer | — | — | — | |
| SH-116 | palette | Command "Thư viện ảnh" (sub: Kho ảnh check-in hiện trường thực tế) → `/gallery` | `:192` | all | — | — | — | |
| SH-117 | palette | Command "Hướng dẫn sử dụng" (sub: Tài liệu hướng dẫn vận hành chuẩn) → `/help` | `:193` | `canViewHelp` | — | — | — | Rail label is "Hướng dẫn". |
| SH-118 | palette group "Nhân viên hiện trường" | Employee commands: title `"<name> (<CODE>)"` (code upper-cased, fallback `ID-<id>`), subtitle "Phòng ban: <dept>" or "Xem vị trí & lịch sử nhân viên"; at most **10** shown after filtering; action = close, `router.push('/')` if not on `/`, then after 150 ms dispatch `select-dashboard-employee` | `:112-131,216-237,323` | all authed | `GET {API}/api/v1/employees` (30 s cache) | **route does not exist** — only `/api/v1/admin/employees` (perm users.view, `api:routes/admin.ts:60`) is mounted; request 404s and is swallowed (`:119-126`) | silent failure → group never appears | Dashboard honours the event only inside the GPS display window (07:30–11:30, 13:00–17:30 GMT+7, `lib/shiftPrivacy.ts:1-4`; `app/page.tsx:281`). 150 ms delay races page mount. |
| SH-119 | palette group "Hành động an toàn" | Action "Đổi giao diện Sáng / Tối" (sub: Chuyển đổi theme Light / Dark Mode): toggles `dark` class on `<html>`, writes `localStorage fp_theme`, toast "Đã chuyển sang giao diện Sáng" / "Đã chuyển sang giao diện Tối" | `:134-151,240-248` | all authed | — | — | — | `fp_theme` is **never read back on load** (only `components/map/MapLibreRoute.tsx:77` reads it for map style); `globals.css` defines `--fp-*` tokens once (dark), `.dark` only changes shadcn variables (`globals.css:726+`). |
| SH-120 | palette | Action "Làm mới dữ liệu" (sub: Tải lại toàn bộ dữ liệu mới nhất từ máy chủ): `invalidateOperationalCache()`, dispatch `refresh-data` (no listener) and `leaves-updated`, toast "Đang làm mới dữ liệu toàn hệ thống..." | `:154-160,250-258` | all authed | indirect: leaves badge refetch | G0 + perm(leave.view) | — | Pages do not re-fetch; only caches cleared + badge refresh. |
| SH-121 | palette | Action "Xem thông báo mới" (sub: Mở trung tâm thông báo và cảnh báo): dispatches `open-notifications-dropdown` | `:163-166,260-268` | all authed | — | — | — | **No listener** → closes the palette and nothing opens. |
| SH-122 | palette | Action "Đăng xuất tài khoản" (sub: Thoát phiên làm việc an toàn): `removeToken(); router.push('/login')` | `:169-173,270-278` | all authed | none | — | — | No server revoke (cf. SH-061). Header says palette contains only safe actions (no delete/approve/revoke) — comment `:57-59`. |

### 4F. Notification center (bell + right drawer)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-130 | header | Bell button (`aria-label="Trung tâm thông báo, {n} chưa đọc"`, `title="Trung tâm thông báo"`); pulsing dot + badge number (`99+` cap) when unread > 0; click toggles drawer and forces a fresh fetch (`maxAge 0`) | `NotificationCenter.tsx:586-593,636-660` | all authed | `fetchOperationalNotifications(false, 0)` (SH-131) | — | badge hidden until hydrated | Unread = visible-feed items not in `readIds`. |
| SH-131 | background | Feed assembly (parallel): `GET /api/v1/leaves` (only SUPER_ADMIN, ADMIN, MANAGER, IT), `GET /api/v1/reports?date=<today GMT+7>`, `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/geofences`, `GET /api/v1/notifications/my`; 20 s timeout each; then `POST /api/v1/notifications/web/read-state` with the ≤100 resulting ids | `NotificationCenter.tsx:256-282,513-523` | all authed (leaves per role) | as listed | leaves: G0+perm(leave.view) `api:routes/index.ts:109`; reports: perm(report.view) `:116` (**ignores the `date` param**, returns latest 100 across all dates `api:controllers/report.ts:60-97`); dashboard: perm(reports.view) `api:routes/admin.ts:59`; geofences: perm(system.manage) `api:routes/admin.ts:109`; my notifications: G0 only, last 50, excludes `WEB_READ_RECEIPT` `api:controllers/notifications.ts:62-77`; read-state: G0 | 403 from any source is tolerated (not counted as failure `:521`); others set the banner of SH-141 | |
| SH-132 | background | Refresh cadence: initial silent fetch on mount/account change; every **60 s** while tab visible (10 s cache reuse), immediately on tab refocus; guarded by `isFetchingRef` + generation counter + token equality so a late response after logout/account switch is dropped | `NotificationCenter.tsx:537-549,260-261,516` | all authed | — | — | — | Feed state cleared on every account change (`:541`). |
| SH-133 | background | Socket-driven refresh: on `connect`, `user_location_update`, `new_checkin`, `geofence_violation` (throttled to once per 20 s, ignored when tab hidden) and `new_activity` of type `START_SHIFT`/`END_SHIFT` (not throttled) | `NotificationCenter.tsx:552-583` | all authed | same as SH-131 | socket authorisation by room (`api:SocketService`) | — | Test asserts `user_location_update` and `20000`. |
| SH-134 | feed | Type `LEAVE_REQUEST` (badge "Đơn phép", action label "Xem đơn", group *Cần xử lý*): one per `PENDING` leave; id `leave_<id>`; title "<name> nộp đơn xin phép"; description "<Nghỉ phép năm \| Nghỉ ốm \| Nghỉ không lương \| Nghỉ khác \| Nghỉ phép>[: <reason>] (<YYYY-MM-DD>[ đến <YYYY-MM-DD>])"; severity medium; click → `/leaves?request=<id>` | `NotificationCenter.tsx:286-327` | SUPER_ADMIN, ADMIN, MANAGER, IT (`:273`) | `/leaves` | perm(leave.view) | — | Leave type map ANNUAL/SICK/UNPAID/OTHER at `:309`. |
| SH-135 | feed | Type `DAILY_REPORT` (badge "Báo cáo", label "Đọc báo cáo", group *Hoạt động*): one per report returned; id `report_<id>`; title "<name> đã nộp báo cáo ngày"; description first 70 chars + "..." or "Đã hoàn thành báo cáo ngày"; severity info; click → `/reports?tab=daily&date=<report date or today>&report=<id>` | `:329-364` | any role whose `/reports` call succeeds | `/reports?date=` | perm(report.view) | — | Because the server ignores `date`, older reports (latest 100) also appear (CLARIFY SH-C13). |
| SH-136 | feed | Type `LOST_HEARTBEAT` (badge "Mất tín hiệu", label "Xem chi tiết", group *Hệ thống*): id `heartbeat_<empId>_<lastSignal>`; title "<name> mất tín hiệu GPS"; description "Chưa nhận được tín hiệu trên 15 phút trong giờ theo dõi. Cần kiểm tra thiết bị/kết nối; không phải kết luận nghỉ làm."; severity high; **only when current user role is IT**, employee is working, inside GPS display window, not a private status, stale/offline and last signal ≥ 15 min | `:421-442` | **IT only** (`curUser?.role === 'IT'`, `:422`) | `/admin/dashboard` | perm(reports.view) | hidden outside window (`:224`) | Admin roles' own rows skipped via `isAdminRole` (`:413`). |
| SH-137 | feed | Type `GEOFENCE_VIOLATION` (badge "Ngoài vùng", label "Xem chi tiết", group *Hoạt động*): latest check-in per employee with no matching geofence; id `geofence_<checkinId>`; title "<name> check-in ngoài vùng"; description "Tọa độ check-in hiện trường nằm ngoài ranh giới công trình cho phép"; severity high; requires ≥ 1 geofence loaded | `:444-464` | whoever passes both API calls | `/admin/dashboard`, `/admin/geofences` | perm(reports.view), perm(system.manage) | hidden outside GPS window / private statuses | ADMIN lacking `system.manage` never gets geofence data → no such notices. |
| SH-138 | feed | Type `FORGOT_END_SHIFT` (badge "Chưa chốt ca", label "Kiểm tra ca", group *Cần xử lý*): after 17:30 GMT+7 for employees still working whose shift began before 17:30; id `forgot_end_<empId>_<date>`; title "<name> chưa kết thúc ca"; description "Đã quá 17:30 ca làm thường chưa được kết thúc (hệ thống sẽ tự động chốt)"; severity medium | `:466-483` | via dashboard | `/admin/dashboard` | perm(reports.view) | — | Hard-coded 1050 minutes. |
| SH-139 | feed | Type `OVERTIME` (badge "Tăng ca", label "Xem chi tiết", group *Hoạt động*): after 17:30 for every working employee; id `overtime_<empId>_<date>`; title "<name> đang làm tăng ca"; description "Nhân viên đang tiếp tục làm việc tăng ca sau khung giờ 17:30"; severity info | `:485-498` | via dashboard | `/admin/dashboard` | perm(reports.view) | — | Timestamp = `new Date()` each poll (not stable). |
| SH-140 | feed | Type `PAYROLL` (badge "Công & Lương", label "Mở kỳ công/lương", group *Công & Lương*) from stored rows whose `type` matches `/PAYROLL\|SALARY\|TIMESHEET/`: id `stored_<id>`; title `row.title` or "Thông báo hệ thống"; description = `row.body` for operator notices (`type` starts `WEB_PAYROLL_`, period id after `:`), else fixed "Mở Công & Lương để kiểm tra tài liệu trong phạm vi tài khoản của bạn."; click → `/payroll/<periodId>` or `/timesheets?tab=payroll` | `:502-512` | all authed | `/notifications/my` | G0 (own rows, own org) | — | Rows of type `WEB_READ_RECEIPT` are skipped (`:506`). |
| SH-141 | feed | Type `SYSTEM_MESSAGE` (badge "Hệ thống", label "Xem chi tiết", group *Hệ thống*): any other stored row; description `row.body`; click → `/help#notifications` | `:507-510` | all authed | `/notifications/my` | G0 | — | ADMIN/ACCOUNTANT/MANAGER cannot open `/help` → they land on "Không có quyền truy cập" (SH-270). |
| SH-142 | drawer | Feed shaping: drop invalid timestamps, de-duplicate by id (keep newest), sort *Cần xử lý* first then newest, **cap 100**; items of type LOST_HEARTBEAT/GEOFENCE_VIOLATION hidden outside GPS display window | `lib/notificationFeed.ts:11-19`; `NotificationCenter.tsx:224` | all | — | — | — | Group map: LEAVE_REQUEST+FORGOT_END_SHIFT=action; PAYROLL=payroll; SYSTEM_MESSAGE+LOST_HEARTBEAT=system; rest=activity (`notificationFeed.ts:2-7`). |
| SH-143 | drawer | Drawer is a native `<dialog>` (modal, right-docked, width `min(540px,100vw)`), title "Trung tâm thông báo", unread chip "{n} chưa đọc"; closes on Esc (`onCancel`), backdrop click, close X (`aria-label="Đóng trung tâm thông báo"`), outside mousedown; focus returns to the bell | `NotificationCenter.tsx:664-687`; `NotificationCenter.module.css:1-4` | all | — | — | — | |
| SH-144 | drawer | Refresh icon button (`title="Làm mới dữ liệu"`), disabled & spinning while loading | `:676-685` | all | re-run SH-131 (cache allowed) | — | — | |
| SH-145 | drawer | Tab "Thông báo" (dot when unread) / tab "Hệ thống · Cập nhật" with chip `v{SYSTEM_CHANGELOG[0].version}` (= v2.5.0) | `:689-718` | all | — | — | — | |
| SH-146 | drawer, tab Thông báo | Four group tiles "Cần xử lý", "Công & Lương", "Hoạt động", "Hệ thống" (each shows a count of the whole current feed; click toggles that group filter, click again returns to all) | `:722` | all | — | — | — | |
| SH-147 | drawer | Link-button "Tất cả nhóm" / "Xem tất cả nhóm" resets group filter; checkbox "Chỉ chưa đọc" | `:723` | all | — | — | — | Filters are component state: kept while the header stays mounted (including close/reopen of the drawer), reset on page reload; never persisted. |
| SH-148 | drawer | Status line: "Đã đọc không đồng nghĩa đã xử lý. Kiểm tra lúc HH:mm:ss." (GMT+7) or "Đang kiểm tra nguồn dữ liệu…" | `:724` | all | — | — | — | Business wording: read ≠ resolved. |
| SH-149 | drawer | Error banner (`role=alert`): "Chưa đồng bộ được trạng thái đã đọc. Bạn vẫn có thể mở công việc." / "Một số nguồn chưa tải được. Danh sách có thể chưa đầy đủ." / "Không tải được thông báo. Vui lòng thử Làm mới." / "Chưa lưu được trạng thái đã đọc. Hãy thử lại." | `:522,527,605,726` | all | — | — | error | |
| SH-150 | drawer | Loading (spinner "Đang kiểm tra thông báo mới...") and empty state ("Không có thông báo trong phạm vi đang xem" + "Thử xem tất cả nhóm, tắt Chỉ chưa đọc hoặc Làm mới để kiểm tra lại nguồn dữ liệu.") | `:730-744` | all | — | — | loading, empty | |
| SH-151 | drawer | Notification row (button): colored icon by severity (high rose / medium amber / info blue), unread left bar + bold title, type badge, 2-line description, relative time ("Vừa xong", "{n} phút trước", "{n} giờ trước", "{n} ngày trước", then dd/MM HH:mm GMT+7) + absolute `dd/MM HH:mm` in tooltip, action label + external-link icon | `:746-810,146-167` | all | — | — | read rows 85 % opacity | |
| SH-152 | row click | `handleItemClick`: if unread → persist read key; close drawer; `/?employee=<id>` URLs: if already on `/` dispatch `select-dashboard-employee`, else `router.push('/?employee=<id>')` (param ignored by dashboard); all other URLs: `router.push(url)` + event `notification-open-record` | `:610-631` | all | `POST /api/v1/notifications/web/read` (SH-153) | see SH-153 | — | Only the same-page case actually opens the employee. |
| SH-153 | footer | Button "Đã đọc các mục đang xem" (shows "Đang lưu…" while saving): marks as read only the **currently filtered/visible unread** items; disabled until read-sync is ready, while saving, or when none unread. Per-item click marks that one item | `:595-609,860-868` | all | `POST /api/v1/notifications/web/read` `{keys:[≤100]}` | G0; own limiter 30 / min per org+user (`api:routes/index.ts:128-129`); key regex `^(stored\|leave\|report\|heartbeat\|geofence\|forgot_end\|overtime\|payroll)_…`, ≤ 100 keys, each ≤ 240 chars, else 400 (`api:controllers/notifications.ts:8-12`); `stored_*` rows flip `isRead`, derived items create a `WEB_READ_RECEIPT` row (idempotent) | only marks **after server success**; failure banner | No "clear/delete" action exists, no mark-all across filters, no unread→read undo. |
| SH-154 | footer | Counter "{visible}/{total} mục đã tải" | `:857-859` | all | — | — | — | |
| SH-155 | drawer, tab changelog | Changelog list from `SYSTEM_CHANGELOG`: version, "Mới nhất" tag on first row, type tag (Tính năng mới / Sửa lỗi / Cải tiến / Bảo mật), release date, title, description; footer "Lịch sử cập nhật hệ thống FieldPulse" | `:816-851,871-875,108-141`; `content/changelog.ts:15-79` | all | — | — | — | Only surface of the changelog. 9 entries, 3 share `2.5.0`. See SH-C14 re version mismatch. |

### 4G. Settings modal

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-170 | Settings modal | On open: `GET /api/v1/admin/settings` merges server map over defaults `{company.name: 'FieldPulse', system.timezone: 'Asia/Ho_Chi_Minh', maps.geofenceAlerts: true, maps.provider: 'ArcGIS Hybrid & OSM'}` | `SettingsModal.tsx:68-73,100-121` | **menu entry visible to every role** | `GET /api/v1/admin/settings` | perm(system.manage) `api:routes/admin.ts:118` → `getSettings` `api:controllers/settings.ts:85-106` (org-scoped key/value map). No repo seed grants `system.manage` to ADMIN/ACCOUNTANT → effectively SUPER_ADMIN + IT | error only `console.error` | Non-privileged roles silently get defaults. |
| SH-171 | Settings modal | Footer "Lưu thay đổi" ("Đang lưu...") → `PUT /api/v1/admin/settings` with the **entire** settings object (including the 4 defaults) then closes; on thrown fetch error `alert('Lưu cài đặt thất bại')` | `SettingsModal.tsx:154-168,587-594` | all (see SH-170) | `PUT /api/v1/admin/settings` | perm(system.manage) → `updateSettings` upserts every key in a transaction and emits `settings:updated` to room `org_<orgId>` (`api:controllers/settings.ts:108-153`) | `isSaving`; **HTTP errors (403/500) are not checked** — modal closes as if saved | Empty body → 400 "No settings provided" (never sent). |
| SH-172 | Settings modal | Footer "Đóng"; header X button; backdrop click | `SettingsModal.tsx:200-206,221-226,581-586` | — | — | — | — | No Esc handling, no unsaved-changes prompt. |
| SH-173 | Settings modal | Live sync: while open, socket event `settings:updated` merges incoming keys into form state | `SettingsModal.tsx:123-134` | — | socket | emitted by SH-171 | — | |
| SH-174 | tab "Cơ bản" | Text input "Tên Công Ty / Tổ Chức" (key `company.name`, default FieldPulse) | `SettingsModal.tsx:268-274` | — | in PUT body | — | no validation | **No consumer of this key exists anywhere in code** (grep of web + api). |
| SH-175 | tab "Cơ bản" | Read-only "Múi giờ hệ thống" = "Việt Nam (GMT+7 - Asia/Ho_Chi_Minh)" with chip "Cố định nghiệp vụ" and note "Toàn bộ quy tắc ca làm việc (08:00 - 11:30, 13:00 - 17:30, ngưỡng trễ 08:15) được tính cố định theo giờ Việt Nam." | `SettingsModal.tsx:277-291` | — | — | — | — | Display-only copy of business rules (see section 11). |
| SH-176 | tab "Cơ bản" | Embedded "Hiệu ứng 3D" quality selector (Tự động / Cao / Thấp / Tắt) — same store as SH-300 | `SettingsModal.tsx:293-295`; `GfxQualitySwitch.tsx:98-137` | — | — | — | — | Stored per browser (`localStorage fieldpulse_gfx_setting`), not in server settings. |
| SH-177 | tab "Bản đồ & Geofence" | Toggle "Bật cảnh báo Geofence Real-time" (key `maps.geofenceAlerts`, default on) — "Hệ thống sẽ gửi push notification khi nhân viên ra khỏi vùng vẽ." | `SettingsModal.tsx:308-322` | — | in PUT body | — | — | **No code reads this key** (the server's geofence emit is unconditional as far as grep shows). |
| SH-178 | tab "Bản đồ & Geofence" | Static row "Provider Bản đồ tích hợp" with chip "ArcGIS / OSM (Mặc định)" | `SettingsModal.tsx:324-332` | — | — | — | — | Not editable though `maps.provider` is sent in PUT. |
| SH-179 | tab "Thông báo" | Static row "Push Notifications (Expo Mobile)" chip "Tự động" / "Theo quyền thiết bị"; disabled row "Email Báo Cáo Tuần" chip "Sắp ra mắt" (toggle disabled) | `SettingsModal.tsx:346-384` | — | — | — | — | Placeholder only. |
| SH-180 | tab "Bảo mật & Phiên" | Disabled "Bắt buộc Xác thực 2 Lớp (2FA)" chip "Sắp ra mắt"; disabled "Đăng xuất hàng loạt (Force Logout All)" button "Vô hiệu hóa" with text claiming JWT is stateless and a Session/Token blacklist is needed | `SettingsModal.tsx:398-441` | — | — | — | — | Copy is stale: per-session revocation now exists (SH-230, `/sessions`). |
| SH-181 | tab "Máy chủ" | Developer-only server monitor "Giám sát Máy chủ (Đo thật từ API)": button "Làm mới"; cards "CPU Load ({cores} Cores)", "RAM Heap / System", "Độ trễ Database" (+ always-green text "PostgreSQL Kết nối tốt"); block "Thông tin Tiến trình & Lịch trình": "Thời gian hoạt động (Uptime)", "Node.js Runtime", "Cron Tự động Checkout (17:30)", "Bộ nhớ đệm (Cache)", "Phiên bản / Commit Git", "Giới hạn Rate Limit" | `SettingsModal.tsx:447-575` | `isDeveloper` (tab filtered `:240`) | `GET /api/v1/admin/system/health` via `devFetch`; polled every 10 s while tab open (`:144-146`) | `devToolsEnabled` then `requireDeveloper` (`api:routes/index.ts:27`, `api:routes/admin.ts:120`, `api:middleware/requireDeveloper.ts:14-42`); audited `auditDevRead` | loading text "Đang tải thông số máy chủ..."; error "Không thể lấy chỉ số máy chủ (yêu cầu quyền quản trị)." | `fetchHealthMetrics()` is also invoked on every Settings open for **all** roles (`:119`) → 404/401/403 noise for non-developers. The "PostgreSQL Kết nối tốt" line ignores `database.status` (`:529-532`). Uptime formatter `Nd Nh Nm` (`:170-177`). |
| SH-182 | Settings modal | Tab strip scrolls horizontally on mobile; layout `sm:flex-row` | `SettingsModal.tsx:230-255` | — | — | — | — | |
| SH-183 | Settings modal | **Hook order defect**: `useRef` + `useGSAP` are declared after `if (!open \|\| !mounted) return null` | `SettingsModal.tsx:148` vs `:179-195` | — | — | — | — | React throws "Rendered more hooks than during the previous render" when `open` flips false→true; not verified at runtime (read-only audit). See CLARIFY SH-C01. |

### 4H. Support modal, sessions dialog, generic confirm, photo modals

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-200 | Support modal | Title "Hỗ trợ & Tài liệu" / sub "Trung tâm trợ giúp {BRANDING.name}"; close X; backdrop click closes (no Esc) | `SupportModal.tsx:28-55` | all authed | — | — | — | |
| SH-201 | Support modal | Card "Tài liệu hướng dẫn nội bộ" (link to `/help`, closes modal): "Xem cẩm nang sử dụng chi tiết từng màn hình: Geofence, đối soát, chấm công, xuất Excel và quy tắc tính giờ." | `SupportModal.tsx:61-74` | **no role gate** | — | — | — | Destination is SUPER_ADMIN/IT only; others see denied page. Description mentions topics not in current help content (CLARIFY SH-C12). |
| SH-202 | Support modal | Card "Hệ thống {name}" — "Phiên bản: v{BRANDING.version} · Múi giờ: Asia/Ho_Chi_Minh" — "Nền tảng giám sát hiện trường & định vị nhân viên doanh nghiệp." | `SupportModal.tsx:77-88`; `config/branding.ts:13` | all | — | — | — | Shows **v2.4.0** whereas changelog head is 2.5.0. |
| SH-203 | Support modal | Optional card "Kênh Hỗ trợ Kỹ thuật" `mailto:` shown only when `NEXT_PUBLIC_SUPPORT_EMAIL` is non-empty (default empty → hidden) | `SupportModal.tsx:26,91-110`; `branding.ts:7` | env-gated | — | — | — | |
| SH-230 | My sessions dialog (`<dialog>`) | Title "Thiết bị & phiên đăng nhập": loads `GET /api/v1/auth/me/sessions` on open (≤ 50 unexpired, non-revoked sessions of the caller), text "Chỉ phiên của bạn, tối đa 50 phiên còn hạn. Phiên cũ xuất hiện khi kết nối lại; tên thiết bị không phải xác minh danh tính." | `MySessionsDialog.tsx:10-20,33-35` | all authed | `GET /api/v1/auth/me/sessions` | G0 → `getMySessions` (`api:controllers/mySessions.ts:8-18`): 503 `SESSION_FEATURE_DISABLED` if `AUTH_SESSIONS_ENABLED!=='true'`; `Cache-Control: no-store` | busy "Đang xử lý…"; error "Chưa tải được phiên. Vui lòng thử lại."; empty "Chưa có phiên được ghi nhận."; aborts stale response; token-equality guard | Device label = browser User-Agent (web does not send `X-Device-Label`, `api:controllers/auth.ts:106`) or "Phiên cũ / thiết bị chưa xác định" for pre-existing tokens. |
| SH-231 | My sessions dialog | Button "Tải lại" re-fetches; close button "Đóng" (`aria-label="Đóng danh sách phiên"`); Esc via native dialog `onCancel` | `MySessionsDialog.tsx:34,36` | all | same | same | — | |
| SH-232 | My sessions dialog | Per session card: device label (+ " · Máy này" for current), "Ghi nhận: <createdAt vi-VN>", "Hoạt động gần nhất: <lastSeenAt vi-VN>" | `MySessionsDialog.tsx:39-41` | all | — | — | — | `lastSeenAt` is only refreshed every 5 min server-side (`AuthSessions.ts:23`). |
| SH-233 | My sessions dialog | Per-session revoke two-step: "Đăng xuất phiên này" → inline "Hủy" / "Xác nhận đăng xuất phiên này" → `DELETE /api/v1/auth/me/sessions/<id>`; if revoked session is the current one → `logoutCurrentSession()` + hard redirect `/login`, else list reloads | `MySessionsDialog.tsx:21-32,42` | all | `DELETE /api/v1/auth/me/sessions/:id` | G0 → `revokeMySession`; id must be 36-char UUID (400); `updateMany` scoped to caller+org (404 "Không tìm thấy phiên"); emits `force_logout` + disconnects that session's sockets; audit `AUTH_SESSION_REVOKE` (`api:controllers/mySessions.ts:20-37`) | error "Chưa xác nhận thu hồi. Tải lại để kiểm tra trước khi thử tiếp."; 10 s timeout | |
| SH-240 | Confirm modal (shared) | `ConfirmModal({open,title,message,confirmText='Xác nhận',cancelText='Hủy',onConfirm,onCancel,isDestructive,requireMatch})`: header icon + title + X; body message; optional typed-confirmation input (label "Nhập <b>{requireMatch}</b> để xác nhận", placeholder = the string, exact match required, input reset on open); footer cancel + confirm; confirm runs `onConfirm()` **then** `onCancel()` | `ConfirmModal.tsx:19-137` | n/a (callers) | n/a | n/a | confirm disabled until match | Backdrop click and Esc do **not** close it. Callers: `app/leaves/page.tsx:9`, `app/accounts/page.tsx:10`, `app/payroll/[id]/page.tsx:51`, `components/payroll/TimesheetImportModal.tsx:29`. Destructive variant is red. |
| SH-250 | Check-in photo modal (shared) | `CheckinPhotoModal({checkinId,open,onClose})`: title "Ảnh Check-in"; loads signed URL; loading "Đang tải ảnh..."; error card "Lỗi tải ảnh" with messages "Ảnh không khả dụng hoặc đã bị xóa." (404), "Bạn không có quyền xem ảnh này." (403), "Không thể tải ảnh. Vui lòng thử lại sau.", "Dữ liệu trả về không hợp lệ."; button "Thử tải lại"; image load failure panel "Ảnh không khả dụng hoặc đã bị xóa." / "Liên kết có thể đã hết hạn hoặc ảnh không tồn tại."; close X | `CheckinPhotoModal.tsx:17-161` | n/a (opened from dashboard `app/page.tsx:912`, `EmployeeDetailModal.tsx:630`, `employees/[id]/page.tsx:892`) | `GET /api/v1/files/checkins/<id>/url` | G0 only at router level (`api:routes/index.ts:90`) → `getCheckinUrl`: 404 not found / no photo; 403 cross-org or `canAccessResource('tracking.history','User',owner)` false and not own photo; `/uploads/*` → returns `/api/v1/files/local/<bucket>/<key>`; else Supabase signed URL valid **60 s** (`api:controllers/checkins.ts:345-395`) | loading, error, retry, image-error | Image rendered with `next/image fill`, `object-contain`; `next.config` allows any http/https host. No backdrop/Esc close, no download button. |
| SH-251 | Field-proof modal | `LucianFieldProofModal`: title "Chứng thực Hiện trường 3 Yếu tố", "{employeeName} ({CODE})", status badge "Hợp lệ" (static), three cards: "1. Tọa độ GPS" (`lat.toFixed(5), lng.toFixed(5)` or "Chưa có GPS"; "Độ chính xác: ±{n}m" or "Độ chính xác chuẩn"; link "Mở Google Maps" → `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>` in new tab), "2. Thời gian" (vi-VN `HH:mm:ss dd/MM/yyyy` or "Không xác định"; chip "Đi trễ" / "Đúng giờ"), "3. Ảnh hiện trường" ("Đã tải ảnh chụp" / "Chụp trực tiếp tại điểm làm việc"); photo "Hình ảnh thực tế từ thiết bị nhân sự:"; footer note "* Dữ liệu được mã hóa và xác thực từ cảm biến GPS và camera hiện trường." and "Đóng"; backdrop click and X close | `ui/LucianFieldProofModal.tsx:40-203` | n/a (only gallery) | none (photo URL passed in) | — | returns null when closed/no data | `isLate` is **never supplied** by the gallery (`gallery/page.tsx:101-108`) → always "Đúng giờ"; "Hợp lệ" and "Đã tải ảnh chụp" are unconditional text — the modal validates nothing (CLARIFY SH-C16). Uses plain `<img>`. |

### 4I. Gallery (`/gallery`)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-260 | `/gallery` | Roster load on mount (full-screen spinner while loading) | `gallery/page.tsx:42-56,114-120` | nav shows to **all** roles; page has no role check | `GET /api/v1/admin/employees` (accepts array or `{employees}`) | perm(users.view) `api:routes/admin.ts:60` → `getEmployees`: scope by role (ADMIN/IT/SUPER_ADMIN whole org, MANAGER their assignments), roles `USER,STAFF,ADMIN,SUPER_ADMIN,IT` (`api:controllers/admin/tracking-history.controller.ts:14-38`) | error → `console.error`, empty roster (no message) | ACCOUNTANT/EMPLOYEE depend on DB role rows (CLARIFY SH-C21). |
| SH-261 | `/gallery` | Roster header "Thư viện ảnh hôm nay" / "Chọn nhân viên để xem ảnh"; search `type=search` `aria-label="Tìm nhân viên"` placeholder "Tìm nhân viên" (case-insensitive substring of `name`, trimmed); roster buttons (avatar via `next/image` or `User` icon, name, department or "Không phòng ban", chevron); active row highlighted | `gallery/page.tsx:126-176` | — | — | — | no empty-roster message | `emp.name.toLowerCase()` would throw if `name` missing. |
| SH-262 | `/gallery` | Select employee → load **today's** check-ins: `GET /api/v1/admin/employees/<id>/history?date=<today>` (date = browser-local `toLocaleDateString('en-CA')`), keep only check-ins with `imageUrl` | `gallery/page.tsx:59-82` | — | as listed | perm(tracking.history) + `canAccessResource` per target (`api:routes/admin.ts:61`, `api:controllers/admin/tracking-history.controller.ts:296-306`); returns up to 500 check-ins | loading spinner; empty state; error silently logged | No date picker, no range, no pagination. Date is not forced to GMT+7. |
| SH-263 | `/gallery` | Detail header: employee name, "Ngày hôm nay", counter pill "{n} ảnh"; mobile back chevron (clears selection) | `gallery/page.tsx:194-212` | — | — | — | — | |
| SH-264 | `/gallery` | Photo grid (2/3/4/5 columns): each card is a placeholder camera icon + time `toLocaleTimeString('vi-VN')` (no thumbnail) ; click opens proof modal | `gallery/page.tsx:231-250` | — | — | — | — | Comment in code: "Fake preview thumbnail". |
| SH-265 | `/gallery` | Open photo: if `imageUrl` starts `/uploads/` build `${API}/api/v1/files/local/<bucket>/<key>`; else `GET /api/v1/files/checkins/<id>/url` (signed URL); then show FieldProofModal; failure → `alert('Lỗi khi tải ảnh')` | `gallery/page.tsx:84-112` | — | `GET /api/v1/files/checkins/:id/url` | as SH-250; local route `GET /api/v1/files/local/:bucket/*` is **unauthenticated** and returns 404 "Local file serving is disabled" unless `TEST_MODE_MOCK_STORAGE==='true'` (`api:routes/index.ts:71`, `api:controllers/checkins.ts:397-409`) | alert on error | `<img>` cannot send Bearer, hence the open/signed URL design. |
| SH-266 | `/gallery` | Empty states: "Chọn một nhân viên ở danh sách bên trái" / "Chọn một nhân viên từ danh sách để xem toàn bộ lịch sử ảnh chụp check-in thực địa."; "Chưa có ảnh chụp hôm nay" / "Nhân viên này chưa thực hiện lượt check-in kèm ảnh nào trong ngày hôm nay." | `gallery/page.tsx:181-191,220-229` | — | — | — | empty | **No filters, no download, no delete** exist on this page. |

### 4J. Help (`/help`)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-270 | `/help` | Auth check: spinner "Đang xác thực quyền truy cập..." then denied view "Không có quyền truy cập" (text names SUPER_ADMIN and IT) + button "Quay lại Bảng điều khiển" | `help/page.tsx:281-312` | SUPER_ADMIN, IT (`canViewHelp`) | none (content bundled in JS) | none | loading, denied | Gate is client-only; the guide text ships in the client bundle to every role. |
| SH-271 | `/help` | Top bar: title "Hướng dẫn theo chức năng web", chip "SUPER_ADMIN & IT", subtitle "Chọn đúng mục trên menu, xem các bước và mở màn hình để thao tác." | `help/page.tsx:387-421` | SUPER_ADMIN, IT | — | — | — | |
| SH-272 | `/help` | Search box placeholder "Tìm nội dung, thao tác..." (diacritic-insensitive via `reportSearchText`; matches chapter title, section title/summary, step title/desc, paragraphs, notes, warnings, table cells); clear X (`title="Xóa tìm kiếm"`); summary "Tìm thấy {n} mục khớp với từ khóa “{q}”" + link "Xem tất cả"; empty state "Không tìm thấy kết quả phù hợp" + "Xóa từ khóa tìm kiếm" | `help/page.tsx:96-132,424-452,489-502,680-703` | — | — | — | empty | Searching expands all chapters in the TOC (`:546`). |
| SH-273 | `/help` | Button "In / Lưu PDF" (mobile label "In"; `title="In ra giấy hoặc Lưu dưới dạng file PDF"`) → `window.print()`; print stylesheet hides header/aside/nav/buttons, white background, page-break rules; print-only header "TÀI LIỆU HƯỚNG DẪN QUẢN TRỊ VIÊN — FIELDPULSE" + "Ngày xuất bản: <vi-VN date>" | `help/page.tsx:166-168,317-384,470-484,506-513` | — | — | — | — | Only print/export in this whole area. |
| SH-274 | `/help` | Quick-link row "Mở {chapter} ↗" for chapters with `href` (aria-label "Mở chức năng từ hướng dẫn") | `help/page.tsx:516-518` | — | — | — | — | IT sees links to /leaves, /reports, /organization, /accounts, which IT's nav does not offer. |
| SH-275 | `/help` | Desktop sticky TOC "Các mục trên web" with count "{n} mục"; chapter row (click scrolls + expands; chevron toggles); section buttons; active chapter/section highlighted via IntersectionObserver; first chapter expanded by default | `help/page.tsx:521-609,185-253` | `lg+` | — | — | — | Scroll container is auto-detected (`:147-164`). |
| SH-276 | `/help` | Mobile "Mục lục" button → drawer "Mục lục hướng dẫn" (backdrop + X) | `help/page.tsx:455-467,612-676` | `<lg` | — | — | — | |
| SH-277 | `/help` | Deep links: `#<chapterId>`, `#sec-<sectionId>`, `#<sectionId>` expand parent chapter and scroll after 100 ms | `help/page.tsx:255-279` | SUPER_ADMIN, IT | — | — | — | e.g. `#notifications` (from SYSTEM_MESSAGE notices). |
| SH-278 | `/help` | Chapter header with icon, title, "{n} phần hướng dẫn", button "Mở {title} ↗" (when `href`), optional `badge` | `help/page.tsx:715-758` | — | — | — | — | Eleven chapters (section 6.3). |
| SH-279 | `/help` | Section body renderers: summary, `paragraphs`, steps ("Các bước thực hiện:" numbered cards), tables (generic table, or FAQ accordion when section id is `faq-list`), notes ("Lưu ý:"), warnings ("Cảnh báo:") | `help/page.tsx:762-933` | — | — | — | — | Current `WORKSPACE_HELP` data uses only summary/steps/notes/warnings; table + FAQ branches are currently unreachable. |
| SH-280 | `/help` | Floating "scroll to top" button (`title="Cuộn lên đầu trang"`) after 400 px scroll | `help/page.tsx:944-958` | — | — | — | — | |
| SH-281 | `/help` | Role-based chapter filter: chapters flagged `itOnly` ("Hệ thống", "Phiên đăng nhập") visible only to role IT (not SUPER_ADMIN) | `help/page.tsx:67`; `content/workspaceHelp.ts:12-13` | IT | — | — | — | Initial `expandedChapters` is computed before `userInfo` is known, so IT-only chapters start collapsed. |
| SH-282 | `/help` | Static content `WORKSPACE_HELP` (11 chapters × 1 section, 3-4 steps each) | `content/workspaceHelp.ts:2-14` | — | — | — | — | Long-form `ADMIN_GUIDE_DATA` (16 chapters, FAQ, glossary) is no longer rendered (section 10). |

### 4K. Contextual guide panel and error catalog (used by accounting)

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-290 | `/accounting` screens | `GuidePanel({topicId, autoOpen})`: button "Hướng dẫn" (aria-expanded) with optional chip "Mới"; section with title, intro, numbered steps, role note, "Cần nhớ" bullets, hint "Hướng dẫn chỉ tự mở một lần. Bạn có thể mở lại bất cứ lúc nào bằng nút “Hướng dẫn”."; close X `aria-label="Đóng hướng dẫn"` | `guide/GuidePanel.tsx:22-104` | topic `roles` filter via `topicById` | — | — | renders nothing if topic missing for role | Instances: `finance-home` autoOpen in `accounting/TaskInbox.tsx:116`; `entry-list` `AccountingWorkspace.tsx:732`; `entry-detail` `:957`. |
| SH-291 | guide | Auto-open exactly once per (username, topic): `localStorage fp_guide_v1:<username>:<topicId>` = `{seenVersion}` written at first display; storage blocked ⇒ never auto-opens; newer topic version ⇒ chip "Mới" only | `guide/guideState.ts:17-53`; `GuidePanel.tsx:30-41` | — | — | — | — | Per-device, not synced (server table planned "Phase 6" per comment). |
| SH-292 | guide | Topics: `finance-home` "Cách dùng “Việc của tôi”" (ACCOUNTANT, SUPER_ADMIN; role notes for both), `entry-list` "Danh sách hồ sơ", `entry-detail` "Chi tiết hồ sơ và bước tiếp theo" (all ACCOUNTANT, SUPER_ADMIN) | `guide/guideContent.ts:24-76` | per-topic roles | — | — | — | Content test: must not claim bank sync/auto transfer. |
| SH-293 | accounting | `explainError`/`errorWithFix`: maps server messages to "what to do next" (stale record, missing documents/reason, self-approval, duplicate transaction, unconfirmed processing, session changed, invalid month, non-positive integer VND, forbidden) | `guide/errorCatalog.ts:12-36` | — | — | — | unknown messages shown unchanged | Used by accounting components (`AccountingWorkspace`, `TaskInbox`, `BankWorklist`, `CashflowLive`, `CofounderDashboard`, `AccountCatalog`, `BankConnectionsPanel`). |

### 4L. Welcome overlay, 3D/motion preferences, error boundary, misc

| ID | Route/screen | Feature or action (exact label) | UI location (path:line) | Frontend role gate | API call(s) | Backend role guard (path:line) | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| SH-300 | rail footer + Settings "Cơ bản" | GFX quality switch: options "Tự động" (Tự điều chỉnh theo máy), "Cao" (Đầy đủ hiệu ứng & hạt), "Thấp" (Tiết kiệm pin & mượt mà), "Tắt" (Tắt hoàn toàn 3D); compact popover (rail) with keyboard (↑/↓/Enter/Space/Esc, focus return) and `title="Hiệu ứng 3D: …"`; full grid (Settings) with chip "Đã tắt" / "Mức: {tier}" and note "*Tự động dừng render khi ẩn tab hoặc canvas ngoài màn hình." | `three/GfxQualitySwitch.tsx:13-239`; `LucianSideRail.tsx:296` | desktop rail; Settings (all) | — | — | — | Persisted in `localStorage fieldpulse_gfx_setting` (`lib/gfx.ts:18,91-101`); forced tier `off` when WebGL missing or OS reduced-motion (`gfx.ts:106-116`). |
| SH-301 | global | Tier resolution: `auto` → hardware (cores ≥ 8 & memory ≥ 8 ⇒ high; ≥ 4 & ≥ 4 ⇒ medium; else low); DPR caps high 2 / medium 1.5 / low,off 1; FPS watchdog downgrades in first 2 s if avg < 40 fps | `lib/gfx.ts:57-70,121-135,185-219`; `three/hooks/useGfxQuality.ts:16-32` | — | — | — | — | `useReducedMotion` mirrors `(prefers-reduced-motion: reduce)` (`three/hooks/useReducedMotion.ts`). No in-app reduced-motion toggle. |
| SH-302 | `SceneCanvas` | WebGL canvases pause when off-screen (IntersectionObserver 5 %) or tab hidden; fallback gradient when tier `off` | `three/SceneCanvas.tsx:52-95` | — | — | — | — | |
| SH-303 | first load per tab | Welcome overlay: shows once per **browser session** (`sessionStorage fp_welcome_shown`), typed "Chào mừng, <username>", "Khởi tạo Trung tâm Chỉ huy FieldPulse · Sẵn sàng", hint "[Nhấn phím bất kỳ hoặc chạm để bỏ qua]"; auto-dismiss ~1.5 s; any key/click dismisses (350 ms fade) | `three/WelcomeOverlay.tsx:46-159`; mounted `AppShell.tsx:100` | all authed | — | — | storage error ⇒ never shows | Key press that dismisses is not swallowed. Switching account in same tab does not re-show. |
| SH-304 | route error | `error.tsx`: heading "Đã xảy ra sự cố hiển thị", text "Ứng dụng gặp gián đoạn tạm thời khi tải dữ liệu cho trang này. Vui lòng tải lại trang hoặc quay lại Bảng điều khiển.", shows raw `error.message` and `Digest:`; buttons "Thử tải lại" (`reset()`), "Về Trang chủ" (`window.location.href='/'`) | `app/error.tsx:11-68` | all | — | — | — | Exposes raw exception text to end users. Does not catch root-layout errors (no `global-error.tsx`). |
| SH-305 | global | Web-vitals + route-window perf logging (`console.warn('[PERF] …')`, 2 s sampling) | `components/WebPerformance.tsx:12-60` | — | — | — | — | **Not mounted** (section 10). |
| SH-306 | global | Operational cache: in-memory GET dedupe/TTL 30 s, cleared on `leaves-updated` (only `/leaves` keys), `auth-logout`, `auth-account-changed`; `peekOperationalCache` for SWR | `lib/operationalCache.ts:1-120` | — | — | — | — | Shared by rail, bell, palette, dashboard. |
| SH-307 | global | Polling helper `useVisibilityInterval(cb, ms)`: timer only while tab visible; calls `cb(false)` immediately on refocus (≥ 1 s apart), `cb(true)` on interval | `hooks/useVisibilityInterval.ts:16-86` | — | — | — | — | Used for leaves badge (60 s), notifications (60 s), settings health (10 s). |
| SH-308 | global | GPS privacy clock: re-renders at the policy boundaries (07:30, 11:30, 13:00, 17:30 GMT+7, next day 07:30) | `hooks/useTrackingPrivacyClock.ts`; `lib/shiftPrivacy.ts:1-12` | — | — | — | — | Drives notification hiding (SH-142). |
| SH-309 | global | `next.config.ts`: `reactStrictMode:false`, gzip compress, `transpilePackages ['@tracking/shared-types']`, images avif/webp with any http/https remote host, `removeConsole` in production except error/warn, **`typescript.ignoreBuildErrors:true`**, `optimizePackageImports` for lucide/three/R3F/gsap; no redirects/rewrites/headers | `next.config.ts:3-30` | — | — | — | — | Type errors do not fail production builds. |

---

## 5. Forms & validation

| Form | Fields | Required / format | Client validation messages | Server errors surfaced | Submit side effects |
|---|---|---|---|---|---|
| Login (`login/page.tsx:243-354`) | `username` (text), `password` (password), `rememberMe` (checkbox, default true) | Form `noValidate`; `required` attribute is inert. Server `loginSchema` min length 1 each | none client-side (empty submit goes to server) | Verbatim `data.error`: "Vui lòng nhập tên đăng nhập" / "Vui lòng nhập mật khẩu" (400), "Invalid username or password" (401), "Account has been disabled. Please contact your administrator." (403), "Too many login attempts, please try again later." (429), "Internal server error" (500); generic "Đăng nhập thất bại"; "Không thể kết nối đến máy chủ"; role rejection "Bạn không có quyền truy cập FieldPulse Admin" | On success: `setToken` → localStorage/sessionStorage + `auth-account-changed` (socket reconnect, `/auth/me` refresh, caches cleared) → 750 ms → `/`. Legacy plaintext passwords are silently upgraded to bcrypt on login (`api:controllers/auth.ts:90-100`). |
| Settings (`SettingsModal.tsx`) | `company.name` text; `maps.geofenceAlerts` boolean; read-only timezone; GFX (local) | none | none | `alert('Lưu cài đặt thất bại')` only on thrown network error; HTTP errors ignored | `PUT /admin/settings` (whole object) → socket `settings:updated` to org room; modal closes |
| Notification filters | `unreadOnly` checkbox "Chỉ chưa đọc"; group tiles | — | — | — | local state only |
| Command palette search | single text input | — | empty state text | — | local |
| Help search | single text input | — | "Không tìm thấy kết quả phù hợp" | — | local |
| Gallery roster search | single `type=search` | — | none | — | local |
| ConfirmModal typed confirmation | `matchInput` must equal `requireMatch` exactly | disables confirm button | label "Nhập {requireMatch} để xác nhận" | — | callers' `onConfirm` |
| Session revoke two-step | button → confirm button | — | — | "Chưa xác nhận thu hồi. Tải lại để kiểm tra trước khi thử tiếp." | `DELETE` session; if current → logout |

---

## 6. Tables & lists

### 6.1 Notification list (`NotificationCenter.tsx:728-813`)
- Columns/row anatomy: severity icon · title · type badge · description (2 lines) · relative+absolute time · action label. No columns/headers.
- Sort: *Cần xử lý* group first, then newest first (`notificationFeed.ts:18`). No user sort.
- Filter: group tiles (4), "Chỉ chưa đọc". Search: none.
- Pagination: none; hard cap 100.
- Row action: click (open target + mark read). Bulk: "Đã đọc các mục đang xem".
- Empty: "Không có thông báo trong phạm vi đang xem …" / loading "Đang kiểm tra thông báo mới...".

### 6.2 Command palette results (`LucianCommandPalette.tsx:365-470`)
- Groups in fixed order: navigation → employees (max 10) → actions. Filter = substring. Empty text per SH-103.

### 6.3 Help chapters (`content/workspaceHelp.ts`)
| id | Title | href | IT-only |
|---|---|---|---|
| dashboard | Bảng điều khiển & Lộ trình | `/` | no |
| timesheets | Công & Lương | `/timesheets` | no |
| leaves | Đơn nghỉ phép | `/leaves` | no |
| reports | Báo cáo | `/reports` | no |
| organization | Phòng ban & Đội nhóm | `/organization` | no |
| accounts | Tài khoản | `/accounts` | no |
| gallery | Thư viện ảnh | `/gallery` | no |
| notifications | Trung tâm thông báo | (none) | no |
| audit | Nhật ký | `/audit-log` | no |
| system | Hệ thống | `/system-health` | **yes** |
| sessions | Phiên đăng nhập | `/sessions` | **yes** |
Each chapter has one section id `<chapter>-steps`. SUPER_ADMIN sees 9 chapters; IT sees 11. No chapter for Kế toán (own guide route `/accounting/guide`), Tracking history/employee route, Geofences, Settings.

### 6.4 Gallery lists (`gallery/page.tsx`)
- Roster: name, department, avatar; filter = name substring; no sort control (server order); empty roster → blank list.
- Photo grid: time-of-day tiles, ascending by `deviceTime` (server order); counter "{n} ảnh".

### 6.5 My sessions list (`MySessionsDialog.tsx`)
- Cards: device label (+ " · Máy này"), created, last seen; newest first (server `orderBy createdAt desc`, `take 50`); row action: revoke (two-step). Empty text "Chưa có phiên được ghi nhận.".

### 6.6 Settings "Máy chủ" tables are key/value cards (SH-181); changelog list (SH-155) is chronological as authored.

---

## 7. Dialogs / drawers / modals / toasts / confirmations

| Surface | Trigger | Content | Actions | Dismissal | Destructive / undo |
|---|---|---|---|---|---|
| Command palette | `Ctrl/Cmd+K`, Header search buttons | search + grouped commands | run command | Esc, backdrop, running a command | "Đăng xuất tài khoản" has no confirmation |
| Notification drawer (`<dialog>`) | bell | feed / changelog | open item, mark read, refresh, filters | Esc, backdrop, X, outside mousedown | none (no delete) |
| Profile dropdown | avatar button | 4 items | open modals, logout | Esc, outside click | Logout has no confirmation |
| Settings modal (portal, z-9999) | profile → "Cài đặt hệ thống" | tabbed settings | "Lưu thay đổi", "Đóng" | X, backdrop, buttons (no Esc) | none |
| Support modal (portal) | profile → "Hỗ trợ & Tài liệu" | links/info | link to `/help`, mailto | X, backdrop (no Esc) | none |
| My sessions dialog (`<dialog>`) | profile → "Thiết bị & phiên đăng nhập" | session cards | "Tải lại", revoke two-step | Esc (`onCancel`), "Đóng" | revoke requires inline confirm; revoking "Máy này" logs out |
| ConfirmModal | callers (leaves, accounts, payroll) | title/message/optional typed match | confirm/cancel | buttons/X only | `isDestructive` red; `requireMatch` typed confirmation |
| CheckinPhotoModal | dashboard / employee detail / route page | photo | "Thử tải lại" on error | X only | none |
| FieldProofModal | gallery photo card | 3-factor card + photo | "Mở Google Maps", "Đóng" | backdrop, X, button | none |
| Mobile "Chức năng khác" sheet | bottom bar "Thêm" | secondary nav + logout | navigate, logout | backdrop, X, navigating | logout without confirm |
| Welcome overlay | first authed render per session | greeting | any key/click | auto 1.5 s | none |
| GFX popover | rail footer | 4 options | select | Esc, outside pointerdown | none |
| GuidePanel | "Hướng dẫn" button | steps | toggle/close | X, button | none |
| Toasts (global) | `showToast` | message | optional action, X, swipe | auto 4.5 s, X, swipe | none |
| Undo snackbar | `triggerUndo` (no callers) | message + "Hoàn tác" | undo | auto 5 s (commits) | undo-before-commit pattern |
| Error page | route render error | message + digest | "Thử tải lại", "Về Trang chủ" | — | — |

---

## 8. Import / export / upload / download / print / copy

| Capability | Where | Detail |
|---|---|---|
| Print / Save as PDF | `/help` button "In / Lưu PDF" (SH-273) | Browser print dialog; `@media print` hides chrome; file name chosen by browser. No server export. |
| External open | FieldProof "Mở Google Maps" (new tab, `rel=noopener noreferrer`); SupportModal `mailto:` (env-gated) | — |
| Download | **none** in this area (gallery has no download; photo URLs are short-lived signed links, 60 s) | Guides' HTML download described in changelog belongs to other pages. |
| Upload / import | **none** in this area (`POST /auth/me/avatar` exists server-side without web UI) | — |
| Copy | **none** (no copy buttons in shell/help/gallery) | — |

---

## 9. Role view

Frontend gates = the code in this area. Backend = guards actually enforced on the calls the area makes. "bypass" = SUPER_ADMIN/IT always pass `requirePermission`.

| Role | Can sign in on web (client) | Nav items (rail) | Palette nav | `/help` | `/gallery` (nav + API) | Settings modal (menu → API) | Notification feed contents | My sessions | Developer extras |
|---|---|---|---|---|---|---|---|---|---|
| SUPER_ADMIN | Yes | 10 (3.3) | 10 | Yes, 9 chapters | nav yes; API bypass | menu yes; GET/PUT allowed (bypass); "Máy chủ" tab **no** (developer implies IT) | leaves ✓, reports ✓, dashboard ✓, geofences ✓, stored ✓; LOST_HEARTBEAT ✗ (IT only) | Yes | none |
| ADMIN | Yes | 8 | 8 | **No** (nav hidden; direct URL → denied view) | nav yes; API ok if role has `users.view` + `tracking.history` (seeded for ADMIN in `seed-and-backfill.js:60-92`) | menu yes; GET/PUT 403 unless DB grants `system.manage` (no seed does) → silent failure on save | leaves ✓ (leave.view seeded), reports ✓, dashboard ✓ (reports.view), geofences likely 403 → no geofence notices, stored ✓ | Yes | none |
| MANAGER | **No** — rejected by `login/page.tsx:104` and `isAuthenticated` (`auth.ts:35`) although the server issues a token and `NAV_ITEMS`/palette/`canManageLeaves` list MANAGER | (would be 5) | (would be 5) | No | (backend: scope limited to assignments) | — | — | — | none |
| ACCOUNTANT | Yes | 4 (no mobile "Thêm" button) | 4 | **No** | nav yes; API depends on DB RBAC rows for ACCOUNTANT (dynamic role, no seed in repo) | menu yes; GET/PUT likely 403 | leaves skipped (`canManageLeaves` false), reports/dashboard/geofences depend on RBAC (403 tolerated), stored payroll notices ✓ | Yes | none |
| IT | Yes | 5 (8 with developer flag) | 5 (8) | Yes, 11 chapters | nav yes; API bypass | menu yes; GET/PUT allowed (bypass); "Máy chủ" tab only with developer flag | leaves ✓, reports/dashboard/geofences ✓, **LOST_HEARTBEAT ✓ (only role that gets it)**, stored ✓ | Yes | `/dev`, `/system-health`, `/sessions` + Settings "Máy chủ" if `isDeveloper` (IT + `DEV_TOOLS_ENABLED` + username `vongoccuong` + id in `DEV_USER_IDS`) |
| EMPLOYEE | **No** (same as MANAGER) | (would be 3) | — | No | — | — | — | — | none |
| Developer flag | Server-owned: `api:src/utils/developerAccess.ts:1-5`; web reads `/auth/me → user.isDeveloper` every 60 s | adds Dev, Hệ thống, Phiên đăng nhập | same | — | — | adds "Máy chủ" tab | — | — | `DeveloperRouteBoundary` enforces route text |

**Mismatches (frontend vs backend)**
1. Server `POST /auth/login` issues tokens to **every** role and creates a session row; only the web client rejects MANAGER/EMPLOYEE (SH-040).
2. Settings menu and Settings API: menu is shown to all roles, API requires `system.manage` (SH-170/171); failures are silent.
3. `/help` is hidden from nav for ADMIN/ACCOUNTANT but linked from Support modal (SH-201) and from `SYSTEM_MESSAGE` notices (SH-141).
4. Gallery nav is open to every role; permissions are RBAC-row dependent for non-bypass roles.
5. Rail/bottom-bar/palette logout do not revoke the server session; Header logout does.
6. Notification `/admin/geofences` needs `system.manage`, which ADMIN likely lacks → geofence notices unavailable even though the feed is meant for admins.
7. Palette `GET /api/v1/employees` has no backend route.

---

## 10. Hidden / conditional / legacy

| Item | Location | Status |
|---|---|---|
| `components/Sidebar.tsx` | whole file | **Unmounted legacy nav** (own `navItems`, own logout using `logoutCurrentSession`). Still read by tests `self-sessions.test.cjs`, `financial-role-gating.test.ts`. |
| `components/AuthGuard.tsx` | whole file | Unmounted. |
| `components/WebPerformance.tsx` | whole file | Unmounted perf logger (test `web-performance.test.cjs`). |
| `components/ui/LucianNotificationBell.tsx` | whole file | Unmounted generic bell (tabs "Tất cả"/"Cần chú ý", "Đánh dấu đã đọc"). |
| `src/data/changelog.ts` (`changelog`, `NEW_COUNT`, 3 entries v1.0-1.2) | whole file | Imported nowhere; comment claims "Header notification panel will automatically display" it — the panel reads `src/content/changelog.ts` instead. |
| `src/content/adminGuide.ts` `ADMIN_GUIDE_DATA` (16 chapters: gioi-thieu, tai-khoan-bao-mat, bang-dieu-khien, geofence, doi-soat-cham-cong, xuat-excel, quy-tac-gio-lam, xin-phep, bao-cao-ngay, to-chuc-phong-ban, tai-khoan-nhan-su, thu-vien-anh, it-operations (badge "IT & SUPER_ADMIN"), cai-dat-he-thong, app-di-dong, su-co-va-faq incl. `faq-list` and `danh-sach-thuat-ngu`) | `src/content/adminGuide.ts:29+` | Only the `GuideChapter` **type** is imported (`workspaceHelp.ts:1`); the long-form content, FAQ and glossary are not displayed anywhere. The `/help` FAQ-accordion branch (`help/page.tsx:833`) is therefore unreachable. |
| `useUndoAction` / `UndoSnackbarProvider` | `ui/LucianUndoSnackbar.tsx` | Provider mounted, no consumer. |
| Toast `actionLabel/onAction` | `LucianStackingToast.tsx` | API exists, no shell caller found. |
| Palette "Xem thông báo mới", "Làm mới dữ liệu" | `LucianCommandPalette.tsx:154-166` | Dispatch events with **no listeners** (partially functional). |
| Palette employee group | `:118` | Calls non-existent `/api/v1/employees`; never renders. |
| Theme toggle (`fp_theme`, `.dark`) | `LucianCommandPalette.tsx:134-151`; `globals.css:726` | Not re-applied on load; `--fp-*` UI tokens ignore `.dark`; only the map reads `fp_theme`. |
| `window` listeners `auth-login`, `toggle-activity-feed` | `operationalCache.ts:45`, `app/page.tsx:273` | No dispatcher. |
| Unknown notification `type` falls back to the `DAILY_REPORT` badge/icon style | `NotificationCenter.tsx:747` | Defensive default only (all current types have their own config). |
| Disabled placeholders | `SettingsModal.tsx:365-384,398-441` | "Email Báo Cáo Tuần" (Sắp ra mắt), 2FA, Force Logout All. |
| Env-gated UI | `NEXT_PUBLIC_SUPPORT_EMAIL` (Support email card); `NEXT_PUBLIC_API_URL` (all API/socket base, default `http://localhost:4000`) | — |
| Server flags affecting this area | `AUTH_SESSIONS_ENABLED` (sessions list/revoke/logout), `DEV_TOOLS_ENABLED` + `DEV_USER_IDS` (developer), `RATE_LIMIT_LOGIN` (default 10 / 15 min), `RATE_LIMIT_API` (default 400 / 15 min per user), `SELF_REGISTRATION_ENABLED` + `FIREBASE_AUTH_PROJECT_ID` (mobile identity exchange), `TEST_MODE_MOCK_STORAGE` (local file route) | Production values unknown (CLARIFY). |
| Backend-only / unmounted | `api:controllers/terms.ts` (`GET`/`POST` terms; version `2026-10-25.1`; audit-log receipt) not referenced by any router; `POST /auth/password/change`, `PUT /auth/me`, `POST /auth/me/avatar`, `/auth/me/push-token` have no web UI | — |
| localStorage / sessionStorage keys in this area | `admin_jwt_token` (local or session), `fp_siderail_expanded`, `fieldpulse_gfx_setting`, `fp_theme`, `fp_guide_v1:<user>:<topic>`, sessionStorage `fp_welcome_shown` | Other areas add `fp_map_engine`, `fp.dashboard.activityPanel.v2`, `fp_hero_collapsed`, `acct-stmt-map:*`. `employees/[id]/page.tsx:166` reads a different key `adminToken` (legacy name). |
| URL query/hash handled by shell | none at shell level; `?map=` (dashboard), `#chapter` (help) | — |

---

## 11. Business-logic touchpoints (must not change silently)

1. **Role whitelist for web login**: `ADMIN, IT, SUPER_ADMIN, ACCOUNTANT` (`login/page.tsx:104`, `auth.ts:35`; asserted by `financial-role-gating.test.ts`).
2. **IT is excluded from finance/payroll UI** (`canViewPayroll` etc., `auth.ts:50-62`; `/accounting` nav entry excludes IT in rail + palette).
3. **Help access** = SUPER_ADMIN + IT only; IT-only chapters = IT only (`auth.ts:88-91`, `help/page.tsx:67`).
4. **Notification rules (all client-side)**: LOST_HEARTBEAT only for IT, ≥ 15 min stale, only inside GPS window and non-private status; GEOFENCE_VIOLATION = latest check-in not inside any geofence (`findGeofenceForPoint`); FORGOT_END_SHIFT/OVERTIME after **17:30 GMT+7** (1050 min); employees with ADMIN/SUPER_ADMIN role are skipped; read ≠ resolved; cap 100; action-first ordering (`NotificationCenter.tsx:269,413,422-428,445,467-498`, `notificationFeed.ts`).
5. **GPS display window** (privacy): 07:30–11:30 and 13:00–17:30 GMT+7 (`shiftPrivacy.ts:1-4`); private statuses `ON_BREAK, PRIVACY_PAUSED, AFTERNOON_PENDING, GPS_PENDING`; used to hide notices and to gate dashboard employee selection.
6. **Read-state persistence is server-owned and per user** (`WEB_READ_RECEIPT` rows or `isRead` on stored rows); a read mark is shown only after server success (`NotificationCenter.tsx:595-607`).
7. **Pending-leave badge** = count of `PENDING` in the full `/leaves` response of the viewer's scope (`LucianSideRail.tsx:121-123`); cache 30 s, poll 60 s, immediate on `leaves-updated`.
8. **Session semantics**: JWT 365 d, stateless verification plus optional `AuthSession` rows (`AUTH_SESSIONS_ENABLED`); revocation propagates to the web at the next HTTP call or ≤ 60 s (`/auth/me` heartbeat), socket is dropped server-side immediately; `lastSeenAt` write throttled to 5 min (`AuthSessions.ts:23`).
9. **Rate limits**: login 10 / 15 min; API 400 / 15 min per user (env defaults); web read-mark 30 / min. The shell alone polls ~7-8 requests/min/tab (notifications 6, `/auth/me` 1, leaves badge deduped), i.e. ~110-120 of the 400 budget per 15 min per open tab.
10. **Time zone**: all shift/late rules displayed as fixed Asia/Ho_Chi_Minh (copy at `SettingsModal.tsx:289` lists 08:00–11:30, 13:00–17:30, late > 08:15); notification windows use GMT+7 arithmetic (`(UTC hours + 7) % 24`); the gallery "today" uses the **browser's** local date.
11. **Leave type labels** in notices: ANNUAL "Nghỉ phép năm", SICK "Nghỉ ốm", UNPAID "Nghỉ không lương", OTHER "Nghỉ khác".
12. **Photo access**: owner or `tracking.history` scope, same org only; signed URL TTL 60 s (`api:checkins.ts:345-395`).
13. **Guide copy rules** ("không chuyển tiền", "không kết nối ngân hàng") are enforced by `guide-foundation.test.ts`.
14. **Gfx tiering thresholds** and 40 fps watchdog (`gfx.ts`) affect which effects run, never data.
15. **Version labels**: `BRANDING.version` 2.4.0 (Support modal) vs `SYSTEM_CHANGELOG[0].version` 2.5.0 (bell chip) — must be kept consistent by whoever redesigns release metadata (`notification-release.test.cjs` asserts the changelog head is 2.5.0 / 2026-10-29 with 3 entries).

---

## 12. CLARIFY list

| # | Question |
|---|---|
| SH-C01 | `SettingsModal` calls `useRef`/`useGSAP` after an early `return null` (`:148` vs `:179-195`). Does opening Settings currently crash to the error page in the deployed build? (Also commit `df84954` mentions "prevent crash on … settings".) Should the redesign treat Settings as working baseline? |
| SH-C02 | Settings keys `company.name`, `system.timezone`, `maps.geofenceAlerts`, `maps.provider` are saved to `SystemSetting` but no code reads them. Which (if any) are meant to take effect (e.g. geofence alert toggle, company name in header/print)? |
| SH-C03 | Settings is reachable by all roles but `GET/PUT /admin/settings` need `system.manage`, which no repo seed gives ADMIN/ACCOUNTANT. Who is meant to use Settings? Should non-authorised roles see a disabled/read-only state, and should PUT errors be shown? |
| SH-C04 | Palette command "Xem thông báo mới" dispatches `open-notifications-dropdown` with no listener. Should it open the bell drawer? |
| SH-C05 | Palette "Làm mới dữ liệu" dispatches `refresh-data` with no listener; pages do not reload. Intended behaviour: re-fetch current page, or only clear caches? |
| SH-C06 | Palette employee search calls `GET /api/v1/employees` which does not exist (`/api/v1/admin/employees` does). Should the "Nhân viên hiện trường" group work, and with which role scope? |
| SH-C07 | Is a web **terms-acceptance** gate required (mobile has one; `api:controllers/terms.ts` exists but is not mounted)? Should admin/IT/accountant accept terms before the workspace? |
| SH-C08 | No forced-password-change, forgot/reset password, or self-service password/profile UI exists in web-admin though `POST /auth/password/change` and `PUT /auth/me` exist. Are these intentionally mobile/admin-reset only? |
| SH-C09 | Login accepts employee code as username (server). Should the login label say so ("Tên đăng nhập hoặc mã nhân viên")? |
| SH-C10 | Server issues a token + session for MANAGER/EMPLOYEE who then get "Bạn không có quyền truy cập FieldPulse Admin" (orphan session). Should the server refuse non-admin roles on the web login? Is MANAGER meant to use the web (nav, palette and `canManageLeaves` all list MANAGER)? |
| SH-C11 | Three logout paths (rail, bottom sheet, palette) only clear the local token, Header logout also revokes the server session. Which is canonical? Is `AUTH_SESSIONS_ENABLED` on in production (otherwise logout/sessions return 503 and tokens live 365 days)? |
| SH-C12 | `/help` is hidden from ADMIN/ACCOUNTANT/MANAGER yet Support modal and system notices link to it. Should those links be role-aware? Support copy promises Geofence/đối soát/xuất Excel/quy tắc tính giờ topics that only exist in the now-unused long-form `ADMIN_GUIDE_DATA`. Keep, restore, or retire that content (FAQ + glossary)? |
| SH-C13 | `NotificationCenter` requests `/reports?date=<today>` but the server ignores `date` and returns the latest 100 reports of any day, so old reports appear as "đã nộp báo cáo ngày". Intended? |
| SH-C14 | `BRANDING.version` is 2.4.0 while the changelog head is 2.5.0 (three separate 2.5.0 entries). Which is the source of truth and where must the version appear? |
| SH-C15 | Notification deep links `/?employee=<id>` (heartbeat, geofence, forgot-end, overtime) are ignored by the dashboard unless already on `/`. Should the dashboard read the query param? Outside the GPS window the select event is also ignored — expected? |
| SH-C16 | Field-proof modal always shows "Hợp lệ", "Đúng giờ" (`isLate` never passed) and "Đã tải ảnh chụp". Is it meant to compute validity/lateness from shift rules, or only display data? |
| SH-C17 | Theme toggle "Đổi giao diện Sáng / Tối" does not persist/apply on reload and `--fp-*` tokens are dark-only. Is a light theme a supported product feature? |
| SH-C18 | Header heartbeat icon and login "VỆ TINH ĐỊA CẦU HOẠT ĐỘNG" pill are static. Should they reflect socket connectivity (`useSocket().isConnected`)? |
| SH-C19 | `LOST_HEARTBEAT` notices are generated only when the viewer is IT, so SUPER_ADMIN/ADMIN never see them. Intentional (IT-owned alert) or leftover? |
| SH-C20 | Gallery shows "today" only, by browser-local date, with no date picker, download or delete. Is a date filter/download expected by users? Which timezone should "today" use? Why does the nav show it to every role (ACCOUNTANT)? |
| SH-C21 | Real RBAC rows for ACCOUNTANT (dynamic role) for `users.view`, `tracking.history`, `reports.view`, `leave.view`, `report.view`, `system.manage` are not in the repo. What does an ACCOUNTANT actually see in Gallery, bell, and Settings in production? |
| SH-C22 | `GET /api/v1/files/local/*` is unauthenticated and disabled unless `TEST_MODE_MOCK_STORAGE=true`; gallery relies on it for `/uploads/` photos. Are `/uploads/` photos still produced in production? |
| SH-C23 | Welcome overlay shows once per browser session (not per login). Is "first login of the day/account" intended? |
| SH-C24 | Sidebar.tsx, AuthGuard.tsx, WebPerformance.tsx, LucianNotificationBell.tsx, `data/changelog.ts`, `useUndoAction` are unmounted/unused but referenced by tests or planned. Keep, wire in, or remove? (Not decided here.) |
| SH-C25 | Settings "Bảo mật & Phiên" copy says session revocation needs a future blacklist table, but per-session revocation already exists. Update copy / enable "Force Logout All"? |
| SH-C26 | `isAuthenticated()` decodes the JWT payload with raw `atob` (no base64url mapping) while `getUserInfo()` normalises. Is it known to fail for tokens with non-ASCII claims (e.g. Vietnamese usernames)? |
| SH-C27 | Error page prints raw `error.message` and digest to all users. Acceptable for this audience? |
| SH-C28 | `settings:updated` socket event is applied only while the modal is open; nothing else reacts. Is there a planned consumer (e.g. company name in chrome)? |
| SH-C29 | Mobile has no way to change 3D quality except Settings → Cơ bản (rail hidden `<md`). Intended? |
| SH-C30 | No `not-found.tsx` / `loading.tsx` / `global-error.tsx`; unknown URLs show Next's default 404 outside the shell styling. Intentional? |

---

## 13. Test coverage found

**Web (`apps/web-admin/tests`)** — files marked "(npm test)" are the ones listed in the `package.json` `test` script (`operational-cache-real`, `siderail-layout`, `bottom-tab-bar`, `financial-role-gating`, `guide-foundation` from this area). All other tests below (`developer-*`, `self-sessions`, `notification-*`, `gallery-contract`, `login-motion-budget`, `web-performance`, `workspace-*`, `route-transition-budget`) are **not** in that script and must be run manually (`node tests/*.cjs` / `npx tsx`).
| File | Asserts (in this area) |
|---|---|
| `siderail-layout.test.ts` (npm test) | Source-text checks of `lucian-040.css`/`LucianSideRail.tsx`: toggle row inside rail above footer, no edge-protruding button, widths 74/240, z-index 3000, `aria-expanded`/`aria-label`, focus-visible, header has no `md:pl-8`. |
| `bottom-tab-bar.test.ts` (npm test) | Z-index tiers 3000/3100/3200 in `lucian-041.css`; undo-snackbar host pointer-events/visibility and conditional render; dashboard slide-over classes; tab bar has `role="tab"`, "Thêm" toggle handler, no `disabled`/pointer-events flags. |
| `financial-role-gating.test.ts` (npm test) | `canViewPayroll/canPreparePayroll/canManagePayroll` role matrix (IT excluded); `/accounting` nav line has ACCOUNTANT+SUPER_ADMIN and not IT in `LucianSideRail.tsx`, `LucianCommandPalette.tsx`, **`Sidebar.tsx`**; login whitelist string includes ACCOUNTANT; AccountingWorkspace guard. |
| `guide-foundation.test.ts` (npm test) | Guide auto-open once per user/topic, blocked/corrupt storage safety, content truthfulness and role scoping (`topicById`), `errorCatalog` mappings, `nextStep` rules. |
| `developer-access.test.ts` | `developerAccessState` generation/reset semantics (non-`true` values ⇒ false). |
| `developer-route-guard.test.ts` | `DeveloperRouteBoundary` hides `/dev`, `/dev/*`, `/system-health`, `/sessions` unless allowed; other routes pass. |
| `self-sessions.test.cjs` | `logoutCurrentSession` clears both stores, sends Bearer to `/api/v1/auth/logout`, returns true for 200/401 and false for 503/offline, fires `auth-logout`; `MySessionsDialog` source contains endpoint, token equality guard, abort, "Xác nhận đăng xuất phiên này"; **`Header.tsx` and `Sidebar.tsx`** contain `logoutCurrentSession`. |
| `notification-feed.test.cjs` | `noticeGroup`, `noticeAction`, dedupe/priority, 100 cap; `NotificationCenter` source: no `localStorage.setItem`, `if (!response.ok) throw`, `requestToken !== getToken()`, `isGpsDisplayWindow(privacyNow)`, `user_location_update`, `20000`. |
| `notification-release.test.cjs` | No `admin/payroll/periods` resurrect; `WEB_PAYROLL_` and `notifications/my` present; changelog head 2.5.0 / 2026-10-29, three 2.5.0 entries, key phrases. |
| `gallery-contract.test.cjs` | Gallery renders roster from array or `{employees}`, search filter, "1 ảnh" count (photo-less check-ins excluded), uses `/files/checkins/<id>/url`, passes photo URL to the proof modal. |
| `login-motion-budget.test.cjs` | 1000 pointer moves cause 0 React state updates on login page; arcs use managed buffers; logo ticker coalescing/cleanup. |
| `web-performance.test.cjs` | `WebPerformance` sampling window/long-task/click-to-frame logic (component unmounted in app). |
| `workspace-motion.test.cjs`, `route-transition-budget.test.cjs` | GSAP budgets, reduced-motion, `AppShell` has no `md:pb-0 animate-fp-warp`, `fpWarp` keyframe properties/duration 0.16 s. |
| `workspace-ux.test.cjs` | `WORKSPACE_HELP` ids unique, guides exist for `/ /timesheets /leaves /reports /organization /accounts /gallery`, none for `/reconciliation` or `/payroll`, each section ≥ 3 steps; leave-calendar helpers. |
| `operational-cache-real.test.ts` (npm test) | Operational cache behaviour (not opened line by line). |

**Backend (`apps/api-server/tests`)** (read where noted): `auth-sessions.test.cjs` (read: hashed token storage, legacy registration, per-device revoke, owner/tenant scope, expiry, disabled-flag 503, router uses `requireAuthSession`, socket re-validation, `jwtid`), `web-notification-read.test.cjs` (read: key validation, account/org scope, idempotency, `stored_*` shared with native read flag, receipts hidden from mobile), `gap001-auth-me.test.ts` (read: `/auth/me` returns caller only, no password, invalid/expired JWT 401), `terms.test.ts` (read: controller unit tests — endpoints not mounted), `mobile-identity.test.ts`, `dev-access.test.ts`, `dev-routes.test.ts`, `socket-authorization.test.ts`, `account-security-regression.test.ts`, `authorization*.test.ts` (names only, not opened).

**NOT covered by any test found**
- AppShell route gate / redirect and "Đang xác thực..." state; `AuthGuard` (dead).
- Role → nav item matrices for rail, bottom bar and palette (only the `/accounting` line is checked); "Thêm" sheet behaviour; active-state rules; badge counting.
- Command palette: keyboard handling, filtering, each command, employee group, theme/refresh/notification actions.
- Header profile menu, Support modal, Settings modal (including the hook-order defect and save-without-status-check), ConfirmModal, CheckinPhotoModal, FieldProofModal, WelcomeOverlay, GfxQualitySwitch, toast/undo components.
- Login submit flow (success/failure messages, remember-me storage choice, role rejection) — only motion budget and a whitelist string grep.
- Help page: role gating, search, hash deep links, print, TOC.
- Notification feed construction per type (only helper functions + source greps), read-all/ per-item read UI, drawer filters, deep-link click routing.
- Backend login controller (lockout/rate-limit, disabled account, plaintext upgrade) and `/admin/settings` GET/PUT — no dedicated test found.
