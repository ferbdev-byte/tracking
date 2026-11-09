# Ma trận bảo toàn tính năng mobile — 01 Khung app, đăng nhập, điều khoản, hồ sơ, hệ thống, developer (prefix `MS`)

- **Khu vực:** `apps/mobile` — khởi động (`App.tsx`, `index.ts`), cấu hình native (`app.config.js`, `plugins/`), điều hướng + tab theo vai trò (`AppNavigator.tsx`), cổng điều khoản, đăng nhập/đăng ký, hồ sơ cá nhân (+ sửa hồ sơ, đổi mật khẩu, ngày nghỉ EXEMPT, phiên đăng nhập), thông báo đẩy + deep link, nhắc riêng tư chiều, cập nhật OTA, cảnh báo pin/root, công cụ developer/chẩn đoán, theme/chuyển động/component dùng chung.
- **Nguồn:** `docs/ui-redesign/mobile/inventory/01-shell-login-profile.md` (ID gốc `MS-001`…`MS-173`); mã IA mobile theo `docs/ui-redesign/mobile/_FORMAT.md`.
- **Số dòng:** 173 (một dòng / một ID kiểm kê, không thêm không bớt).
- **Đếm theo trạng thái:** GIỮ NGUYÊN 115 · ĐỔI CHỖ 2 · GỘP 4 · ẨN THEO QUYỀN 32 · ĐANG HỎNG 6 · CHƯA CÓ UI 2 · CẦN LÀM RÕ 12 (tổng 173). Danh sách câu hỏi CLARIFY đầy đủ (24 mục C1–C24) ở §12 file kiểm kê; nhiều câu gắn với dòng đang mang trạng thái khác (vd. C1 ↔ MS-049/052 `ĐANG HỎNG`).

Quy ước: `FE` = điều mobile đang hiện/gọi; `BE` = guard thật (CHAIN = `authenticate → loadAuthContext → requireAuthSession`, `api:src/routes/index.ts:74-76`; DEV = `devToolsEnabled + authenticate + requireDeveloper + requireAuthSession`, `api:src/routes/dev.ts:10`; PUBLIC = trước `authenticate` + `loginLimiter`). Đường dẫn tương đối với `apps/mobile/`. Test: tên file trong `apps/mobile/tests` (BE: `api:tests/…`), hoặc `CHƯA CÓ → <loại>`. Mã chết/legacy giữ `GIỮ NGUYÊN` + `M-INFRA (không vẽ)` theo quyết định #10 (chưa hỏi — giữ nguyên). Không có trạng thái "BỎ".

---

## A. Khởi động & khung app

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-001 | (process) | Import `BackgroundTasks` trước khi đăng ký app | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `background-service-lifecycle.test.cjs` |
| MS-002 | (process) | Header axios bỏ trang cảnh báo ngrok/localtunnel | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → static test |
| MS-003 | Boot | Giữ splash + spinner dự phòng | FE: mọi / BE: — | M-SYS › khởi động › splash | GIỮ NGUYÊN | CHƯA CÓ → render test App boot |
| MS-004 | Boot | Cổng migration AsyncStorage + SQLite (singleton, thử lại được) | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `background-gps-reliability.test.cjs`, `background-service-lifecycle.test.cjs`; CHƯA CÓ → unit `StorageMigration` |
| MS-005 | Boot | Màn "Khởi tạo ứng dụng thất bại" + "Lỗi: …" + "Thử lại" | FE: mọi / BE: — | M-SYS › khởi động › màn lỗi | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-006 | Boot | Dọn dữ liệu cũ không chặn | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `gap004-retention-and-retry.test.ts` |
| MS-007 | Boot | Alert "Lưu ý hệ thống" (bỏ lỡ điểm nền do migration) | FE: mọi / BE: — | M-SYS › khởi động › thông báo một lần | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-008 | Boot | Kiểm token `GET /auth/me`; 401 → Login; offline vẫn vào app | FE: có token / BE: CHAIN (`routes/index.ts:83`) | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit boot |
| MS-009 | Boot | Alert "Cảnh báo bảo mật" Root/Jailbreak (chỉ cảnh báo) | FE: mọi / BE: — | M-SYS › cảnh báo bảo mật thiết bị | GIỮ NGUYÊN | CHƯA CÓ → unit `SecurityService` |
| MS-010 | Boot | Khởi tạo hàng đợi nhiệm vụ | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-011 | Boot/foreground | Tải trước OTA (ép khi mount, ≤ 1 lần/giờ) | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `update-service.test.cjs` |
| MS-012 | Boot | Ping đánh thức server | FE: mọi / BE: công khai (RB-269-a) | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → http test |
| MS-013 | Foreground | Kiểm token mỗi lần active; 401 → Login | FE: có token / BE: CHAIN | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-014 | toàn app | `authEvents 'unauthorized'` → reset về Login, giữ hàng đợi SQLite | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-015 | toàn app | Interceptor 401 / 403 `ACCOUNT_DISABLED` → logout; bỏ qua captive portal | FE: mọi / BE: mọi route CHAIN | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit interceptor |
| MS-016 | toàn app | Socket `force_logout` → logout | FE: mọi / BE: phát từ `mySessions.ts:31`, khoá/đổi vai trò (RB-320) | M-INFRA (không vẽ) | GIỮ NGUYÊN | `socket-lifecycle.test.cjs` (một phần); CHƯA CÓ → socket test |
| MS-017 | toàn app | Bọc gốc + `AppUpdateNotice` toàn cục + `StatusBar auto` (app khai `light`) | FE: mọi / BE: — | M-INFRA (không vẽ); thanh trạng thái → M-SYS | CẦN LÀM RÕ | CHƯA CÓ → snapshot status bar |

## B. Điều hướng & tab theo vai trò

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-018 | Stack | 11 route stack (Login, MainTabs, CheckinHistory, TaskDetail, LeaveScreen, ReportScreen, StaffScreen, PayrollList/Detail, SalaryList/Detail) | FE: mọi / BE: — | M-TAB › stack gốc (giữ tên route vì deep link dùng) | GIỮ NGUYÊN | CHƯA CÓ → test đăng ký route |
| MS-019 | Stack | Chuyển màn: none khi Reduce Motion, iOS trượt phải, Android mờ từ dưới, 220 ms | FE: mọi / BE: — | M-TAB › chuyển màn | GIỮ NGUYÊN | CHƯA CÓ → unit options |
| MS-020 | toàn app | Nền dùng chung tĩnh (2 quầng), ẩn a11y | FE: mọi / BE: — | M-INFRA (không vẽ) — nền chung | GIỮ NGUYÊN | CHƯA CÓ → snapshot |
| MS-021 | Tab | Tab "Trang chủ" | FE: role ∉ {MANAGER, ADMIN} / BE: — | M-TAB › tab 1 "Trang chủ" (→ M-HOME) | ẨN THEO QUYỀN | CHƯA CÓ → test tab theo vai trò |
| MS-022 | Tab | Tab "Giám sát" | FE: MANAGER, ADMIN / BE: endpoint quản lý theo phạm vi | M-TAB › tab 1 "Giám sát" (→ M-MGR) | ẨN THEO QUYỀN | CHƯA CÓ → test tab theo vai trò |
| MS-023 | Tab | Tab "Ca làm" | FE: mọi / BE: — | M-TAB › tab "Ca làm" (→ M-SHIFT) | GIỮ NGUYÊN | CHƯA CÓ → test tab |
| MS-024 | Tab | Tab "Công việc" | FE: mọi / BE: — | M-TAB › tab "Công việc" (→ M-TASK) | GIỮ NGUYÊN | CHƯA CÓ → test tab |
| MS-025 | Tab | Tab "Cá nhân" | FE: mọi / BE: — | M-TAB › tab "Cá nhân" (→ M-PROFILE) | GIỮ NGUYÊN | CHƯA CÓ → test tab |
| MS-026 | Tab | Vai trò từ bộ nhớ máy, mặc định USER, đọc lại khi foreground; SUPER_ADMIN không có "Giám sát" | FE: mọi / BE: role RBAC từ `issueAuthSession` | M-TAB › quy tắc chọn tab | CẦN LÀM RÕ | CHƯA CÓ → test tab theo 6 vai trò |
| MS-027 | Tab bar | Thanh tab tuỳ biến (a11y tablist/tab/selected, haptic, vệt trượt) | FE: mọi / BE: — | M-TAB › thanh tab dưới | GIỮ NGUYÊN | CHƯA CÓ → render test a11y |
| MS-028 | Tab bar | Nội dung tab chọn nhích 2 px / 260 ms (tắt khi Reduce Motion) | FE: mọi / BE: — | M-TAB › thanh tab dưới › chuyển động | GIỮ NGUYÊN | CHƯA CÓ → `mobile-motion` mở rộng |
| MS-029 | Tab bar | Hằng chiều cao tab 88/72 (trùng `TAB_BAR_HEIGHT` 88/76) | FE: mọi / BE: — | M-TAB › token chiều cao tab duy nhất | GỘP | CHƯA CÓ → static test |
| MS-030 | Tab (mount/foreground) | Đồng bộ ca server + khôi phục runtime ca | FE: có token + user / BE: CHAIN (`/attendance/current`, `routes/index.ts:99`) | M-INFRA (không vẽ) | GIỮ NGUYÊN | `tracking-foreground-recovery.test.cjs`, `shift-lifecycle-mobile.test.ts` |
| MS-031 | Tab (mount) | Kết nối socket | FE: mọi / BE: socket auth | M-INFRA (không vẽ) | GIỮ NGUYÊN | `socket-lifecycle.test.cjs` |
| MS-032 | MainTabs | `TermsGate` bọc bridges + tab | FE: mọi / BE: — | M-LOGIN › cổng điều khoản (trước M-TAB) | GIỮ NGUYÊN | `terms-consent.test.cjs` |
| MS-033 | Stack | Route `CheckinHistory` không có lối vào | FE: không ai vào được / BE: — | M-HIST › lối vào từ M-SHIFT hoặc M-PROFILE | CHƯA CÓ UI | CHƯA CÓ → e2e điều hướng |
| MS-034 | Tab | MANAGER/ADMIN không có lối vào Xin phép / Báo cáo / Nhân sự | FE: ẩn với MANAGER, ADMIN / BE: cho phép theo RBAC (`leave.create`, `report.create`) | M-MGR › lối tắt (Xin phép, Báo cáo, Nhân sự) hoặc M-TAB | CẦN LÀM RÕ | CHƯA CÓ → e2e theo vai trò |
| MS-035 | (legacy) | `App.backup.tsx`, `index.backup.ts`, `AppNavigator.backup.tsx` | FE: không dùng / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | — (không cần) |

## C. Thông báo đẩy & deep link

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-036 | MainTabs | Đăng ký push: kênh Android, hỏi quyền 1 lần, lưu token | FE: đã đồng ý điều khoản / BE: CHAIN (`routes/index.ts:86`) | M-NOTI › đăng ký thiết bị (quyền: M-SYS) | GIỮ NGUYÊN | `push-notifications.test.cjs`, `api:push-token-ownership.test.ts` |
| MS-037 | MainTabs | Đăng ký lại khi đổi token / foreground | FE: mọi / BE: CHAIN | M-NOTI (nền) | GIỮ NGUYÊN | `push-notifications.test.cjs` |
| MS-038 | toàn app | Banner khi app mở (âm thanh, không badge) | FE: mọi / BE: — | M-NOTI › banner trong app | GIỮ NGUYÊN | CHƯA CÓ → unit handler |
| MS-039 | Push → Ca làm | Deep link `PRIVACY_RESUME` → Ca làm | FE: đúng userId / BE: — (thông báo cục bộ) | M-NOTI › deep link → M-SHIFT | GIỮ NGUYÊN | CHƯA CÓ → unit `notificationDestination` (case PRIVACY_RESUME) |
| MS-040 | Push → Lương | Deep link `SALARY_SLIP` → chi tiết / danh sách phiếu lương | FE: đúng userId / BE: CHAIN `payroll/my-salary-slips*` | M-NOTI › deep link → M-PAY | GIỮ NGUYÊN | `push-notifications.test.cjs` |
| MS-041 | Push → Bảng công | Deep link `PAYROLL` → chi tiết / danh sách bảng công | FE: đúng userId / BE: CHAIN `payroll/my-slips*` | M-NOTI › deep link → M-PAY | GIỮ NGUYÊN | `push-notifications.test.cjs` |
| MS-042 | Push | Mở từ thông báo khi app tắt + kiểm user/token | FE: mọi / BE: — | M-NOTI › cold start | GIỮ NGUYÊN | CHƯA CÓ → unit bridge |
| MS-043 | Push/foreground | Phát `payroll-data-changed` để Home làm mới | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit bridge |
| MS-044 | Push | Thông báo không type (đổi chức vụ/phòng ban) chỉ mở app | FE: mọi / BE: `accounts.controller.ts:482-492` | M-NOTI › thông báo hệ thống không deep link | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-045 | Đăng xuất | Huỷ push token + huỷ lịch nhắc + xoá thông báo | FE: mọi / BE: CHAIN (`routes/index.ts:87`) | M-INFRA (không vẽ) | GIỮ NGUYÊN | `push-notifications.test.cjs` |

## D. Cầu nối riêng tư ca làm

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-046 | MainTabs (nền) | Mỗi 10 s ép quy tắc riêng tư (11:30 → nghỉ, 17:30 → kết thúc), dừng GPS nền | FE: user có ca / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `shift-privacy.test.cjs` |
| MS-047 | MainTabs (nền) | Thông báo cục bộ "Tiếp tục làm việc chiều" 13:00/13:05/13:10 | FE: có ca + quyền thông báo / BE: — | M-NOTI › nhắc cục bộ → M-SHIFT | GIỮ NGUYÊN | CHƯA CÓ → unit `ShiftPrivacyBridge` |
| MS-048 | MainTabs (nền) | Developer: làm mới trạng thái dừng GPS mỗi 30 s | FE: developer / BE: DEV + username (`developerGpsPrivacy.ts:11`) | M-INFRA (không vẽ) | ẨN THEO QUYỀN | `developer-gps-privacy.test.cjs` |

## E. Cổng điều khoản

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-049 | MainTabs | Tải điều khoản `GET /auth/terms` | FE: mọi người đã đăng nhập / BE: **route chưa mount → 404** (`controllers/terms.ts:19`) | M-LOGIN › điều khoản › tải nội dung | ĐANG HỎNG | `terms-consent.test.cjs`, `api:terms.test.ts`; CHƯA CÓ → http test route |
| MS-050 | Cổng điều khoản | Nội dung: "FIELDPULSE / QUYỀN RIÊNG TƯ", "Minh bạch trước. Đồng hành sau.", các mục, "Phiên bản …" | FE: mọi / BE: (nội dung từ server) | M-LOGIN › điều khoản › nội dung | GIỮ NGUYÊN | `terms-consent.test.cjs` |
| MS-051 | Cổng điều khoản | Ô chọn "Tôi đã đọc, hiểu và đồng ý…" | FE: mọi / BE: — | M-LOGIN › điều khoản › ô xác nhận | GIỮ NGUYÊN | `terms-consent.test.cjs` |
| MS-052 | Cổng điều khoản | "Đồng ý và tiếp tục" → `POST /auth/terms/accept` | FE: mọi / BE: **route chưa mount** (`controllers/terms.ts:28`) | M-LOGIN › điều khoản › nút chính | ĐANG HỎNG | `terms-consent.test.cjs`, `api:terms.test.ts`; CHƯA CÓ → http test route |
| MS-053 | Cổng điều khoản | "Thử tải lại điều khoản" | FE: mọi / BE: như MS-049 | M-LOGIN › điều khoản › trạng thái lỗi | GIỮ NGUYÊN | CHƯA CÓ → render test lỗi |
| MS-054 | Cổng điều khoản | "Không đồng ý · Đăng xuất" | FE: mọi / BE: CHAIN (`/auth/logout`) | M-LOGIN › điều khoản › nút phụ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-055 | Cổng điều khoản (nền) | Dừng heartbeat/sync/socket/GPS khi chưa đồng ý | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit `TermsGate` |
| MS-056 | Cổng điều khoản (offline) | Dùng biên nhận cache chỉ khi lỗi mạng/≥ 500 | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `terms-consent.test.cjs` |

## F. Đăng nhập & đăng ký

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-057 | Login | Khi mở màn: xử lý `remember_me`, tự vào app nếu còn phiên | FE: mọi / BE: — | M-LOGIN › tự đăng nhập | GIỮ NGUYÊN | CHƯA CÓ → unit LoginScreen |
| MS-058 | Login | Đầu trang thương hiệu "Chào ngày mới." | FE: mọi / BE: — | M-LOGIN › đầu trang | GIỮ NGUYÊN | `mobile-presentation.test.cjs` |
| MS-059 | Login | Ô "Tài khoản" ("Tên đăng nhập hoặc email") | FE: mọi / BE: PUBLIC | M-LOGIN › form › ô tài khoản | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-060 | Login | Ô "Mật khẩu" + hiện/ẩn | FE: mọi / BE: PUBLIC | M-LOGIN › form › ô mật khẩu | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-061 | Login | "Duy trì đăng nhập" — bỏ chọn không đăng xuất khi mở lại app | FE: mọi / BE: — | M-LOGIN › form › ô chọn | ĐANG HỎNG | CHƯA CÓ → unit boot + remember-me |
| MS-062 | Login | "Đăng nhập" → `POST /auth/login` | FE: mọi / BE: PUBLIC + loginLimiter (`routes/index.ts:67`) | M-LOGIN › form › nút chính | GIỮ NGUYÊN | `token-session-hardening.test.cjs` (static); CHƯA CÓ → http test login |
| MS-063 | Login | Thiếu thông tin → rung + Alert | FE: mọi / BE: — | M-LOGIN › form › lỗi tại chỗ | GIỮ NGUYÊN | CHƯA CÓ → unit validation |
| MS-064 | Login | Alert "Đăng nhập thất bại" theo mã lỗi | FE: mọi / BE: 401/403/5xx | M-LOGIN › form › thông báo lỗi | GIỮ NGUYÊN | CHƯA CÓ → unit error map |
| MS-065 | Login | Cảnh báo máy chủ khởi động sau 5 s | FE: mọi / BE: — | M-LOGIN › form › cảnh báo chậm | GIỮ NGUYÊN | CHƯA CÓ → unit timer |
| MS-066 | Login | Chấp nhận phiên (SecureStore, user, developer, socket, chuyển màn) | FE: mọi / BE: — | M-INFRA (không vẽ); hiệu ứng thành công ở M-LOGIN | GIỮ NGUYÊN | `token-session-hardening.test.cjs`, `developer-access.test.ts` |
| MS-067 | Login | Đăng nhập email Firebase → `POST /auth/mobile-identity` | FE: mọi / BE: PUBLIC + loginLimiter + env gate (`mobileIdentity.ts:12-17`) | M-LOGIN › form (cùng ô tài khoản) | GIỮ NGUYÊN | `mobile-identity.test.ts`, `api:mobile-identity.test.ts` |
| MS-068 | Login | "Tiếp tục bằng Google" | FE: mọi (có env) / BE: như MS-067 | M-LOGIN › nút Google | GIỮ NGUYÊN | `mobile-identity.test.ts` |
| MS-069 | Login | "Chưa có tài khoản? Đăng ký" | FE: mọi / BE: — | M-LOGIN › liên kết đăng ký | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-070 | Login | "Gửi lại email xác minh" (khi có `@`) | FE: mọi / BE: — (Firebase) | M-LOGIN › đăng ký › gửi lại xác minh (gộp với MS-072) | GỘP | CHƯA CÓ → unit |
| MS-071 | Đăng ký | Form đăng ký (Họ và tên, Email, Mật khẩu, Nhập lại) | FE: chưa đăng nhập / BE: — (Firebase; backend khi đăng nhập lần đầu) | M-LOGIN › đăng ký › form | GIỮ NGUYÊN | `mobile-identity.test.ts` (service); CHƯA CÓ → render test |
| MS-072 | Đăng ký | Trạng thái đã gửi: "Đã xác minh · Về đăng nhập", "Gửi lại email xác minh" | FE: chưa đăng nhập / BE: — | M-LOGIN › đăng ký › đã gửi | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-073 | Đăng ký | "Đóng ✕" / back Android | FE: mọi / BE: — | M-LOGIN › đăng ký › đóng | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-074 | Login | Bàn phím: chạm ngoài ẩn, iOS padding | FE: mọi / BE: — | M-LOGIN › hành vi bàn phím | GIỮ NGUYÊN | CHƯA CÓ → manual iOS/Android |
| MS-075 | Login | Chuyển động form + haptic gọi trực tiếp (không theo Reduce Motion) | FE: mọi / BE: — | M-LOGIN › chuyển động | CẦN LÀM RÕ | CHƯA CÓ → unit haptic gating |

## G. Hồ sơ cá nhân

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-076 | Cá nhân | Thẻ hồ sơ: ảnh/chữ cái, họ tên, "MÃ: …" | FE: mọi / BE: CHAIN `/auth/me` | M-PROFILE › thẻ hồ sơ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-077 | Cá nhân | Nhãn vai trò (so chữ thường → luôn "Nhân viên") | FE: mọi / BE: role chữ hoa | M-PROFILE › thẻ hồ sơ › nhãn vai trò | ĐANG HỎNG | CHƯA CÓ → unit role label |
| MS-078 | Cá nhân | Nạp hồ sơ `GET /auth/me`, ghi lại bộ nhớ | FE: mọi / BE: CHAIN (`routes/index.ts:83`) | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-079 | Cá nhân | Nhãn "MỚI" phiếu lương/bảng công | FE: mọi / BE: CHAIN tự thân (RB-280-a/c) | M-PROFILE › nhóm công việc › huy hiệu "MỚI" | GIỮ NGUYÊN | CHƯA CÓ → unit unread |
| MS-080 | Cá nhân | "Chỉnh sửa hồ sơ" | FE: mọi / BE: CHAIN | M-PROFILE › Tài khoản & bảo mật › "Chỉnh sửa hồ sơ" | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-081 | Cá nhân | "Đổi mật khẩu" | FE: mọi / BE: CHAIN | M-PROFILE › Tài khoản & bảo mật › "Đổi mật khẩu" | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-082 | Sheet "Đổi mật khẩu" | 3 ô + "CẬP NHẬT MẬT KHẨU" → `POST /auth/password/change` | FE: mọi / BE: CHAIN, 5 lần/10 phút, ≥ 8 (`auth.ts:245`) | M-PROFILE › sheet "Đổi mật khẩu" | GIỮ NGUYÊN | CHƯA CÓ → http test (RB-272/RB-357) |
| MS-083 | Cá nhân | Thông tin liên hệ chỉ đọc (Email, SĐT, Mã NV) | FE: mọi / BE: CHAIN | M-PROFILE › Thông tin liên hệ | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-084 | Cá nhân | "Phiếu lương của tôi" → SalaryList | FE: mọi / BE: CHAIN tự thân | M-PROFILE › Công việc › lối vào M-PAY (phiếu lương) | GIỮ NGUYÊN | CHƯA CÓ → e2e điều hướng |
| MS-085 | Cá nhân | "Bảng công của tôi" → PayrollList | FE: mọi / BE: CHAIN tự thân | M-PROFILE › Công việc › lối vào M-PAY (bảng công) | GIỮ NGUYÊN | CHƯA CÓ → e2e điều hướng |
| MS-086 | Cá nhân | Phòng ban / Chức vụ / Đội nhóm chỉ đọc | FE: mọi / BE: CHAIN | M-PROFILE › Thông tin công việc | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-087 | Cá nhân | "Giờ làm việc — Linh hoạt…" | FE: EXEMPT, không ẩn chế độ / BE: — | M-PROFILE › Thông tin công việc (EXEMPT) | ẨN THEO QUYỀN | CHƯA CÓ → render test EXEMPT |
| MS-088 | Cá nhân | "Ngày nghỉ — Nghỉ 4 Chủ nhật đầu tháng (chạm để xem)" | FE: EXEMPT / BE: CHAIN (400 nếu không EXEMPT) | M-PROFILE › Ngày nghỉ (chỉ xem) | ẨN THEO QUYỀN | CHƯA CÓ → render test EXEMPT |
| MS-089 | Cá nhân | Chế độ thường: khu vực/lịch/giờ viết cứng | FE: NORMAL, không ẩn chế độ / BE: — (không từ server) | M-PROFILE › Thông tin công việc (thường) | CẦN LÀM RÕ | CHƯA CÓ → render test |
| MS-090 | Cá nhân | "Thiết bị & phiên đăng nhập" | FE: mọi / BE: CHAIN | M-PROFILE › Cài đặt › "Thiết bị & phiên đăng nhập" | GIỮ NGUYÊN | `account-sessions.test.cjs` |
| MS-091 | Cá nhân | "Thông báo đẩy: Bật" (tĩnh) | FE: mọi / BE: — | M-PROFILE › Cài đặt › thông báo (trạng thái thật → M-SYS) | CẦN LÀM RÕ | CHƯA CÓ → unit permission status |
| MS-092 | Cá nhân | "Quyền riêng tư — Bảo vệ vị trí sau giờ làm" (tĩnh) | FE: mọi / BE: — | M-PROFILE › Cài đặt › quyền riêng tư | CẦN LÀM RÕ | CHƯA CÓ → render test |
| MS-093 | Cá nhân | "Phiên bản ứng dụng" (1.0.5) | FE: mọi / BE: — | M-PROFILE › Phiên bản & cập nhật (gộp với MS-094, MS-122) | GỘP | CHƯA CÓ → render test |
| MS-094 | Cá nhân | Nút "Kiểm tra cập nhật ứng dụng" (4 trạng thái chữ) | FE: mọi / BE: — | M-PROFILE › Phiên bản & cập nhật › nút kiểm tra | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-095 | Cá nhân | "DÀNH RIÊNG CHO IT › Phòng kỹ thuật" | FE: developer / BE: DEV | M-PROFILE › mục developer → M-DEV | ẨN THEO QUYỀN | `developer-access.test.ts` |
| MS-096 | Cá nhân | "Đăng xuất khỏi thiết bị" + xác nhận | FE: mọi / BE: CHAIN (`/auth/logout`) | M-PROFILE › cuối trang › đăng xuất | GIỮ NGUYÊN | CHƯA CÓ → render test xác nhận |
| MS-097 | Đăng xuất | Luồng đăng xuất (chặn phiên, thu hồi server, huỷ push, giữ SQLite, 2 Alert cảnh báo) | FE: mọi / BE: CHAIN (`routes/index.ts:81`; 503 khi tắt phiên) | M-INFRA (không vẽ); Alert ở M-PROFILE | GIỮ NGUYÊN | `account-sessions.test.cjs`, `token-session-hardening.test.cjs`, `push-notifications.test.cjs` |
| MS-098 | Cá nhân | Dòng gỡ lỗi "OTA: … \| Runtime: …" | FE: developer / BE: — | M-DEV › thông tin bản cài | ĐỔI CHỖ | CHƯA CÓ → render test developer |
| MS-099 | Cá nhân | Hiệu ứng vào màn 600 ms không xét Reduce Motion | FE: mọi / BE: — | M-PROFILE › chuyển động vào màn (theo `ScreenReveal`) | ĐANG HỎNG | CHƯA CÓ → `mobile-motion` mở rộng |

## H. Cập nhật hồ sơ

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-100 | Cập nhật hồ sơ | Ô "Họ và tên", "Email", "Số điện thoại" | FE: mọi / BE: CHAIN (`auth.ts:168`, fullName/phone ≤ 100) | M-PROFILE › sheet/màn "Cập nhật hồ sơ" › form | GIỮ NGUYÊN | CHƯA CÓ → http test (RB-271-a) |
| MS-101 | Cập nhật hồ sơ | Chọn ảnh đại diện từ thư viện (cắt vuông) | FE: mọi / BE: — | M-PROFILE › Cập nhật hồ sơ › ảnh đại diện | GIỮ NGUYÊN | CHƯA CÓ → unit picker |
| MS-102 | Cập nhật hồ sơ | "LƯU THAY ĐỔI" → `PUT /auth/me` + `POST /auth/me/avatar` | FE: mọi / BE: CHAIN (`routes/index.ts:84-85`, multer 5 MB `image/*`) | M-PROFILE › Cập nhật hồ sơ › nút lưu | GIỮ NGUYÊN | CHƯA CÓ → http test (RB-271-a/b) |
| MS-103 | Cập nhật hồ sơ | Nút đóng X đen trên nền tối; không có back Android | FE: mọi / BE: — | M-PROFILE › Cập nhật hồ sơ › đóng | ĐANG HỎNG | CHƯA CÓ → render/contrast test |
| MS-104 | Cập nhật hồ sơ | Ghi đè `role` thô + `isDeveloper:false` vào bộ nhớ | FE: mọi / BE: PUT trả `User.role` thô | M-INFRA (không vẽ) | CẦN LÀM RÕ | CHƯA CÓ → unit merge |

## I. Ngày nghỉ (EXEMPT, chỉ xem)

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-105 | Ngày nghỉ | Đầu trang + đóng | FE: EXEMPT / BE: CHAIN | M-PROFILE › Ngày nghỉ › đầu trang | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-106 | Ngày nghỉ | Chọn tháng + "Công chuẩn: N công" → `GET /exempt-days/my?month=` | FE: EXEMPT / BE: CHAIN (`routes/index.ts:120`; 400 nếu không EXEMPT) | M-PROFILE › Ngày nghỉ › chọn tháng | ẨN THEO QUYỀN | CHƯA CÓ → http test (RB-278-a) |
| MS-107 | Ngày nghỉ | Băng "Quy tắc tháng này" | FE: EXEMPT / BE: CHAIN | M-PROFILE › Ngày nghỉ › quy tắc | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-108 | Ngày nghỉ | "NGÀY NGHỈ ĐÃ CHỌN" (tháng cũ, chỉ xem) | FE: EXEMPT / BE: CHAIN | M-PROFILE › Ngày nghỉ › ngày đã khai báo | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-109 | Ngày nghỉ | "CHỦ NHẬT NGHỈ" / "NGÀY NGHỈ BÙ TỰ ĐỘNG" | FE: EXEMPT / BE: CHAIN (`fallbackDays`) | M-PROFILE › Ngày nghỉ › danh sách Chủ nhật | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-110 | Ngày nghỉ | Đang tải / lỗi (không có trạng thái rỗng) | FE: EXEMPT / BE: — | M-PROFILE › Ngày nghỉ › trạng thái | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-111 | Ngày nghỉ | Chọn / xoá ngày nghỉ — đóng theo quyết định #12 (API trả 403 `EXEMPT_SELECTION_CLOSED`) | FE: không có / BE: CHAIN → 403 (`routes/index.ts:121-122`) | không vẽ (cố ý, quyết định #12) | CHƯA CÓ UI | `exempt-attendance-system` (svc); CHƯA CÓ → http test 403 |

## J. Thiết bị & phiên đăng nhập

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-112 | Sheet phiên | Tải danh sách phiên `GET /auth/me/sessions` + giới thiệu, lỗi, rỗng | FE: mọi / BE: CHAIN (`mySessions.ts:8`; 503 khi tắt) | M-PROFILE › Thiết bị & phiên › danh sách | GIỮ NGUYÊN | `account-sessions.test.cjs`, `api:auth-sessions.test.cjs` |
| MS-113 | Sheet phiên | "Tải lại danh sách" | FE: mọi / BE: CHAIN | M-PROFILE › Thiết bị & phiên › tải lại | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-114 | Sheet phiên | Dòng phiên: thiết bị, "· Máy này", Ghi nhận, Hoạt động gần nhất | FE: mọi / BE: CHAIN | M-PROFILE › Thiết bị & phiên › dòng | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-115 | Sheet phiên | "Đăng xuất phiên này" + xác nhận → `DELETE /auth/me/sessions/:id` | FE: mọi / BE: CHAIN, chỉ phiên của mình, audit (`mySessions.ts:20`) | M-PROFILE › Thiết bị & phiên › hành động dòng | GIỮ NGUYÊN | `account-sessions.test.cjs`, `api:auth-sessions.test.cjs` |
| MS-116 | (mạng) | Header `X-Device-Label` "FieldPulse {ver} · {os}" | FE: mọi / BE: lưu `AuthSession.deviceLabel` | M-INFRA (không vẽ) | GIỮ NGUYÊN | `account-sessions.test.cjs` |

## K. Cập nhật ứng dụng

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-117 | Sheet "Cập nhật ứng dụng" | 7 trạng thái + ghi chú giữ dữ liệu | FE: mọi / BE: — (Expo Updates) | M-SYS › cập nhật app › sheet | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-118 | Sheet cập nhật | Tự mở khi đã tải bản mới + cảnh báo đang có ca | FE: mọi / BE: — | M-SYS › cập nhật app › tự nhắc | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-119 | Sheet cập nhật | "Cập nhật ngay" / "Để sau" | FE: mọi / BE: — | M-SYS › cập nhật app › hành động | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-120 | Sheet cập nhật | "Đã tải N%" + thanh tiến độ | FE: mọi / BE: — | M-SYS › cập nhật app › tiến độ | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-121 | Sheet cập nhật | "Thử lại" / "Đã hiểu" / "Tiếp tục sử dụng" | FE: mọi / BE: — | M-SYS › cập nhật app › hành động phụ | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-122 | Sheet cập nhật | "Phiên bản đang sử dụng" + ghi chú phát hành viết cứng | FE: mọi / BE: — | M-PROFILE › Phiên bản & cập nhật (gộp với MS-093) | GỘP | `update-notice-ui.test.cjs` |

## L. Cảnh báo hệ thống

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-123 | Modal trên Ca làm | "Cần tắt tiết kiệm pin" — "Mở cài đặt Pin" / "Bỏ qua, không nhắc lại" (Android, ca ACTIVE) | FE: Android, ca ACTIVE, chưa bỏ qua / BE: — | M-SYS › cảnh báo tối ưu pin (kích hoạt từ M-SHIFT) | ĐỔI CHỖ | CHƯA CÓ → render test Android |

## M. Developer / chẩn đoán

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-124 | (quyền) | Cổng developer client (isDeveloper + `vongoccuong` + IT), làm mới khi foreground, reset khi đăng xuất | FE: developer / BE: `developerAccess.ts` + `requireDeveloper` | M-DEV › điều kiện hiển thị | ẨN THEO QUYỀN | `developer-access.test.ts`, `api:dev-access.test.ts`, `api:dev-auth-payload.test.ts` |
| MS-125 | Modal chẩn đoán | "Thông số & kiểm tra kỹ thuật", làm mới, đóng, tự làm mới 60 s | FE: developer / BE: — (đọc cục bộ) | M-DEV › chẩn đoán › đầu trang | ẨN THEO QUYỀN | `diagnostic-report.test.cjs` |
| MS-126 | Modal chẩn đoán | "1. TRẠNG THÁI HỆ THỐNG HIỆN TẠI" | FE: developer / BE: — | M-DEV › chẩn đoán › thẻ trạng thái | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-127 | Modal chẩn đoán | "2. SỐ LƯỢNG ĐIỂM TRONG SQLITE" | FE: developer / BE: — | M-DEV › chẩn đoán › thẻ hàng đợi | ẨN THEO QUYỀN | `diagnostic-counts.test.ts` |
| MS-128 | Modal chẩn đoán | "3. BACKGROUND TASK GẦN NHẤT" + điểm bị bỏ | FE: developer / BE: — | M-DEV › chẩn đoán › thẻ task nền | ẨN THEO QUYỀN | `diagnostic-counts.test.ts` |
| MS-129 | Modal chẩn đoán | "4. ĐỒNG BỘ GẦN NHẤT (SyncService)" | FE: developer / BE: — | M-DEV › chẩn đoán › thẻ đồng bộ | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-130 | Modal chẩn đoán | "5. NHẬT KÝ GẦN NHẤT" | FE: developer / BE: — | M-DEV › chẩn đoán › nhật ký | ẨN THEO QUYỀN | `diagnostic-concurrency.test.cjs` |
| MS-131 | Modal chẩn đoán | "Sao chép / Chia sẻ" báo cáo | FE: developer / BE: — | M-DEV › chẩn đoán › chia sẻ | ẨN THEO QUYỀN | `diagnostic-report.test.cjs` |
| MS-132 | Modal chẩn đoán | "Xóa log" + xác nhận | FE: developer / BE: — | M-DEV › chẩn đoán › xoá log | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-133 | Phòng kỹ thuật | GPS riêng tư: "Dừng GPS và ẩn trên bản đồ" / "Bật lại GPS" | FE: developer / BE: DEV + username (`dev.ts:14,16`; audit, socket) | M-DEV › GPS riêng tư | ẨN THEO QUYỀN | `developer-gps-privacy.test.cjs`, `api:developer-gps-privacy.test.ts`, `api:developer-gps-ingestion.test.ts` |
| MS-134 | Phòng kỹ thuật | "Xác nhận lại trạng thái GPS" | FE: developer / BE: như MS-133 | M-DEV › GPS riêng tư › xác nhận lại | ẨN THEO QUYỀN | `developer-gps-privacy.test.cjs` |
| MS-135 | Phòng kỹ thuật | Thông tin thiết bị/bản cài/runtime/kênh/OTA | FE: developer / BE: — | M-DEV › thông tin bản cài | ẨN THEO QUYỀN | CHƯA CÓ → render test |
| MS-136 | Phòng kỹ thuật | "Kiểm tra GPS và quyền chạy nền" | FE: developer / BE: DEV + IT (`/dev/overview`, `systemOverview.ts:84`) | M-DEV › phép thử › GPS | ẨN THEO QUYỀN | `developer-tools.test.ts`, `developer-device-probe.test.cjs` |
| MS-137 | Phòng kỹ thuật | "Kiểm tra mạng và Socket" | FE: developer / BE: như MS-136 | M-DEV › phép thử › mạng | ẨN THEO QUYỀN | `developer-device-probe.test.cjs` |
| MS-138 | Phòng kỹ thuật | "Kiểm tra hàng đợi và đồng bộ" | FE: developer / BE: như MS-136 | M-DEV › phép thử › đồng bộ | ẨN THEO QUYỀN | `developer-device-probe.test.cjs` |
| MS-139 | Phòng kỹ thuật | "Đọc thông số server" | FE: developer / BE: như MS-136 (RB-282-a) | M-DEV › phép thử › server | ẨN THEO QUYỀN | `developer-tools.test.ts`, `api:dev-routes.test.ts` |
| MS-140 | Phòng kỹ thuật | "Kiểm tra kết nối DB" (`?probe=1`) | FE: developer / BE: như MS-136 | M-DEV › phép thử › DB | ẨN THEO QUYỀN | `developer-tools.test.ts` |
| MS-141 | Phòng kỹ thuật | "Đo độ trễ lịch JS" | FE: developer / BE: — | M-DEV › phép thử › JS | ẨN THEO QUYỀN | `developer-tools.test.ts` |
| MS-142 | (quyền) | 401/403/404 từ `/dev/*` tắt quyền ngay | FE: developer / BE: DEV | M-INFRA (không vẽ) | ẨN THEO QUYỀN | `developer-tools.test.ts`, `developer-snapshots.test.ts` |
| MS-143 | (nền) | `sendDeveloperSnapshot` → `POST /dev/snapshots` — không có nơi gọi | FE: không ai (hàm mồ côi) / BE: DEV + `DEV_SNAPSHOTS_ENABLED` (`dev.ts:18-23`) | M-INFRA (không vẽ) | CẦN LÀM RÕ | `developer-snapshots.test.ts`, `api:dev-snapshot-schema.test.ts` |
| MS-144 | (backend) | Lịch sử GPS riêng tư `GET /dev/gps-privacy/audit` — chưa có UI | FE: không gọi / BE: DEV + username (`dev.ts:15`) | Ứng viên M-DEV › GPS riêng tư › lịch sử (RB-266) | CẦN LÀM RÕ | `api:developer-gps-privacy.test.ts`; CHƯA CÓ → http test |
| MS-145 | (nền) | Sổ tạm dừng GPS cục bộ (37 h) chặn thu vị trí | FE: developer / BE: — | M-INFRA (không vẽ) | ẨN THEO QUYỀN | `shift-privacy.test.cjs`, `developer-gps-privacy.test.cjs` |

## N. Lưu trữ & bảo mật phiên

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-146 | (nền) | Token chỉ SecureStore, di trú legacy, cờ chặn phiên | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `token-session-hardening.test.cjs` |
| MS-147 | (nền) | `safeGetItem` (không được dùng) | FE: không dùng / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-148 | (nền) | Bộ đệm log chẩn đoán 200 dòng + tóm tắt | FE: mọi (ghi), developer (đọc) / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `diagnostic-concurrency.test.cjs`, `diagnostic-counts.test.ts` |

## O. Chuyển động, theme & component dùng chung

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-149 | toàn app | Reduce Motion: mặc định giảm, 1 truy vấn + 1 listener, cập nhật trực tiếp | FE: mọi / BE: — | M-INFRA (không vẽ) — hợp đồng chuyển động | GIỮ NGUYÊN | `motion-preference.test.cjs` |
| MS-150 | toàn app | Haptic tập trung, tắt khi Reduce Motion | FE: mọi / BE: — | M-INFRA (không vẽ) — quy tắc haptic | CẦN LÀM RÕ | CHƯA CÓ → unit haptics |
| MS-151 | toàn app | `AnimatedButton` co 0.96 | FE: mọi / BE: — | M-INFRA (không vẽ) — component nút | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-152 | toàn app | `ScreenReveal` 10 px / 380 ms | FE: mọi / BE: — | M-INFRA (không vẽ) — hiệu ứng vào màn | GIỮ NGUYÊN | `mobile-motion.test.cjs` |
| MS-153 | Home/Ca làm | `PulseOrbit` nổi 3 px, dừng khi nền/mất focus | FE: mọi / BE: — | M-HOME / M-SHIFT › minh hoạ vị trí | GIỮ NGUYÊN | `mobile-motion.test.cjs` |
| MS-154 | Ca làm | `useVisualMotion` | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → unit hook |
| MS-155 | toàn app | `Sheet` kéo để đóng, "Đóng bảng chi tiết" | FE: mọi / BE: — | M-INFRA (không vẽ) — component sheet | GIỮ NGUYÊN | CHƯA CÓ → unit Sheet |
| MS-156 | — | `Toast` (không dùng) | FE: không dùng / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | — |
| MS-157 | Danh sách | `Skeleton` (tĩnh khi Reduce Motion) | FE: mọi / BE: — | M-INFRA (không vẽ) — trạng thái loading | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-158 | toàn app | Token thiết kế + theme (dark; light giữ tương thích) | FE: mọi / BE: — | M-INFRA (không vẽ) — token (thay bằng Calm Enterprise) | GIỮ NGUYÊN | `mobile-design.test.ts` |
| MS-159 | Màn stack | `FieldHeader` + "Quay lại" | FE: mọi / BE: — | M-INFRA (không vẽ) — header màn con | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-160 | toàn app | `FieldButton` 7 biến thể + loading | FE: mọi / BE: — | M-INFRA (không vẽ) — component nút | GIỮ NGUYÊN | `update-notice-ui.test.cjs` |
| MS-161 | toàn app | `FieldEmptyState`, `FieldStatusBadge` | FE: mọi / BE: — | M-INFRA (không vẽ) — trạng thái rỗng / huy hiệu | GIỮ NGUYÊN | CHƯA CÓ → render test |
| MS-162 | Login/Home | `FieldPulseLogo` | FE: mọi / BE: — | M-LOGIN / M-HOME › thương hiệu | GIỮ NGUYÊN | `mobile-presentation.test.cjs` |
| MS-163 | Nghỉ phép | `DatePickerModal` "Chọn ngày" (theo múi giờ máy) | FE: mọi / BE: — | M-LEAVE › chọn ngày | GIỮ NGUYÊN | CHƯA CÓ → unit múi giờ |
| MS-164 | — | `VietnamClock` (không dùng) | FE: không dùng / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | — |
| MS-165 | — | `FieldCard`, barrel `ui/index`, `ui/Card`, `ui/Button` | FE: một phần không dùng / BE: — | M-INFRA (không vẽ) — primitive | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MS-166 | (không có lối vào) | `SupportModal` "Hỗ trợ & Báo lỗi" — gửi giả lập | FE: không ai / BE: không có endpoint | Ứng viên M-PROFILE › "Hỗ trợ & báo lỗi" | CẦN LÀM RÕ | CHƯA CÓ → http test khi có endpoint |

## P. Cấu hình native & quyền hệ điều hành

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MS-167 | (OS) | Danh sách quyền Android + iOS background modes | FE: mọi / BE: — | M-SYS › quyền thiết bị | GIỮ NGUYÊN | CHƯA CÓ → static config test |
| MS-168 | (OS) | Lời xin quyền vị trí/camera/ảnh | FE: mọi / BE: — | M-SYS › lời xin quyền | GIỮ NGUYÊN | CHƯA CÓ → static config test |
| MS-169 | (native Android) | Plugin hạn riêng tư GPS 11:30/17:30 | FE: Android / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `native-privacy-deadline.test.cjs` |
| MS-170 | (OTA) | `updates.url`, runtime theo appVersion, version 1.0.5 / versionCode 9, channel EAS | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | `update-service.test.cjs` |
| MS-171 | (cấu hình) | Google Sign-In + Firebase env; thiếu env → thông báo chưa cấu hình | FE: mọi / BE: env `SELF_REGISTRATION_*` | M-INFRA (không vẽ); thông báo ở M-LOGIN | GIỮ NGUYÊN | `mobile-identity.test.ts` |
| MS-172 | (cấu hình) | Plugin thông báo: icon, màu, kênh `default` | FE: mọi / BE: — | M-INFRA (không vẽ) | GIỮ NGUYÊN | CHƯA CÓ → static config test |
| MS-173 | (cấu hình) | Khoá dọc, tablet iOS, tắt predictive back, `userInterfaceStyle: light`, icon thích ứng | FE: mọi / BE: — | M-INFRA (không vẽ); chế độ sáng/tối xem MS-017 | GIỮ NGUYÊN | CHƯA CÓ → static config test |
