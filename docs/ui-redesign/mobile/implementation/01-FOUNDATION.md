# 01 — Nền (token Calm, thanh tab theo vai trò, primitive dùng chung)

Ngày: 2026-11-03 · Nhánh `feat/calm-enterprise-redesign` · không commit. Phạm vi file: `src/theme/**`, `src/navigation/AppNavigator.tsx`, `src/components/ui/**`, `src/components/Field{Header,Button,Card,EmptyState,StatusBadge}.tsx` (chỉ màu/kiểu), `DESIGN.md`, `tests/mobile-design.test.ts`, `tests/mobile-motion.test.cjs`, test mới `tests/mobile-foundation.test.cjs`. Không đụng `src/screens/**`, `src/services/**`.

## 1. Bảng ID

| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MS-018 | GIỮ — xong | `AppNavigator.tsx` stack: 11 route giữ nguyên tên, không phụ thuộc vai trò | `mobile-foundation` (đăng ký route + mọi `navigate('…')`/`screen:`/`route:` trong `src` trỏ tới route có thật) | |
| MS-019 | GIỮ — xong | `AppNavigator` `screenOptions.animation` (none khi Reduce Motion, 220 ms) | tsc; không đổi | Không sửa |
| MS-020 | GIỮ — xong | `ui/AppBackground.tsx`: nền `canvas` tĩnh, ẩn a11y | `mobile-design` (không mã màu rời) | Bỏ 2 quầng sáng (Calm: không trang trí) |
| MS-021 / MT-001 | ĐỔI theo §5.1 — xong | `tabsForRole()` → `HomeTab` "Hôm nay" cho **mọi** vai trò (đầu tiên với nhân viên, thứ 2 với Đội) | `mobile-foundation` | Tên route `HomeTab` giữ |
| MS-022 / MW-002 | ĐỔI theo §5.1 — xong | `ManagerDashboardTab` "Đội" đứng đầu cho MANAGER, ADMIN, SUPER_ADMIN, IT | `mobile-foundation` | Trước: chỉ MANAGER/ADMIN, nhãn "Giám sát" |
| MS-023 / MT-026 | GIỮ — xong | `TrackingTab` "Ca làm" | `mobile-foundation` | Deep link `MainTabs › TrackingTab` còn hiệu lực với mọi vai trò |
| MS-024 / MW-001 | GIỮ — xong | `TasksTab` "Công việc" | `mobile-foundation` | |
| MS-025 | ĐỔI nhãn — xong | `ProfileTab` "Tôi" | `mobile-foundation` | Trước "Cá nhân" |
| (mới, §5.1) | THÊM — xong | `PayTab` "Lương" (chỉ nhân viên) → `SalaryListScreen` | `mobile-foundation` | Route stack `SalaryList`/`PayrollList` vẫn giữ cho deep link và lối từ Tôi |
| MS-026 | SỬA theo §5.1 — xong | `TabNavigator`: vai trò từ `AsyncStorage 'user'`, mặc định USER, đọc lại khi foreground; chờ đọc xong mới dựng tab | `mobile-foundation` (USER/STAFF/EMPLOYEE/ACCOUNTANT/rỗng → nhân viên; MANAGER/ADMIN/SUPER_ADMIN/IT → Đội) | SUPER_ADMIN và IT nay có Đội |
| MS-027 | GIỮ chức năng, đổi giao diện — xong | `BottomTabBar` (export): tablist/tab/selected (`accessibilityState` + `aria-selected`), haptic selection, `tabPress` có thể chặn, nhãn đọc kèm chấm lương | `mobile-foundation` (markup + bấm) | Vệt trượt thay bằng nền `navyTint` dưới icon tab hiện tại (artboard) |
| MS-028 | GIỮ — xong | `TabIcon` (export): nhích 2 px / 260 ms, tắt khi Reduce Motion | `mobile-motion` (mở rộng) | |
| MS-029 | GỘP — xong | `theme.TAB_BAR_HEIGHT` (88/72) = `CUSTOM_TAB_BAR_HEIGHT` | `mobile-foundation` | Giá trị Android 76 → 72 (theo hằng đang được màn dùng) |
| MS-032 | GIỮ | `ConsentedTabs` không đổi | `terms-consent` | |
| MS-033 | ROUTE có — chờ nhóm màn | Route `CheckinHistory` có trong stack cho mọi vai trò | `mobile-foundation` | Nút vào đặt ở Ca làm/Tôi (nhóm màn) |
| MS-034 | ROUTE có — chờ nhóm màn | `LeaveScreen`, `ReportScreen`, `StaffScreen` có cho mọi vai trò | `mobile-foundation` | Nút ở Đội/Tôi/Hôm nay (nhóm màn) |
| MS-151 | GIỮ | `motionSpec.pressScale` 0.96 không đổi; `ui/Button`, `ui/Card` dùng chung giá trị | tsc | |
| MS-152 | GIỮ | `motionSpec` 10 px / 380 ms không đổi | `mobile-motion` | |
| MS-155 | GIỮ — restyle | `ui/Sheet.tsx`: kéo để đóng, "Đóng bảng chi tiết" (đổi được qua `closeLabel`), scrim ink 45 %, radius 16, shadow-drawer, nút đóng 44 | `mobile-foundation` (ẩn khi `visible=false`) | Reduce Motion: không spring khi thả |
| MS-156 | GIỮ — restyle | `ui/Toast.tsx`: surface + hairline, icon tint, nút đóng 44 có nhãn, danger = `alert` | `mobile-foundation` | Bỏ viền trái màu |
| MS-157 | GIỮ — xong | `ui/Skeleton.tsx`: `surfaceSunken`, ẩn a11y, tĩnh khi Reduce Motion | `mobile-motion` (mở rộng) | |
| MS-158 | ĐỔI theo IA §0.2 — xong | `theme/designTokens.ts` (`calm` = tokens.json, `palette` = khóa cũ → Calm), `colors/typography/radius/shadows/spacing/index.ts` | `mobile-design` (DESIGN.md = code = tokens.json; 26 cặp tương phản ≥ 4.5; file nền không mã màu rời) | Dark hoãn: `darkColors` = light |
| MS-159 | GIỮ — restyle | `FieldHeader.tsx`: route-title 18/24, cao 60, nút 44 | `mobile-design` | |
| MS-160 | GIỮ — restyle | `FieldButton.tsx`: 7 biến thể giữ, primary navy phẳng (không gradient), radius 6, không shadow | `update-notice-ui` | |
| MS-161 | GIỮ — restyle | `FieldEmptyState`, `FieldStatusBadge` (tint + text, radius 6) | `mobile-design` | |
| MS-165 | GIỮ + mở rộng | `ui/index.ts` thêm `Chip`, `StateView`, `ScreenHeader`, `errorStateKind`, `errorStatus`, `chipColors` | `mobile-foundation` | API cũ giữ nguyên |
| (IA §3) | THÊM — xong | `ui/StateView.tsx` | `mobile-foundation` (7 trạng thái, 429/403/mạng/thông điệp server) | |

## 2. Thay đổi hành vi (chỉ mục đã quyết định)
- §5.1: thanh tab theo vai trò như bảng trên; SUPER_ADMIN/IT có tab Đội; nhân viên có tab Lương; MANAGER… mở Lương từ Tôi.
- Chấm "phiếu mới" trên tab Lương (nhân viên) / Tôi (Đội), đọc là "…, có phiếu mới chưa xem". Cùng quy tắc với Home/Tôi (`last_seen_payroll_slip_id`, `last_seen_salary_slip_id`); kiểm khi MainTabs được focus và khi app active → thêm 2 GET (`getMyPayrollSlips`, `getMySalarySlips` có sẵn) mỗi lần.
- Tab chỉ dựng sau khi đọc vai trò (vài ms) để quản lý không bị rơi vào bộ tab nhân viên; mất token/user hoặc lỗi đọc → USER như trước. `Tab.Navigator key` theo bộ tab: đổi vai trò khi đang mở app sẽ dựng lại tab.

## 3. API primitive (cho nhóm màn)
```ts
import { Button, Card, Chip, Sheet, Skeleton, Toast, StateView, ScreenHeader, errorStateKind } from '../components/ui';
import { theme } from '../theme';               // theme.colors.navy/ink/inkMuted/... ; theme.typography.pageTitle/...
```
- `Button({ onPress, title?, variant?: 'primary'|'secondary'|'ghost'|'danger'|'outline'|'accent', size?: 'sm'|'md'|'lg' (44/48/56), disabled?, loading?, icon?, iconPosition?, style?, textStyle?, haptic?, accessibilityLabel?, accessibilityHint?, testID? })`. primary = nền navy; secondary = surface + viền `borderControl`; ghost = chữ navy; danger = viền + chữ `dangerText` (không tô đầy).
- `Card({ children, variant?: 'surface'|'subtle'|'outlined'(đang chọn)|'elevated'|'glass', padding?: keyof spacing (mặc định md=16), onPress?, accessibilityLabel?, accessibilityHint?, style? })` — radius 10, hairline, không shadow.
- `Chip({ label, tone?: 'ok'|'warn'|'danger'|'info'|'mute', icon?, style?, accessibilityLabel? })`; `chipColors[tone] = { bg, fg }`.
- `Sheet({ visible, onClose, title?, children, style?, closeLabel? })`.
- `Skeleton({ width?, height?, borderRadius?, variant?: 'rect'|'circle'|'text', style? })`.
- `Toast({ visible, message, type?: 'success'|'warning'|'danger'|'info', duration?, onDismiss, position? })`.
- `StateView({ kind, title?, message?, error?, onRetry?, retryLabel?, action?: { label, onPress, accessibilityLabel? }, pendingCount?, hours?, role?, skeletonRows?, style?, testID? })`
  - `kind`: `'loading'` (skeleton, busy, "Đang tải…") · `'empty'` · `'error'` (alert, thông điệp server nguyên văn hoặc "Không kết nối được máy chủ…", Thử lại) · `'rateLimited'` ("Máy chủ đang bận, vui lòng thử lại sau ít phút.") · `'noPermission'` (nêu `role`) · `'offline'` ("N mục đang chờ đồng bộ…") · `'outOfHours'` ("Chỉ thực hiện được trong khung {hours}.").
  - Truyền `kind="error" error={e}`: tự chuyển 429 → rateLimited, 403 → noPermission. `errorStateKind(e)` dùng khi cần rẽ nhánh. Không dùng `empty` khi tải lỗi.
- `ScreenHeader({ title, subtitle?, overline?, onBack?, backLabel?, right?, style? })` — tiêu đề 24/32 (`accessibilityRole="header"`), phụ đề inkMuted, nút quay lại 44.
- Điều hướng: `tabsForRole(role)`, `TEAM_ROLES`, `BottomTabBar`, `TabIcon`, `CUSTOM_TAB_BAR_HEIGHT` export từ `AppNavigator`. Tên tab: `HomeTab`, `TrackingTab`, `TasksTab`, `PayTab`, `ProfileTab`, `ManagerDashboardTab`.
- Token: `theme.colors` có cả tên Calm (`canvas, surface, surfaceSunken, line, borderControl, ink, inkMuted, inkSubtle, navy, navyHover, onNavy, navyTint, focus, successText/Tint, warningText/Tint, dangerText/Tint`) và khóa cũ; `theme.typography.{pageTitle, routeTitle, sectionTitle, body, bodyStrong, caption, overline, figureLg, amount}`; `theme.spacing.{s1,s2,s3,s4,s6,s8}`; `theme.radius.{control:6, card:10, sheet:16}`; `theme.shadows.drawer`; `theme.touchTarget` 44/48/56/44.

## 4. Kiểm bằng mắt (bản web Expo)
- [ ] Nền xám nhạt `#F6F7F9`, thẻ trắng có hairline, không quầng/gradient.
- [ ] Đăng nhập USER: 5 tab Hôm nay · Ca làm · Công việc · Lương · Tôi; tab hiện tại chữ navy + nền tint dưới icon; chấm đỏ trên Lương khi có phiếu mới.
- [ ] Đăng nhập MANAGER / ADMIN / SUPER_ADMIN / IT: Đội · Hôm nay · Ca làm · Công việc · Tôi; mở app vào Đội; chấm lương ở Tôi.
- [ ] Thông báo đẩy lương/bảng công/tiếp tục ca vẫn mở đúng màn.
- [ ] Bật Giảm chuyển động: tab không nhích, skeleton đứng yên, sheet mở tức thì.
- [ ] Sheet: scrim tối nhẹ, góc 16, kéo xuống để đóng, nút đóng 44.

## 5. Kết quả
- `npx tsc --noEmit`: 0 lỗi.
- `node tests/*.cjs`: 22/22 pass (21 cũ + `mobile-foundation`).
- `npx tsx tests/*.ts`: 8 pass; 7 hỏng sẵn như mốc (`developer-tools`, `gap001-mobile-sqlite-ownership`, `gap002b-sync-403-quarantine`, `gap004-retention-and-retry`, `mobile-identity`, `syncLocationsOnly`, `watchdog`). Không thêm fail.

## 6. Bỏ qua & rủi ro
- Màn chưa làm lại còn mã màu tối viết cứng (dễ thành chữ tối trên nền tối hoặc chữ trắng trên nền sáng): `HomeDashboard` (ô lối tắt), `DiagnosticModal`, `ExemptDaysModal`, `Leave/Report/Payroll*/Salary*/Staff/Profile/EditProfileModal/SupportModal`, `DatePickerModal`, `TermsGate`, `BatteryOptimizationGuard` — nhóm màn thay bằng token. `App.tsx` dùng `StatusBar style="auto"`: máy để chế độ tối sẽ có icon thanh trạng thái trắng trên nền sáng → cần `style="dark"` (ngoài phạm vi file của nhóm Nền).
- Tab Lương dùng `SalaryListScreen` có nút "quay lại" (`goBack`) vô nghĩa trong tab; màn Lương (M-PAY, gộp phiếu lương + bảng công) do nhóm màn làm. Geist chưa nạp (font hệ thống), không cài gói.
