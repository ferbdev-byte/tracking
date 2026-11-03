# 03 — Leaves & Reports (Đơn nghỉ phép, Báo cáo) — Feature Inventory

Prefix: `LR-NNN`. Source-verified by reading; nothing was run (no server, no DB). Anything that depends on live DB data (effective role grants) or live API responses is marked `CLARIFY`.

## Path aliases used in every citation (`alias:line`)

| Alias | File |
|---|---|
| `L` | apps/web-admin/src/app/leaves/page.tsx |
| `R` | apps/web-admin/src/app/reports/page.tsx |
| `LC` | apps/web-admin/src/components/LeaveCalendar.tsx |
| `LCL` | apps/web-admin/src/lib/leaveCalendar.ts |
| `RT` | apps/web-admin/src/components/reports/ReportReviewTable.tsx |
| `RR` | apps/web-admin/src/lib/reportReview.ts |
| `RG` | apps/web-admin/src/components/reports/ReportGuide.tsx (+ `reportGuideContent.json`) |
| `PT` | apps/web-admin/src/components/reports/PeriodTrendsBarChart.tsx |
| `GV` | apps/web-admin/src/components/payroll/PayrollGuide.tsx (`GuideViewer`, reused by ReportGuide) |
| `XL` | apps/web-admin/src/lib/timesheetExporter.ts |
| `PSEG` / `DRC` / `STAB` | apps/web-admin/src/components/ui/LucianPeriodSegmented.tsx / LucianDateRangeCalendar.tsx / LucianSlidingTabs.tsx |
| `CM` | apps/web-admin/src/components/ConfirmModal.tsx |
| `OC` | apps/web-admin/src/lib/operationalCache.ts |
| `VI` | apps/web-admin/src/hooks/useVisibilityInterval.ts |
| `rt` | apps/api-server/src/routes/index.ts |
| `adm` | apps/api-server/src/routes/admin.ts |
| `leave.ts` | apps/api-server/src/controllers/leave.ts |
| `rep.ts` | apps/api-server/src/controllers/report.ts |
| `ex.ts` | apps/api-server/src/controllers/exemptDays.ts |
| `tsr` | apps/api-server/src/controllers/admin/timesheet-reports.controller.ts |
| `authz` | apps/api-server/src/services/AuthorizationService.ts |
| `mw` | apps/api-server/src/middleware/authorization.ts |
| `wm` | apps/api-server/src/utils/workMetrics.ts |

"PG" in the *Frontend role gate* column = the page has NO role check of its own; it only requires a decodable token (`getUserInfo()` non-null else `window.location.href='/login'`, `L:108-119`, `R:163-176`). Web login itself only admits `ADMIN, IT, SUPER_ADMIN, ACCOUNTANT` (`app/login/page.tsx:104`, `lib/auth.ts:35`) — see Role view.

---

## 1. Scope

**Files read (fully):**
- Frontend: `L` (738 lines), `R` (848), `LC`, `LCL`, `RT`, `RR`, `RG`, `reportGuideContent.json`, `PT`, `GV`, `XL` (lines 300-575 = `downloadPeriodSummaryExcel` + types; top 1-110 skimmed), `PSEG`, `DRC`, `STAB`, `CM`, `OC`, `VI`, `hooks/useSurfaceMotion.ts`, `lib/auth.ts` (role helpers, `authFetch`), `components/ui/EmptyState3D.tsx` (props only), `LucianBloomSkeleton.tsx` (`LucianReportSkeleton`), `providers/ToastProvider.tsx`.
- Entry points / consumers of the same APIs: `components/navigation/LucianSideRail.tsx`, `LucianBottomTabBar.tsx`, `LucianCommandPalette.tsx`, `components/Sidebar.tsx`, `components/Header.tsx`, `components/NotificationCenter.tsx` (leave/report feed + click), `components/dashboard/AlertAssistant.tsx`, `DashboardAnalyticsSection.tsx`, `components/ui/LucianBarChart.tsx`, `components/AppShell.tsx`, `AuthGuard.tsx`, `DeveloperRouteBoundary.tsx`, `app/login/page.tsx` (role admission), `content/adminGuide.ts` §8-9, `content/workspaceHelp.ts`, `app/help/page.tsx:54-55`.
- Exempt days (surfaced in web): `components/EmployeeDetailModal.tsx` (lines 36-125, 265-425).
- Backend: `controllers/leave.ts`, `controllers/report.ts`, `controllers/exemptDays.ts`, `controllers/admin/timesheet-reports.controller.ts` (`getPeriodReportSummary` 1025-1569 fully; `getTimesheetRange` header only), `routes/index.ts`, `routes/admin.ts`, `middleware/authorization.ts`, `services/AuthorizationService.ts`, `services/notification.ts`, `utils/workMetrics.ts`, `utils/sanitizeUser.ts`, `utils/auditLogger.ts` (head), `controllers/audit.ts` (leave action labels), `prisma/schema.prisma` (LeaveRequest, DailyReport, ExemptDayOff, ManagerAssignment, enums), seed scripts `scripts/seed-leave-report-permissions.ts`, `scripts/assign-leave-report-permissions.sql`, `scripts/seed-and-backfill.js`, `scripts/sync-org-permissions.js`.
- Tests read: `apps/web-admin/tests/report-review.test.cjs`, `report-guide.test.cjs`, `workspace-ux.test.cjs`, `operational-cache-real.test.ts`, `notification-feed.test.cjs`; `apps/api-server/tests/leave-report.test.ts` (titles), `exempt-api-security.test.ts`, `exempt-attendance-system.test.ts` (titles).

**Files skipped and why:**
- `apps/api-server/src/controllers/schedule.ts` — neither `/leaves` nor `/reports` calls any `/admin/schedule/*` route (grep: only `app/accounts/page.tsx:424-430` uses the weekly-availability components); the file has no leave references. Out of this area.
- `getDashboard`, `getDailyReconciliation`, `getTimesheetRange` bodies in `tsr` — belong to Timesheets/Dashboard sections; only the shared guard `reports.view` and the shared `workMetrics` helpers are documented here.
- `config/kpiTargets.ts` — not imported by leaves/reports (used only by `LucianActivityRings`, `LucianBulletGauge` on the dashboard).
- `LucianBarChart.tsx` — NOT used by leaves/reports pages (dashboard only, `components/dashboard/BentoChart.tsx:4`, `DashboardAnalyticsSection.tsx:8`); it only shares the `/admin/reports/summary` endpoint (see LR-141).
- `lucian-030.css`, `lucian-039.css`, `lucian-047.css` — styling only.
- Mobile app (employees create/cancel leave, submit daily report) — not read; backend contract for those calls is recorded because the web page depends on the data they create.

---

## 2. Routes & entry points

| Route / query | Handled in | How a user reaches it | Notes |
|---|---|---|---|
| `/leaves` | `L` | SideRail "Đơn nghỉ phép" (`LucianSideRail.tsx:48`, roles `SUPER_ADMIN, ADMIN, MANAGER`, `badgeKey:'leaves'`); mobile BottomTabBar (same `NAV_ITEMS`, position depends on role — see below); Command palette `nav-leaves` "Đơn nghỉ phép / Quản lý đơn xin nghỉ phép nhân viên" (`LucianCommandPalette.tsx:184`, same roles; open with Ctrl/Cmd+K, `:87`); Dashboard AlertAssistant card "N đơn xin phép" → `router.push('/leaves')` (`AlertAssistant.tsx:378`); direct URL | Header title "Đơn nghỉ phép" (`components/Header.tsx:18`). No role redirect on the page. |
| `/leaves?request=<leaveId>` | `L:109-110` (mount) and `L:95-105` (event) | NotificationCenter item type `LEAVE_REQUEST`: `actionUrl=/leaves?request=<id>` (`NotificationCenter.tsx:323`); click does `router.push(actionUrl)` + `window.dispatchEvent(new CustomEvent('notification-open-record',{detail:actionUrl}))` (`NotificationCenter.tsx:628-629`) | Forces `filterStatus='ALL'`, shows ONLY that id until "Xem tất cả đơn". Not removed from URL afterwards. |
| `/reports` | `R` | SideRail "Báo cáo" (`LucianSideRail.tsx:49`, roles `SUPER_ADMIN, ADMIN, MANAGER`); BottomTabBar; Command palette `nav-reports` "Báo cáo / Thống kê tổng hợp chấm công và chuyên cần" (`LucianCommandPalette.tsx:185`); direct URL | Header title "Báo cáo" (`Header.tsx:19`). Default tab `summary`. |
| `/reports?tab=daily` | `R:173` | NotificationCenter `DAILY_REPORT` item | Only `tab=daily` is read; `tab=summary` is ignored (default anyway). |
| `/reports?date=YYYY-MM-DD` | `R:171-172` | same | Regex `^\d{4}-\d{2}-\d{2}$`; otherwise today (VN). Applied to the **daily** tab filter only. |
| `/reports?report=<reportId>` | `R:174` | same | Shows only that id until "Xem tất cả báo cáo". |
| `/reports?tab=daily&date=<d>&report=<id>` | `NotificationCenter.tsx:361` | exact actionUrl built for each daily-report notice | `date` falls back to `todayStr`. |
| Window event `notification-open-record` (detail = URL string) | `L:95-105`, `R:148-160` | fired by NotificationCenter on click while already on the page | `L`: only handles pathname `/leaves`; `R`: only `/reports`. Both reset related filters. |
| Window event `leaves-updated` | dispatch: `L:169,204,312`, `LucianCommandPalette.tsx:157`; listeners: `OC:33` (invalidate `/leaves`), `LucianSideRail.tsx:131`, `LucianBottomTabBar.tsx:60`, `Sidebar.tsx:59` (legacy) | — | See LR-054, LR-056–058. |
| Window event `refresh-data` | dispatched by Command palette "Làm mới dữ liệu" (`LucianCommandPalette.tsx:156`) | — | NO listener in leaves/reports (grep: only dispatch). Command palette also clears the whole operational cache (`invalidateOperationalCache()`) and fires `leaves-updated`. |
| Link out → `/timesheets?month=YYYY-MM&tab=review` | `R:352` | "Công & Lương tháng N →" | Only `canViewPayroll(role)` = `ACCOUNTANT, SUPER_ADMIN` (`lib/auth.ts:50-57`). |
| Static asset `/reports-guide/huong-dan-bao-cao.html` + `/reports-guide/v1/01…10-*.png` | `RG`, `GV` footer "Tải hướng dẫn (.html)" | Guide dialog | Verified to exist in `apps/web-admin/public/reports-guide/`. |
| URL hash | none handled | — | — |
| Redirects | no token → `/login` (`L:114`, `R:166`); 401 from `authFetch` → `removeToken()` + `/login` (`lib/auth.ts:123-128`) | — | — |

**Mobile bottom-bar placement** (`LucianBottomTabBar.tsx:91-93`: first 4 visible items are primary, rest go to "Thêm" sheet; `NAV_ITEMS` order at `LucianSideRail.tsx:41-55`):
- ADMIN: [Bảng điều khiển, Công & Lương, Đơn nghỉ phép (badge), Báo cáo] + "Thêm".
- SUPER_ADMIN: [Bảng điều khiển, Công & Lương, Không gian Kế toán, Đơn nghỉ phép (badge)]; **Báo cáo is only in the "Thêm" sheet**.
- MANAGER: same as ADMIN, but a MANAGER cannot log into web (see §9).
- IT / ACCOUNTANT: neither item visible.

---

## 3. Navigation & tabs

| Control | Where | Options / behaviour | Who sees it |
|---|---|---|---|
| Leaves view switch (`aria-label="Chế độ xem đơn nghỉ"`, two `aria-pressed` buttons) | `L:365-368` | "Danh sách đơn" (queue; sets filter `PENDING`, clears day + selection) / "Lịch nghỉ" (calendar; sets filter `ALL`, clears selection) | PG |
| Leaves stat cards (3 buttons) | `L:362-364` | "Chờ xử lý" → PENDING, "Đã duyệt" → APPROVED, "Tất cả đơn" → ALL | PG |
| Leaves status `<select>` | `L:393-403` | "Tất cả trạng thái", "Chờ duyệt", "Đã duyệt", "Từ chối", "Đã hủy" | PG |
| Reports tabs `LucianSlidingTabs` (`aria-label="Chọn chế độ báo cáo"`, role=tablist) | `R:338-346` | "Tổng quan hoạt động" (icon TrendingUp, id `summary`) / "Báo cáo công việc" (icon FileText, id `daily`); keyboard ←/→/Home/End (`STAB:66-84`) | PG |
| Reports period presets `LucianPeriodSegmented` (`aria-label="Chọn khoảng thời gian báo cáo"`, role=radiogroup) | `R:370-381` | "Tuần này", "Tuần trước", "Tháng này", "Tháng trước", "Tùy chọn"; keyboard ←/→/↑/↓/Home/End wrap (`PSEG:72-91`) | PG (summary tab) |
| Reports group-by buttons | `R:400-434` | "Nhân viên" (Users icon), "Đội nhóm" (Layers), "Phòng ban" (Building2) — plain buttons, **no aria-pressed/role** | PG (summary tab) |
| Review filter chips (`aria-label="Lọc trường hợp báo cáo"`) | `RT:29` | "Tất cả", "Cần đối soát", "Có lượt vào trễ", "Vắng chưa có phép ghi nhận", "Kiểm tra kết thúc ca" (+ "Xóa bộ lọc") | PG |
| Review shortcut cards | `RT:20-23` | "Kiểm tra kết thúc ca", "Vắng chưa có phép ghi nhận", "Có lượt vào ca trễ" | PG |
| Daily-tab date shortcut buttons | `R:693` | "Hôm nay", "Tất cả ngày" (`aria-pressed`) | PG |
| Breadcrumb | none | — | — |

---

## 4. Feature table

Backend column key: `rt:N` = `routes/index.ts`; `leave.ts:N`, `rep.ts:N`, `tsr:N`, `authz:N` as aliased. Guard `leave.view` etc. = RBAC action checked by `requirePermission` (`mw:99-119`): **SUPER_ADMIN and IT pass every permission check automatically** (`authz:44`); every other role needs a `RolePermission` row in the DB.

### 4A. Leaves page (`/leaves`)

| ID | Route/screen | Feature or action (exact label) | UI location | Frontend role gate | API call(s) | Backend role guard | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-001 | /leaves | Auth bootstrap: no token → redirect `/login`; token → `getUserInfo()` stored (only used to enable polling) | L:108-119 | PG | – | – | redirect | Reads `?request=` at mount (LR-019). `userInfo.role` is never used for gating. |
| LR-002 | /leaves | First paint from in-memory SWR cache (`peekOperationalCache(<API>/api/v1/leaves)`), spinner only if no cache | L:48-54,107,117 | PG | – | – | loading=`!cachedLeaves` | Cache is in-memory, TTL 30 s (`OC:28`), shared with SideRail/BottomTabBar/AlertAssistant/NotificationCenter/DashboardAnalytics. |
| LR-003 | /leaves | Load all leave requests (silent revalidate when cached) | L:126-142 | PG | GET `/api/v1/leaves` via `operationalFetch` | `rt:109` `requirePermission('leave.view')`; `leave.ts:74-106` → `authz.resolveScope(authUser,'leave.view','LeaveRequest')` (ADMIN/SUPER_ADMIN/IT = whole org; MANAGER = own + users in assigned dept/team; EMPLOYEE = own) | loading skeleton, error banner `[<status>] <text>` (L:131-132), silent refresh keeps old rows on error | Returns ALL rows in scope, `orderBy createdAt desc`, **no pagination/limit**; each row includes `user{id,fullName,employeeCode(UPPERCASE),avatarUrl}` (avatar unused by UI). `error` is cleared on next success. |
| LR-004 | /leaves | Auto-refresh every 20 s while tab visible (`maxAgeMs=10000` for periodic ticks) and immediately on tab re-focus/visibility | L:122-124; VI:1-87 | PG | GET `/api/v1/leaves` | as LR-003 | silent | Hook does not fire at mount (avoids double fetch); fires on `visibilitychange`/`focus` (throttled 1 s, VI:55-72). |
| LR-005 | /leaves | Page title "Đơn nghỉ phép" (CalendarDays icon) + subtitle "Xử lý đơn đang chờ, kiểm tra lịch nghỉ và theo dõi kết quả duyệt." | L:352-358 | PG | – | – | – | `h1` is a GSAP reveal target (`useSurfaceMotion`, LR-063). |
| LR-006 | /leaves | Stat card "Chờ xử lý" (count of PENDING in loaded list; `…` while loading) → sets `filterStatus='PENDING'`, clears `selectedDay`, clears selection | L:363 | PG | – | – | loading `…` | Counts are over the whole in-scope list, NOT the filtered view. Does not clear `searchQuery`/`focusedRequest`. |
| LR-007 | /leaves | Stat card "Đã duyệt" (count APPROVED) → `filterStatus='APPROVED'` | L:363 | PG | – | – | same | There is no stat card for "Từ chối"/"Đã hủy". |
| LR-008 | /leaves | Stat card "Tất cả đơn" (count total) → `filterStatus='ALL'` | L:363 | PG | – | – | same | – |
| LR-009 | /leaves | View toggle "Danh sách đơn" (`aria-pressed`) | L:366 | PG | – | – | – | Sets `leaveView='queue'`, clears day, filter→`PENDING`, clears selection. Does NOT hide an already-open calendar state other than by view. |
| LR-010 | /leaves | View toggle "Lịch nghỉ" (`aria-pressed`) | L:367 | PG | – | – | – | Sets `leaveView='calendar'`, filter→`ALL`, clears selection. |
| LR-011 | /leaves (calendar) | Calendar panel `aria-label="Lịch nghỉ phép"`, heading "Lịch nghỉ trong tháng", note "Số người đã duyệt · đơn chờ duyệt chưa phải lịch nghỉ chính thức." | LC:4-5; render gate L:369 | PG | – | – | rendered only when `leaveView==='calendar' && !loading` | Uses ALL loaded leaves (ignores search/status filters). |
| LR-012 | /leaves (calendar) | Month picker `<input type="month" aria-label="Tháng lịch nghỉ" min="1900-01" max="2099-12">` (label "Tháng") | LC:5; handler L:369 | PG | – | – | empty value ignored (`if (e.target.value)`) | Changing month clears selected day + selection. Default = current month in `Asia/Ho_Chi_Minh` (L:61). |
| LR-013 | /leaves (calendar) | Weekday header "T2 T3 T4 T5 T6 T7 CN" (Monday-first grid) | LC:6; LCL:5-10 | PG | – | – | invalid month → empty grid (regex `^(19|20)\d{2}-(0[1-9]|1[0-2])$`) | NB: the reports date-range popover is Sunday-first (`DRC:27`); the two calendars intentionally differ. |
| LR-014 | /leaves (calendar) | Day cell button (`aria-pressed` when selected) showing day number | LC:6 | PG | – | – | – | Click → `selectedDay=date`, `filterStatus='ALL'`, clears selection (L:369). Clicking the already-selected day does NOT toggle it off (use LR-017). |
| LR-015 | /leaves (calendar) | Day cell line "{n} đã duyệt" = number of distinct users with an APPROVED leave covering the day | LC:6; LCL:11-13 | PG | – | – | `user=null` rows ignored | Pure calendar-day inclusion: `startDate.slice(0,10) <= day <= endDate.slice(0,10)` (LCL:2-4). **No weekend/holiday/working-day logic.** |
| LR-016 | /leaves (calendar) | Day cell line "Có đơn chờ" when any PENDING leave overlaps the day | LC:6 | PG | – | – | – | PENDING is displayed but never counted in "đã duyệt". |
| LR-017 | /leaves | Day-filter banner "Đơn trong ngày {YYYY-MM-DD} · {n} người đã được duyệt nghỉ" + link-button "Bỏ lọc ngày" | L:370 | PG | – | – | shown iff `selectedDay` | Date printed raw `YYYY-MM-DD`. "Bỏ lọc ngày" clears day + selection but leaves filter at `ALL`. Day filter also applies to the table via `leavesOnDay([l], selectedDay)` (L:216). |
| LR-018 | /leaves | Notification-focus banner "Đang xem đơn được mở từ thông báo." + "Xem tất cả đơn" | L:371 | PG | – | – | shown iff `focusedRequest` | Clearing only resets state, not the URL query. |
| LR-019 | /leaves | Deep-link on mount `?request=<id>` → `focusedRequest=id`, `filterStatus='ALL'` | L:109-110 | PG | – | – | – | If id is not in the user's scope/list the table shows the "Chưa có đơn xin phép nào" empty state (see LR-026 note). |
| LR-020 | /leaves | In-page notification handler: on `notification-open-record` with pathname `/leaves` → set focus id from `?request=`, status `ALL`, clear search/day/selection | L:95-105 | PG | – | – | ignores non-string detail | Does not switch `leaveView` back to queue. |
| LR-021 | /leaves | Error banner (red) showing `error` string | L:372-376 | PG | – | – | error | Examples: `[403] {"error":"Forbidden: Missing required permission"}` (raw body), `Lỗi kết nối API`. |
| LR-022 | /leaves | Search input placeholder "Tìm tên, mã nhân viên..." | L:381-387 | PG | – | – | – | Case-insensitive substring on `user.fullName` or `user.employeeCode` (L:219-224); **NOT accent-insensitive** (differs from reports search `RR:16`). Typing clears selection. |
| LR-023 | /leaves | Status filter `<select>` (Filter icon) options "Tất cả trạng thái" / "Chờ duyệt" / "Đã duyệt" / "Từ chối" / "Đã hủy"; default **PENDING** | L:62,393-403 | PG | – | – | – | Changing clears selection. |
| LR-024 | /leaves | Loading skeleton table (5 rows, headers Nhân viên / Loại nghỉ / Thời gian / Lý do / Trạng thái / Thao tác) | L:408-463 | PG | – | – | loading | Marked `.animate-pulse` so motion hook skips it. |
| LR-025 | /leaves | Empty state with filters: title "Không tìm thấy đơn xin phép phù hợp", description "Không có kết quả nào khớp với bộ lọc hoặc từ khóa tìm kiếm đã chọn.", button "Xóa bộ lọc" | L:466-485 | PG | – | – | empty-filtered | Shown iff `searchQuery || filterStatus !== 'ALL'`. "Xóa bộ lọc" resets search + status→ALL only; it does NOT clear `selectedDay` or `focusedRequest`. |
| LR-026 | /leaves | Empty state without filters: title "Chưa có đơn xin phép nào", description "Hiện chưa có nhân viên nào gửi yêu cầu xin nghỉ phép trong hệ thống." | L:486-494 | PG | – | – | empty | Also (mis)shown when status=ALL, no search, but `selectedDay`/`focusedRequest` matches nothing. Illustration `/illustrations/SpaceCrate-Metal-H-L-Stone100.svg`. |
| LR-027 | /leaves | Table column headers: (checkbox) · "Nhân viên" · "Loại nghỉ" · "Thời gian" · "Lý do" · "Trạng thái" · "Thao tác" | L:501-521 | PG | – | – | – | No sort, no column filter, no pagination, no virtualisation. |
| LR-028 | /leaves | Header checkbox (title "Chọn tất cả đơn chờ duyệt đang hiển thị"): selects/deselects every PENDING row in the current filtered view; tri-state (`indeterminate`); disabled when no pending rows or `bulkProcessing` | L:231-261,503-513 | PG | – | – | disabled | Selects only rows currently visible (post search/status/day filter). |
| LR-029 | /leaves | Row checkbox (title `Chọn đơn của {fullName|'nhân viên'}`) — only for `status==='PENDING'`; other statuses render "—" | L:526-539 | PG | – | – | disabled while `bulkProcessing` or that row processing | Selection kept in `Set<string>`; survives polling refresh. |
| LR-030 | /leaves | Cell "Nhân viên": `fullName` (fallback "Không xác định") + employee code UPPERCASE | L:540-543 | PG | – | – | null user | Server already uppercases code (`leave.ts:93-99`). |
| LR-031 | /leaves | Cell "Loại nghỉ": `LEAVE_TYPES` map → "Nghỉ ốm" (SICK), "Nghỉ phép năm" (ANNUAL), "Nghỉ không lương" (UNPAID), "Khác" (OTHER); unknown → raw code | L:33-38,545 | PG | – | enum `SICK, ANNUAL, UNPAID, OTHER` (schema; `leave.ts:15`) | – | NotificationCenter uses a different label for OTHER: "Nghỉ khác" (`NotificationCenter.tsx:309`). |
| LR-032 | /leaves | Cell "Thời gian": two lines "Từ: {startDate.split('T')[0]}" / "Đến: {endDate.split('T')[0]}" | L:547-550 | PG | – | `startDate/endDate` are Prisma `@db.Date` (day only, UTC-midnight ISO) | – | Raw ISO `YYYY-MM-DD` (not `DD/MM/YYYY` like Reports). No day-count/duration shown. |
| LR-033 | /leaves | Cell "Lý do": text truncated at `max-w-[200px]` with full text in `title` tooltip | L:551-554 | PG | – | – | – | `reason` required non-empty on create (`leave.ts:18`), no max. |
| LR-034 | /leaves | Inline "Từ chối: {rejectReason}" (red, tooltip = full) shown only when `status==='REJECTED' && rejectReason` | L:555-559 | PG | – | – | – | – |
| LR-035 | /leaves | Cell "Trạng thái" pill via `LEAVE_STATUS`: "Chờ duyệt" (amber), "Đã duyệt" (emerald), "Từ chối" (red), "Đã hủy" (grey); unknown → raw status grey | L:40-45,561-565 | PG | – | enum `PENDING, APPROVED, REJECTED, CANCELLED` | – | – |
| LR-036 | /leaves | Row action button "Duyệt" (icon Check, `title="Duyệt"`), PENDING rows only; disabled while any row processing or bulk processing | L:572-579 | PG | – | (see LR-038) | disabled+opacity | Icon-only button (no text label). No `aria-label` besides title. |
| LR-037 | /leaves | Row action button "Từ chối" (icon X, `title="Từ chối"`) → opens single reject modal (LR-043) | L:580-587 | PG | – | – | disabled | – |
| LR-038 | /leaves | Single approve: ConfirmModal title "Xác nhận duyệt", message "Bạn có chắc chắn muốn duyệt đơn xin phép này?", buttons "Hủy"/"Xác nhận" (+ header X); then `PUT` status APPROVED | L:144-177; CM:1-137 | PG | PUT `/api/v1/leaves/:id/status` body `{status:'APPROVED'}` | `rt:111` `requirePermission('leave.approve')`; `leave.ts:108-169`: 404 if missing; `authz.canAccessResource(authUser,'leave.approve','LeaveRequest',id)` (permission + scope) else 403 `Forbidden`; **400 if `leave.userId === authUser.id`** ("Cannot approve or reject your own leave request"); 400 if `status!=='PENDING'` ("Can only update PENDING requests"); 400 invalid status; then `update` + `logAuditEvent LEAVE_APPROVE` (`leave.ts:151-162`) | processingId spinner text "Đang xử lý..." (L:569); toast | `ConfirmModal` has no Esc/backdrop close; its confirm button calls `onConfirm()` then `onCancel()` (CM:101-105). `isDestructive` false. |
| LR-039 | /leaves | Single approve — success: toast "Đã duyệt đơn thành công" (success); local row → APPROVED (no refetch); fire `leaves-updated` | L:167-169 | PG | – | – | – | Does NOT remove the id from `selectedIds` (a selected + individually-approved row stays counted in the bulk bar, see §11). |
| LR-040 | /leaves | Single approve — HTTP 400 or 409: toast "Đơn này đã được xử lý trước đó" (error) + refetch | L:158-163 | PG | – | – | error | **400 also covers: approving own request, invalid status, non-pending.** UI message is wrong for the own-request case. |
| LR-041 | /leaves | Single approve — other failure: toast shows server `error` text (English strings, e.g. "Forbidden", "Leave request not found") or "Failed to approve" | L:164-165,170-171 | PG | – | – | error | 403/404/500 messages are not localised. |
| LR-042 | /leaves | Single reject modal: title "Từ chối đơn xin phép"; field "Lý do từ chối *" `<textarea>` placeholder "Nhập lý do bắt buộc..."; buttons "Hủy" and "Từ chối" (shows "Đang xử lý..." while any processing) | L:654-688 | PG | – | – | – | Custom div overlay (z-[9999]); no Esc/backdrop-click close; not a `<dialog>`. |
| LR-043 | /leaves | Single reject validation: blank/whitespace → toast "Bắt buộc nhập lý do từ chối" (error), modal stays | L:179-183 | PG | – | server also requires non-empty `rejectReason` (`leave.ts:135-137`; whitespace-only passes server check) | – | Client sends the **untrimmed** reason (L:189). |
| LR-044 | /leaves | Single reject submit: `PUT` `{status:'REJECTED', rejectReason}` | L:187-190 | PG | PUT `/api/v1/leaves/:id/status` | same as LR-038; audit `LEAVE_REJECT` with `rejectReason` in metadata (`leave.ts:151-162`); stored `rejectReason` only when REJECTED else null (`leave.ts:147`) | processing | – |
| LR-045 | /leaves | Single reject — success: modal closes, toast "Đã từ chối đơn" (success), local row → REJECTED + `rejectReason`, fire `leaves-updated` | L:201-204 | PG | – | – | – | – |
| LR-046 | /leaves | Single reject — 400/409: modal closes, toast "Đơn này đã được xử lý trước đó", refetch | L:192-197 | PG | – | – | error | Same mislabel as LR-040. |
| LR-047 | /leaves | Single reject — other failure: toast server `error` or "Failed to reject" (modal stays open) | L:198-200,205-206 | PG | – | – | error | – |
| LR-048 | /leaves | Floating bulk bar (fixed bottom-center, z-[3000], max-w-2xl): badge number, text "Đã chọn {n} đơn chờ duyệt", link-button "Bỏ chọn", buttons "Duyệt ({n})" (emerald) and "Từ chối ({n})" (rose); both show "Đang xử lý..." while `bulkProcessing` | L:601-641 | PG | – | – | shown iff `selectedIds.size>0` | z-index 3000 equals `.u041-tabbar-wrapper` (mobile bottom tab bar, `tests/bottom-tab-bar.test.ts`): overlap risk on phones. "Bỏ chọn" disabled while processing. |
| LR-049 | /leaves | Bulk approve: ConfirmModal title "Xác nhận duyệt hàng loạt", message "Bạn có chắc chắn muốn duyệt {n} đơn xin phép đã chọn?" → `executeBulkDecision('APPROVED')` | L:263-275 | PG | – | – | – | – |
| LR-050 | /leaves | Bulk reject modal: header "Từ chối hàng loạt ({n} đơn)", warning "⚠️ Lưu ý: Lý do này sẽ áp dụng cho tất cả {n} đơn xin phép đã chọn.", field "Lý do từ chối chung *" placeholder "Nhập lý do bắt buộc áp dụng chung...", buttons "Hủy" and "Xác nhận từ chối ({n})" (disabled while empty/trimmed-empty or processing) | L:691-735 | PG | – | – | disabled | Here the Submit is disabled instead of a toast. Reason sent as typed (server trims, `leave.ts:290`). |
| LR-051 | /leaves | Bulk request `POST /leaves/bulk-decision` `{ids, status, rejectReason}` | L:277-295 | PG | POST `/api/v1/leaves/bulk-decision` | `rt:110` `requirePermission('leave.approve')`; `leave.ts:203-344`: re-checks `hasPermission` (208); `ids` non-empty array of strings (214-221); **max 50 unique ids → 400 "Maximum 50 leave requests can be processed at once"** (223-226); status ∈ APPROVED/REJECTED (228); REJECTED needs non-blank string reason (232); `resolveScope('leave.approve')` used in the `findMany` (237-252); per-id errors: not found/out of scope, **own request**, **not PENDING** (259-277); `updateMany` guarded by `status:'PENDING'` (283-292); re-read to detect concurrent handling (295-311); one aggregate `auditLog` row `LEAVE_BULK_APPROVED/REJECTED` with `{count, ids}` (314-326) | bulk processing flag | **UI has NO 50-item cap**: selecting >50 PENDING rows (header checkbox) makes the whole request fail with an English toast. Partial success is supported. |
| LR-052 | /leaves | Bulk result handling: updates local rows for `successIds` (status + rejectReason or undefined), fires `leaves-updated`, removes success ids from selection, closes bulk-reject modal | L:297-318,334 | PG | – | – | – | Failures stay selected. |
| LR-053 | /leaves | Bulk toasts: all ok → `Đã duyệt|từ chối thành công {n} đơn` (success); all failed → `Thất bại: {firstReason} ({k} đơn lỗi)` (error) + refetch; mixed → `Đã xử lý {a}/{b} đơn. {k} đơn lỗi (vui lòng kiểm tra lại)` (info) + refetch; request-level failure → server `error` or "Lỗi khi xử lý hàng loạt" / "Lỗi xử lý hàng loạt" (error) | L:322-337 | PG | – | per-id Vietnamese reasons from `leave.ts:262,267,272,309` ("Không tìm thấy hoặc không có quyền truy cập đơn này", "Không thể duyệt hoặc từ chối đơn xin phép của chính mình", "Đơn không ở trạng thái chờ duyệt hoặc đã được xử lý trước đó", "Đơn đã được xử lý trước đó bởi quản trị viên khác") | error/info | Only the FIRST failure reason is shown; the rest of the `errors[]` array is discarded. |
| LR-054 | /leaves | `leaves-updated` dispatched after any successful single/bulk decision | L:169,204,312 | PG | – | – | – | Consumers: LR-056/057/058. |
| LR-055 | /leaves | Selection clearing rules: cleared on search change, status change, stat-card click, view toggle, month change, day pick/unpick, banner links, notification event; NOT cleared on polling refresh or single approve/reject | L:101,363,366-370,385,395 | PG | – | – | – | Selection can therefore include ids that are no longer PENDING after another admin acts; the server then reports them per-id. |
| LR-056 | global | Operational-cache invalidation on `leaves-updated`: `invalidateOperationalCache('/leaves')` (drops every cached URL containing "/leaves") | OC:30-47,62-77 | – | – | – | – | Makes next `/leaves` fetch hit the network (also in-flight generation guard, tested by `operational-cache-real.test.ts`). |
| LR-057 | global | Pending-count badge in desktop SideRail on "Đơn nghỉ phép" (`u040-badge`), refreshed on mount (10 s age), on `leaves-updated` (age 0), every 60 s | LucianSideRail.tsx:112-153 (badge 229,251) | SideRail item roles `SUPER_ADMIN, ADMIN, MANAGER` | GET `/api/v1/leaves` | as LR-003 | silent errors | Badge = count of PENDING in the in-scope list. |
| LR-058 | global | Same badge on mobile BottomTabBar (`aria-label="{n} đơn nghỉ phép"`, caps display at "99+") only if the item is in the first 4 tabs | LucianBottomTabBar.tsx:41-72,113-134 | same | same | same | – | SUPER_ADMIN: item is 4th (visible); badge is not shown on the "Thêm" sheet item. Legacy `Sidebar.tsx` has an equivalent badge but is imported nowhere (§10). |
| LR-059 | global | NotificationCenter: for roles `SUPER_ADMIN, ADMIN, MANAGER, IT` each PENDING leave becomes a notice `leave_<id>` type `LEAVE_REQUEST`, title "{empName} nộp đơn xin phép", description "{leaveType}: {reason} ({start} đến {end})" | components/NotificationCenter.tsx:273-326 (type at :316) | role list at :273 | GET `/api/v1/leaves` | as LR-003 | silent | **The "notification" is synthesised client-side from the list; there is NO server notification row.** Read-state is persisted through `POST /notifications/web/read` with key `leave_<id>` (key regex `controllers/notifications.ts:9`). Click → LR-019/020. IT is included even though IT has no nav entry. |
| LR-060 | global | AlertAssistant rule: if any PENDING leave exists → alert card "{n} đơn xin phép" / "Có đơn nghỉ phép đang chờ quản lý phê duyệt", severity MEDIUM, click → `/leaves`; APPROVED leaves covering today exempt a user from the "late/absent" alerts | components/dashboard/AlertAssistant.tsx:138-160,324-336,376-387 | dashboard | GET `/api/v1/leaves`, GET `/api/v1/reports?date=<today>` | `leave.view` / `report.view` | silent | Same date rule: `startDate.split('T')[0] <= today <= endDate.split('T')[0]`, status APPROVED. |
| LR-061 | global | DashboardAnalyticsSection excludes users on APPROVED leave today from the "eligible employees" denominator (for the activity rings) | components/dashboard/DashboardAnalyticsSection.tsx:55-105 | dashboard | GET `/api/v1/leaves` (TTL 30 s) | `leave.view` | silent | Uses `l.userId` — the leaves API must keep returning `userId`. |
| LR-062 | global | Command palette action "Làm mới dữ liệu": clears whole operational cache + `refresh-data` + `leaves-updated` | LucianCommandPalette.tsx:152-160 | any authed user | – | – | toast "Đang làm mới dữ liệu toàn hệ thống..." | Triggers the leaves badge refetch only; the Leaves/Reports pages do not listen to `refresh-data`. |
| LR-063 | /leaves | Motion: `useSurfaceMotion(motionScope, !loading, 'leaves')` reveals `h1` + first 8 `tbody` rows once; polling never replays | L:342-348; hooks/useSurfaceMotion.ts:7-42 | – | – | – | – | Requires `<main data-fp-motion-scope>` and ignores `.animate-pulse` skeletons. Verified by `tests/workspace-motion.test.cjs`. |
| LR-064 | (backend contract) | Create leave (employee, mobile): `{type, startDate, endDate, reason}` | – (no web UI) | – | POST `/api/v1/leaves` | `rt:108` `leave.create`; `leave.ts:21-72`: zod enum type; dates parsable; `reason` ≥1 char; **`end >= start`**; **overlap check vs same user's PENDING or APPROVED** (409 "Leave request overlaps…"); status starts PENDING; no audit, no notification | – | No past-date, max-length, balance, half-day, holiday or weekend handling. |
| LR-065 | (backend contract) | Cancel leave (owner only, mobile): PENDING → CANCELLED | – (no web UI; status label "Đã hủy" exists in web) | – | POST `/api/v1/leaves/:id/cancel` | `rt:112` `leave.create`; `leave.ts:171-201`: owner only (403), PENDING only (400); no audit | – | Web admin cannot cancel/revoke an APPROVED leave. |

### 4B. Reports page (`/reports`) — shared chrome

| ID | Route/screen | Feature or action (exact label) | UI location | Frontend role gate | API call(s) | Backend role guard | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-066 | /reports | Auth bootstrap + read query (`date`, `tab=daily`, `report`); `dailyFilterDate` defaults to today (VN) | R:163-176 | PG | – | – | redirect | `dailyFilterDate` is `''` until this effect runs. |
| LR-067 | /reports | Page title "Báo cáo" (BarChart2) + subtitle "Xem tổng quan theo kỳ và nội dung nhân viên gửi. Đây là nơi tra cứu; kiểm tra công và lập lương tại Công & Lương." | R:326-335 | PG | – | – | – | – |
| LR-068 | /reports | Tab switch (LucianSlidingTabs): "Tổng quan hoạt động" / "Báo cáo công việc" (state only, URL not updated) | R:338-346; STAB | PG | – | – | – | Switching tabs mounts/unmounts content; summary fetch runs when tab = summary (R:242-247); daily fetch when tab = daily (R:296-301). |
| LR-069 | /reports | Visual guide trigger button "Xem hướng dẫn bằng hình ảnh" (BookOpen) → modal `<dialog>`; guide id = current tab (`summary` 7 steps / `daily` 3 steps); remounted per tab (`key={section}`) | R:349; RG:5-8; GV:27-68 | PG (not role-filtered) | – | – | closes on tab change | Dialog: header "FIELDPULSE · HƯỚNG DẪN TỪNG BƯỚC", title, sidebar `<select>` label "Các phần Báo cáo" (both guides), step nav buttons "01…", "PHẦN n / N", image "Ảnh minh họa thao tác" with toggle "Phóng to ảnh"/"Thu gọn ảnh", caption "Ảnh giao diện với tên và số liệu minh họa; không phải dữ liệu nhân viên thật.", numbered actions, "Kết quả cần kiểm tra", footer "Tải hướng dẫn (.html)", "Đóng, không tự hiện lại", "Trước", "Tiếp", last step "Đã hiểu, bắt đầu thao tác". Close X `aria-label="Đóng hướng dẫn báo cáo"`. Never auto-opens. |
| LR-070 | /reports | Context strip text: summary "Chọn kỳ → xem tổng quan → lọc trường hợp cần kiểm tra. Đối chiếu và lập lương tại Công & Lương." / daily "Đọc nội dung công việc nhân viên đã gửi. Tìm theo tên, mã hoặc nội dung báo cáo." | R:350-351 | PG | – | – | – | – |
| LR-071 | /reports | Link "Công & Lương tháng {N} →" → `/timesheets?month={fromDate.slice(0,7)}&tab=review` | R:352 | `canViewPayroll(role)` = `ACCOUNTANT, SUPER_ADMIN` (`lib/auth.ts:50-52`) | – | – | hidden otherwise | Month = month of `fromDate` (not `toDate`). ADMIN never sees it. |
| LR-072 | /reports | Notification-focus banner (daily tab only): "Đang xem báo cáo được mở từ thông báo." + "Xem tất cả báo cáo" | R:355 | PG | – | – | – | Clears only `focusedReport`. |
| LR-073 | /reports | In-page `notification-open-record` handler for pathname `/reports`: switch to daily tab, set `focusedReport`, clear daily search, set `dailyFilterDate` from `?date` or today | R:148-160 | PG | – | – | – | – |

### 4C. Reports → "Tổng quan hoạt động" (summary) tab

| ID | Route/screen | Feature or action (exact label) | UI location | Frontend role gate | API call(s) | Backend role guard | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-074 | reports/summary | Step label "1. Chọn kỳ báo cáo" | R:368 | PG | – | – | – | – |
| LR-075 | reports/summary | Period preset radio-group "Tuần này" / "Tuần trước" / "Tháng này" / "Tháng trước" / "Tùy chọn"; default `this_week` | R:115,370-381; PSEG | PG | – | – | – | Selecting a non-custom preset overwrites from/to via `reportPresetDates(preset, todayVN)` (R:250-257). "Tùy chọn" alone does not change dates. |
| LR-076 | reports/summary | Preset date math (Vietnam today): this_week = Monday→today; last_week = previous Mon→Sun; this_month = 1st→today; last_month = 1st→last day of prev month (leap-year safe); default {today,today} | RR:30-39 (+ R:88-96 `getTodayVN` via `Intl en-CA`, tz `Asia/Ho_Chi_Minh`) | PG | – | – | – | Covered by `tests/report-review.test.cjs`. Must not change. |
| LR-077 | reports/summary | Date-range popover trigger: calendar icon + "DD/MM/YYYY – DD/MM/YYYY" (`aria-haspopup="dialog"`, `aria-expanded`) | R:384-393; DRC:165-272 | PG | – | – | – | `maxDate = getTodayVN()` (future days disabled). |
| LR-078 | reports/summary | Popover `role="dialog" aria-label="Bộ chọn khoảng ngày"`: pills "Bắt đầu"/"Kết thúc" ("Chọn ngày" when empty), month title "Tháng N YYYY", nav buttons `aria-label` "Tháng trước"/"Tháng sau", weekday row "CN T2 T3 T4 T5 T6 T7" (Sunday-first), day grid (`aria-label=YYYY-MM-DD`, `aria-pressed` for ends), hover range preview, footer summary or "Nhấp để chọn khoảng ngày", button "Áp dụng" (disabled until a start is picked; only start → from=to=start) | DRC:181-272 | PG | – | – | – | Click logic: 1st click = start; 2nd click earlier than start swaps; 3rd click restarts (DRC:122-134). Outside `pointerdown` closes, **no Esc handler**. On "Áp dụng" the page sets `preset='custom'` (R:388-392). Output stays `YYYY-MM-DD` (API param format). |
| LR-079 | reports/summary | Step label "2. Xem theo" + group buttons "Nhân viên" / "Đội nhóm" / "Phòng ban"; default `user` | R:398-434 | PG | – | – | – | Changing re-fetches (effect deps R:247). |
| LR-080 | reports/summary | Refresh icon button (`aria-label="Làm mới báo cáo"`, `title="Lấy số liệu mới nhất"`, spinner while loading) → `fetchSummary(true)` | R:437-444 | PG | GET `…/summary?…&refresh=1` (bypasses client cache with `maxAge=0`) | `refresh=1/true` bypasses the server 45 s cache (`tsr:1064-1066`) | disabled while loading | Success toast "Đã làm mới dữ liệu báo cáo!" (R:229-231). |
| LR-081 | reports/summary | Excel export button "Xuất Excel toàn kỳ" / "Đang xuất…" (FileSpreadsheet) | R:447-454; handler R:262-273 | PG | – (client-side `exceljs`, lazy `import('exceljs')`) | – | disabled when exporting, loading, no data, or period mismatch | Toasts: "Xuất báo cáo Excel thành công!" / error text or "Lỗi khi xuất file Excel". Details in §8. |
| LR-082 | reports/summary | Fetch summary | R:196-239 | PG | GET `/api/v1/admin/reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD&groupBy=user|team|department[&refresh=1]` through `operationalFetch` (TTL 30 s) | `adm:66` `requirePermission('reports.view')`; `tsr:1025-1569`: `from`/`to` must match `^\d{4}-\d{2}-\d{2}$` (400 "Tham số from và to không hợp lệ (YYYY-MM-DD)"); from ≤ to; **to ≤ today (GMT+7)**; **range ≤ 62 days**; `groupBy` falls back to `user`; `userScope`/`attendanceScope`/`leaveScope` from `resolveScope(authUser,'reports.view',…)` (MANAGER = own + assigned dept/team users); optional `department`, `team` query filters exist server-side but **the page never sends them**; 45 s in-memory server cache keyed by org+user+range+groupBy | skeleton, error banner, request-id guard against stale responses (R:198,225,233-235) | Optional `department=<name>` / `team=<teamId>` params are an unused backend capability (CLARIFY). |
| LR-083 | reports/summary | Client-side validation before fetch: "Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc"; "Ngày bắt đầu không được lớn hơn ngày kết thúc"; "Ngày kết thúc không được vượt quá ngày hôm nay"; "Khoảng thời gian tối đa được chọn là 62 ngày" | R:181-194 | PG | – | mirrored by server (LR-082) | error banner, `summaryData=null` | Inclusive-day count `round((to-from)/86400000)+1 > 62` with `+07:00` midnight. Must match server. |
| LR-084 | reports/summary | Period-mismatch guard: response `meta.{from,to,groupBy}` must equal the selected range or throws "Dữ liệu chưa khớp kỳ đang chọn. Vui lòng tải lại."; skeleton while mismatched | R:227,259,492; RR:27-29 | PG | – | – | error | Prevents showing a stale cached period. |
| LR-085 | reports/summary | Info line "Kỳ đang xem: DD/MM/YYYY – DD/MM/YYYY · Theo nhân viên|đội nhóm|phòng ban" and right side "Đang tải số liệu…" or "Cập nhật lúc {meta.generatedAt in vi-VN, tz Asia/Ho_Chi_Minh}" | R:458 | PG | – | `meta.generatedAt` = server time of generation (cached payload keeps old time, `meta.cached:true`, `tsr:1069`) | – | "Cập nhật lúc" can be up to 45 s old even after a normal reload. |
| LR-086 | reports/summary | Error banner "Không thể tải báo cáo" + message + button "Thử lại" (calls `fetchSummary()` without refresh) | R:460-474 | PG | – | – | error | When `summaryError` is set nothing else of the tab renders (R:492). Errors shown: server `error` JSON text or `[status] statusText`. |
| LR-087 | reports/summary | Server notes banner "Lưu ý khi đọc báo cáo:" listing `summaryData.notes[]` (3 fixed strings: "Chưa trừ ngày lễ toàn quốc (chỉ tính Chủ nhật là ngày nghỉ).", "Ca làm qua đêm được tính theo ngày bắt đầu ca.", "Ngày hôm nay chưa kết thúc không tính vắng; ca đang mở tạm tính đến thời điểm hiện tại.") | R:477-489; `tsr:1546-1550` | PG | – | – | – | These statements document business rules (holidays NOT excluded). Must stay visible. |
| LR-088 | reports/summary | Loading state `LucianReportSkeleton` (4 KPI + chart + table skeleton) | R:492-493 | PG | – | – | loading | – |
| LR-089 | reports/summary | Empty state: title "Không có dữ liệu trong khoảng thời gian này", description "Từ ngày {from} đến {to} chưa ghi nhận dữ liệu chấm công hoặc nghỉ phép nào trong phạm vi quản lý của bạn.", button "Xem dữ liệu tháng này" (→ preset `this_month`) | R:494-514 | PG | – | – | empty (`breakdown.length===0`) | `EmptyState3D enable3D={false}`. Text asserts "phạm vi quản lý của bạn" (scope-aware). |
| LR-090 | reports/summary | KPI card "Tổng giờ làm việc": `overview.totalWorkHours` (vi-VN, max 1 decimal) + "giờ"; sub "Cần kiểm tra kết thúc ca: {forgotEndShiftDays} lần" | R:521-551 | PG | – | `tsr:1384-1418` | – | Sub-label uses "lần" while the table uses "ngày" for the same metric. |
| LR-091 | reports/summary | KPI card "Tỷ lệ đúng giờ": `{onTimeRate}%`; sub "Số lượt đi trễ: {lateCount} lượt" | R:554-581 | PG | – | `tsr:1404-1406`: `round((workDays − late)/workDays × 1000)/10`, `100` when `workDays=0` | – | – |
| LR-092 | reports/summary | KPI card "Tổng giờ tăng ca (OT)": hours + "giờ"; sub "Tăng ca ngoài khung giờ hành chính" | R:584-610 | PG | – | – | – | – |
| LR-093 | reports/summary | KPI card "Nghỉ phép & Vắng mặt": `{approvedLeaveDays} ngày phép`; sub "Vắng chưa có phép ghi nhận: {unauthorizedLeaveDays} ngày" | R:613-643 | PG | – | – | – | `approvedLeaveDays` only counts APPROVED requests (`tsr:1135`). |
| LR-094 | reports/summary | Review panel (ReportReviewTable): section `aria-label="Đối soát báo cáo"`; heading "Những mục cần xem trước"; text "{n} {unit} có số liệu cần đối soát trong kỳ." or "Chưa có mục nào cần đối soát theo dữ liệu của kỳ này." + " Kiểm tra tại Bảng công trước khi chốt kỳ."; `unit` = nhân viên / đội nhóm / phòng ban | RT:17-19,13-14 | PG | – | – | – | `reviewCount` = rows where `lateCount>0 || unauthorizedLeaveDays>0 || forgotEndShiftDays>0` (`RR:17-19`). |
| LR-095 | reports/summary | Button "Xem mục cần đối soát" → filter `review`, clears search, `scrollIntoView` the table | RT:16,19 | PG | – | – | – | `behavior:'auto'` (no smooth scroll). |
| LR-096 | reports/summary | Three shortcut cards (`aria-pressed`): "Kiểm tra kết thúc ca" (rows with `forgotEndShiftDays>0`), "Vắng chưa có phép ghi nhận" (`unauthorizedLeaveDays>0`), "Có lượt vào ca trễ" (`lateCount>0`), each "{count} {unit}"; footnote "Một {unit} có thể xuất hiện ở nhiều mục. Các dấu hiệu này cần kiểm tra, chưa phải kết luận vi phạm." | RT:15,20-24 | PG | – | – | – | Same filter keys as chips but different label wording ("Có lượt vào ca trễ" vs chip "Có lượt vào trễ"). |
| LR-097 | reports/summary | Detail panel header "Chi tiết theo {unit}" + live counter `role="status"` "{filtered}/{total} {unit}" | RT:27 | PG | – | – | – | – |
| LR-098 | reports/summary | Search input `aria-label="Tìm trong báo cáo tổng hợp"` placeholder "Tìm {unit}, mã hoặc phòng ban…" | RT:28 | PG | – | – | – | Accent-/case-/đ-insensitive (`reportSearchText`, `RR:16`) over `label + code + department`. |
| LR-099 | reports/summary | Sort select `aria-label="Sắp xếp báo cáo"` (label "Sắp xếp"): "Giờ làm nhiều nhất" (default, `totalWorkHours` desc), "Tên A–Z" (`localeCompare 'vi-VN'`), "Lượt vào trễ nhiều nhất" (`lateCount` desc); ties broken by name | RT:28; RR:20-26 | PG | – | – | – | Sorting never mutates the source array (test-covered). |
| LR-100 | reports/summary | Filter chips (see §3) and "Xóa bộ lọc" (appears when query or filter active) | RT:5,29 | PG | – | – | – | Filter semantics: `all`; `review` = needsReview; `late` = lateCount>0; `absence` = unauthorizedLeaveDays>0; `end` = forgotEndShiftDays>0 (`RR:24`). |
| LR-101 | reports/summary | Empty-filter state: "Không có kết quả phù hợp" / "Thử đổi từ khóa hoặc xóa bộ lọc. Tổng quan phía trên vẫn là số liệu toàn kỳ." / button "Hiện tất cả {unit}" | RT:31 | PG | – | – | empty-filtered | – |
| LR-102 | reports/summary | Table `<caption class=sr-only>` "Tổng hợp theo {unit}; các chỉ số dựa trên kỳ đã chọn". Columns: first col (unit title: Nhân viên/Đội nhóm/Phòng ban) · "Ngày công" · "Giờ làm" · "Tăng ca (giờ)" · "Cần đối soát / chi tiết" | RT:31 | PG | – | – | – | `min-w-[680px]` horizontal scroll. Numbers `toLocaleString('vi-VN',{maximumFractionDigits:1})`. |
| LR-103 | reports/summary | Row header cell: `row.label` + subline: user → `[code, department].join(' · ')`; team/department → "{memberCount ?? 0} thành viên" | RT:31 | PG | – | – | – | **Field names read: `key`, `label`, `code`, `department`, `memberCount`.** See §10/§11 contract warning (backend returns `id`, `name`, `employeeCode`). |
| LR-104 | reports/summary | Row "Cần đối soát / chi tiết" amber lines: "Kiểm tra kết thúc ca: {n} ngày" / "Vắng chưa có phép ghi nhận: {n} ngày" / "Vào ca trễ: {n} lượt"; if none "Chưa có mục cần đối soát" | RT:31 | PG | – | – | – | – |
| LR-105 | reports/summary | Row disclosure `<details>` summary "Xem đủ chỉ số": "Đúng giờ: {onTimeRate}%", "Nghỉ phép đã duyệt: {n} ngày", "Vào ca trễ: {n} lượt", "Kiểm tra kết thúc ca: {n} ngày", "Vắng chưa có phép ghi nhận: {n} ngày" | RT:31 | PG | – | – | – | – |
| LR-106 | reports/summary | Pagination: first 20 rows, button "Xem thêm {min(20, remaining)} {unit}" (+20 per click); resets to 20 on rows/query/filter/sort change | RT:12,32 | PG | – | – | – | Client-side only; the whole breakdown is already loaded. |
| LR-107 | reports/summary | Footnote "Bộ lọc chỉ thay đổi danh sách này. Xuất Excel lấy toàn bộ kỳ và cách phân nhóm đã chọn." | RT:33 | PG | – | – | – | Documents export scope (also in guide step 6). |
| LR-108 | reports/summary | Trend disclosure `<details>` summary "Xem xu hướng theo ngày" (closed by default); chart is mounted lazily on first open (`showTrends`) | R:647-648 | PG | – | – | – | Dynamic import of the Recharts chunk (`ssr:false`) with placeholder "Đang tải biểu đồ xu hướng…" (R:36-46). |
| LR-109 | reports/summary | Trend card: title "Biểu đồ xu hướng giờ làm việc & Tăng ca", sub "Tổng hợp toàn bộ nhân sự theo từng ngày trong giai đoạn từ {from} đến {to}", legend "Giờ làm việc" (blue) / "Tăng ca (OT)" (amber) | R:649-676 | PG | – | – | – | Hard-coded colors blue-500 / amber-500 (`R:668,672`; bars `#3b82f6`/`#f59e0b` `PT:111-124`). |
| LR-110 | reports/summary | Recharts `BarChart`: X axis day/month "DD/MM", Y axis unit "h", dashed grid, two bars `workHours` ("Giờ làm việc") and `overtimeHours` ("Tăng ca"), max bar 40, radius 4; custom tooltip: date DD/MM/YYYY, "Giờ làm việc: {h}h", "Tăng ca (OT): {h}h", "Số lượt trễ: {n}" | PT:40-127 | PG | data from LR-082 `dailyTrends[]` | `tsr:1203-1206,1540` | empty (PT:44-47): "Chưa có dữ liệu theo ngày" | `lateCount` appears **only** in the tooltip (no late bar). Not keyboard accessible; hover only. |

### 4D. Reports → "Báo cáo công việc" (daily) tab

| ID | Route/screen | Feature or action (exact label) | UI location | Frontend role gate | API call(s) | Backend role guard | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-111 | reports/daily | Load daily reports (silent when cached) | R:278-301 | PG | GET `/api/v1/reports` (no params) via `operationalFetch` | `rt:116` `requirePermission('report.view')`; `rep.ts:60-97`: `resolveScope(authUser,'report.view','DailyReport')`, **`limit` default 100 (max 500), `page` default 1, `orderBy date desc`**; includes `user{id,fullName,employeeCode,avatarUrl}`; response `{data:[…]}` | skeleton (6 cards), error banner, empty states | The page sends **no `limit`/`page`/`date`**, so only the newest 100 reports in scope are ever loaded; older ones are invisible even with "Tất cả ngày". Any server `date` param is ignored (`rep.ts` never reads it) although NotificationCenter/AlertAssistant send `?date=`. |
| LR-112 | reports/daily | Auto-refresh every 20 s while the daily tab is active and the tab is visible (maxAge 10 s on ticks) | R:304-308 | PG | GET `/api/v1/reports` | same | silent | Not polled when summary tab is open. |
| LR-113 | reports/daily | Status line `role="status"`: "Đang hiển thị {n} báo cáo ngày DD/MM/YYYY" or "Đang hiển thị {n} báo cáo trong tất cả ngày" | R:693 | PG | – | – | – | – |
| LR-114 | reports/daily | Button "Hôm nay" (`aria-pressed` when filter == today) | R:693 | PG | – | – | – | `getTodayVN()` (Asia/Ho_Chi_Minh). |
| LR-115 | reports/daily | Button "Tất cả ngày" (`aria-pressed` when no date) | R:693 | PG | – | – | – | – |
| LR-116 | reports/daily | Search input `aria-label="Tìm báo cáo công việc"` placeholder "Tìm tên, mã hoặc nội dung…" | R:712-718 | PG | – | – | – | Accent-insensitive match over `fullName + employeeCode + content` (R:314-317). |
| LR-117 | reports/daily | Native date input `aria-label="Lọc ngày báo cáo công việc"`, `max=today (VN)`, calendar icon | R:727-733 | PG | – | – | – | Filter is `r.date.startsWith(dailyFilterDate)` on the ISO date (R:313). |
| LR-118 | reports/daily | Button "Xóa bộ lọc" → clears date and search | R:735-740 | PG | – | – | – | Does not clear `focusedReport` (use LR-072 link). |
| LR-119 | reports/daily | Error banner showing `dailyError` | R:694-698 | PG | – | – | error | Raw `[status] body` text. |
| LR-120 | reports/daily | Skeleton grid (6 cards) while `dailyLoading` | R:744-766 | PG | – | – | loading | `dailyLoading` starts `false`, so one frame of the empty state can show before the effect starts loading. |
| LR-121 | reports/daily | Empty state (filtered): "Không tìm thấy báo cáo phù hợp" + 'Không có báo cáo nào khớp với ngày "{YYYY-MM-DD}" hoặc từ khóa tìm kiếm đã chọn.' + button "Xem tất cả báo cáo" (clears date+search) | R:777-796 | PG | – | – | empty | Date echoed raw ISO inside quotes. A stale `focusedReport` can still produce this state. |
| LR-122 | reports/daily | Empty state (no data): "Chưa có báo cáo nào" / "Hiện chưa có nhân sự nào gửi báo cáo công việc trên hệ thống." | R:797-803 | PG | – | – | empty | – |
| LR-123 | reports/daily | Report card: avatar initial, `fullName` (fallback "Không xác định"), code UPPERCASE or "Không có mã NV", date badge `DD/MM/YYYY` | R:809-830 | PG | – | – | – | Card hover border accent. |
| LR-124 | reports/daily | Report body (`whitespace-pre-wrap`, clamped to 5 lines) + toggle "Đọc báo cáo đầy đủ" / "Thu gọn báo cáo" (`aria-expanded`) shown when `content.length > 360` | R:98-101,832-834 | PG | – | – | – | Threshold is character count, not rendered height. |
| LR-125 | reports/daily | Card footer "Cập nhật: {updatedAt.toLocaleString('vi-VN')}" | R:836-838 | PG | – | – | – | Uses the **browser's** timezone (no `timeZone` option, unlike the summary tab). |
| LR-126 | (backend contract) | Daily report create/upsert (employee, mobile): one report per user per VN day; later submissions overwrite `content` | – | – | POST `/api/v1/reports` | `rt:115` `report.create`; `rep.ts:16-58`: `content` ≥1 char; date = today in Asia/Ho_Chi_Minh stored as `@db.Date`; `@@unique([userId,date])`; `imageUrls` column exists but is unused | – | `date` ISO is `YYYY-MM-DDT00:00:00.000Z`; the web slices/`startsWith` the first 10 chars. |
| LR-127 | global | NotificationCenter DAILY_REPORT notice for every returned report: title "{empName} đã nộp báo cáo ngày", description = first 70 chars of content (or "Đã hoàn thành báo cáo ngày"), `actionUrl=/reports?tab=daily&date=…&report=…` | NotificationCenter.tsx:277-278,331-364 | **not role-gated in the component** (fetch happens for any logged-in web role) | GET `/api/v1/reports?date=<today>` | `report.view` | silent (`.catch(()=>null)`) | The `date` query has no effect (see LR-111) → the notice list is built from the newest 100 reports, not only today's. |

### 4E. Summary computation rules (server) the UI displays — DO NOT change in a redesign

| ID | Route/screen | Feature or action | UI location | Frontend role gate | API call(s) | Backend role guard / source | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-128 | summary (server) | Population: users with legacy `User.role ∈ {USER, STAFF, ADMIN, SUPER_ADMIN}` within the viewer's scope; inactive users are NOT excluded for normal staff (excluded only in EXEMPT branch); optional `department`/`team` filters unused by UI | `tsr:1078-1089` | – | GET reports/summary | `reports.view` + `resolveScope(…,'User')` | – | `IT`, `MANAGER`, `ACCOUNTANT` role-string users are never reported on. Admins/SUPER_ADMIN appear in their own report. |
| LR-129 | summary (server) | Calendar-day loop `from..to` in `Asia/Ho_Chi_Minh`; shifts bucketed by shift **start** day (overnight shifts count on start day) | `tsr:1171-1200` | – | – | – | – | Note text LR-087. |
| LR-130 | summary (server) | NORMAL staff, day with **no attendance**: APPROVED leave → `approvedLeaveDays+1` (also on Sundays); else if not Sunday **and** day < today → `unauthorizedLeaveDays+1`; today is never "vắng" | `tsr:1336-1344` | – | – | – | – | Leave on a day that also has attendance does NOT add leave days (work is counted). |
| LR-131 | summary (server) | NORMAL staff, day **with** attendance: `calculateDayWorkMetrics`: late if first start > 08:15 and shift not starting ≥17:30; work hours = overlap with 08:00-11:30 and 13:00-17:30 (capped 8 h); OT = time after 17:30 (or whole shift if started ≥17:30); open shift past day or after 17:30 today (22:00 if status OVERTIME) → `isForgotEndShift`; `totalWorkDays+1` for any day with a shift | `wm:161-258`; `tsr:1346-1379` | – | – | – | – | `lateCount`, `forgotEndShiftDays`, hours rounded to 2 decimals; trends accumulate the same numbers. |
| LR-132 | summary (server) | EXEMPT users (`attendanceMode==='EXEMPT'`, read from the raw row even if `hideAttendanceMode`): skip inactive and pre-creation days; scheduled day-off (declared `ExemptDayOff` days, or default fallback to Sundays / seeded random days to reach 2 per month) → only OT counted; leave day → leave+1 (OT still counted); else **fixed 8.0 work hours and 1 work day** + OT after 17:30; past/today only (`dStr <= today`) | `tsr:1269-1330`; `wm:32-148` | – | – | – | – | EXEMPT never produce late / forgot-end / absent counts. |
| LR-133 | summary (server) | Overview = sum of per-user stats; rounding `round(x*100)/100`; `onTimeRate` rule (LR-091); `totalEmployees` and `totalWorkDays` also returned but unused by UI | `tsr:1384-1418` | – | – | – | – | – |
| LR-134 | summary (server) | Breakdown shape: `groupBy=user` → `{id,name,employeeCode,department,team,totalWorkDays,lateCount,totalWorkHours,totalOvertimeHours,approvedLeaveDays,unauthorizedLeaveDays,forgotEndShiftDays,onTimeRate}`; `team` → `{id,name,department,memberCount,…}` (users without team keyed by `dept_<id>` and named "Chưa phân đội"); `department` → `{id,name,memberCount,…}` ("Chưa phân bổ" fallback) | `tsr:1423-1538` | – | – | – | – | **Does not contain `key`, `label`, `code`** that the web reads (LR-103, §10 warning). `meta` has `totalRecords`/`days`/`cached`, not `totalCount` (web type). |
| LR-135 | summary (server) | Response cache: per `org_user_from_to_groupBy_department_team`, TTL 45 s, ≤100 entries FIFO; `meta.cached` flag; `refresh=1\|true` bypasses | `tsr:979-1023,1062-1071,1562` | – | – | – | – | Cache key includes user id, so scope differences never leak. |

### 4F. Exempt days (surfaced elsewhere in web; no leaves/reports UI)

| ID | Route/screen | Feature or action (exact label) | UI location | Frontend role gate | API call(s) | Backend role guard | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-136 | dashboard EmployeeDetailModal (not in leaves/reports) | Card "Ngày nghỉ linh hoạt" with badge "{used} / 2 ngày", month picker "Tháng:", "Chuẩn: {standardWorkDays} công" — only when `employee.attendanceMode==='EXEMPT' && !employee.hideAttendanceMode` | components/EmployeeDetailModal.tsx:265-320 | whoever can open the employee modal on `/` | GET `/api/v1/admin/users/:id/exempt-days?month=YYYY-MM` | `adm:80` `requirePermission('users.manage')`; `ex.ts:264-338` (org-bound `findUnique`, **no manager dept/team scope check**) | loading "Đang tải dữ liệu ngày nghỉ...", error text, 0-rows "Chưa chọn ngày nghỉ nào trong tháng này" | `standardWorkDays = daysInMonth − 2` (`wm:32-40`). |
| LR-137 | same | List "Ngày nghỉ đã chọn (n)": date `DD/MM/YYYY`, note, "Đặt bởi: {name|'Hệ thống'} lúc {time} {date}", delete icon (`title="Xóa ngày nghỉ"`) | EmployeeDetailModal.tsx:330-370 | same | DELETE `/api/v1/admin/users/:id/exempt-days/:date` | `adm:82` `users.manage`; `ex.ts:434-489` (404 if missing; audit `EXEMPT_DAY_OFF_ADMIN_DELETE`) | `confirm("Xác nhận xóa ngày nghỉ {date}?")` native; failure → `alert()` | Native `confirm`/`alert` dialogs. |
| LR-138 | same | "Ngày nghỉ bù tự động (n)" list with tag "Chủ nhật mặc định" (fallback days when fewer than 2 declared) | EmployeeDetailModal.tsx:372-390 | same | same GET | `ex.ts:297-310` via `isExemptScheduledDayOff` | – | The label says Sunday, but for the seeded-account branch (`automaticExemptSeed`: `username==='vongoccuong' && role==='IT'`) the fallback days are pseudo-random (`wm:4-6,87-95`). |
| LR-139 | same | Add form "+ Thêm ngày nghỉ (còn {n} ngày)" with date input (`min={month}-01`, `max={month}-31`), note input placeholder "Ghi chú (tùy chọn)", button "Thêm"; shown only while `usedCount < 2` | EmployeeDetailModal.tsx:392-425; submit 77-97 | same | POST `/api/v1/admin/users/:id/exempt-days` `{date,note}` | `adm:81` `users.manage`; `ex.ts:344-428`: valid real date, target must be EXEMPT, ≤2 days per month (400 message "Nhân viên đã đạt hạn mức tối đa 2 ngày nghỉ trong tháng …"), upsert, audit `EXEMPT_DAY_OFF_ADMIN_CREATE` | failure → `alert(err.message)` | Admin path has **no current/previous-month restriction**; employee self path does (below). |
| LR-140 | (mobile contract) | Employee self-service exempt days | – | – | GET `/api/v1/exempt-days/my?month=`; POST `/exempt-days/my`; DELETE `/exempt-days/my/:date` | `rt:120-122` (auth only, no `requirePermission`); `ex.ts:44-258`: must be EXEMPT, month must be current or previous (GMT+7), ≤2/month, audits `EXEMPT_DAY_OFF_CREATE/DELETE` | – | Not called by web. |

### 4G. Shared consumers of the same endpoints (must keep contract)

| ID | Route/screen | Feature or action | UI location | Frontend role gate | API call(s) | Backend role guard | States handled | Notes |
|---|---|---|---|---|---|---|---|---|
| LR-141 | dashboard | `LucianBarChart` week/month bars from summary `dailyTrends[].{date,workHours,lateCount}` | components/ui/LucianBarChart.tsx:132-150 | dashboard | GET `/api/v1/admin/reports/summary?from&to&groupBy=user` (TTL 30 s) | `reports.view` | silent | Reads `json.data || json` (tolerates wrapped). |
| LR-142 | dashboard | `DashboardAnalyticsSection` reads `overview.onTimeRate` from `reports/summary?groupBy=user` **with no from/to** | components/dashboard/DashboardAnalyticsSection.tsx:70-85 | dashboard | GET `/api/v1/admin/reports/summary?groupBy=user` | `tsr:1030-1033` → **400** because `from`/`to` are mandatory | silent | CLARIFY: this call always fails server-side as written (value never set). |

---

## 5. Forms & validation

| Form | Fields | Required / format | Client validation (quoted) | Server errors surfaced | Submit side effects |
|---|---|---|---|---|---|
| Single reject (leaves) `L:654-688` | `reason` textarea "Lý do từ chối *" | required, free text | `trim()` empty → toast "Bắt buộc nhập lý do từ chối" | any `error` JSON text (English) via toast; 400/409 → "Đơn này đã được xử lý trước đó" | `PUT /leaves/:id/status {status:'REJECTED',rejectReason}` (untrimmed) → local row update, `leaves-updated`, audit `LEAVE_REJECT` |
| Bulk reject (leaves) `L:691-735` | `reason` textarea "Lý do từ chối chung *" | required | submit button disabled while `!reason.trim()` | `error` text or per-id list collapsed to first reason (LR-053) | `POST /leaves/bulk-decision`; aggregate audit row |
| Single approve confirm | none (confirm only) | – | – | as above | `PUT … {status:'APPROVED'}` |
| Bulk approve confirm | none | – | – | – | `POST … {ids,status:'APPROVED'}` |
| Leaves search + status | text, select | – | – | – | none (client filter) |
| Leaves calendar month | `<input type=month>` | `1900-01…2099-12` | empty ignored | – | none |
| Reports period | preset radio + range popover | `from ≤ to ≤ today`, ≤ 62 days | four messages in LR-083 | server mirror messages: "Tham số from và to không hợp lệ (YYYY-MM-DD)", "Giá trị ngày không hợp lệ", "Ngày bắt đầu (from) phải trước hoặc bằng ngày kết thúc (to)", "Ngày kết thúc không được vượt quá ngày hôm nay", "Khoảng thời gian tối đa cho báo cáo là 62 ngày (khoảng 2 tháng)" (`tsr:1032-1055`) | refetch; no navigation |
| Reports group-by | 3 buttons | enum | – | invalid server value silently becomes `user` | refetch |
| Review table filters | text, select, chips | – | – | – | none |
| Daily filters | text, `<input type=date max=today>`, shortcut buttons | date `YYYY-MM-DD` | none | – | none |
| Exempt add (EmployeeDetailModal) | date (required), note (optional) | `date` valid YYYY-MM-DD within the viewed month (HTML min/max only) | `required` attribute | server messages shown with `alert()` | refetch list |
| Create leave (mobile contract) | type, startDate, endDate, reason | zod (`leave.ts:14-19`) | – | "Invalid start date format (YYYY-MM-DD)", "Invalid end date format (YYYY-MM-DD)", "Reason is required", "endDate must be greater than or equal to startDate", 409 overlap | creates PENDING row |

---

## 6. Tables & lists

| List | Columns | Sort | Filter/search | Pagination | Row actions | Bulk | Selection | Empty text |
|---|---|---|---|---|---|---|---|---|
| Leaves table `L:497-598` | (checkbox), Nhân viên (name + CODE), Loại nghỉ, Thời gian (Từ/Đến), Lý do (+ "Từ chối: …"), Trạng thái (pill), Thao tác | none in UI; server order `createdAt desc` | search (name/code), status select (default PENDING), stat-card shortcuts, calendar day, deep-link id | none (entire in-scope set) | icon buttons "Duyệt" / "Từ chối" for PENDING rows | floating bar buttons "Duyệt (n)" / "Từ chối (n)" (see LR-048) | per-row checkbox on PENDING, header tri-state, `Set<id>` | LR-025 / LR-026 |
| Leave calendar grid `LC:6` | 7 cols Monday-first; cell = day, "{n} đã duyệt", optional "Có đơn chờ" | – | month picker | – | click day → filter table | – | single day | invalid month → empty grid |
| Report review table `RT:31` | unit title, Ngày công, Giờ làm, Tăng ca (giờ), Cần đối soát / chi tiết (+ details) | select: hours desc / name A–Z / late desc | text + 5 chips + 3 shortcut cards | client "Xem thêm n …" (+20) | `<details>` "Xem đủ chỉ số" | – | – | "Không có kết quả phù hợp" |
| Daily report cards `R:807-841` | avatar/name/code/date badge, content, "Cập nhật:" | server `date desc` (fixed) | text, date, shortcuts, focused id | none (server cap 100) | expand/collapse content | – | – | LR-121 / LR-122 |
| Trend chart data `PT` | per day: date, workHours, overtimeHours, lateCount | chronological | – | – | tooltip hover | – | – | "Chưa có dữ liệu theo ngày" |

(Bulk button wording in the leaves bar is exactly "Duyệt ({n})" and "Từ chối ({n})" — see LR-048.)

---

## 7. Dialogs / drawers / modals / toasts / confirmations

| Trigger | Content | Actions | Destructive? | Undo? |
|---|---|---|---|---|
| Row "Duyệt" (L:144) | `ConfirmModal` "Xác nhận duyệt" / "Bạn có chắc chắn muốn duyệt đơn xin phép này?" | "Hủy", header X, "Xác nhận" | no (`isDestructive=false`) | none; final state cannot be reverted from the UI |
| Row "Từ chối" (L:581) | custom overlay "Từ chối đơn xin phép" | "Hủy", "Từ chối" | yes (visually red) | none |
| Bulk "Duyệt (n)" (L:263) | `ConfirmModal` "Xác nhận duyệt hàng loạt" | "Hủy", X, "Xác nhận" | no | none |
| Bulk "Từ chối (n)" (L:632) | custom overlay "Từ chối hàng loạt (n đơn)" + amber warning | "Hủy", "Xác nhận từ chối (n)" | yes | none |
| Report "Xem hướng dẫn bằng hình ảnh" (RG) | `<dialog>` visual guide (10 PNG steps, downloadable HTML) | prev/next, catalog select, zoom, close | no | – |
| Date range button (DRC) | popover `role=dialog` "Bộ chọn khoảng ngày" | "Áp dụng", month nav | no | – |
| Exempt delete | native `window.confirm("Xác nhận xóa ngày nghỉ {date}?")` | OK / Cancel | yes | none |
| Exempt add/delete failure | native `window.alert(message)` | – | – | – |
| Toasts (`useToast`, type success/error/info/loading) | see LR-039…053, LR-080, LR-081 | auto stacking | – | – |

None of the overlays implements Escape-to-close or focus trap except the guide `<dialog>` (native `showModal`, `onCancel`) and `ConfirmModal`'s X.

---

## 8. Import / export / upload / download / print / copy

| What | Trigger | Format / mechanism | Content | File name | Limits |
|---|---|---|---|---|---|
| Report summary Excel | "Xuất Excel toàn kỳ" `R:447-454` → `downloadPeriodSummaryExcel(summaryData)` `XL:374-575` | Client-side `exceljs` (dynamic import), `Blob` + `<a download>` | Sheet 1 `Tổng hợp {Nhân viên|Đội nhóm|Phòng ban}` (frozen header row): columns `STT`, `{group label}`, then user-mode `Mã NV`, `Phòng ban` or team/dept-mode `Số thành viên`, then `Số ngày công`, `Số lần trễ`, `Tỷ lệ đúng giờ (%)`, `Tổng giờ làm (h)`, `Giờ tăng ca (h)`, `Nghỉ phép`, `Vắng không phép`, `Quên kết ca`. Sheet 2 `Biểu đồ theo ngày` (only if `dailyTrends` non-empty): `STT`, `Ngày` (DD/MM/YYYY), `Tổng giờ làm (h)`, `Giờ tăng ca (h)`, `Số lượt trễ`. Hours `toFixed(2)`; `numFmt '#,##0.00'` from column 5 on; header fill `1E3A8A`, Segoe UI; zebra rows; `workbook.creator='Tracking System'` | `Bao_Cao_{Nhân viên|Đội nhóm|Phòng ban}_{from}_den_{to}.xlsx` (Vietnamese group label, with diacritics/spaces, e.g. `Bao_Cao_Nhân viên_2026-10-26_den_2026-10-29.xlsx`) | Exports the **whole** breakdown of the selected period/group, ignoring the table's search/filter/sort (stated in UI and guide). Enabled only when data matches the selected period. |
| Offline visual guide | Footer "Tải hướng dẫn (.html)" in guide dialog | static file `/reports-guide/huong-dan-bao-cao.html` (10 base64 PNGs, tested) | – | `huong-dan-bao-cao.html` | – |
| Leaves export / import / print | **none exist** | – | – | – | – |
| Daily reports export / copy | **none exist** (only on-screen expand) | – | – | – | – |
| Copy-to-clipboard | none in this area | – | – | – | – |

Note: the row mapping in the exporter reads `item.label`, `item.code`, `item.department`, `item.memberCount` (`XL:447-466`) — same `key/label/code` field contract that the backend does not return (LR-134).

---

## 9. Role view

Backend permission model: SUPER_ADMIN and IT bypass `hasPermission` (`authz:44`); other roles need `RolePermission` rows. Seed evidence (effective grants are DB data — CLARIFY): `scripts/seed-leave-report-permissions.ts` and `scripts/assign-leave-report-permissions.sql` grant `leave.create, leave.view, leave.approve, report.create, report.view` to SUPER_ADMIN, ADMIN, MANAGER and `leave.create, leave.view, report.create, report.view` to EMPLOYEE; `scripts/seed-and-backfill.js:28,69` grants `reports.view` to ADMIN and MANAGER. No script found granting any of these to ACCOUNTANT.

**Web access:** `app/login/page.tsx:104` and `lib/auth.ts:35` only admit `ADMIN, IT, SUPER_ADMIN, ACCOUNTANT`. `MANAGER` and `EMPLOYEE` get the error "Bạn không có quyền truy cập FieldPulse Admin" and no token is stored (`setToken` is called after the check). `app/help/page.tsx:54-55` states the same ("bị từ chối khi đăng nhập Cổng Web-Admin").

| Role | Sees nav/palette items "Đơn nghỉ phép" & "Báo cáo" | Can open `/leaves` & `/reports` (URL) | `GET /leaves` (list) scope | Approve/reject (single/bulk) | Summary report (`reports.view`) | Daily reports (`report.view`) | Notes / mismatches |
|---|---|---|---|---|---|---|---|
| SUPER_ADMIN | Yes (both). Mobile: "Báo cáo" only under "Thêm" | Yes | whole organization | Yes (auto-permission, org scope); never own request | Yes, whole org | Yes, whole org | Also sees "Công & Lương tháng N →" link on Reports. |
| ADMIN | Yes (both) | Yes | whole organization | Yes if DB grants `leave.approve` (seed: yes); never own request | Yes if DB grants `reports.view` (seed: yes), whole org | Yes if `report.view` (seed: yes) | No "Công & Lương" link (`canViewPayroll` excludes ADMIN). |
| MANAGER | Declared in nav/palette/NotificationCenter, **but cannot log into web** (login rejects, `isAuthenticated()` false) → effectively unreachable | Blocked at login | (backend, for mobile/other clients) own + users whose `departmentId ∈ assigned depts` OR `teamId ∈ assigned teams` (from `ManagerAssignment`); no assignment → own only (`authz:76-136`) | Backend: yes within same scope + permission (`canAccessResource`); bulk uses the same scope; never own request | Backend: scope-limited | Backend: scope-limited | **Mismatch:** web code carries MANAGER gating that nothing can exercise. |
| ACCOUNTANT | No (nav hidden) | Page renders for direct URL (no page gate) but API returns 403 unless DB grants; `leave`/`report` perms not seeded → expect error banner `[403] …` | – | – | `reports.view` not seeded | `report.view` not seeded; NotificationCenter still fetches `/reports` for them | Gets "Công & Lương tháng N →" link if they ever reach Reports. |
| IT | No nav/palette entry (roles list omits IT) | Yes by direct URL / notification click; **fully functional** | whole organization (`authz:71`) | **Yes — IT passes every permission and org scope, so IT can approve/reject by URL or via the notification click** | Yes, whole org | Yes, whole org | NotificationCenter explicitly includes IT in `canManageLeaves` (`NotificationCenter.tsx:273`) → IT receives LEAVE_REQUEST notices. Frontend hides what backend allows. Summary population still excludes users whose legacy role is IT. |
| EMPLOYEE | No | Blocked at web login | own only | No (`leave.approve` not granted; also cannot approve own) | Not seeded | own only | Creates leaves/reports and cancels own PENDING via mobile (`leave.create`/`report.create`). |
| Developer flag | no effect on these routes (`DeveloperRouteBoundary` protects only `/dev`, `/system-health`, `/sessions`) | – | – | – | – | – | `tests/developer-route-guard.test.ts:20` asserts `/reports` is a normal product route. |

Further role-related facts:
- Self-approval is blocked server-side for everyone (single `leave.ts:127-129`, bulk `:266-269`); the web UI still renders Duyệt/Từ chối on the viewer's own PENDING rows (ADMIN/SUPER_ADMIN/IT can have their own requests in the org-wide list) and then shows the misleading toast "Đơn này đã được xử lý trước đó".
- Exempt-day admin endpoints require `users.manage` and only the organization boundary — a user with that permission can edit any org user regardless of manager scope (`ex.ts:274,354,443`).
- Audit trail visibility for leave actions: `LEAVE_APPROVE/REJECT/BULK_*` are in `BUSINESS_ACTIONS` shown to ADMIN, SUPER_ADMIN, IT (`controllers/audit.ts:9-19`).

---

## 10. Hidden / conditional / legacy

| Item | Evidence | Status |
|---|---|---|
| `components/Sidebar.tsx` (has its own leaves badge + `leaves-updated` listener + 60 s poll) | imported nowhere (grep of `src` and `tests`); `AppShell.tsx` uses `LucianSideRail` | Dead/legacy component, still contains the `navItems` roles for Leaves/Reports. Not decided removable. |
| `components/AuthGuard.tsx` | imported nowhere | Dead/legacy; its `isAuthenticated()` role list also excludes MANAGER. |
| `LucianBarChart.tsx`, `kpiTargets.ts` | not used by leaves/reports | Dashboard-only; consume the same summary endpoint (LR-141/142). |
| `tableBodyRef` (`L:342`), `userInfo.role` (`L:63`), `LeaveRequest.createdAt`, `user.avatarUrl` | declared/returned, not rendered | Unused data/refs. |
| `PeriodReportSummaryData.meta.totalCount`, `overview.*` extras (`totalWorkDays`, `totalEmployees`) | web type vs server (`meta.totalRecords`) | Unused fields. |
| Backend query params `department`, `team` on summary | `tsr:1028,1084-1089` | Capability with no UI. |
| Backend `page`/`limit` on `GET /reports`; `date` param ignored | `rep.ts:68-70` | No UI for paging. |
| `imageUrls` on DailyReport | schema | Not rendered anywhere. |
| `refresh-data` event | dispatched at `LucianCommandPalette.tsx:156`, no listener | Dead event. |
| Cancel endpoint `/leaves/:id/cancel`, create `/leaves`, daily-report create, exempt self endpoints | routes | Mobile-only; web only displays the results ("Đã hủy" status). |
| `ReportContent` expand toggle only if `content.length > 360` | `R:100` | Conditional UI. |
| `LucianDateRangeCalendar` hover preview only while one end chosen | `DRC:235-239` | Conditional. |
| Guide step images use `roles` filtering only in `getPayrollGuides` — Reports guide passes all guides unfiltered | `GV:14-16` vs `RG:7` | Not role-aware. |
| `NEXT_PUBLIC_API_URL` | `L:15`, `R:52` | Only env var; default `http://localhost:4000`. |
| `localStorage` | none in leaves/reports (SideRail stores `fp_siderail_expanded`, theme in palette) | – |
| Keyboard shortcuts | Ctrl/Cmd+K palette (global); ←/→/Home/End on tabs; ←/→/↑/↓/Home/End on period segmented | – |
| Responsive-only variants | leaves table `overflow-x-auto`; review table `min-w-[680px]`; BottomTabBar badge only when item in first 4 tabs; bulk bar `w-[95%] max-w-2xl` overlaps tab bar (z 3000) | – |
| **Contract warning (source-level)** | Web reads `breakdown[].{key,label,code}` (`RT:31`, `RR:12,23,25`, `XL:447-466`, `R:225-227`) but `getPeriodReportSummary` emits `{id,name,employeeCode,…}` (`tsr:1428-1442,1464,1511`) and no test covers the payload. If this is real, row titles render blank and `filterReportRows` sort fallback `a.label.localeCompare` throws on equal-hours ties. **Not runtime-verified.** | CLARIFY #1 |

---

## 11. Business-logic touchpoints (redesign must not change)

1. **Leave status machine** (all server-enforced): `PENDING → APPROVED | REJECTED` (admin/manager, single or bulk, with scope + `leave.approve`, never own); `PENDING → CANCELLED` (owner only, mobile); `APPROVED/REJECTED/CANCELLED` terminal — no revoke/edit/reopen anywhere. `rejectReason` is stored only for REJECTED (`leave.ts:147,290`) and cleared otherwise.
2. **Who may approve which leave:** needs permission `leave.approve` AND the leave to be inside the approver's scope — ADMIN/SUPER_ADMIN/IT: whole org; MANAGER: leaves of users in departments/teams assigned through `ManagerAssignment` (own leaves are in scope for reading but cannot be decided); EMPLOYEE: none. Same scope drives `GET /leaves`, the pending badge, the calendar, the notification feed and the dashboard alert (they all read `/leaves`). Organization boundary always enforced.
3. **No leave balance / quota / half-day / working-day logic exists** in leaves: request length is an inclusive calendar-day range (`startDate..endDate` as `@db.Date`), overlap check only blocks PENDING/APPROVED overlaps of the same user (`leave.ts:40-53`). The task's "balances" and "half-days" are **not features of this codebase** (schema has no such fields). Do not invent them in the redesign.
4. **Calendar rules** (`LCL`): a leave covers a day when `startDate.slice(0,10) <= day <= endDate.slice(0,10)`; "đã duyệt" counts distinct approved users (not requests), pending shown separately; Monday-first grid; month regex `19xx|20xx`; default month = current month in `Asia/Ho_Chi_Minh`. Covered by `tests/workspace-ux.test.cjs`.
5. **Approved-leave effect on other screens:** reports count APPROVED leave per day (LR-130/132); dashboard alerts/rings treat APPROVED leave covering today as "not absent" (LR-060/061); PENDING is never an absence excuse (UI copy repeats this: "đơn chờ duyệt chưa phải lịch nghỉ chính thức").
6. **Notifications:** none are created server-side when a leave is created, approved, rejected, bulk-decided or cancelled (`leave.ts` has no `notification`/push/socket calls; `services/notification.ts` is not imported by it). The only "notification" is the web NotificationCenter synthesising `leave_<id>` from PENDING rows (client-side) and persisted read-state keys. The employee is not notified of the decision (contrary to the wording of `content/adminGuide.ts:367,371` "phản hồi minh bạch lại cho nhân viên" and "nhân viên được miễn trừ cảnh báo" which describe UI effects only) — CLARIFY.
7. **Audit:** single decision → `LEAVE_APPROVE`/`LEAVE_REJECT` per request with `{status,targetUserId,leaveType,rejectReason}`; bulk → one aggregate `LEAVE_BULK_APPROVED/REJECTED` row `{count,ids}` (no per-request rows); create/cancel not audited.
8. **Bulk limits & atomicity:** ≤50 unique ids per request (server) — UI has no cap; per-id error reasons; concurrent handling detected by `status:'PENDING'` guard and re-read.
9. **Date/period rules in Reports (UI + server must agree):** today = Asia/Ho_Chi_Minh; max 62 inclusive days; `to ≤ today`; presets per `reportPresetDates`; response must echo `meta.from/to/groupBy` or the UI refuses it; export is only enabled when the response matches the selection.
10. **Work-metric definitions behind the cards** (`wm:161-258`): working windows 08:00-11:30 and 13:00-17:30 (8 h/day max), late > 08:15 (OT shifts starting ≥17:30 never late), OT after 17:30 (cap 22:00 for status OVERTIME on open shift), forgot-end = open shift on a past day or after 17:30 today, Sunday = rest day, **national holidays not excluded** (note shown in UI), EXEMPT = fixed 8 h per working day with 2 days off per month (declared or defaulted), EXEMPT standard days = days in month − 2.
11. **Labels that carry meaning:** "Vắng chưa có phép ghi nhận" (never "vắng không phép" in the UI; Excel header says "Vắng không phép"), "Cần kiểm tra kết thúc ca" ("lần" on card, "ngày" in table; Excel "Quên kết ca"), "Cần đối soát" — copy repeatedly states these are signals, "chưa phải kết luận vi phạm". Keep wording semantics.
12. **Privacy rules:** employee codes are uppercased server-side; users with `hideAttendanceMode` have `attendanceMode/attendanceExemptNote` stripped from API output (`sanitizeUser.ts`) yet are still computed as EXEMPT; the exempt card is hidden in the modal when `hideAttendanceMode` is true (`EmployeeDetailModal.tsx:265`).
13. **Data window:** `GET /leaves` is unbounded (all history); `GET /reports` is capped to 100 newest (server) — "Tất cả ngày" on the daily tab therefore means "all of the newest 100".
14. **Caching:** web cache TTL 30 s (10 s on periodic polls, 0 on explicit refresh), server summary cache 45 s keyed per viewer; `leaves-updated` is the only invalidation hook for leaves.
15. **Selection integrity quirk:** a PENDING row that is selected and then decided individually remains in `selectedIds`, so the bulk bar count can over-state; the server rejects such ids per-id (not PENDING).
16. **Error-message mapping quirk:** HTTP 400 and 409 are both shown as "Đơn này đã được xử lý trước đó", including the own-request 400.

---

## 12. CLARIFY list

| # | Question |
|---|---|
| 1 | **Report row contract:** the web reads `breakdown[].key/label/code` but the API sends `id/name/employeeCode`. Is there a transform I missed, or is the review table/Excel currently broken for real data? Which side is authoritative before the redesign? |
| 2 | MANAGER cannot log into web (`login/page.tsx:104`) yet the nav, palette, NotificationCenter and backend scope all model MANAGER approval. Should MANAGER web access be (re)enabled, or should the redesign drop MANAGER-specific UI? (Manager scoping is only reachable via other clients today.) |
| 3 | IT passes every backend permission and org scope, so IT can approve/reject leaves by URL/notification click although nav hides the pages. Intended? Should the redesign expose or block it? |
| 4 | Effective DB grants: are `leave.view/leave.approve/report.view/reports.view` really granted to ADMIN and MANAGER, and denied to ACCOUNTANT? (Only seed scripts were readable.) |
| 5 | Should employees be notified (push/in-app) when a leave is approved/rejected? Today nothing is sent; docs imply feedback to the employee. |
| 6 | 400 vs 409 both map to "đã được xử lý trước đó" — should "cannot approve own request" get its own message, and should own PENDING rows hide the action buttons? |
| 7 | UI lets users select >50 pending rows although the server rejects >50 per bulk call. Cap in UI, chunk requests, or leave as is? |
| 8 | No leave balance, half-day or working-day counting exists. Is that intentional, or is any of it expected in the redesign? (None was found in schema/API/UI.) |
| 9 | Leave periods are shown as raw `YYYY-MM-DD`, Reports use `DD/MM/YYYY`. Keep both formats? |
| 10 | Daily reports tab silently shows only the newest 100 reports (no paging, `date` param ignored by server). Intended limit? Should the redesign add paging/server date filter? |
| 11 | `DashboardAnalyticsSection` calls `reports/summary?groupBy=user` with no `from/to` → server returns 400, so on-time rate never loads. Known? |
| 12 | Summary population excludes users whose legacy `role` is IT/MANAGER/ACCOUNTANT and includes inactive normal staff and pre-creation days for NORMAL users (absences before the account existed would count). Is this intended? |
| 13 | Summary supports `department`/`team` filters server-side with no UI. Planned filters for the redesign? |
| 14 | "Nghỉ phép & Vắng mặt" sums APPROVED leave days including Sundays (when no attendance). Intended given the note "chỉ tính Chủ nhật là ngày nghỉ"? |
| 15 | `Cập nhật:` on daily cards uses the browser timezone while the summary uses Asia/Ho_Chi_Minh. Should all times be forced to VN? |
| 16 | Exempt-day admin endpoints (`users.manage`) ignore manager scope; and `exempt-api-security.test.ts` still references a permission `attendance.exempt.manage` that the routes no longer use. Which is current? |
| 17 | Automatic exempt fallback days are pseudo-random for one hard-coded seed account (`automaticExemptSeed`, username `vongoccuong` & role IT) but the UI always labels them "Chủ nhật mặc định". Intended special case? |
| 18 | Mobile bottom bar: for SUPER_ADMIN "Báo cáo" falls into "Thêm" and the pending badge shows only on the primary tab. Acceptable? |
| 19 | The bulk action bar (z-3000, bottom-6) collides with the mobile tab bar (z-3000). Known layout issue? |
| 20 | Export file name contains Vietnamese diacritics and a space (`Bao_Cao_Nhân viên_…`). Is the non-ASCII/space name intentional for downstream tools? |
| 21 | Admin guide copy (`adminGuide.ts` §8) names buttons "Duyệt đã chọn"/"Từ chối đã chọn" and menu "Xin phép"; UI uses "Duyệt (n)"/"Từ chối (n)" and "Đơn nghỉ phép". Update docs or UI? |

(21 CLARIFY items.)

---

## 13. Test coverage found

| Test file | What it asserts for this area |
|---|---|
| `apps/web-admin/tests/report-review.test.cjs` | `filterReportRows` (accent-free search, filters, no duplicates, no mutation), `needsReportReview`, `matchesReportPeriod`, `reportPresetDates` (this/last week/month incl. leap year), `readReportSummary` flat vs wrapped payload. Uses the `key/label/code` row shape (not the API's). |
| `apps/web-admin/tests/report-guide.test.cjs` | 2 guides / 10 steps, each ≥3 actions, PNG files exist with declared sizes, offline HTML has 10 embedded images, key phrases present, `ReportGuide` props (catalogLabel, downloadHref, closeLabel, key), `reports/page.tsx` contains `<ReportGuide section={activeTab} />` and `readReportSummary(json)`. |
| `apps/web-admin/tests/workspace-ux.test.cjs` | `calendarDays` (boundaries, leap years, invalid input, Monday-first), `approvedPeople` (distinct, excludes unapproved/cancelled, null user safe), `leavesOnDay` inclusive across months; `WORKSPACE_HELP` contains `/leaves` and `/reports` entries. |
| `apps/web-admin/tests/operational-cache-real.test.ts` | Cache TTL/dedup and that an in-flight `/leaves` fetch started before `invalidateOperationalCache('/leaves…')` is not cached. |
| `apps/web-admin/tests/notification-feed.test.cjs` | `LEAVE_REQUEST` → group `action`, `DAILY_REPORT` → `activity`, dedup/100-item bound. |
| `apps/web-admin/tests/workspace-motion.test.cjs` | `useSurfaceMotion(...,'reports')` does not replay on polling/re-render. |
| `apps/web-admin/tests/developer-route-guard.test.ts` | `/reports` stays a normal product route. |
| `apps/api-server/tests/leave-report.test.ts` | create: `endDate<startDate` rejected, overlap rejected, valid create; daily report upsert in Asia/Ho_Chi_Minh; `getLeaves` calls `resolveScope` for EMPLOYEE/MANAGER/ADMIN; `updateLeaveStatus`: own request rejected, non-PENDING rejected, REJECTED without reason rejected, REJECTED with reason allowed; `cancelLeave`: non-owner, non-PENDING, success. |
| `apps/api-server/tests/exempt-api-security.test.ts`, `exempt-attendance-system.test.ts`, `it-monthly-allocation.test.ts` | Exempt permission/validation/monthly allocation rules (not the HTTP routes used by the modal). |

**NOT covered anywhere found:**
- `app/leaves/page.tsx` and `app/reports/page.tsx` themselves (no component/E2E tests): approve/reject flows, bulk bar, filters, deep links, polling, toasts, error mapping.
- `POST /leaves/bulk-decision` (no test mentions `bulkUpdateLeaveStatus` or `bulk-decision`): 50-item cap, per-id errors, scope behaviour, concurrency.
- Manager scoping of `PUT /leaves/:id/status` and bulk (only `resolveScope` call-through for `getLeaves`).
- `GET /admin/reports/summary` (no API test): date validation, 62-day cap, scope, EXEMPT handling, cache, **response shape vs the web's `ReportRow`**.
- `ReportReviewTable`, `PeriodTrendsBarChart`, `LeaveCalendar` rendering, Excel export content/file name, `LucianPeriodSegmented`/`LucianDateRangeCalendar` behaviours.
- Role gating of `/leaves` and `/reports` (frontend has none), IT access, and web login denial for MANAGER/EMPLOYEE.
- The web `npm test` script (`package.json:12`) does not even run the `.cjs` report/leave tests listed above; they must be run separately.
