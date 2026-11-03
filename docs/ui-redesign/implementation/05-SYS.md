# 05 — Hệ thống (SYS-AUD · SYS-SES · SYS-HLT · SYS-DEV) + Thư viện ảnh · Hướng dẫn · Đăng nhập (SH-GAL · SH-HELP · SH-LOGIN)

Ngày: 2026-11-03. Chuyển 7 trang `/audit-log`, `/sessions`, `/system-health`, `/dev`, `/gallery`, `/help`, `/login` sang Calm Enterprise theo `_RULES.md` (kể cả §0b Ponytail), artboard `AuditLog / Sessions / SystemHealth / Dev / Gallery / Help / Login / LoginMobile`, ma trận `parity/05-audit-sessions-health-dev.md` (214 dòng) + 4B/4I/4J của `parity/01-shell-login-help.md`. Giữ 100 % chức năng; không đổi API / RBAC / query / storage / sự kiện. Không commit.

## 1. File đã thêm / sửa (chỉ trong phạm vi được giao)

| Loại | File | Nội dung |
|---|---|---|
| **Thêm** | `src/components/calm/sys/calm-sys.css` | Lớp trình bày dùng chung của mảng (trang cuộn, đầu trang, thẻ, seg, ô nhập, bảng, KPI, biểu đồ `div`, modal 9999, gallery, help, in). Token `--calm-*`; reduced-motion; chạm ≥ 44 px (`pointer: coarse`); responsive 360 px. |
| **Thêm** | `src/components/calm/sys/calm-login.css` | `/login`: nền navy tĩnh cho địa cầu 3D, thẻ form sáng, ô nhập `cl-*`, checkbox `cl-check-*`, nút, panel phải (lg+), rung thẻ 600 ms (SH-038), sheen / shimmer, reduced-motion. |
| **Thêm** | `src/components/calm/sys/auditLogic.ts`, `sessionsLogic.ts`, `systemHealthLogic.ts`, `devLogic.ts`, `helpLogic.ts` | Logic thuần **di chuyển** từ các trang (không viết lại): tuỳ chọn theo vai trò, preset ngày, ngưỡng 90 ngày, tham số truy vấn, lọc phiên, định dạng giờ, ngưỡng 80 % / 800 ms / 300 ms, top 6 route, cache, % điểm bỏ, lọc hướng dẫn, deep link. Để test thuần theo §2.2. |
| **Thêm** | `src/components/calm/sys/SysHead.tsx` | Đầu trang (h1/h2 + chip + phụ đề + hành động) dùng ở 6 trang. |
| Sửa | `src/app/audit-log/page.tsx` | Markup Calm; bộ lọc (seg preset, `type=date`, 2 `<select>` native giữ `aria-label`), bảng cuộn ngang, `StateBlock` cho trống / không có quyền, chân bảng con trỏ, drawer. Gỡ `fp-legacy`. |
| Sửa | `src/components/AuditLogDetailDrawer.tsx` | Dùng primitive `Drawer` (role=dialog, Esc, trả focus); nội dung / nhãn / pill sao chép / widget JSON giữ nguyên. Re-export `ACTION_CONFIG`, `formatDateTimeVN`, `AuditLogItem` từ `auditLogic.ts`. |
| Sửa | `src/app/sessions/page.tsx` | Markup Calm; bảng (≥ lg) + thẻ (< lg) giữ đủ trường; modal thu hồi `role=dialog` (z 9999, backdrop không đóng, Esc bổ sung cùng điều kiện với ×); `StateBlock` trống; chân bảng "Dữ liệu chỉ cập nhật khi ấn Làm mới". Gỡ `fp-legacy`. |
| Sửa | `src/app/system-health/page.tsx` | Markup Calm; KPI, cảnh báo, bảng route / 5xx; `StateBlock` cho "Quyền truy cập bị giới hạn". Bỏ 3 biến chết `hasServerErrors / dbPingsData / autoRefreshRef` và import thừa (SY-119, không có hành vi). Gỡ `fp-legacy`. |
| Sửa | `src/components/system-health/SystemHealthCharts.tsx` | Biểu đồ thanh ngang `div` (không Recharts, không `next/dynamic`) — coverage-05 quyết định 7; cùng props, cùng dữ liệu / nhãn / thông điệp rỗng; số đo hiện cạnh thanh + `title` route đầy đủ (thay tooltip). |
| Sửa | `src/app/dev/page.tsx` | Markup Calm; `if (!allowed) return null` giữ; lịch sử thiết bị vào `Drawer` (nguyên tắc 3) với "Trang lịch sử tiếp theo"; thêm nút "Thử lại" (gọi lại `load()`). Gỡ `fp-legacy`. |
| Sửa | `src/components/DeveloperRouteBoundary.tsx` | Thẻ "Không có quyền" Calm bằng style nội tuyến (test `developer-route-guard` nạp bằng tsx, không nạp được .css); `<p role="status">Trang này yêu cầu quyền nhà phát triển đã xác minh.</p>` **nguyên văn**; link "Về Bảng điều khiển". |
| Sửa | `src/app/gallery/page.tsx` | Markup Calm: roster (`aside`, `type=search aria-label="Tìm nhân viên"`, nút nhân viên `aria-current`), lưới ảnh `button.sys-photo` (`aria-label="Mở ảnh check-in lúc …"`), nút quay lại mobile, `StateBlock` tải roster / tải ảnh; không thêm lọc / phân trang. Gỡ `fp-legacy`. |
| Sửa | `src/components/ui/LucianFieldProofModal.tsx` + `lucian-187.css` | Trình bày Calm (overlay, thẻ, chip `Chip`), thêm Esc + `aria-labelledby`; props / nội dung / link Google Maps giữ nguyên. |
| Sửa | `src/app/help/page.tsx` | Markup Calm; print CSS chuyển từ `<style jsx global>` sang `calm-sys.css @media print`; TOC desktop dính; mục lục mobile = primitive `Drawer`; `StateBlock` cho đang xác thực / không có quyền / không kết quả; `scrollToId` trừ 24 px (trang tự cuộn, không còn header dính trong trang). Gỡ `fp-legacy`. |
| Sửa | `src/components/ui/LucianFaqAccordion.tsx` + `lucian-044.css`, `lucian-092.css` | Chỉ màu / lớp theo token Calm; logic giữ nguyên (FAQ vẫn không tới được với dữ liệu hiện tại — SH-279). |
| Sửa | `src/app/login/page.tsx` | Root `fp-calm calm-login` (`onMouseMove` → ref, không re-render); địa cầu `CommandCenterGlobeCanvas` (dynamic ssr:false, fallback) giữ; `<form noValidate aria-labelledby>` + `h1` "Đăng nhập"; `<style jsx>` sheen → CSS; chuỗi whitelist `['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'].includes(data.user?.role)` giữ nguyên văn. |
| Sửa | `src/components/login/SciFiInput.tsx`, `BurstCheckbox.tsx` | Chỉ đổi lớp / màu (navy, nền sáng); mọi handler, timer, tier, lớp phủ mật khẩu, nút mắt (thêm `aria-pressed`, `aria-invalid`) giữ nguyên. |
| Sửa | `src/components/login/AnimatedLogo.tsx` | Chỉ màu (gradient navy, vòng xanh nhạt); logic GSAP / ticker / cleanup không đổi (test `login-motion-budget` pass). |
| Sửa test | `tests/gallery-contract.test.cjs` | Cùng khẳng định; mock thêm `components/calm/*`; thẻ ảnh = `button[aria-label^="Mở ảnh check-in"]` thay `div.group.cursor-pointer`. |
| **Thêm** test | `tests/calm-sys.test.ts` | 10 nhóm: logic thuần 5 module + render thật 7 trang / drawer / boundary / charts / modal (mock như `calm-rail.test.ts`). |
| Sửa | `package.json` | `test` thêm `tests/calm-sys.test.ts`. |
| **Không đụng** | `src/content/workspaceHelp.ts`, `tests/{developer-access,developer-route-guard,login-motion-budget,self-sessions,sync-summary}.test.*`, `Sidebar.tsx`, `Header.tsx`, `LucianCustomSelect`, `LucianBloomSkeleton`, `LucianCodeCopyWidget`, `EmptyState3D` (không còn dùng ở 7 trang) | Giữ nguyên; test cũ vẫn pass với cùng khẳng định. |

## 2. Ánh xạ ma trận → code

Quy ước: **GN** = giữ nguyên hành vi hôm nay. Vị trí = file:phần tử. Test = `calm-sys` (nhóm n) hoặc file khác trong `tests/`. Hạ tầng / BE / mảng khác gom ở cuối mỗi bảng.

### 4A Điều hướng, cổng (SY-001…009)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SY-001, SY-004, SY-005, SY-006 | ẨN THEO QUYỀN · GN | `config/navItems.ts` + `calm/CalmRail.tsx` (mảng 01/02) | `nav-items`, `calm-rail` (3) | Không đụng |
| SY-002 | ĐỔI CHỖ · GN | `calm/CalmBottomTabBar.tsx` (02) | `calm-bottom-tab-bar` | — |
| SY-003 | ẨN THEO QUYỀN · GN | `navigation/LucianCommandPalette.tsx` (02) | `nav-items` (6) | — |
| SY-007 | GỘP · GN | `Sidebar.tsx` không mount, không sửa | `self-sessions` (grep) | — |
| SY-008 | ẨN THEO QUYỀN · GN | `AppShell.tsx` / `lib/auth.ts` (02) | — | — |
| SY-009 | ẨN THEO QUYỀN · GN | `DeveloperRouteBoundary.tsx`: thẻ Calm, `<p role="status">` nguyên văn, caption vai trò bị chặn, link `/` | `developer-route-guard`, `calm-sys` (7) | Không thêm trạng thái tải (ĐỀ XUẤT) |

### 4B Nhật ký `/audit-log` (SY-010…056)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SY-010 | ẨN THEO QUYỀN · GN + chặn render | `audit-log/page.tsx` effect guard: không user → `/login`; vai trò ≠ ADMIN/SUPER_ADMIN/IT → `setDeniedRole` + `router.push('/')`; render `StateBlock forbidden` "Bạn không có quyền truy cập nhật ký thao tác…" thay nội dung thoáng qua | `calm-sys` (2: `canViewAuditLog`) | Redirect giữ nguyên |
| SY-011 | GN | `SysHead` title + subtitle | `calm-sys` (4) | — |
| SY-012 | GN | nút `aria-label="Làm mới, tải lại trang 1 với bộ lọc hiện tại"` → `fetchLogs(null,false)`, disabled khi `loading`, nhãn "Đang tải…" | `calm-sys` (4) | — |
| SY-013 | ẨN THEO QUYỀN · GN | `.sys-alert--warn role=status` khi `role !== 'IT'`: "Lưu ý: Bạn đang xem bản rút gọn." + `bannerScopeByRole` | `calm-sys` (4: không banner khi chưa có user) | Thêm câu phạm vi (ma trận cho phép), logic không đổi |
| SY-014 | GN | `.sys-alert role=alert` "Không thể tải nhật ký thao tác" + `serverError` + "Đóng"; dữ liệu cũ giữ | — | — |
| SY-015 | GN | `section aria-labelledby="audit-filter-title"` "Bộ lọc tra cứu" | `calm-sys` (4) | — |
| SY-016…019 | CẦN LÀM RÕ (016) / GN | `.sys-seg role=group aria-label="Khoảng ngày nhanh"` 4 nút `aria-pressed`; `auditLogic.presetRange` (múi giờ trình duyệt) ; "Tùy chọn" chỉ `setDatePreset('custom')` | `calm-sys` (2, 4) | — |
| SY-020, SY-021 | GN | `input#audit-from / #audit-to type=date` → set + preset custom | `calm-sys` (4) | — |
| SY-022 | GN | `select#audit-action aria-label="Lọc theo loại thao tác"`, `getActionOptionsByRole` sao chép nguyên văn | `calm-sys` (1, 4) | Native `<select>` thay `LucianCustomSelect` (artboard) |
| SY-023 | CẦN LÀM RÕ · GN | `select#audit-actor aria-label="Lọc theo người thực hiện"`, `filterActorAccounts` (không IT → bỏ tài khoản IT), nạp `GET /admin/accounts` nuốt lỗi | `calm-sys` (1, 4) | Nhánh IT (dòng 483 cũ) giữ |
| SY-024 | GN | `sys-linkbtn` "Xóa tất cả bộ lọc" khi `hasActiveFilters`; lặp trong `StateBlock empty` | `calm-sys` (2) | — |
| SY-025 | ĐANG HỎNG · GN | `useMemo buildFilterSuggestions` tính, **không render** (`void`) | `calm-sys` (2) | Không sửa |
| SY-026 | GN | `exceedsMaxRange` → `RANGE_ERROR_MESSAGE`, không gọi API, giữ dữ liệu cũ; from > to không kiểm | `calm-sys` (2) | — |
| SY-027, SY-028 | GN | `buildAuditQuery` (from/to/limit=20/action/actorId/cursor) + effect theo 4 state | `calm-sys` (2) | — |
| SY-029 | GN | `.sys-table-wrap` + `table.sys-table min-width 960`, 6 cột | `calm-sys` (4) | Mobile cuộn ngang (không artboard mobile) |
| SY-030, SY-031 | GN | `tr.is-clickable onClick`; ô Thời gian `button.sys-rowbtn` (stopPropagation); nút "Xem" `calm-btn--sm` stopPropagation | — | Dòng đang mở tô `is-selected` |
| SY-032 | GN | `LucianAuditTableSkeleton rows={6}` trong `tbody` khi `loading`; `aria-busy` | `calm-sys` (4) | — |
| SY-033 | GN | `StateBlock kind="empty"` "Không tìm thấy nhật ký thao tác" + mô tả + "Xóa tất cả bộ lọc" khi lọc | — | Minh hoạ 3D bỏ theo artboard |
| SY-034 | GN | `.sys-card-foot`: "Xem thêm các thao tác cũ hơn" / "Đang tải thêm..." khi `hasMore`; else "Đã hiện hết trong khoảng đã chọn" | — | Thêm dòng đếm + "20 dòng/trang" |
| SY-035…SY-038 | GN | ô Thời gian `formatDateTimeVN`; actor avatar/chữ cái, "Hệ thống" nghiêng; `Chip` theo `actionPresentation` (13 mã, mã lạ xám); `resourceType` + `code` 8 ký tự | `calm-sys` (2, 3) | 9 màu Tailwind → 5 tông chip |
| SY-039 | ẨN THEO QUYỀN · GN | ô IP `log.ipAddress || '—'` | — | — |
| SY-040 | GN + a11y | `AuditLogDetailDrawer` trên `Drawer`: role=dialog, aria-modal, Esc, nền, ×, "Đóng" | `calm-sys` (3) | — |
| SY-041…SY-049 | GN (045/049 ẨN THEO QUYỀN) | drawer: `LucianInlineCopyPill` Log ID (toast giữ), chip + `sys-code` mã, "Tóm tắt thao tác" khi có, thẻ Thời gian / IP (khi có) / Loại tài nguyên / Mã đối tượng (pill hoặc N/A), Người thực hiện (`@user • ROLE`, null → "Hệ thống hoặc người dùng đã bị xóa"), `LucianCodeCopyWidget` khi có metadata | `calm-sys` (3) | — |
| SY-050…SY-056 | GN (BE) | logic backend — không đổi; chú thích sanitizer dưới JSON (SY-056) | API tests | — |

### 4C `LucianAuditConfirmModal` (SY-057…065) — mảng 01/04, không đụng
| SY-057…SY-065 | GN / ĐANG HỎNG (063, 064) | `ui/LucianAuditConfirmModal.tsx`, `/accounts` | — | Ngoài file được giao |

### 4D Phiên `/sessions` (SY-066…090)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SY-066 | ẨN THEO QUYỀN · GN | `sessions/page.tsx` effect guard (không user → `/login`; ≠ IT → `/`); `devFetch`; `setTimeout(0)` | — | — |
| SY-067 | GN | `SysHead` + `Chip danger` "IT Exclusive" + phụ đề | `calm-sys` (5) | — |
| SY-068 | GN | nút `aria-label="Làm mới dữ liệu phiên"`, disabled `refreshing || loading`, icon quay | `calm-sys` (5) | Không polling |
| SY-069 | GN | 3 `.sys-kpi` (total / `onlineCount` + chấm / `countActiveShift`) luôn render | `calm-sys` (5) | — |
| SY-070, SY-071 | GN | `input#sessions-search type=search` + nút × ; `.sys-seg` 3 pill `aria-pressed`; `filterSessions` / `countActiveShift` | `calm-sys` (5) | — |
| SY-072 | GN | `.sys-alert role=alert` "Không thể tải dữ liệu" + msg (403 câu riêng) + "Thử lại" | — | SY-121 giữ |
| SY-073 | GN | bảng khung xương 6 dòng `aria-busy` | `calm-sys` (5) | — |
| SY-074 | GN | `StateBlock empty` 2 bộ câu + "Đặt lại bộ lọc" | `calm-sys` (5) | — |
| SY-075…SY-080 | GN | bảng `.sys-lg-only` 6 cột; `UserCell` (avatar 2 chữ, chấm `title="Đang kết nối Socket"`, chip "Bạn", `@username · Mã:`), `RoleCell` (`roleTone`), `SocketChip` "Trực tuyến (n)" / "Ngoại tuyến", ca "Trong ca từ HH:mm:ss" + "Heartbeat:", vị trí 5 số lẻ + giờ | `calm-sys` (5) | — |
| SY-081, SY-082 | GN | `SessionActionControl`: nút "Buộc đăng xuất" (`title` giữ) hoặc chip "Chính mình" / "Tài khoản IT" (`title` giữ) | `calm-sys` (5: `canRevokeSession`) | — |
| SY-083 | GN + Esc | `.sys-scrim` z 9999 (backdrop không đóng) + `.sys-modal role=dialog aria-modal aria-labelledby/describedby`; × và Hủy disabled khi `revoking`; Esc cùng điều kiện; focus vào ô lý do | — | — |
| SY-084 | GN | `textarea#… maxLength=200` + "n / 200 ký tự" + placeholder | — | input → textarea (artboard) |
| SY-085, SY-086 | GN | "Hủy bỏ" / "Xác nhận thu hồi" ("Đang thu hồi..."), `POST /admin/sessions/:id/revoke {reason}`; toast thành công / lỗi; `fetchSessions(false)` | — | — |
| SY-087 | GN | `.sys-lt-lg-only` thẻ: avatar, tên, Bạn, @, Mã, socket, Vai trò / Phòng ban, "Trong ca" + giờ, vị trí 4 số lẻ + giờ, nút full-width, "Hiển thị n / m tài khoản" | — | — |
| SY-088 | GN (câu chữ theo ma trận) | `.sys-card-foot`: "Hiển thị n / m tài khoản" + "Dữ liệu chỉ cập nhật khi ấn Làm mới" | — | — |
| SY-089, SY-090 | GN / CẦN LÀM RÕ (BE) | logic backend — không đổi | — | Không thêm UI cho IT thường (SY-EP-03) |

### 4E Dialog phiên của chính mình (SY-091…099) — mảng 01, không đụng
| SY-091…SY-099 | GN / CẦN LÀM RÕ | `calm/CalmHeader.tsx`, `MySessionsDialog.tsx`, `lib/auth.ts` | `self-sessions`, `calm-header` | — |

### 4F Sức khỏe `/system-health` (SY-100…121)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SY-100 | ẨN THEO QUYỀN · GN | `StateBlock forbidden` "Quyền truy cập bị giới hạn" + câu nguyên văn + "Về Bảng điều khiển ngay"; `setTimeout(2000)` → `/` | — | — |
| SY-101 | GN | `SysHead` + `Chip info` "Chỉ dành cho IT" | `calm-sys` (6) | — |
| SY-102 | GN | nút `aria-pressed={autoRefresh}` "Tự động làm mới (30s): BẬT/TẮT" + chấm; `useVisibilityInterval(fetchOverview(false), 30000, {enabled})` | `calm-sys` (6) | — |
| SY-103 | GN | `calm-btn--primary` "Làm mới ngay" → `fetchOverview(true)` (`?probe=1`), lần đầu probe | `calm-sys` (6) | — |
| SY-104 | GN (hiện cả mobile) | `.sys-note role=note` + "Cập nhật lúc: {formatDateTimeVN(serverTime)}" | `calm-sys` (6) | — |
| SY-105, SY-106 | GN | `.sys-alert` / `.sys-alert--warn role=alert` theo `isHighRam` (> 80) / `isHighDbLatency` (> 800) | `calm-sys` (6) | — |
| SY-107 | GN | `.sys-alert role=alert` "Không thể tải chỉ số giám sát hệ thống" + msg + "Thử lại"; dữ liệu cũ giữ | — | — |
| SY-108 | CẦN LÀM RÕ · GN | KPI "Cơ sở dữ liệu": `{avgLatencyMs} ms` / "Chưa đo", chip status, 3 Pings chip theo `latencyTone`, viền theo `dbCardTone` | `calm-sys` (6) | Auto-refresh vẫn trả `database:null` → "Chưa đo" |
| SY-109…SY-111 | GN | KPI Bộ nhớ (% + thanh + used/total + Heap/RSS), Uptime (`formatUptime`, Node, commit 7), Kết nối (sockets + chấm + GPS 2m) | `calm-sys` (6) | — |
| SY-112, SY-113 | GN (trình bày đổi) | `SystemHealthCharts`: thanh `div` p50/p95 top 6 (`buildRouteChartData`), cache Hits/Misses xếp chồng; "Tổng requests"; rỗng "Chưa có dữ liệu gọi API để vẽ biểu đồ" / "Chưa có dữ liệu cache"; khung xương | `calm-sys` (6) | Bỏ Recharts theo coverage-05 quyết định 7 |
| SY-114…SY-116 | GN | 3 `.sys-kpi` `formatNumber` + "Ước lượng pg_class (cache 5p)"; "..." khi tải | `calm-sys` (6) | — |
| SY-117 | GN | bảng route: chip `{n} routes`, 5 cột, 5xx chip đỏ, p95 chip > 800 đỏ / > 300 hổ phách / info; khung xương 4; rỗng "Chưa có lưu lượng API nào được ghi nhận" | `calm-sys` (6) | — |
| SY-118 | GN | bảng 5xx: chip `{n} sự kiện`, 5 cột, khung xương 2, rỗng check xanh + câu nguyên văn | `calm-sys` (6) | — |
| SY-119, SY-H-02 | GN | biến chết bỏ (`hasServerErrors`, `dbPingsData`, `autoRefreshRef`, import thừa) — không hành vi | — | — |
| SY-120, SY-121 | GN / CẦN LÀM RÕ (BE/provider) | không đổi | — | — |

### 4G Cài đặt › Máy chủ / Bảo mật (SY-122…128) — mảng 01, không đụng
| SY-122…SY-128 | GN / CẦN LÀM RÕ | `SettingsModal.tsx` | — | — |

### 4H Dev `/dev` (SY-129…143)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SY-129 | ẨN THEO QUYỀN · GN | `dev/page.tsx`: `if (!allowed) return null`; `useEffect(load)` khi `allowed` | `calm-sys` (7), `developer-route-guard` | — |
| SY-130 | GN | `SysHead` "Dev · Chẩn đoán hệ thống" + nút primary "Làm mới" / "Đang tải…" → `/dev/overview` ∥ `/dev/devices?limit=20` | `calm-sys` (7) | — |
| SY-131 | GN | phụ đề `SysHead` câu nguyên văn | `calm-sys` (7) | — |
| SY-132 | GN | `nav aria-label="Liên kết chéo developer"`: `Link /system-health` "Sức khỏe server", `Link /sessions` "Phiên hoạt động" | `calm-sys` (7) | + 2 chip thông tin (SY-150/151) |
| SY-133 | GN | `role=alert` với 3 câu lỗi giữ nguyên + "Thử lại" (gọi `load()`) | — | — |
| SY-134 | GN | 4 `.sys-kpi` từ `devStats` (số thô, "Chưa có mẫu") | `calm-sys` (7) | — |
| SY-135 | GN | thẻ "Độ trễ GPS & cron đóng ca": `gpsLatencyText` + `cronText` | `calm-sys` (7) | — |
| SY-136 | GN | thẻ "API /location/batch": `locationBatchRows` → `li`; rỗng không in gì | `calm-sys` (7) | — |
| SY-137 | GN | bảng 8 cột, `caption` sr-only, ISO thô, "Đang chạy"/"Đã dừng" chip, rỗng câu nguyên văn | `calm-sys` (7) | — |
| SY-138 | GN | nút "Xem" `aria-label` → `viewHistory` (`/snapshots?limit=20`) | — | 404 → SY-121 giữ |
| SY-139 | GN | "Thiết bị tiếp theo" khi `cursor`, disabled khi `loading` | — | — |
| SY-140 | GN (drawer) | `Drawer` "Lịch sử {id8}": help nguyên văn, mỗi snapshot `snapshotLine` + chip `REASON: count (xx.x%)` / "Không có điểm bỏ trong mẫu"; footer "Trang lịch sử tiếp theo" | `calm-sys` (7: `dropSummary`) | — |
| SY-141…SY-143 | GN (BE) | không đổi; SY-141 chip "Nguồn: mobile POST /dev/snapshots…" | — | SY-142 CHƯA CÓ UI: không thêm |

### 4I Cơ chế developer (SY-144…151) — logic, không đổi
| SY-144…SY-151 | GN | `developerAccessState.ts`, `DeveloperAccessProvider.tsx`, backend | `developer-access`, API tests | SY-150/151 chip thông tin ở `/dev`; SY-151 câu ở chân bảng SE (không ghi) |

### 4J Bảo trì (SY-152…155)
| SY-152, SY-153 | ĐANG HỎNG / CẦN LÀM RÕ | `/accounts` (mảng 04) | — | Không đụng |
| SY-154 | CHƯA CÓ UI | — | — | Không thêm thẻ Cron (ĐỀ XUẤT) |
| SY-155 | GN | `/dev` câu "Cron đóng ca: …" (`cronText`) | `calm-sys` (7) | — |

### 4K Endpoint (SY-EP-01…16)
| SY-EP-01 | GN | `/audit-log` `fetchLogs` | `calm-sys` (2) | — |
| SY-EP-02 | GN | `/sessions` `fetchSessions` | — | — |
| SY-EP-03 | CHƯA CÓ UI | — | — | Không thêm |
| SY-EP-04 | GN | `/system-health` `fetchOverview(probe)` | — | — |
| SY-EP-05, SY-EP-11, SY-EP-12, SY-EP-13 | GN | mảng 01 / hạ tầng | `self-sessions` | — |
| SY-EP-06, SY-EP-07, SY-EP-08 | GN | `/dev` `load`, `viewHistory` | — | — |
| SY-EP-09 | GN | chip nguồn snapshot | — | — |
| SY-EP-10 | CHƯA CÓ UI | — | — | Không thêm |
| SY-EP-14, SY-EP-16 | ĐANG HỎNG / GN | mảng 04 | — | — |
| SY-EP-15 | GN | `/audit-log` `loadAccounts` | — | — |

### 4L Sự kiện audit (SY-EV-01…22)
| SY-EV-01, 02, 03, 05, 10, 11, 12 | GN | `ACTION_CONFIG` 13 nhãn + tuỳ chọn lọc theo vai trò | `calm-sys` (1, 2) | — |
| SY-EV-04, 06, 07, 09, 13, 14, 15, 16, 22 | CẦN LÀM RÕ · GN | mã thô → chip xám (`actionPresentation` fallback); không thêm tuỳ chọn "(đề xuất)" | `calm-sys` (2) | SY-CL-08 chờ quyết định |
| SY-EV-08, 17, 18, 19, 20, 21 | GN | như trên (BE quyết định ai đọc) | — | — |

### §10 Ẩn / legacy (SY-H-01…12)
| SY-H-01, 03, 04, 05, 06, 07, 12 | ẨN THEO QUYỀN / GN / CHƯA CÓ UI / CẦN LÀM RÕ | không đổi; H-04/H-05 không thêm UI; H-03 boundary giữ `startsWith('/dev/')` | `developer-route-guard` | — |
| SY-H-02 | GN | `/audit-log` giữ import `LucianEmptySearchState` (không render); `/system-health` bỏ biến chết | — | — |
| SY-H-08 | GN | AL cuộn ngang; SE bảng/thẻ; SH "Cập nhật lúc" hiện cả mobile | — | — |
| SY-H-09 | GN | `auditLogic.formatDateTimeVN` (VN), `sessionsLogic.formatSessionDateTime` (trình duyệt), `/dev` ISO thô | `calm-sys` (2, 5) | Không hợp nhất helper (CẦN LÀM RÕ) |
| SY-H-10 | GN | `/dev` vẽ lại bằng token Calm | `calm-sys` (7) | — |
| SY-H-11 | GN | `useSurfaceMotion` giữ ở `/audit-log`, `/gallery`, `/help` (`data-fp-motion-scope`, `data-fp-motion="cards"`) | — | — |

### §12 CLARIFY (SY-CL-01, 02, 04, 07, 08, 09, 10, 11, 20)
| SY-CL-01…20 | CẦN LÀM RÕ | Giữ hiện trạng; không ship `?` / ĐỀ XUẤT / THEO QUYỀN; không thêm tab "Theo thiết bị", "Xuất CSV", tuỳ chọn lọc đề xuất | — | — |

### 01 · 4B Đăng nhập `/login` (SH-030…047)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SH-030 | GN | `login/page.tsx` root `fp-calm calm-login` (không shell — `AppShell` PUBLIC_ROUTES), nền navy + địa cầu; không redirect người đã đăng nhập | `calm-sys` (10) | Thẻ form chuyển sáng (coverage-01 quyết định 4) |
| SH-031 | CẦN LÀM RÕ · GN | `SciFiInput id="username"` label "Tên đăng nhập", `placeholder="username"`, `autoComplete="username"`, `required`; form `noValidate` | `calm-sys` (10) | — |
| SH-032 | GN | `SciFiInput type="password"` `autoComplete="current-password"`, lớp phủ `.cl-mask` + glyph 120 ms, input password thật | `calm-sys` (10) | — |
| SH-033 | GN | `button.cl-eye aria-label "Hiện/Ẩn mật khẩu" aria-pressed`, lật 3D `.is-flipping` | `calm-sys` (10) | — |
| SH-034 | GN | `BurstCheckbox id="login-remember-me"` mặc định `true` → `setToken(token, rememberMe)`; dòng phụ Bật/Tắt | `calm-sys` (10) | — |
| SH-035 | GN | `button#login-submit` "Đăng nhập" → "Đang đăng nhập..." → "Xác thực thành công", disabled `loading || isSuccess`; `POST /api/v1/auth/login {username,password}` | `calm-sys` (10) | — |
| SH-036, SH-037 | GN | `.calm-login-alert role=alert`: `data.error` nguyên văn / "Đăng nhập thất bại"; catch → "Không thể kết nối đến máy chủ" | — | — |
| SH-038 | GN | `cardShake` 600 ms → `.is-shake` (keyframes, reduced-motion tắt) + `.is-error` viền đỏ; `isError` → địa cầu | — | Rung nay thật (class cũ `animate-fp-shake` không tồn tại) |
| SH-039 | GN | `setIsSuccess`, `setToken` ngay, `router.push('/')` sau 750 ms; flash overlay | — | — |
| SH-040 | CẦN LÀM RÕ · GN | chuỗi `['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'].includes(data.user?.role)` nguyên văn → "Bạn không có quyền truy cập FieldPulse Admin" (banner tông cảnh báo), không lưu token | `financial-role-gating` (4) | — |
| SH-041 | GN | `CommandCenterGlobeCanvas` dynamic ssr:false + fallback; props focus/success/error/mousePosRef | `login-motion-budget` | Tier off → gradient tĩnh (SceneCanvas) |
| SH-042 | GN | `AnimatedLogo` (chỉ đổi màu) | `login-motion-budget` | — |
| SH-043 | CẦN LÀM RÕ · GN | `ScrambleText` "FieldPulse" 1200 ms, "ADMIN COMMAND CENTER" loop 7 s; `.calm-login-side` (lg+) pill "VỆ TINH ĐỊA CẦU HOẠT ĐỘNG" + câu | `calm-sys` (10) | Pill vẫn tĩnh |
| SH-044 | GN | `.calm-login-footer` "FieldPulse Admin · Chỉ dành cho Quản trị viên" | `calm-sys` (10) | — |
| SH-045 | GN | `SciFiInput`: scramble nhãn khi focus, tia lửa (tier ≥ medium), rung backspace; tắt khi `isMinimalFx` | — | — |
| SH-046 | GN | `gsap.fromTo('.login-form-stagger', stagger 0.06)` bỏ khi `isMinimalFx` | — | — |
| SH-047 | CẦN LÀM RÕ | không thêm luồng nào (không điều khoản, không hồ sơ) | — | — |

### 01 · 4H/4I Thư viện ảnh (SH-250, SH-251, SH-260…266)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SH-250 | GN | `CheckinPhotoModal` — DB-PHOTO (mảng 02), không đụng | — | — |
| SH-251 | CẦN LÀM RÕ · GN | `LucianFieldProofModal`: tiêu đề, `{tên} (MÃ)`, chip "Hợp lệ" tĩnh, 3 thẻ (GPS + ±m + `<a target=_blank rel=noopener>` Google Maps; thời gian vi-VN + chip Đúng giờ/Đi trễ; "Đã tải ảnh chụp"), ảnh, chú thích, "Đóng"; nền / × / Esc đóng | `calm-sys` (9), `gallery-contract` | `isLate` vẫn không được truyền |
| SH-260 | CẦN LÀM RÕ · GN | `gallery/page.tsx` effect `GET /admin/employees` (array hoặc `{employees}`), lỗi `console.error`; `StateBlock loading` "Đang tải danh sách nhân viên…" | `gallery-contract`, `calm-sys` (9) | — |
| SH-261 | GN | `aside.sys-roster`: "Thư viện ảnh hôm nay" / "Chọn nhân viên để xem ảnh"; `input type=search aria-label="Tìm nhân viên"` (substring tên); `button.sys-emp aria-current` avatar / tên / phòng ban hoặc "Không phòng ban" / chevron | `gallery-contract` | — |
| SH-262 | CẦN LÀM RÕ · GN | effect `[selectedUser]`: `toLocaleDateString('en-CA')` → `/history?date=`, lọc `imageUrl` | `gallery-contract` | Không chọn ngày / phân trang |
| SH-263 | GN | header: tên, "Ngày hôm nay", `Chip` "{n} ảnh", nút `aria-label="Quay lại danh sách"` (`sys-only-mobile`) → bỏ chọn | `gallery-contract` ("1 ảnh") | — |
| SH-264 | GN | `.sys-photo-grid` auto-fill 150 px; `button.sys-photo aria-label="Mở ảnh check-in lúc HH:MM:SS"` icon camera + giờ `vi-VN` (không thumbnail) → `openImage` | `gallery-contract` | — |
| SH-265 | CẦN LÀM RÕ · GN | `openImage`: `/uploads/` → `/files/local/…`; còn lại `GET /files/checkins/:id/url`; `alert('Lỗi khi tải ảnh')` | `gallery-contract` | — |
| SH-266 | GN | `.sys-photos-empty` "Chọn một nhân viên ở danh sách bên trái" / "Chưa có ảnh chụp hôm nay" + mô tả; không lọc / tải / xoá | — | — |

### 01 · 4J Hướng dẫn `/help` (SH-270…282)
| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| SH-270 | ẨN THEO QUYỀN · GN | `help/page.tsx`: `StateBlock loading` "Đang xác thực quyền truy cập..." (setTimeout 0) → `canViewHelp` sai → `StateBlock forbidden` "Không có quyền truy cập" (SUPER_ADMIN / IT, vai trò hiện tại) + "Quay lại Bảng điều khiển" | `calm-sys` (8) | Chặn toàn trang như hôm nay |
| SH-271 | GN | `SysHead` + `Chip info` "SUPER_ADMIN & IT" + phụ đề | — | — |
| SH-272 | GN | `input#help-search type=search` placeholder; × `title/aria-label="Xóa tìm kiếm"`; "Tìm thấy n mục khớp với từ khóa" + "Xem tất cả"; `StateBlock empty` "Không tìm thấy kết quả phù hợp" + "Xóa từ khóa tìm kiếm"; `filterHelpChapters(reportSearchText)`; tìm mở rộng mọi chương | `calm-sys` (8) | — |
| SH-273 | GN | nút "In / Lưu PDF" (`title`) / "In" mobile → `window.print()`; `@media print` trong `calm-sys.css` (ẩn khung/nút, nền trắng, ngắt trang); `.sys-print-only` "TÀI LIỆU HƯỚNG DẪN QUẢN TRỊ VIÊN — FIELDPULSE" + Ngày xuất bản | — | — |
| SH-274 | GN | `nav aria-label="Mở chức năng từ hướng dẫn"` "Mở nhanh:" + `Link` "Mở {title} ↗" cho chương có `href` | — | — |
| SH-275 | GN | `aside.sys-toc` dính "Các mục trên web" + chip "{n} mục"; hàng chương `sys-rowbtn aria-current` (cuộn + mở) + nút chevron `aria-expanded/aria-label`; nút phần `aria-current`; IntersectionObserver + dò vùng cuộn giữ; chương đầu mở (`initialExpanded`) | `calm-sys` (8) | — |
| SH-276 | GN | nút "Mục lục" (`aria-haspopup="dialog"`, < lg) → `Drawer` "Mục lục hướng dẫn" (nền / × / Esc); chọn mục đóng | — | — |
| SH-277 | GN | effect hash → `resolveHashTarget` (`#id`, `#sec-id`, `#sectionId`) mở chương cha + `scrollToId` sau 100 ms (vd `#notifications`) | `calm-sys` (8) | — |
| SH-278 | GN | `section#{chapterId}.sys-chapter aria-labelledby`: icon, h2, "{n} phần hướng dẫn", `Chip` badge, "Mở {title} ↗" | `workspace-ux` | 11 chương từ `WORKSPACE_HELP` (không đổi) |
| SH-279 | GN | `div#sec-{id}.sys-section`: h3, summary, paragraphs, "Các bước thực hiện:" `.sys-step`, bảng / `LucianFaqAccordion` (`faq-list`), "Lưu ý:" / "Cảnh báo:" callout | — | Nhánh bảng/FAQ vẫn không tới được |
| SH-280 | GN | `showScrollTop` > 400 px → `button.sys-scrolltop` `title/aria-label="Cuộn lên đầu trang"` | — | — |
| SH-281 | ẨN THEO QUYỀN · GN | `chaptersForRole` (`itOnly` chỉ IT); `expandedChapters` tính trước `userInfo` | `calm-sys` (8) | — |
| SH-282 | GN | `content/workspaceHelp.ts` không đổi | `workspace-ux` | — |

## 3. Danh sách thay đổi hành vi

**Rỗng** về API / query / storage / sự kiện / quy tắc vai trò / poll. Khác biệt trình bày có ý (không phải hành vi nghiệp vụ): (1) `/audit-log` thêm trạng thái "Không có quyền" chặn render trong lúc redirect, câu phạm vi dưới banner, dòng đếm + "Đã hiện hết"; (2) drawer / modal có thêm Esc + `role=dialog` (ma trận yêu cầu bổ sung); (3) `/system-health` biểu đồ Recharts → thanh `div`; (4) `/dev` lịch sử vào drawer + nút "Thử lại"; (5) `/sessions` ô lý do input → textarea (cùng `maxLength=200`), chân bảng đổi câu theo SY-088; (6) `/help` thanh công cụ không còn dính, mục lục mobile = Drawer, offset cuộn 96 → 24 px; (7) `/login` rung thẻ nay có keyframes thật (class cũ không tồn tại), banner vai trò bị từ chối tông cảnh báo; (8) `LucianCustomSelect` → `<select>` native ở `/audit-log`.

## 4. Checklist kiểm tra bằng mắt (người điều phối)

- **/login** (mọi vai trò, chưa đăng nhập): nền navy + địa cầu (tier Cao) / gradient tĩnh (tier Tắt); thẻ trắng: Tên đăng nhập, Mật khẩu (chấm + glyph khi gõ, nút mắt), Ghi nhớ bật sẵn, Đăng nhập; sai mật khẩu → banner đỏ nguyên văn server + rung; MANAGER/EMPLOYEE → banner cam "Bạn không có quyền truy cập FieldPulse Admin"; tắt API → "Không thể kết nối đến máy chủ"; đúng → nút xanh "Xác thực thành công" rồi về `/` sau ~0,75 s; ≥ 1024 px thấy pill "VỆ TINH ĐỊA CẦU HOẠT ĐỘNG"; 360 px một cột, chạm 44 px.
- **/audit-log** IT: không banner, cột IP có giá trị, 14 tuỳ chọn Loại thao tác, dropdown actor có IT; SUPER_ADMIN: banner cam + phạm vi, 13 tuỳ chọn, không IP; ADMIN: 8 tuỳ chọn; ACCOUNTANT: thẻ "Không có quyền" rồi về `/`. Preset 7 ngày mặc định; đổi ngày → "Tùy chọn"; chọn > 90 ngày → lỗi đỏ, bảng giữ; click dòng / "Xem" → drawer (Esc, nền, ×, Đóng), Log ID / IP / Mã đối tượng sao chép → toast; metadata (IT) có "Sao chép mã"; "Xem thêm các thao tác cũ hơn" khi > 20; trống + "Xóa tất cả bộ lọc".
- **/sessions** (IT + developer): 3 ô thống kê, tìm / 3 pill, bảng ≥ 1024 px, thẻ < 1024 px; "Buộc đăng xuất" (không ở dòng Bạn / IT) → modal: nền không đóng, Esc / × / Hủy đóng, lý do ≤ 200, "Xác nhận thu hồi" → toast + tải lại; IT thường / SUPER_ADMIN: thẻ boundary "Trang này yêu cầu quyền nhà phát triển đã xác minh."
- **/system-health** (IT + developer): KPI, bật "Tự động làm mới" → chấm xanh, thẻ CSDL "Chưa đo" sau 30 s; "Làm mới ngay" → có ms + 3 Pings; cảnh báo đỏ/cam khi vượt ngưỡng; 2 biểu đồ thanh; 3 ước lượng; 2 bảng (rỗng: câu nguyên văn / check xanh); "Cập nhật lúc" hiện ở mobile.
- **/dev**: 4 ô số, GPS + cron, /location/batch, bảng thiết bị (rỗng: câu nguyên văn), "Xem" → drawer lịch sử + "Trang lịch sử tiếp theo"; lỗi → alert + Thử lại.
- **/gallery** (mọi vai trò): roster + tìm; chọn → "{n} ảnh", lưới ô camera + giờ; mở ảnh → modal 3 yếu tố, link Google Maps tab mới; mobile roster ↔ ảnh bằng nút quay lại; không có lọc/ngày/tải/xoá.
- **/help** SUPER_ADMIN (9 chương) / IT (11 chương, thêm Hệ thống + Phiên); ADMIN / ACCOUNTANT → "Không có quyền truy cập"; tìm "ghi chú" → đếm + mở rộng TOC; `#notifications` → cuộn + mở chương; "In / Lưu PDF" → trang in trắng có tiêu đề; < 1024 px nút "Mục lục" → drawer; cuộn > 400 px → nút lên đầu.

## 5. Kết quả xác minh (tại `apps/web-admin`)

| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` | exit 0, **0 lỗi** |
| `npm test` (28 file, có `calm-sys`) | exit 0, pass |
| `npm run test:all` (59 file) | **59 pass · 0 fail** (không thêm fail mới; 2 fail cũ `payroll-authority`, `work-pay-review` đã pass ở mốc hiện tại) |
| Test cũ của mảng: `developer-access`, `developer-route-guard`, `login-motion-budget`, `self-sessions`, `sync-summary`, `gallery-contract` (sửa selector thẻ ảnh), `financial-role-gating` (chuỗi whitelist), `payroll-guide` (không `GuideEntry`) | pass |
| Xem thật trong trình duyệt | **Chưa** (không khởi động server theo `_RULES` §0) — cần người điều phối chạy checklist §4 |

## 6. Điều đã bỏ qua / rủi ro

- Chưa xem thật trên dev server (quy tắc không khởi động server): bố cục mobile 360 px, in / lưu PDF từ vùng cuộn `.sys-page` (đã thêm `overflow: visible` khi in nhưng chưa kiểm), và địa cầu 3D trên nền navy mới chỉ được xác minh bằng SSR + test; `LucianAuditTableSkeleton` / `LucianCodeCopyWidget` (không thuộc mảng) chỉ đổi màu qua token `.fp-calm`.
- Rủi ro: `/sessions` chuyển từ khung cố định (header + vùng cuộn riêng) sang trang cuộn toàn bộ; `/help` offset cuộn 24 px có thể cần chỉnh nếu người điều phối muốn thanh tìm kiếm dính như cũ.
