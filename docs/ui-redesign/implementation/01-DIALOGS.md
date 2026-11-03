# 01 — Hộp thoại khung chung Calm Enterprise (SH-NOTI · SH-SET · SH-SUP · SH-CMD · SH-GFX)

Ngày: 2026-11-03. Mảng "hộp thoại khung chung" của `apps/web-admin`: Trung tâm thông báo, bảng lệnh Ctrl+K, modal Cài đặt / Hỗ trợ / Thiết bị & phiên, ConfirmModal, toast, undo snackbar, WelcomeOverlay, bộ chọn 3D. Đọc kèm `_RULES.md`, `02-SHELL.md`, ma trận `docs/ui-redesign/parity/01-shell-login-help.md` (4E, 4F, 4G, 4H, SH-300…), `coverage-01-shell.md`, artboard `ShellDialogs` + ngăn thông báo của `Shell` / `ShellMobile`. Chỉ re-skin: logic, API, sự kiện, storage, poll, socket giữ nguyên (Ponytail §0b).

## 1. File đã thêm / sửa

| Loại | File | Nội dung |
|---|---|---|
| **Thêm** | `src/components/calm/dialogs/calm-dialogs.css` | Một stylesheet dùng chung cho mọi hộp thoại của mảng: gốc portal `.calm-dlg-root` (đè nền canvas của `.fp-calm`), thẻ `.calm-dlg*` (header / body / footer / X / nút / ô nhập / chip / banner / switch / hàng cài đặt), bố cục Cài đặt (`.calm-set-*`), lưới 3D (`.calm-gfx-*`), dialog phiên (`.calm-ses-*`), ConfirmModal, WelcomeOverlay (`.calm-welcome*`), nội dung ngăn thông báo (`.calm-noti-*`); reduced-motion; chạm ≥ 44 px (`pointer: coarse`). Token qua `var(--calm-*)` nên portal ở `document.body` vẫn sáng. |
| **Thêm** | `src/components/calm/dialogs/NotificationPanel.tsx` | Phần hiển thị **thuần** của ngăn thông báo (header, tablist, 4 ô nhóm, bộ lọc, dòng trạng thái, banner lỗi, loading / rỗng, danh sách hàng, changelog, footer) + `NOTIF_CONFIG` (nhãn chip 8 loại, fallback loại lạ), `formatRelativeTimeVN` / `formatAbsoluteTimeVN` (`dd/MM HH:mm` GMT+7), kiểu `AppNotification`. Không có state / fetch. |
| Sửa | `src/components/NotificationCenter.tsx` | Container giữ **nguyên văn** mọi logic (5 nguồn, `read-state` / `read` máy chủ, poll 60 s / 10 s, socket + throttle 20 s, guard token / generation, deep link, `mousedown` ngoài); chỉ phần render đổi: chuông Calm + `<dialog class="fp-calm">` bọc `NotificationPanel`. Bỏ icon severity / class Tailwind cứng. |
| Sửa | `src/components/NotificationCenter.module.css` | `<dialog>` dính phải `min(540px,100vw)`, toàn màn `< 768px`, backdrop Calm, animation + reduced-motion. |
| Sửa | `src/components/ui/lucian-074.css` | Chỉ còn nút chuông 44 px + badge đỏ nhạt (tên class `u074*` giữ). Kiểu popover Lucian cũ (`.u074-pan…`) xoá vì không còn dùng. |
| Sửa | `src/app/calm.css` | **Gỡ đúng khối** `.fp-calm .u074 …` (tương thích tạm). Không đổi gì khác. |
| Sửa | `src/components/navigation/LucianCommandPalette.tsx` | Tách `CommandPaletteView` (thuần), `filterCommands`, `groupCommands` để test; container giữ nguyên phím tắt, sự kiện, fetch `/api/v1/employees`, 4 lệnh hành động (kể cả 3 lệnh ĐANG HỎNG), ↑↓Enter, cuộn, focus 50 ms. Markup: icon trong ô 28 px, `kbd` ↵ khi chọn, `label` ẩn cho ô tìm, `role="group"` từng nhóm. |
| Sửa | `src/components/ui/lucian-046.css` | Re-skin theo artboard (640 px, header 14/20, nhóm uppercase, mục 44 px, kbd viền dưới 2 px, footer canvas). Class `u046-*` giữ. |
| Sửa | `src/components/SettingsModal.tsx` | Hook đưa lên trước `return null` (SH-183), bỏ GSAP (CSS animation); tách `SettingsModalView` (thuần) + `SETTINGS_TABS` + `formatUptime`; markup Calm: tablist dọc 200 px (cuộn ngang mobile), hàng cài đặt, `role="switch"` cho geofence (cùng key `maps.geofenceAlerts`), thẻ máy chủ. Logic GET/PUT/socket/poll/alert **nguyên văn**. |
| Sửa | `src/components/SupportModal.tsx` | Tách `SupportModalView`; bỏ GSAP; 3 thẻ theo artboard; X `aria-label="Đóng hỗ trợ"`; portal `fp-calm`. |
| Sửa | `src/components/MySessionsDialog.tsx` | Chỉ class / bố cục (`<dialog class="fp-calm calm-ses-dialog">`, header Tải lại / Đóng, thẻ phiên); thêm skeleton khi tải, caption "máy chủ cập nhật mỗi 5 phút", caption thu hồi Máy này. Logic nguyên văn. |
| Sửa | `src/components/ConfirmModal.tsx` | Bỏ GSAP; root `fp-calm calm-dlg-root` (sáng cả khi dùng trong trang `.fp-legacy`); `role="dialog" aria-labelledby`; label `for` ô gõ; icon Info / AlertTriangle; X `aria-label="Đóng hộp xác nhận"`. Hành vi nguyên văn. |
| Sửa | `src/components/ui/LucianStackingToast.tsx` + `lucian-070.css` | Chỉ màu `TYPE_CONFIG` (success / error / info / loading → Calm) và class gốc `fp-calm u070-zone`; CSS re-skin (thẻ trắng viền trái 3 px, thanh đếm ngược 3 px, nút hành động / X kiểu Calm). Logic đếm ngược / vuốt / xếp chồng nguyên văn. |
| Sửa | `src/components/ui/LucianUndoSnackbar.tsx` + `lucian-071.css` | Chỉ class host `fp-calm u071-snack-host` (chuỗi `(isOpen || activeAction) &&` giữ); CSS viên tối ink + nút "Hoàn tác" viền trắng + vòng đếm ngược. |
| Sửa | `src/components/three/WelcomeOverlay.tsx` | Chỉ class / màu (`.calm-welcome*`, hạt màu tint, logo navy, Geist Mono); thêm `role="dialog" aria-label="Chào mừng"` + tên đầy đủ sr-only (chữ gõ dần vẫn như hôm nay). Logic nguyên văn. |
| Sửa | `src/components/three/GfxQualitySwitch.tsx` | Chỉ nhánh **không-compact**: `role="radiogroup" aria-label="Chất lượng hiệu ứng 3D"`, 4 `role="radio" aria-checked`, chip "Đã tắt" / "Mức: {tier}", ghi chú. Nhánh compact (rail) không đổi. |
| **Thêm** test | `tests/calm-dialogs.test.ts`, `tests/calm-notification-center.test.ts` | Render thật `react-dom/server` + mock module (như `calm-header.test.ts`); hợp đồng runtime (API, phím tắt, timer, storage) kiểm bằng grep cùng tiêu chí với `notification-feed` / `notification-release` / `self-sessions`. |
| Sửa | `package.json` | `test` thêm 2 test mới (tự vào `test:all`). |
| **Không đụng** | `AppShell.tsx`, `calm/CalmHeader.tsx`, `calm/CalmRail.tsx`, `lib/notificationFeed.ts`, `lib/gfx.ts`, `content/changelog.ts`, `fx/ScrambleText.tsx`, `tests/{notification-feed,notification-release,workspace-motion,route-transition-budget}` | Test cũ pass nguyên trạng vì chuỗi hợp đồng giữ trong container. `ScrambleText` nhận màu qua props từ nơi gọi (login / dashboard, mảng khác) nên không đổi. |

## 2. Ánh xạ ma trận → code

Quy ước: **GN** = giữ nguyên hành vi; `NC` = `NotificationCenter.tsx`, `NP` = `calm/dialogs/NotificationPanel.tsx`, `CP` = `navigation/LucianCommandPalette.tsx`, `SM` = `SettingsModal.tsx`, `T1` = `tests/calm-dialogs.test.ts`, `T2` = `tests/calm-notification-center.test.ts`.

### 4A Toast / undo (SH-004…011)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| SH-004 | GN | `providers/ToastProvider.tsx` (không đổi); `LucianStackingToast.tsx:31` `TYPE_CONFIG` | T1 §5 | mới nhất lên đầu (provider) |
| SH-005 | GN | `LucianStackingToast.tsx:209` `role="region" aria-label="Thông báo hệ thống"`, `:239` `error ? 'alert' : 'status'`, tiêu đề mặc định `:31-70` | T1 §5 | 4 loại, màu Calm |
| SH-006 | GN | `:95` `durationMs || 4500`, `loading → Infinity`; chỉ `idx === 0` đếm; hover chuột / focus mở rộng | T1 §5 | |
| SH-007 | GN | `:184` `Math.abs(dx) > 90` | T1 §5 | |
| SH-008 | GN | `:278` `.u070-act` chạy `onAction` rồi `onDismiss` | T1 §5 | |
| SH-009 | GN | `:292` `aria-label="Đóng thông báo"` | T1 §5 | |
| SH-010 | GN | `:229` `-(i * 76)`, `opacity 0` khi `i > 3` | T1 §5 | |
| SH-011 | GN | `LucianUndoSnackbar.tsx:34` `triggerUndo` (commit cái cũ), `:63` `5000`, `:102` host có điều kiện, `:128` `aria-label="Hoàn tác thao tác"` | T1 §6, `bottom-tab-bar` (2) | `useUndoAction` vẫn chưa có consumer (SH-C24) |

### 4E Bảng lệnh (SH-100…122)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| SH-100 | GN | `CP:222-245` Ctrl/Cmd+K toggle + preventDefault, Esc, `open-command-palette`, reset query/chọn | T1 §7 (grep) | |
| SH-101 | GN | `CP:87` `CommandPaletteView`: `role="dialog" aria-modal aria-label`, placeholder, `kbd ESC`, nền đóng; focus 50 ms `CP:252` | T1 §7 | thêm `<label>` ẩn cho ô tìm |
| SH-102 | GN | `CP:404` ↓/↑ vòng, Enter; hover chọn; `scrollIntoView`; footer `CP:178` | T1 §7 | |
| SH-103 | GN | `CP:167` `Không tìm thấy kết quả phù hợp cho "<q>"` | T1 §7 | |
| SH-104 | GN | `CP:44` `filterCommands` (title / subtitle / keywords, không hoa thường) | T1 §7 (`lam moi`, `CÔNG & LƯƠNG`, subtitle) | |
| SH-105…117 | GN / ẨN THEO QUYỀN | `CP:317` `getPaletteNavItems(filterNavItems(NAV_ITEMS, role, isDeveloper))` — id / tiêu đề / mô tả / thứ tự từ `config/navItems.ts` (không đổi) | `nav-items` (6), `financial-role-gating` (2) | |
| SH-118 | ĐANG HỎNG (giữ) | `CP:254` `GET /api/v1/employees` (404 nuốt), nhóm "Nhân viên hiện trường", `slice(0,10)` `CP:58`, `select-dashboard-employee` sau 150 ms | T1 §7 (grep) | không ký hiệu ra UI |
| SH-119 | ĐANG HỎNG (giữ) | `CP:270` `handleToggleTheme` (`dark` + `fp_theme` + toast) | T1 §7 | |
| SH-120 | ĐANG HỎNG (giữ) | `CP:290` `invalidateOperationalCache` + `refresh-data` + `leaves-updated` + toast | T1 §7 | |
| SH-121 | ĐANG HỎNG (giữ) | `CP:299` `open-notifications-dropdown` (không listener) | T1 §7 | |
| SH-122 | CẦN LÀM RÕ (giữ) | `CP:305` `removeToken(); router.push('/login')` | T1 §7 | |

### 4F Trung tâm thông báo (SH-130…155)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| SH-130 | GN | `NC:505` chuông `aria-label="Trung tâm thông báo, {n} chưa đọc"`, `aria-expanded`, badge `99+` chỉ khi hydrate; click mở + fetch `maxAge 0` | T2 §7, §8 | chấm ping bỏ (badge đủ) |
| SH-131 | GN | `NC:142-146` 5 nguồn (leaves theo vai trò `NC:138`), timeout 20 s, `read-state` `NC:379`, 403 bỏ qua `NC:387` | T2 §8, `notification-feed` | |
| SH-132 | GN | `NC:412` `useVisibilityInterval(…, 60000)` maxAge 10 s; guard `isFetchingRef` / generation / `requestToken !== getToken()`; reset khi `storage|auth-account-changed|auth-logout` | T2 §8, `notification-feed` | |
| SH-133 | GN | `NC:435-439` 5 sự kiện socket, throttle 20 s + `document.hidden`, START/END_SHIFT | T2 §8, `notification-feed` | |
| SH-134 | ẨN THEO QUYỀN | `NC:181` `LEAVE_REQUEST` → `/leaves?request=`; chip "Đơn phép" `NP:36` | T2 §4 | |
| SH-135 | CẦN LÀM RÕ (giữ) | `NC:219` `DAILY_REPORT` → `/reports?tab=daily&date=&report=` | T2 §4 | |
| SH-136 | CẦN LÀM RÕ (giữ) | `NC:287` chỉ IT, stale ≥ 15 phút | T2 §8 (grep) | |
| SH-137 | ẨN THEO QUYỀN | `NC:318` `GEOFENCE_VIOLATION` | T2 §4 | |
| SH-138 | GN | `NC:338` `FORGOT_END_SHIFT` sau 17:30 | T2 §4 | |
| SH-139 | GN | `NC:354` `OVERTIME` | T2 §4 | |
| SH-140 | GN | `NC:373` `WEB_PAYROLL_*:<periodId>` → `/payroll/<id>`, còn lại `/timesheets?tab=payroll` | T2 §8, `notification-release` | |
| SH-141 | ĐANG HỎNG (giữ) | `NC:376` `SYSTEM_MESSAGE` → `/help#notifications` | T2 §8 | |
| SH-142 | GN | `lib/notificationFeed.ts` (không đổi) + `NC:91` lọc ngoài khung GPS | `notification-feed` | |
| SH-143 | GN | `NC:520` `<dialog aria-label="Trung tâm thông báo">` modal; `module.css` 540 px / toàn màn mobile; Esc `onCancel`, backdrop `event.target === dialogRef`, X `NP:170`, `mousedown` ngoài `NC:116`, focus trả về chuông `NC:525`; chip chưa đọc `NP:160` | T2 §1, §8 | class `fp-calm` trên `<dialog>` |
| SH-144 | GN | `NP:162` nút "Làm mới" `title="Làm mới dữ liệu"`, `disabled` + xoay khi tải | T2 §1 | |
| SH-145 | GN | `NP:177` tablist "Thông báo" (chấm khi chưa đọc) / "Hệ thống · Cập nhật" + chip `v{changelog[0].version}` | T2 §1 | |
| SH-146 | GN | `NP:190` 4 ô `aria-pressed`, đếm trên cả feed, click lại về `all` | T2 §2 | |
| SH-147 | GN | `NP:205` "Tất cả nhóm" / "Xem tất cả nhóm", checkbox "Chỉ chưa đọc"; state tạm trong `NC` | T2 §2 | |
| SH-148 | GN | `NP:215` `role="status"` "Đã đọc không đồng nghĩa đã xử lý. Kiểm tra lúc HH:mm:ss." / "Đang kiểm tra nguồn dữ liệu…" | T2 §3 | |
| SH-149 | GN | `NP:217` `role="alert"`; 4 thông điệp đặt trong `NC:387, 390, 468` | T2 §3 | |
| SH-150 | GN | `NP:220` loading + skeleton (`aria-busy`), `NP:230` rỗng + gợi ý | T2 §3 | |
| SH-151 | GN | `NP:245` hàng `<button>`: chấm chưa đọc, chip loại theo `NOTIF_CONFIG`, tiêu đề đậm, mô tả 2 dòng, giờ tương đối · `dd/MM HH:mm` (tooltip đầy đủ), nhãn hành động `noticeAction`; đã đọc opacity .85 | T2 §4 | icon severity → tông chip (artboard) |
| SH-152 | ĐANG HỎNG (giữ) | `NC:475` `handleItemClick`: `/?employee=` → `select-dashboard-employee` hoặc `router.push`; URL khác → `router.push` + `notification-open-record` | T2 §8 | |
| SH-153 | GN | `NP:289` footer "Đã đọc các mục đang xem" / "Đang lưu…", 3 điều kiện disabled; `NC:474` chỉ mục đang hiện, `NC:465` `POST /notifications/web/read`, đánh dấu sau khi server ok | T2 §5, §8, `notification-feed` | |
| SH-154 | GN | `NP:299` `{visible}/{total} mục đã tải` | T2 §5 | |
| SH-155 | GN | `NP:271` danh sách `SYSTEM_CHANGELOG` (chip phiên bản, "Mới nhất", loại, ngày, tiêu đề, mô tả), footer | T2 §6, `notification-release` | changelog hiện 10 mục (ma trận ghi 9 — dữ liệu, không phải UI) |
| SH-H04 / SH-H05 | GỘP | `ui/LucianNotificationBell.tsx`, `data/changelog.ts` không mount, không sửa | — | |
| SH-H13 | GN | `NP:36` `NOTIF_CONFIG[type] || NOTIF_CONFIG.DAILY_REPORT` | T2 §4 | |

### 4G Modal Cài đặt (SH-170…183)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| SH-170 | CẦN LÀM RÕ (giữ) | `SM:129` GET `/admin/settings` gộp lên mặc định `SM:93`, lỗi chỉ `console.error` | T1 §1d | |
| SH-171 | ĐANG HỎNG (giữ) | `SM:179` PUT toàn bộ object → `onClose()`; `alert` chỉ khi throw `SM:189`; nút `SM:511` | T1 §1a, §1d | |
| SH-172 | GN | X `aria-label="Đóng cài đặt"`, nền `SM:198`, nút Đóng; không Esc | T1 §1d | |
| SH-173 | CẦN LÀM RÕ (giữ) | `SM:155` socket `settings:updated` khi mở; chip "Đồng bộ trực tiếp khi mở" (title) | T1 §1d | |
| SH-174 | CẦN LÀM RÕ (giữ) | `SM:290` `<label for>` + input `company.name` | T1 §1a | |
| SH-175 | GN | `SM:304` hàng chỉ đọc + chip "Cố định nghiệp vụ" + ghi chú ca | T1 §1a | |
| SH-176 | GỘP | `SM:315` `<GfxQualitySwitch />` (cùng store với SH-300) | T1 §1a, §8 | |
| SH-177 | CẦN LÀM RÕ (giữ) | `SM:330` `role="switch"` → `maps.geofenceAlerts` | T1 §1c | checkbox → switch, cùng key |
| SH-178 | CẦN LÀM RÕ (giữ) | `SM:340` chip "ArcGIS / OSM (Mặc định)" | T1 §1c | |
| SH-179 | GN | `SM:354` Push (chip "Tự động" / "Theo quyền thiết bị"), Email "Sắp ra mắt" switch disabled | T1 §1c | |
| SH-180 | CẦN LÀM RÕ (giữ) | `SM:379-389` 2FA disabled; Force Logout nút "Vô hiệu hóa" disabled + copy cũ nguyên văn | T1 §1c | |
| SH-181 | ẨN THEO QUYỀN | `SM:64` tab lọc `isDeveloper`; `SM:111` `devFetch /admin/system/health`, `SM:169` poll 10 s; `fetchHealthMetrics()` vẫn gọi khi mở cho mọi vai trò `SM:144` (giữ); thẻ CPU / RAM / DB (+ "PostgreSQL Kết nối tốt" tĩnh) + khối tiến trình `SM:408…` | T1 §1b, §1d | |
| SH-182 | GN | `.calm-set-tabs` cuộn ngang `< 640px`, dọc từ `sm` | — (CSS) | |
| SH-183 | CẦN LÀM RÕ → đã xử lý theo coverage #11 | mọi hook trước `SM:173` `if (!open \|\| !mounted) return null`; không `useGSAP` | T1 §1d | không đổi hành vi người dùng |

### 4H Hỗ trợ, phiên, ConfirmModal (SH-200…240)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| SH-200 | GN | `SupportModal.tsx:17-24` tiêu đề + phụ đề, X `aria-label="Đóng hỗ trợ"`, nền `:78`; không Esc | T1 §2 | |
| SH-201 | ĐANG HỎNG (giữ) | `:30` `<Link href="/help" onClick={onClose}>` không gate vai trò | T1 §2 | |
| SH-202 | CẦN LÀM RÕ (giữ) | `:44` `v{BRANDING.version}` (2.4.0) · Asia/Ho_Chi_Minh | T1 §2 | |
| SH-203 | GN | `:52` `mailto:` chỉ khi `supportEmail` khác rỗng | T1 §2 | |
| SH-230 | GN | `MySessionsDialog.tsx:19` GET khi mở, abort, guard token; text giải thích; "Đang xử lý…" / "Chưa tải được phiên…" / "Chưa có phiên được ghi nhận." | T1 §3, `self-sessions` | thêm skeleton |
| SH-231 | GN | `:42` "Tải lại", "Đóng" `aria-label="Đóng danh sách phiên"`; Esc `onCancel` `:39` | T1 §3 | |
| SH-232 | GN | `:51` thẻ phiên: nhãn (+ " · Máy này"), Ghi nhận, Hoạt động gần nhất | T1 §3 | |
| SH-233 | GN | `:57` 2 bước → `:30` DELETE; Máy này → `logoutCurrentSession()` + `/login`; lỗi `:35`; timeout 10 s | T1 §3, `self-sessions` | |
| SH-240 | GN | `ConfirmModal.tsx` props nguyên; `:72` ô `requireMatch` (label `for`, khớp chính xác, reset khi mở); `:100` `onConfirm(); onCancel()`; nền / Esc không đóng; destructive `:104` | T1 §4 | root `fp-calm` |

### SH-300… (GFX / overlay)
| ID | Trạng thái | Chỗ trong code mới | Test bảo vệ | Ghi chú |
|---|---|---|---|---|
| SH-300 | GN | `GfxQualitySwitch.tsx:100` lưới radiogroup 4 lựa chọn + chip `:108`; popover rail (compact) không đổi (phím ↑/↓/Enter/Space/Esc, trả focus, `title`) | T1 §8 | |
| SH-301 | GN | `lib/gfx.ts` không đổi | — | |
| SH-302 | GN | `three/SceneCanvas.tsx` không đụng | — | |
| SH-303 | CẦN LÀM RÕ (giữ) | `WelcomeOverlay.tsx:60-64` `sessionStorage fp_welcome_shown`, `:89` 1500 ms, phím / click đóng (không nuốt phím); chữ "Chào mừng, <username>", "Khởi tạo Trung tâm Chỉ huy FieldPulse · Sẵn sàng", "[Nhấn phím bất kỳ hoặc chạm để bỏ qua]" | — (SSR không chạy effect) | |
| **Hạ tầng gom** | — | SH-012/013/014/021…027, SH-306…309, SH-H12, SH-H15…H19: không thuộc file của mảng, không đụng. SH-160…169, SH-184…199, SH-204…229, SH-234…239: ma trận không có ID. | — | |

## 3. Danh sách thay đổi hành vi

**Rỗng.** Khác biệt chỉ ở lớp trình bày: (a) chấm ping cam trên chuông bỏ, badge số vẫn hiện; (b) hàng thông báo không còn icon theo severity (artboard: tông chip theo loại); (c) toggle Geofence là `role="switch"` thay checkbox ẩn (cùng key, cùng PUT); (d) SH-183: hook `useRef`/`useGSAP` sau `return null` được thay bằng CSS animation — theo coverage-01 quyết định 11, không đổi hành vi người dùng; (e) tiêu đề phụ các tab Cài đặt ("Cấu hình Cơ bản"…) bỏ theo artboard.

## 4. Checklist kiểm tra bằng mắt (người điều phối)

Vai trò: SUPER_ADMIN, ADMIN, ACCOUNTANT, IT, IT + developer. Desktop 1360×900 và mobile 375×812.

1. **Chuông / ngăn**: badge số khi có chưa đọc; mở → ngăn phải 540 px (mobile toàn màn), tiêu đề + chip "{n} chưa đọc"; Làm mới xoay + disabled; X / Esc / click nền / click ngoài đóng và focus về chuông. Tab "Hệ thống · Cập nhật" chip `v2.5.0`, danh sách changelog + footer. 4 ô nhóm đếm đúng, bấm lọc / bấm lại bỏ lọc, "Xem tất cả nhóm", "Chỉ chưa đọc". Dòng "Kiểm tra lúc …". Banner lỗi khi tắt API. Click hàng Đơn phép → `/leaves?request=`; Báo cáo → `/reports?tab=daily…`; Công & Lương → `/payroll/<id>`; Hệ thống → `/help#notifications` (ADMIN/ACCOUNTANT rơi vào từ chối — ĐANG HỎNG giữ); hàng `/?employee=` trên dashboard phát sự kiện, ở trang khác chỉ về `/` (ĐANG HỎNG giữ). "Đã đọc các mục đang xem" chỉ bật khi có chưa đọc đang hiện; bộ đếm `x/y`. IT thấy "Mất tín hiệu"; ADMIN không thấy "Ngoài vùng".
2. **Bảng lệnh**: Ctrl+K / nút tìm kiếm mở, Esc / nền đóng; gõ `lam moi` → "Làm mới dữ liệu"; `abc` → rỗng; ↑↓ vòng, Enter mở; nhóm điều hướng đúng vai trò (ACCOUNTANT thấy Kế toán, IT không); 4 lệnh hành động; footer.
3. **Cài đặt**: mọi vai trò mở được; 4 tab (IT + developer: 5, tab Máy chủ poll 10 s, Làm mới, lỗi khi không quyền); tab Cơ bản: tên công ty sửa được, múi giờ chỉ đọc, bộ chọn 3D đổi mức đồng bộ với nút 3D rail; Bản đồ: switch bật/tắt; Thông báo / Bảo mật placeholder disabled; "Lưu thay đổi" → "Đang lưu..." → đóng (403 vẫn đóng — ĐANG HỎNG giữ); X / nền / Đóng; Esc không đóng; mobile dải tab cuộn ngang.
4. **Hỗ trợ**: 3 thẻ (thẻ mail chỉ khi `NEXT_PUBLIC_SUPPORT_EMAIL`); "Tài liệu hướng dẫn nội bộ" → `/help` và đóng modal; X / nền đóng; Esc không.
5. **Thiết bị & phiên**: danh sách phiên, "· Máy này", Tải lại, Đóng, Esc; "Đăng xuất phiên này" → Hủy / Xác nhận; thu hồi Máy này → `/login`; lỗi hiện đỏ.
6. **ConfirmModal** (`/leaves` duyệt, `/accounts`, `/payroll/[id]` xóa với ô gõ): sáng ngay trong trang tối; nút xác nhận tắt tới khi gõ đúng; nền / Esc không đóng; biến thể đỏ.
7. **Toast**: 4 loại màu viền trái, xếp chồng tối đa 4, hover mở rộng, vuốt ngang đóng, thanh đếm ngược toast đầu, nút Đóng; **Undo** (chưa có consumer — kiểm bằng `useUndoAction` tạm nếu cần).
8. **Overlay chào** (phiên trình duyệt mới): nền ink tối, chữ gõ dần, tự tắt ~1,5 s, phím / chạm tắt; **popover 3D** rail không đổi.
9. Reduced-motion: không animation mở / xoay.

## 5. Kết quả xác minh (tại `apps/web-admin`)

| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, **0 lỗi** |
| `npm test` (22 file) | exit 0, tất cả pass (gồm 2 test mới) |
| `npm run test:all` (56 file) | **56 pass · 0 fail** (2 fail sẵn `payroll-authority`, `work-pay-review` đã pass ở trạng thái cây hiện tại — không phải do mảng này) |
| Test cũ đọc file của mảng | `notification-feed`, `notification-release`, `self-sessions`, `bottom-tab-bar`, `financial-role-gating`, `calm-header`, `workspace-motion`, `route-transition-budget`: pass, không sửa |

## 6. Đã bỏ qua / chưa kiểm · rủi ro

- Chưa xem thật trong trình duyệt (không được chạy dev server): bố cục `<dialog>` top-layer kế thừa biến `--calm-*` từ cây DOM (đã gắn `fp-calm` trên chính `<dialog>` để chắc), `::backdrop` dùng màu cứng; `.calm-dlg-root.fp-calm` đè `background` của `.fp-calm` nhờ specificity — nếu một trang legacy đặt `transform` trên tổ tiên của ConfirmModal, `position: fixed` sẽ lệch (như hôm nay).
- `SettingsModal` bỏ GSAP (CSS animation) để sửa thứ tự hook; `SupportModal` / `ConfirmModal` cũng bỏ GSAP cho đồng nhất — hiệu ứng mở ngắn hơn một chút, không ảnh hưởng chức năng.
