# Mobile inventory + parity — shared format (read before writing)

Goal: a complete, source-verified inventory of one area of `apps/mobile` (Expo 57, React Native 0.86, React Navigation 7; `src/navigation`, `src/screens`, `src/components`, `src/services`, `src/api`, `src/hooks`, `App.tsx`, `index.ts`, `app.config.js`, `plugins/`) **and** its feature parity matrix, so a Calm Enterprise redesign of the app can keep 100% of features. Nothing is dropped as "rarely used" or "cluttered". Unclear → `CẦN LÀM RÕ`.

Context to read first: `docs/ui-redesign/inventory/_FORMAT.md` (the web version of these rules — same spirit), `docs/ui-redesign/DECISIONS-2026-11-03.md` (owner decisions; e.g. EXEMPT staff now rest on the first 4 Sundays and no longer pick days off, MANAGER uses mobile only), `apps/mobile/AGENTS.md`, `apps/mobile/DESIGN.md` (current visual language).

## Rules
- **Read-only.** Your only writes are your two output files under `docs/ui-redesign/mobile/`. No source edits, no builds, no `expo start`, no device, no DB, no commit/push/reset/clean/stash. The working tree has ~77 uncommitted mobile changes: inventory the working tree as it is.
- Read real source. Follow every API call (`axios`/`fetch` helpers in `src/services`, `src/api`) to the backend route in `apps/api-server/src/routes/*.ts` + controller and record the backend guard.
- Include behaviour that is not a visible button: background location tasks, foreground service/notification, heartbeat, offline queues (SQLite), sync/retry/quarantine, socket events, push notifications and their deep links, permission prompts (location/background/camera/notifications/battery optimisation), app-state transitions, timers, privacy windows, update checks, terms gate, developer-only tools, role-dependent tabs (USER / MANAGER / IT / developer), Android vs iOS differences, haptics/motion preferences.
- Cite `path:line` for every row; quote exact Vietnamese labels.

## File 1 — `docs/ui-redesign/mobile/inventory/0N-<area>.md`
Sections 1–13 exactly as the web format (Scope; Routes/screens & entry points incl. push deep links; Navigation & tabs per role; Feature table `ID | Screen | Feature (exact label) | UI location | Role gate | API call(s) | Backend guard | States (loading/empty/error/permission/offline) | Notes`; Forms & validation; Lists; Sheets/modals/alerts/toasts; Camera/photo/upload/download/share; Role view (EMPLOYEE/USER, MANAGER, IT, developer, others if the app lets them in); Hidden/conditional/legacy (e.g. `*.backup.tsx`, unused components); Business-logic touchpoints; CLARIFY list; Test coverage in `apps/mobile/tests`).

## File 2 — `docs/ui-redesign/mobile/parity/0N-<area>.md`
Parity matrix, one row per inventory ID (same IDs): `ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test`.
- "Vị trí trong thiết kế mới": use the mobile IA codes below + the area of the screen (e.g. `M-HOME › thẻ ca làm › nút "Bắt đầu ca"`). Background/infra rows: `M-INFRA (không vẽ)`.
- Trạng thái (only these): `GIỮ NGUYÊN`, `ĐỔI CHỖ`, `GỘP`, `ẨN THEO QUYỀN`, `ĐANG HỎNG`, `CHƯA CÓ UI`, `CẦN LÀM RÕ`. No "BỎ".
- Test: existing test file covering the row, or `CHƯA CÓ → <type>`.
- Header lines: area, source inventory path, row count, count per status.

## Mobile IA codes (proposal — map every row to one)
`M-LOGIN` (đăng nhập/đăng ký/điều khoản) · `M-TAB` (thanh tab dưới theo vai trò) · `M-HOME` (Trang chủ: ca hôm nay, thời tiết, lối tắt) · `M-SHIFT` (Ca làm & theo dõi: bắt đầu/kết thúc ca, check-in ảnh, trạng thái GPS) · `M-HIST` (Lịch sử check-in/ca) · `M-TASK` (Công việc + chi tiết) · `M-LEAVE` (Nghỉ phép) · `M-REPORT` (Báo cáo ngày) · `M-PAY` (Lương & phiếu lương) · `M-MGR` (Quản lý: tổng quan đội, nhân viên — MANAGER) · `M-PROFILE` (Hồ sơ, ngày nghỉ, phiên đăng nhập, hỗ trợ, cài đặt, phiên bản/cập nhật) · `M-DEV` (công cụ developer/chẩn đoán) · `M-NOTI` (thông báo đẩy + deep link) · `M-SYS` (cảnh báo quyền, tối ưu pin, cập nhật app) · `M-INFRA` (dịch vụ nền, hàng đợi, đồng bộ — không vẽ).

## Final message to coordinator
≤150 words: both file paths, row count, count per status, top 5 risks/surprises, CLARIFY count. Do not paste the files.
