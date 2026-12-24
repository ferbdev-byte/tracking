# PROJECT OVERVIEW — FieldPulse Tracking (Monorepo)

> Lập ngày 2026-11-02, trước khi sửa code.
> **Lưu ý về nguồn**: chưa có `graphify-out/`. Thư mục này nằm trong `.gitignore` và chưa được sinh. Máy này cũng không có `graphify`, `node`/`npm` hay `git` trong PATH. Vì vậy báo cáo được dựng bằng cách đọc trực tiếp mã nguồn: đếm import để xác định god nodes, rồi kiểm chứng thủ công một số điểm. Số liệu import là ước lượng bằng regex, không phải kết quả từ graph.

---

## 1. Mục đích, tech stack, cách chạy

**Mục đích**: quản lý và giám sát nhân sự hiện trường cho nhiều tổ chức (multi-tenant). Hệ thống gồm các nhóm chức năng:
- Chấm công vào/ra ca, check-in kèm ảnh và GPS.
- Theo dõi GPS chạy nền, có hàng đợi offline.
- Dashboard realtime với bản đồ.
- RBAC.
- Nghỉ phép, báo cáo ngày, lịch ca, ngày miễn trừ (EXEMPT).
- Bảng lương (payroll), audit log, dev tools.

| Thành phần | Stack |
|---|---|
| `apps/api-server` (`@tracking/api-server`) | Node 22, Express 4, Prisma 5 + PostgreSQL, Socket.IO 4, zod, JWT HS256, node-cron, Supabase Storage, Expo push |
| `apps/web-admin` (`web-admin`) | Next.js 16.3.6 App Router (Turbopack), React 19, Tailwind v4, GSAP, Leaflet + MapLibre, R3F/three, recharts, ExcelJS, socket.io-client |
| `apps/mobile` (`mobile`) | Expo SDK 57, RN 0.86, React Navigation 7, expo-sqlite, expo-location + task-manager, SecureStore, axios, socket.io-client |
| `packages/shared-types` | Type dùng chung và hàm `calculateEmployeeStatus`, build bằng `tsc` ra `dist/` |
| Hạ tầng | `docker-compose.yml` (postgres 15, redis 7, api, web). `render.yaml` (deploy API lên Render). EAS cho mobile |

**Chạy dev** (root):
```bash
docker-compose up -d db
npm install
cd apps/api-server && npm run db:push && npm run db:generate   # hoặc prisma migrate deploy
npm run dev:api      # :4000, ts-node-dev
npm run dev:web      # :3000 (predev copy maplibre worker)
npm run dev:mobile   # expo start
```
Biến môi trường: xem `apps/api-server/.env.example`. Server load file `../.env`. Biến bắt buộc gồm `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (từ 32 ký tự trở lên), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_API_URL`, `EXPO_PUBLIC_API_URL`.

**Build**:
- api: `npm run build --workspace=@tracking/api-server`, tức là chạy `tsc` ra `dist/`.
- web: `next build`. Bước prebuild sẽ build shared-types trước.
- mobile: `eas build`.

**Test và lint (không đồng nhất giữa các app)**:
- **api-server**: có Jest + ts-jest (`jest.config.js`) nhưng **package.json không có script `test`**. Chạy bằng `npx jest` trong `apps/api-server`. Khoảng 33 file trong `tests/`, phần lớn là integration test chạy với DB thật và bị chặn bởi `requireTestDb`.
- **web-admin**: `npm test` chạy chuỗi 6 script `npx tsx tests/*.test.ts` (node:assert, không có test runner). `npm run lint` dùng ESLint 9, nhưng theo `docs/DEV_TOOLS.md` thì lint đang hỏng do thiếu `eslint-visitor-keys`.
- **mobile**: khoảng 20 test tự viết (`node apps/mobile/tests/X.test.cjs`). Không có script test, lint hay typecheck.
- **Typecheck**: không có script riêng. `next.config.ts` đặt `typescript.ignoreBuildErrors: true`.

---

## 2. Kiến trúc

```
Mobile (Expo) ──REST/axios──► API Server (Express /api/v1) ──Prisma──► PostgreSQL
     ▲  └─Socket.IO────────►        │  └─► Supabase Storage (avatars, checkins, salary)
     │                              │  └─► Expo Push
Web Admin (Next) ──authFetch──►     │
     ▲──────Socket.IO (rooms org:<id>:…)◄┘
```

### 2.1 api-server
- **Entry** `src/index.ts`. Thứ tự middleware:
  1. helmet
  2. cors (nếu không đặt `CORS_ORIGIN` thì cho phép mọi origin)
  3. `/api/v1/dev` gate
  4. `express.json` (10mb)
  5. `sanitizeInput`
  6. logger
  7. metrics
  8. `/health`
  9. rate limiter
  10. `routes` tại `/api/v1`
  11. `setupCronJobs()`

  Lệnh `listen` chỉ chạy khi `require.main === module`.
- **Routes**: `src/routes/index.ts` gồm public login và `/files/local/*`, sau đó áp `authenticate` và `loadAuthContext` cho các route self-service. Ngoài ra có `routes/admin.ts`, `routes/payroll.ts` và `routes/dev.ts`.
- **Luồng request**:
  1. `authenticate` (JWT) gán `req.user`.
  2. `loadAuthContext` lấy user và role (LRU cache 30s, kiểm tra `sessionsRevokedAt`) rồi gán `req.authUser`.
  3. `requirePermission('res.action')` gọi `AuthorizationService`.
  4. Controller parse bằng zod (`utils/validation.ts`), lọc dữ liệu theo phạm vi với `resolveScope`, rồi **gọi `prisma` trực tiếp**.
  5. Ghi `logAuditEvent` theo kiểu fire-and-forget.
  6. Gọi `socketService.emitToAuthorizedScope`.
  7. Trả `res.json`.
- **Service layer** chỉ thực sự có ở `PayrollService`, `AuthorizationService`, `SocketService` và `notification`. Các controller còn lại thao tác DB trực tiếp.
- **Cron** (`jobs/cron.ts`, GMT+7):
  - auto-checkout chạy mỗi phút và quét một lần lúc khởi động.
  - Dọn dev snapshot hằng giờ.
  - Location retention lúc 03:00, có cờ bật/tắt, xóa theo lô 5000 dòng.
- **Socket rooms**: `org:<org>:user:<id>`, `org:<org>:admins`, `org:<org>:department:<id>`, `org:<org>:team:<id>`.
  - Server lắng nghe `client_location_update`.
  - Server phát `user_location_update`, `user_locations_batch`, `new_checkin`, `new_activity`, `geofence_violation`, `user_heartbeat_update`, `user_presence`, `force_logout`, `settings:updated`.
- **Prisma** (`prisma/schema.prisma`, 712 dòng, 19 migration). Các model chính:
  - Tổ chức: Organization, Department, Team. Dùng composite FK `[id, organizationId]` để cô lập tenant.
  - RBAC: Role, Permission, RolePermission, ManagerAssignment (XOR phòng ban/đội).
  - User: có cả `role` (string, kiểu cũ) và `roleId`.
  - Tracking: Attendance, AttendanceBreak, Checkin, Location, Activity, Geofence, Task, TaskPoint.
  - Nhân sự: LeaveRequest, DailyReport, WeeklyAvailability, WorkShift, ExemptDayOff.
  - Payroll: PayrollPeriod, PayrollSlip, PayrollItem, EmployeeSalaryProfile, PayrollStatusHistory.
  - Hệ thống: Notification, AuditLog, SystemSetting, DevDiagnosticSnapshot.

### 2.2 web-admin
- **Layout** `src/app/layout.tsx` lồng các provider theo thứ tự: `ToastProvider`, `UndoSnackbarProvider`, `SocketProvider`, `DeveloperAccessProvider`, `AppShell`.
- **Routes** (tất cả đều là client page): `/`, `/accounts`, `/audit-log`, `/dev`, `/employees/[id]`, `/gallery`, `/help`, `/leaves`, `/login`, `/organization`, `/payroll`, `/payroll/[id]`, `/reconciliation`, `/reports`, `/sessions`, `/system-health`.
- **Auth guard chỉ chạy phía client** trong `AppShell.tsx`: decode JWT trong localStorage/sessionStorage, kiểm tra role (ADMIN/IT/SUPER_ADMIN/ACCOUNTANT) và `exp`. Không có middleware.
- **Data**:
  - `lib/auth.ts` → `authFetch`: tự gắn Bearer, khi gặp 401 thì logout và chuyển về `/login`.
  - `lib/operationalCache.ts` → `operationalFetch`: chỉ cho GET, gộp request trùng (dedup), TTL 30s, có generation counter, có `peekOperationalCache` để dùng dữ liệu cũ trong lúc tải lại (SWR).
  - Có 2 module API riêng: `payrollApi` và `organizationApi`. Các trang khác tự ghép URL.
  - `useVisibilityInterval` chỉ poll khi tab đang hiển thị.
- **Realtime**: `SocketProvider` kết hợp `hooks/useRealtimeTracking.ts` (706 dòng) và `NotificationCenter`.
- **State**: React Context, `useState` và window CustomEvent (`auth-logout`, `auth-account-changed`, `leaves-updated`, …). Không dùng store bên ngoài.

### 2.3 mobile
- **Khởi động**: `index.ts` import `services/BackgroundTasks` để định nghĩa task GPS, rồi chạy `App.tsx`. Trong `App.tsx`:
  1. `ensureMigrated()` (SQLite)
  2. `cleanOldData()`
  3. Gọi `/auth/me` để kiểm tra token
  4. Kiểm tra root/jailbreak (chỉ cảnh báo, không chặn)
  5. `initTaskQueue()`, `prefetchUpdate`, ping để đánh thức Render
- **Điều hướng** (`navigation/AppNavigator.tsx`): native stack kết hợp bottom tabs gồm Home hoặc ManagerDashboard (theo role), Tracking, Tasks, Profile. Khi tabs mount sẽ chạy `syncShiftFromServer`, `restoreActiveShiftRuntime` rồi `connectSocket`.
- **Offline**:
  - SQLite `tracking.db` gồm các bảng locations, attendances, checkins. Tasks dùng DB riêng `fieldpulse.db`.
  - `SyncService.ts` (897 dòng):
    - Đồng bộ attendance trước, sau đó locations, rồi checkins.
    - Backoff 5s → 15s → 60s, tôn trọng 429 Retry-After.
    - Khi gặp 409 thì chờ 30s.
    - Khi gặp 400/403/422 thì đưa bản ghi vào quarantine.
    - Có watchdog.
- **GPS nền** (`BackgroundTasks.ts`): lưu đúng điểm máy giao, không làm mượt (bộ lọc Kalman cũ kéo điểm lùi khoảng 250 m khi xe chạy, B228); bỏ điểm sai số trên 500 m, khi đang nghỉ hoặc ngoài khung giờ (`trackingPolicy`), lưu vào SQLite rồi gọi `syncLocationsOnly`.
- **Token**: lưu ở `TokenStorage.ts` (SecureStore, fallback sang AsyncStorage). Profile lưu ở AsyncStorage key `user`.

### 2.4 Luồng dữ liệu chính (ví dụ check-in)
1. `TrackingScreen` chụp ảnh và copy vào `documentDirectory`.
2. Gửi `POST /api/v1/checkins` dạng multipart. Nếu mất mạng thì lưu vào `CheckinQueue` (SQLite) để `syncCheckins` gửi sau.
3. API kiểm tra quyền `checkin.create` và upload ảnh lên Supabase bucket `checkins`.
4. Ghi bản ghi `Checkin` bằng `prisma.checkin.create`.
5. Phát `new_checkin` và `new_activity` tới các room admin/manager trong phạm vi.
6. Web `useRealtimeTracking` và `NotificationCenter` nhận sự kiện và cập nhật bản đồ cùng thông báo.

---

## 3. God nodes (sửa phải cẩn thận)

| File | Người import | Vai trò |
|---|---|---|
| `apps/api-server/src/db.ts` | 36 src + 6 test | PrismaClient singleton |
| `apps/api-server/src/middleware/authorization.ts` | 32 | `loadAuthContext`, `requirePermission`, type `AuthorizedRequest` |
| `apps/api-server/src/services/SocketService.ts` | 11 (+2) | Rooms, `emitToAuthorizedScope`, proxy `io` toàn cục |
| `apps/api-server/src/services/AuthorizationService.ts` | 7 (+9 test) | RBAC và scope (`resolveScope`, `canAccessResource`) |
| `apps/api-server/src/utils/validation.ts` | 8 | Toàn bộ zod schema |
| `apps/api-server/src/utils/auditLogger.ts` | 7 | `logAuditEvent` |
| `apps/api-server/src/controllers/dev.ts` | 5 | `auditDevRead` được settings, sessions, systemOverview và cron dùng chung |
| `apps/api-server/prisma/schema.prisma` | — | Đổi schema ảnh hưởng cả 3 app |
| `apps/api-server/src/services/PayrollService.ts` | — | 2849 dòng, toàn bộ nghiệp vụ lương |
| `apps/web-admin/src/lib/auth.ts` | 38 | `authFetch`, `isAuthenticated`, các hàm role guard |
| `apps/web-admin/src/components/providers/ToastProvider` | 15 | |
| `apps/web-admin/src/lib/motion.ts` / `three/hooks/useGfxQuality` | 13 / 13 | |
| `apps/web-admin/src/lib/operationalCache.ts` | 12 | Cache và dedup GET |
| `apps/web-admin/src/hooks/useVisibilityInterval.ts` | 11 | |
| `apps/web-admin/src/hooks/useRealtimeTracking.ts` | 9 | Hợp nhất dữ liệu socket với REST |
| `apps/mobile/src/theme` (+ `theme.ts`) | 36 | Design tokens |
| `apps/mobile/src/services/TokenStorage.ts` | 19 | |
| `apps/mobile/src/services/SyncService.ts` | 9 | Axios interceptor toàn cục và đồng bộ offline |
| `apps/mobile/src/navigation/AppNavigator.tsx` | 7 | Các screen import `CUSTOM_TAB_BAR_HEIGHT` từ đây |
| `apps/mobile/src/services/Database.ts`, `BackgroundTasks.ts`, `SocketClient.ts` | 5–6 | |
| `packages/shared-types` | api (4 file), web (1 file, không dùng) | |

---

## 4. Quy ước code hiện tại

- **Ngôn ngữ**: tên biến, hàm và file viết bằng tiếng Anh. UI và thông báo viết bằng tiếng Việt. Comment trộn hai thứ tiếng (`GEMINI.md` yêu cầu comment bằng tiếng Anh). File tạm phải đặt trong `scratch/` (đã gitignore) và xóa sau khi dùng.
- **api-server**:
  - Controller dạng phẳng đặt tên camelCase (`attendance.ts`). Controller admin đặt tên `admin/*.controller.ts`.
  - Handler là `export const x = async (req: AuthorizedRequest, res) => {}`.
  - **Mỗi handler tự try/catch**, `console.error` rồi trả `res.status(500).json({ error: 'Internal server error' })`. Lỗi trả về dạng `{ error, code? }`, thành công trả object thô. `success: true` chỉ xuất hiện rải rác ở 8 file.
  - Không có middleware xử lý lỗi toàn cục.
  - Kiểm tra dữ liệu bằng zod trong `utils/validation.ts`.
  - Phân quyền bằng `requirePermission('<resource>.<action>')`, ví dụ `users.manage`, `system.manage`, `reports.view`, `tracking.history`, `leave.approve`, `schedule.manage`. Payroll và dev tools kiểm tra role cứng.
  - **Tenant scoping viết tay** bằng `where: { organizationId: req.authUser.organizationId }`.
  - Log bằng `console.*`. Audit dùng `logAuditEvent`.
  - Socket phải gọi qua `socketService.emitToAuthorizedScope` (không dùng `io.emit`).
- **web-admin**:
  - Component đặt tên PascalCase. Component mượn từ thư viện Lucian có tiền tố `Lucian*` kèm file `lucian-NNN.css`. Primitive của shadcn đặt tên chữ thường trong `components/ui`.
  - Thư mục `lib` và `hooks` dùng camelCase.
  - Gọi API bằng `authFetch` hoặc `operationalFetch`. **Không dùng axios** (đã có lỗi ghi trong `ERRORS.md`).
  - Style bằng Tailwind v4 với các biến `--fp-*`, cộng thêm style inline.
  - Phần lớn interface khai báo cục bộ, không dùng shared-types.
- **mobile**:
  - Service là singleton cấp module (biến `let` có thể thay đổi, kèm `__set*ForTest`).
  - Screen lớn, tự gọi axios và tự đọc/ghi AsyncStorage.
  - Style bằng `StyleSheet.create` với token từ `theme`.
  - Lỗi xử lý bằng `Alert.alert` (tiếng Việt), `console.warn` và khá nhiều `catch {}` để trống.
- **Agent tooling**: `.agent/` có rules và workflows (GEMINI/Antigravity). Root không có `CLAUDE.md`. `apps/web-admin/CLAUDE.md` chỉ trỏ tới `AGENTS.md` (Next.js có breaking changes, nên đọc `node_modules/next/dist/docs/`).

---

## 5. Điểm rủi ro

### 5.1 Lỗi thực sự (đã kiểm chứng)
1. **Lệnh `force_logout` gửi tới toàn bộ tenant**: tại `apps/api-server/src/controllers/admin/accounts.controller.ts:193,257` gọi `io.emit('force_logout', { userId })` tới mọi socket. Cách đúng là `socketService.disconnectUserSockets` như ở `sessions.ts`.
2. **`settings:updated` không bao giờ đến client**: tại `apps/api-server/src/controllers/settings.ts:145`, sự kiện được phát vào room `org_${id}`, nhưng không socket nào join room này (tên room thật có dạng `org:<id>:…`).
3. **Upload avatar không có nhánh mock**: `utils/storage.ts` → `uploadAvatarToStorage` thiếu nhánh `TEST_MODE_MOCK_STORAGE`, nên khi chạy dev/test với env prod, avatar sẽ bị đẩy lên bucket Supabase thật (xem `docs/NOTE-storage-mock-avatar-leak.md`).
4. **JWT sống 365 ngày**: `controllers/auth.ts:66` đặt `expiresIn: '365d'`, trong khi `uat-beta-hardening-report.md` ghi là 8 giờ.
5. **Decode JWT sai ở web**: `isAuthenticated` trong `web-admin/src/lib/auth.ts` không chuyển ký tự base64url `-`/`_`, nên có thể từ chối nhầm token hợp lệ. Hàm này decode khác với hàm decode còn lại trong cùng file.

### 5.2 Bảo mật và cấu hình
- CORS mở cho mọi origin khi không đặt biến. Route `/files/local/*` công khai.
- Rate limit chỉ nằm trong bộ nhớ của từng process (nhiều replica sẽ không chia sẻ được).
- Web chỉ guard phía client và lưu token trong localStorage. `images.remotePatterns: '**'`.
- Mật khẩu hard-code trong `prisma/seed.ts` và khoảng 40 script `apps/api-server/scripts/*`.
- `ignoreBuildErrors: true`: lỗi type không làm build thất bại.
- Cột `sessionsRevokedAt` được thêm bằng SQL tay (`docs/sql/add_sessions_revoked_at.sql`), không có Prisma migration, nên có nguy cơ lệch schema giữa các môi trường.
- Có 2 migration trùng timestamp `20261024000000`, nên thứ tự áp dụng không rõ ràng.
- Cron khởi chạy ngay khi module được import, kể cả lúc chạy test.

### 5.3 Phụ thuộc vòng (mobile)
- `SyncService` ↔ `BackgroundTasks`.
- `SyncService` ↔ `SocketClient` (chiều ngược lại là dynamic import).
- `AppNavigator` ↔ 8 screen, do các screen import `CUSTOM_TAB_BAR_HEIGHT` từ navigator.

api-server và web-admin: không tìm thấy phụ thuộc vòng.

### 5.4 Coupling chặt và trùng lặp
- **api**:
  - 36 file gọi `prisma` trực tiếp. `AuthorizationService` bị khởi tạo ở 6 nơi (riêng `tasks.ts` tạo mới cho mỗi request).
  - Controller phụ thuộc lẫn nhau (`systemOverview` → `timesheet-reports`, nhiều controller → `dev.ts`).
  - Code trùng lặp:
    - Cấu hình multer cho avatar có 2 bản (routes/index và routes/admin).
    - Parse CORS có 2 bản.
    - Kiểm tra thu hồi session có 3 bản.
    - `isPointInPolygon` có 3 bản.
  - Socket `client_location_update` truy vấn geofence vào DB ở mỗi lần cập nhật vị trí, không có cache.
- **web**:
  - Biểu thức `NEXT_PUBLIC_API_URL || 'http://localhost:4000'` bị chép vào khoảng 30 file.
  - Tồn tại song song 2 engine bản đồ (Leaflet và MapLibre). Có 2 file changelog.
  - Component UI dùng chung lại tự gọi API (`LucianBarChart`, `LucianWeeklyAvailability`, …).
- **mobile**:
  - Không có API client chung: 20 file tự khai báo `API_URL` với 3 kiểu fallback khác nhau, URL prod `tracking-ih70.onrender.com` bị hard-code.
  - Axios interceptor toàn cục được gắn như một side effect khi import.
  - Schema SQLite bị lặp ở 3 nơi: `schema.ts`, `Database.ts`, `CheckinQueue.ts`.
  - Logic upload check-in lặp ở `TrackingScreen` và `SyncService`.
  - `shared-types` không được dùng, và kiểu `role` trong đó thiếu MANAGER.

### 5.5 File lớn
- **api**: `PayrollService.ts` 2849, `timesheet-reports.controller.ts` 1565, `controllers/payroll.ts` 941.
- **web**:
  - `ui/map.tsx` 2444
  - `app/organization/page.tsx` 1287
  - `payroll/[id]/page.tsx` 1206
  - `reports/page.tsx` 1141
  - Khoảng 20 file khác dài từ 600 đến 1000 dòng.
- **mobile**: `TrackingScreen.tsx` 2522, `SalaryDetailScreen.tsx` 1049, `SyncService.ts` 897.

### 5.6 Code chết và file rác
- **api**:
  - `requireAdmin` (`middleware/auth.ts:33`) không được dùng.
  - Các dependency `xss-clean`, `socket.io-client`, `@vladmandic/face-api` không được dùng.
  - Các file lẻ: `new_migration.sql` (trùng với migration org_not_null), `tsconfig.json.patch`, `tsconfig.tsbuildinfo`.
  - Một số import không dùng trong `index.ts`.
- **web**:
  - Component không dùng: `AuthGuard.tsx`, `Sidebar.tsx`, `BentoChart.tsx`, `LucianGlidingTooltip`, `LucianNotificationBell`.
  - Barrel `three/index.ts`, `useEmployeeStatuses.ts`, `data/changelog.ts` không được import.
  - Primitive `ui/avatar|card|dropdown-menu` không dùng.
  - Dependency `axios`, `shadcn` không dùng.
  - File lẻ: `scratch-replace.js` (path cứng tới `C:/Users/CUONG/...`), `lh-report-perf.json` (486KB).
  - `lib/utils.ts` lấy `cn` từ gói npm `cn`, không phải clsx/tailwind-merge.
- **mobile**:
  - File backup không dùng: `App.backup.tsx`, `index.backup.ts`, `AppNavigator.backup.tsx`, `HomeScreen.backup.tsx`.
  - Không được import: `FieldButton`, `FieldCard`, `VietnamClock`, `ui/index.ts`, `SupportModal`, `SafeStorage`.
  - Thư mục `traceDir/`.
- **root**:
  - `android/`: project native prebuild nằm nhầm ở root, applicationId khác với app thật, có `debug.keystore`, và không được gitignore.
  - `tests/`: 7 shim trỏ sang test của api cộng 1 bản sao. Không runner nào chạy các file này.
  - File log và rác:
    - `build_log.txt`, `build_log2.txt`: dữ liệu nhị phân.
    - `build_log_dec.txt`: rỗng.
    - `clean.txt`: bản scrape một trang web bên ngoài, không liên quan dự án.
  - `app.json.bak`.
  - `scripts/sql/owner-profile-tweaks.sql`: hard-code cho 1 user.
- **Lệch tài liệu**:
  - `apps/mobile/AGENTS.md` ghi là dùng Expo Router, nhưng thực tế dùng React Navigation.
  - `docs/API_REFERENCE.md` thiếu payroll, tasks, dev, sessions.
  - Docker compose khai báo redis nhưng code không dùng tới (`ioredis` có trong dependency).

### 5.7 Thiếu test
- **api** (không có test trực tiếp):
  - `timesheet-reports`, `tracking-history`
  - `settings`, `audit`, `sessions` (revoke), `notifications`
  - `geofences`, `tasks`, `checkins`, `tracking/heartbeat`
  - `maintenance` và cron retention
  - `services/notification`
- **web**:
  - Chưa có test: `authFetch` và auth guard, `payrollApi`, timesheet parser/exporter, logic merge socket trong `useRealtimeTracking`, toàn bộ các trang.
  - 4 file test có sẵn nhưng `npm test` không chạy.
- **mobile**: chưa có test cho screen nào (đặc biệt luồng check-in trong `TrackingScreen`), `SocketClient`, `TokenStorage`, phần thân của `BackgroundTasks`, `TaskQueue`, Login, payroll.

---

## 6. Câu hỏi cần xác nhận

1. **Graphify**: `graphify-out/` chưa tồn tại, và máy không có `graphify`, `node`/`npm`, `git` trong PATH (shell của agent). Bạn muốn mình cài `graphifyy` (pip) để sinh graph, hay bạn tự chạy `/graphify .` trên môi trường của bạn? Bạn cũng cần cho biết node/npm nằm ở đâu để mình chạy lint và test sau khi sửa.
2. **Lệnh test chuẩn**: api-server chưa có script `test`. Có dùng `npx jest` trong `apps/api-server` với một DB test riêng không? Biến môi trường nào bật `requireTestDb`?
3. **Lint đang hỏng** ở web-admin (thiếu `eslint-visitor-keys`). Khi sửa code, bạn chấp nhận chỉ kiểm tra bằng `tsc --noEmit` và test thay cho lint, hay muốn mình sửa lint trước?
4. Thư mục **`android/` ở root** và các file rác (`build_log*.txt`, `clean.txt`, `app.json.bak`, `scratch-replace.js`, `lh-report-perf.json`, các file `*.backup.tsx`): có được git track không, và có nên dọn đi không? (Mình sẽ không động vào nếu bạn không yêu cầu.)
5. Các **lỗi ở mục 5.1** (`force_logout` gửi tới toàn tenant, `settings:updated` sai room, avatar không có mock, JWT 365 ngày, decode base64url): đây là hành vi cố ý hay nên đưa vào danh sách sửa? Riêng JWT 365 ngày có phải để mobile không phải đăng nhập lại không?
6. **Response envelope**: khi viết endpoint mới, theo kiểu `{ error, code }` cùng object thô (đa số code hiện tại), hay kiểu `{ success, data }`?
7. **Engine bản đồ**: Leaflet hay MapLibre là hướng đi chính? Có thay đổi nào chỉ cần làm trên một engine không?
8. Thời gian auto-checkout: tài liệu ghi 17:30, nhưng cron chạy mỗi phút theo `shiftExpiry`/policy. Nguồn quy định giờ đóng ca hiện nay là gì (SystemSetting theo org)?
9. **Redis** trong docker-compose và gói `ioredis`: đã có kế hoạch dùng (ví dụ làm store cho rate limit hoặc socket adapter) hay bỏ?
10. Sau mỗi thay đổi, có cần cập nhật `SYSTEM_OVERVIEW.md`, `docs/API_REFERENCE.md` hay `ERRORS.md` theo quy tắc `.agent` (Docs Sync / Error Logging) không?
