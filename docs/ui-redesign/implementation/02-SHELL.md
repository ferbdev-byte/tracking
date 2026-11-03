# 02 — Khung chung Calm Enterprise (SH-RAIL · SH-HEAD · SH-TAB · SH-CMD · token)

Ngày: 2026-11-03. Bước nền + khung chung của redesign "Calm Enterprise" cho `apps/web-admin` (Next 16.3.6 / React 19 / Tailwind v4). Giữ 100% chức năng; không đổi DB / migration / API / RBAC / business logic; không commit. Đọc kèm `00-CODEBASE-MAP.md`, `01-BASELINE.md`, ma trận `docs/ui-redesign/parity/01-shell-login-help.md` (4C–4F), prototype `designs/fieldpulse-accounting-screens/project/{Shell,ShellMobile,ShellDialogs}.dc.html`, hệ thiết kế `designs/fieldpulse-accounting/project/tokens.json` + `README.md`.

## 1. File đã thêm / sửa

| Loại | File | Nội dung |
|---|---|---|
| **Thêm** | `src/app/calm.css` | Token `--calm-*` (màu / radius / shadow / spacing / font theo `tokens.json`); scope `.fp-calm` ánh xạ **cùng tên** `--fp-*` và `--ux-*` sang giá trị Calm sáng; scope `.fp-legacy` tái khai báo đúng giá trị tối hôm nay của `:root` (globals.css + lucian-tokens.css) + bố cục trong suốt (flex-col / min-h-0 / overflow-hidden như khung AppShell) để trang chưa chuyển trông y như hôm nay; vòng focus Calm / cam theo scope; khối tương thích tạm cho các class Tailwind cứng (zinc/white) của NotificationCenter. Không đổi tên / xoá biến, không sửa `@theme inline`. |
| Sửa | `src/app/globals.css` | Thêm **một** dòng `@import "./calm.css";` ngay sau `lucian-tokens.css`. |
| **Thêm** | `src/config/navItems.ts` | `NAV_ITEMS` dùng chung (nguồn sự thật duy nhất) — mảng `roles` / `devOnly` / `badgeKey` từng mục **giữ nguyên** như `LucianSideRail.tsx`; thứ tự theo TARGET-IA §3; trường `group` (6 nhóm); trường `palette` giữ id / tiêu đề / mô tả / thứ tự lệnh của bảng lệnh hôm nay; `filterNavItems(items, role, isDeveloper)` (thuần, cùng quy tắc: `devOnly && !isDeveloper` ẩn, `/help` = `canViewHelp`, `roles` phải chứa vai trò), `groupNavItems`, `getPaletteNavItems`, `isRailItemActive`, `isTabItemActive`. |
| **Thêm** | `src/components/calm/CalmRail.tsx` + `calm-rail.css` | Rail desktop 232 / 76 px (AppRail). `CalmRailView` (thuần, test được) + `CalmRail` (container). |
| **Thêm** | `src/components/calm/railState.ts` | `fp_siderail_expanded` + `storage` / `fp-siderail-toggle` (hợp đồng cũ, tách ra để test thuần). |
| **Thêm** | `src/components/calm/usePendingLeaveCount.ts` | Poll badge đơn nghỉ phép dùng chung rail + tab bar: `operationalFetch(/api/v1/leaves, maxAge 10000)` khi mount, `leaves-updated` → maxAge 0, `useVisibilityInterval(60000)`; `countPendingLeaves()` thuần. |
| **Thêm** | `src/components/calm/monogram.ts` | Hai chữ viết tắt cho ô avatar (thay `admin-icon.png` / `dev-icon.png`). |
| **Thêm** | `src/components/calm/CalmHeader.tsx` + `calm-header.css` | Header 64 px dính, z-index 4000; `ROUTE_TITLES` / `getRouteTitle` sao chép nguyên; `CalmAccountMenu` 4 mục; mount `MySessionsDialog` / `SettingsModal` / `SupportModal`; `NotificationCenter` giữ nguyên. |
| **Thêm** | `src/components/calm/CalmBottomTabBar.tsx` + `calm-tabbar.css` | Tab bar mobile 56 px, 4 tab + "Thêm", sheet đáy; z-index 3000 / 3100 / 3200 giữ nguyên. `CalmBottomTabBarView` (thuần) + container. |
| **Thêm** | `src/components/calm/SubTabs.tsx`, `StateBlock.tsx`, `Drawer.tsx`, `Chip.tsx` + `calm-primitives.css` | Primitive cho các màn sau (chưa mount ở bước này): SubTabs (link + `aria-current`, chip mobile), StateBlock 5 trạng thái (Đang tải / Trống / Lỗi / Không có quyền nêu vai trò / Đang đồng bộ), Drawer phải → sheet đáy mobile (`role="dialog"`, Esc, trả focus), Chip. |
| Sửa | `src/components/AppShell.tsx` | Dùng `CalmRail` / `CalmHeader` / `CalmBottomTabBar`; thêm class `fp-calm` ở root shell và màn chờ xác thực; ánh sáng nền theo con trỏ đổi tông navy (giữ SH-019). Giữ `WelcomeOverlay`, `useControlMotion`, `DeveloperRouteBoundary`, `key={pathname}`, padding đáy mobile. |
| Sửa | `src/components/navigation/LucianCommandPalette.tsx` | Xoá bản copy `navConfigs`; nhóm "Điều hướng trang" lấy từ `NAV_ITEMS` dùng chung (`getPaletteNavItems(filterNavItems(...))`). **Mọi lệnh / hành vi khác giữ nguyên** (kể cả 4 lệnh ĐANG HỎNG). |
| Sửa | `src/components/ui/lucian-046.css` | Chỉ màu: `#38bdf8` → `var(--fp-accent)`, nền chọn → `var(--fp-accent-subtle)`, backdrop / shadow / viền theo tông Calm. |
| Sửa | `src/components/three/GfxQualitySwitch.tsx` | Chỉ màu nhánh `compact` (nút + popover trong rail): class zinc/orange cứng → `var(--fp-*)`. Nhánh dùng trong SettingsModal không đổi. |
| Sửa | 23 `src/app/**/page.tsx` (tất cả trừ `/login`) | Chỉ bọc **từng root return** bằng `<div className="fp-legacy">…</div>` (kể cả các return sớm: loading / không có quyền / lỗi ở `gallery`, `help`, `payroll/[id]`, `system-health`). `accounting/page.tsx` (`export default AccountingWorkspace`) → `export default function Page(){ return <div className="fp-legacy"><AccountingWorkspace/></div>; }`. Không đổi gì khác. |
| **Không đụng** | `Header.tsx`, `navigation/LucianSideRail.tsx`, `navigation/LucianBottomTabBar.tsx`, `ui/lucian-040.css`, `ui/lucian-041.css`, `Sidebar.tsx`, `NotificationCenter.tsx` | Thành file chết (trừ NotificationCenter vẫn mount) — giữ nguyên vì test cũ còn grep (`self-sessions`, `payroll-guide`, `financial-role-gating`). |
| **Thêm** test | `tests/nav-items.test.ts`, `tests/calm-rail.test.ts`, `tests/calm-bottom-tab-bar.test.ts`, `tests/calm-header.test.ts` | Test hành vi (render thật `react-dom/server` + mock module như `developer-route-guard.test.ts`). |
| Sửa test | `tests/siderail-layout.test.ts`, `tests/bottom-tab-bar.test.ts`, `tests/financial-role-gating.test.ts`, `tests/self-sessions.test.cjs` | Cùng tiêu chí trên file mới (z-index 3000 / 3100 / 3200, `aria-expanded={isWide}`, toggle trên footer, `/accounting` không IT trên `navItems.ts` + `Sidebar.tsx` + hành vi `filterNavItems`, palette không còn bản copy; `calm/CalmHeader.tsx` phải chứa `logoutCurrentSession`). |
| Sửa | `package.json` | `test` thêm 4 test mới (18 file); `test:all` = `node scripts/run-all-tests.js`. |
| **Thêm** | `scripts/run-all-tests.js` | Chạy toàn bộ `tests/*.test.ts` (`npx tsx`) + `*.test.cjs` (`node`), không dừng khi fail, in tổng kết, exit ≠ 0 nếu có fail. |

## 2. Ánh xạ ma trận → code

Quy ước: **GN** = giữ nguyên hành vi; vị trí là file:phần tử. Test = file bảo vệ.

### 4C Header (SH-050…062)
| ID | Vị trí trong code mới | Test |
|---|---|---|
| SH-050 | `CalmHeader.tsx` `<header class="calm-header">`; `calm-header.css` `position: sticky; z-index: 4000; height 64px` | `calm-header` (6), `siderail-layout` (4) |
| SH-051 | `CalmHeader.tsx` nút `title/aria-label="Về Trang chủ"` → `router.push('/')`, class `calm-only-mobile`, chỉ khi `pathname !== '/'` | `calm-header` (2) |
| SH-052 | `CalmHeader.tsx` `ROUTE_TITLES` + `getRouteTitle` (sao chép nguyên văn), nhãn "Không gian làm việc" (ẩn < sm qua CSS), `<h1 class="calm-header-title">` | `calm-header` (1, 2) |
| SH-053 | nút `.calm-header-search` (desktop) `title="Tìm kiếm nhanh hoặc gõ lệnh (Ctrl+K)"`, `aria-label="Mở tìm kiếm nhanh"`, chữ "Tìm kiếm nhanh...", `<kbd>Ctrl K</kbd>` (≥ lg) → `open-command-palette` | `calm-header` (3, 6) |
| SH-054 | nút icon mobile `aria-label="Mở tìm kiếm nhanh"`, `title="Tìm kiếm & Điều hướng (Ctrl+K)"` → `open-command-palette` | `calm-header` (3, 6) |
| SH-055 | `.calm-header-live` `title="Hệ thống Real-time đang hoạt động"` + icon `Activity.ekg-monitor` (animation globals.css) — **vẫn tĩnh**, chưa gắn `isConnected` (CẦN LÀM RÕ giữ nguyên); thêm `role="img" aria-label` | `calm-header` (3) |
| SH-056 / SH-130 | `<NotificationCenter />` giữ nguyên component; màu qua `.fp-calm` (`--fp-*`, `--ux-*`) + khối tương thích `.fp-calm .u074 …` trong `calm.css` | `calm-header` (3); `notification-feed`, `notification-release` (không đổi) |
| SH-057 | nút `aria-label="Menu tài khoản" aria-haspopup="menu" aria-expanded`; avatar `calm-avatar--super|it|default` (ô màu thay ảnh), username + role (≥ md); `userInfo` đọc một lần sau mount | `calm-header` (4) |
| SH-058 | `CalmAccountMenu` mục 1 "Cài đặt hệ thống" → `setShowSettings(true)` → `<SettingsModal>` (vẫn hiện cho mọi vai trò — CẦN LÀM RÕ giữ nguyên) | `calm-header` (5, 6) |
| SH-059 | mục 2 "Hỗ trợ & Tài liệu" → `<SupportModal>` | `calm-header` (5, 6) |
| SH-060 | mục 3 "Thiết bị & phiên đăng nhập" → `<MySessionsDialog>` | `calm-header` (5, 6) |
| SH-061 | mục 4 "Đăng xuất" (danger) → `logoutCurrentSession().finally(() => { window.location.href = '/login'; })` | `calm-header` (6), `self-sessions` |
| SH-062 | Esc (`keydown` khi mở) + `mousedown` ngoài `profileRef`; animation GSAP bỏ (CSS tĩnh) | `calm-header` (6) |

### 4D Rail / tab bar / sidebar cũ (SH-070…083)
| ID | Vị trí trong code mới | Test |
|---|---|---|
| SH-070 | `CalmRailView` `<aside class="calm-rail expanded|collapsed" aria-label="Điều hướng chính Side Rail">` (**aria-label y hệt hôm nay**, không rút gọn như prototype); `calm-rail.css` 232 / 76 px, `z-index: 3000`, ẩn < 768 px | `calm-rail` (1, 5, 9), `siderail-layout` (5–7) |
| SH-071 | `.calm-rail-brand` `<Link href="/">` monogram "FP" + "FieldPulse", `aria-label="FieldPulse, về Bảng điều khiển"` | `calm-rail` (1) |
| SH-072 | `groupNavItems(filterNavItems(NAV_ITEMS, role, isDeveloper))` → nhóm Hiện trường · Tài chính · Nhân sự · Tổ chức · Hệ thống · Nhà phát triển; `<Link aria-current="page">` theo `isRailItemActive` (quy tắc cũ: `/` bằng đúng, còn lại tiền tố, `/payroll*` + `/reconciliation` → Công & Lương) | `nav-items` (1–5, 7), `calm-rail` (2, 3), `financial-role-gating` (2) |
| SH-073 | `.calm-rail-badge` `aria-label="{n} đơn nghỉ phép chờ duyệt"`, cap `99+`, chỉ mục `badgeKey==='leaves'`; nguồn `usePendingLeaveCount` (poll giữ nguyên) | `calm-rail` (4, 7) |
| SH-074 | `title={item.name}` khi thu gọn (tooltip native thay tooltip nổi GSAP); nhãn giữ trong DOM (sr-only) nên tên truy cập không mất | `calm-rail` (5) |
| SH-075 | `.calm-rail-toggle` `aria-expanded={isWide}`, `aria-label` "Thu gọn menu điều hướng" / "Mở rộng menu điều hướng", nhãn "Thu gọn"; `railState.ts` localStorage `fp_siderail_expanded` (mặc định mở) + `storage` + `fp-siderail-toggle`; nằm trong rail ngay trên footer | `calm-rail` (5, 7, 8), `siderail-layout` (2, 8) |
| SH-076 | `gfxSlot={<GfxQualitySwitch compact isWide />}` trong `.calm-rail-gfx` (thứ tự prototype: 3D → Thu gọn → tài khoản); component giữ nguyên hành vi, chỉ đổi màu theo token | `calm-rail` (6) |
| SH-077 | `.calm-rail-footer`: avatar monogram, username, role, nút `title/aria-label="Đăng xuất"` → `removeToken(); router.push('/login')` (**không** thu hồi phiên server — CẦN LÀM RÕ giữ nguyên); fallback "Admin" / "ADMIN" | `calm-rail` (6, 7) |
| SH-078 | `CalmBottomTabBarView` `<nav aria-label="Điều hướng dưới cùng thiết bị di động">` + `role="tablist"`; `items.slice(0, 4)` sau lọc; `role="tab"` + `aria-selected` theo `isTabItemActive` (bằng đúng + payroll/reconciliation) | `calm-bottom-tab-bar` (1–3), `bottom-tab-bar` (4) |
| SH-079 | cùng `usePendingLeaveCount` (dedupe bởi `operationalFetch`); badge `aria-label="{n} đơn nghỉ phép chờ duyệt"` | `calm-bottom-tab-bar` (4) |
| SH-080 | nút "Thêm" `role="tab" aria-haspopup="dialog" aria-expanded`, chỉ khi `items.length > 4` (ACCOUNTANT: 4 mục → không có); active khi path **bằng đúng** mục phụ | `calm-bottom-tab-bar` (2, 3) |
| SH-081 | `.calm-sheet` `role="dialog" aria-modal="true" aria-label="Danh mục chức năng mở rộng"`, tay cầm, `<h2>Chức năng khác</h2>`, X `aria-label="Đóng bảng chức năng"`, lưới 3 cột, chạm nền đóng, mục đóng khi click, không Esc; z 3000 / 3100 / 3200 | `calm-bottom-tab-bar` (5, 6), `bottom-tab-bar` (1) |
| SH-082 | `.calm-sheet-logout` → `removeToken(); router.push('/login')` (không thu hồi server — giữ nguyên) | `calm-bottom-tab-bar` (5, 6) |
| SH-083 | `Sidebar.tsx` **không mount, không sửa** (test còn grep) | `financial-role-gating` (2), `self-sessions` |

### 4E Bảng lệnh (SH-100…122)
| ID | Vị trí | Test |
|---|---|---|
| SH-100…104 | `LucianCommandPalette.tsx` **giữ nguyên component** (phím tắt, dialog, ↑↓Enter, rỗng, lọc); chỉ `lucian-046.css` đổi màu theo token | CHƯA CÓ (như mốc) |
| SH-105…117 | nhóm "Điều hướng trang" = `getPaletteNavItems(filterNavItems(NAV_ITEMS, role, isDeveloper))`; `palette.id/title/subtitle/order` trong `navItems.ts` giữ đúng id (`nav-reconciliation`…), tiêu đề ("Không gian Kế toán", "Nhật ký hệ thống", "Hướng dẫn sử dụng"), mô tả và **thứ tự lệnh hôm nay** (không theo rail); icon palette của Kế toán giữ `ClipboardList` qua `palette.icon` | `nav-items` (6), `financial-role-gating` (2) |
| SH-118 | nhóm "Nhân viên hiện trường" + `GET /api/v1/employees` **giữ nguyên** (ĐANG HỎNG, không sửa, không bỏ, không ký hiệu ra UI) | — |
| SH-119 | "Đổi giao diện Sáng / Tối" giữ nguyên (ĐANG HỎNG) | — |
| SH-120 | "Làm mới dữ liệu" giữ nguyên (ĐANG HỎNG) | — |
| SH-121 | "Xem thông báo mới" giữ nguyên (ĐANG HỎNG) | — |
| SH-122 | "Đăng xuất tài khoản" giữ nguyên (`removeToken(); router.push('/login')`) | — |

### 4F Trung tâm thông báo (SH-130…155)
| ID | Vị trí | Test |
|---|---|---|
| SH-130…155 | **Giữ nguyên component cũ** `NotificationCenter.tsx` + `NotificationCenter.module.css` + `lucian-074.css`, mount trong `CalmHeader`. Màu đổi qua token: `.fp-calm` ánh xạ `--fp-*` / `--ux-*`; khối `.fp-calm .u074 …` trong `calm.css` đổi màu các class Tailwind cứng (`bg-zinc-*`, `text-white`, `text-zinc-*`) để chữ không mất trên nền trắng. Không đổi markup / logic / nguồn dữ liệu / đọc-state server. | `notification-feed`, `notification-release` (không đổi, pass) |

### Khác trong phạm vi
| ID | Vị trí |
|---|---|
| SH-017 | Màn chờ "Đang xác thực..." giữ nguyên, thêm class `fp-calm` (nền sáng). |
| SH-018 | `AppShell.tsx` root `fp-calm`; `<main>` + `<div key={pathname} class="… pb-[calc(4.5rem+safe-area)] md:pb-0 …">` giữ nguyên; `DeveloperRouteBoundary` giữ nguyên. |
| SH-019 | Ánh sáng nền theo con trỏ giữ, tông `rgba(27,47,91,.05)`; tắt ở tier low/off. |
| SH-020 | `useControlMotion` giữ nguyên. |
| Primitive | `SubTabs`, `StateBlock`, `Drawer`, `Chip` sẵn cho màn kế tiếp (chưa mount). |

## 3. Kết quả xác minh (tại `apps/web-admin`)

| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, **0 lỗi** |
| `npm test` (18 file: 14 cũ + 4 mới) | exit 0, tất cả pass |
| `npm run test:all` (49 file) | **47 pass · 2 fail** = đúng 2 fail có sẵn ở mốc: `payroll-authority.test.ts`, `work-pay-review.test.cjs` — không thêm fail mới |
| `npx next build` | thành công (25 route, prebuild `copy-maplibre-worker` + shared-types tự chạy) |
| Xem thật (e2e cục bộ `api-e2e` 4001 + `web-admin-e2e` 3001, tài khoản seed SUPER_ADMIN) | Desktop 1360×900: rail sáng theo nhóm, mục active navy-tint, badge đơn nghỉ phép (2), thu gọn/mở rộng 76/232 px, nút 3D + Thu gọn + footer; header sáng (tìm kiếm Ctrl K, EKG, chuông 8 chưa đọc, tài khoản); menu tài khoản 4 mục mở/đóng; ngăn thông báo mở (component cũ, màu Calm); bảng lệnh mở từ nút tìm kiếm và đóng bằng Esc; trang `/leaves`, `/accounting` bên trong vẫn tối như hôm nay (`.fp-legacy`). Mobile 375×812: header (Về Trang chủ, tiêu đề, tìm kiếm, chuông, avatar), tab bar 4 tab + Thêm, badge, sheet "Chức năng khác" trượt lên đúng đáy. Lỗi `GeofenceLayer.tsx:112` trên `/` là do dữ liệu seed e2e thiếu `polygon.coordinates` (component không đụng, có từ trước). |

## 4. Cố ý giữ nguyên dù prototype vẽ khác (kèm lý do)

1. **`aria-label` rail = "Điều hướng chính Side Rail"** (prototype: "Điều hướng chính") — yêu cầu "aria-label y hệt hôm nay"; đổi chuỗi không thêm giá trị, tránh vỡ kiểm thử/automation ngoài repo.
2. **Icon Lucide thay vì monogram hai chữ** trong rail / tab bar / sheet (prototype dùng monogram vì không có bộ icon) — README hệ thiết kế quy định "Outline icons 20 px, Lucide set the app already uses"; monogram chỉ dùng cho logo "FP" và avatar.
3. **Không có mục "Hồ sơ & mật khẩu"** trong menu tài khoản (prototype gắn ĐỀ XUẤT, SH-H17 CHƯA CÓ UI) — ngoài phạm vi, chờ quyết định.
4. **Không ship ký hiệu ĐANG HỎNG / ĐỀ XUẤT / ? / THEO QUYỀN** — ký hiệu chỉ của prototype.
5. **Chỉ báo real-time vẫn tĩnh** (prototype vẽ `?`, SH-C18) — chưa gắn `isConnected`, chờ quyết định.
6. **Nút "Đăng xuất" rail / sheet / palette vẫn chỉ xoá token cục bộ** (SH-C11) — giữ đúng hành vi hôm nay; chỉ Header thu hồi phiên server.
7. **Bảng lệnh giữ thứ tự lệnh hôm nay** (không theo rail) — ma trận ghi GIỮ NGUYÊN từng lệnh; quyết định 3 của coverage-01.
8. **Nhãn rail "Kế toán"** theo TARGET-IA §3 / prototype (hôm nay "Không gian Kế toán"); tiêu đề lệnh palette vẫn "Không gian Kế toán" (SH-107 GIỮ NGUYÊN); `ROUTE_TITLES['/accounting']` vẫn "Kế toán nội bộ" (SH-052 GIỮ NGUYÊN) — chỉ đổi nhãn, không đổi vai trò/đường dẫn.
9. **Badge tab bar** dùng `aria-label="{n} đơn nghỉ phép chờ duyệt"` (hôm nay "{n} đơn nghỉ phép") — đồng bộ với rail và prototype; chỉ là tên truy cập.
10. **Tooltip khi thu gọn = `title` native** thay tooltip nổi GSAP (chuyển động tối giản, tôn trọng reduced-motion); nhãn vẫn trong DOM (sr-only).
11. **Trang chưa chuyển bọc `.fp-legacy` ở từng page.tsx** (không bọc `{children}` trong AppShell) — đúng yêu cầu, để từng màn có thể gỡ wrapper khi chuyển sang Calm mà không đụng khung.
12. **Modal / popover dùng portal (SettingsModal, ConfirmModal, toast)** vẫn đọc token tối của `:root` → trông như hôm nay (ngoài `.fp-calm`); sẽ chuyển khi làm màn tương ứng.
13. **Khối tương thích `.fp-calm .u074 …`** đè class Tailwind cứng của NotificationCenter — tạm thời, gỡ khi SH-NOTI làm lại theo prototype (ghi chú trong `calm.css`).

## 5. Rủi ro còn lại

- **Hai bản React trong node_modules** (gốc monorepo vs `apps/web-admin`): `lucide-react` ở gốc dùng React gốc → test render phải stub `lucide-react` (đã làm trong 3 test calm). Next bundle không ảnh hưởng (alias React nội bộ), build + chạy thật OK.
- **`GfxQualitySwitch` (compact)** đổi màu sang token: trong SettingsModal không dùng nhánh này; nếu nơi nào khác mount `compact` ngoài `.fp-calm` sẽ nhận màu tối của `:root` (vẫn hợp lệ).
- **Trang `/`** trên e2e cục bộ lỗi `GeofenceLayer` do seed thiếu polygon (có từ trước, ngoài phạm vi) — cần dữ liệu seed đúng để xem Bảng điều khiển trên e2e.
- `Header.tsx`, `LucianSideRail.tsx`, `LucianBottomTabBar.tsx`, `lucian-040/041.css` là file chết — chỉ nên xoá khi test grep tương ứng được thay (quyết định riêng, SH-C24).
- Lint (`npm run lint`) vẫn hỏng môi trường như mốc (`eslint-visitor-keys`), chưa chạy được.
