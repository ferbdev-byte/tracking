# 04 — Công việc, nghỉ phép (+ duyệt), báo cáo ngày, Đội, danh bạ (mảng 03, prefix `MW`)

Ngày: 2026-11-03 · Nhánh `feat/calm-enterprise-redesign` · không commit.
Phạm vi file: `src/screens/{TasksScreen,TaskDetailScreen,LeaveScreen,ReportScreen,ManagerDashboardScreen,StaffScreen}.tsx`, `src/services/TaskQueue.ts` (chỉ phần lỗi đã quyết + nguồn dữ liệu danh sách), `src/components/DatePickerModal.tsx`, test mới `tests/mobile-work-team.test.cjs`.
Căn cứ: `parity/03-work-leave-manager.md`, `prototype/coverage-03-work-leave-manager.md`, artboard `MobileTasks/TaskDetail/Leave/Report/Team`, `MOBILE-TARGET-IA.md` §5, `01-FOUNDATION.md`, `00-BACKEND.md`.

## 1. Bảng ID

Test: `wt` = `tests/mobile-work-team.test.cjs` (mới), `fd` = `tests/mobile-foundation.test.cjs`, `api` = test backend sẵn có.

| ID | Trạng thái | Chỗ trong code mới | Test | Ghi chú |
|---|---|---|---|---|
| MW-001 | GIỮ | Tab `TasksTab` (nền) → `TasksScreen` tiêu đề "Công việc" | fd | |
| MW-002 | GIỮ (đổi theo §5.1 ở nền) | `ManagerDashboardScreen` header "Đội" | fd, wt | MANAGER/ADMIN/SUPER_ADMIN/IT |
| MW-003 | GIỮ — ngoài phạm vi file | `HomeDashboard` (nhóm Hôm nay) → route `LeaveScreen` | fd (route có) | Không đụng |
| MW-004 | GIỮ — ngoài phạm vi file | `HomeDashboard` → `ReportScreen` | fd | Không đụng |
| MW-005 | GIỮ — ngoài phạm vi file | `HomeDashboard` → `StaffScreen` (nay đọc đúng dữ liệu) | fd, wt | |
| MW-006 | THÊM (§5.1) — xong | Đội › thẻ lối tắt "Duyệt nghỉ phép (n chờ duyệt)" → `LeaveScreen {tab:'approve'}`, "Nghỉ phép của tôi" → `{tab:'mine'}`, "Báo cáo ngày" → `ReportScreen`; seg "Giám sát · Danh bạ" | wt | Số chờ duyệt = GET `/leaves` (có sẵn) khi tab được focus |
| MW-007 | GIỮ | `TasksScreen` `useFocusEffect` → `loadTasks(uid)` | wt | `fetchTasks` giữ nguyên hợp đồng (bọc `loadTasks`) |
| MW-008 | GIỮ + nói rõ | `loadTasks` fallback cache; dải "Không có mạng · đang xem danh sách lưu trên máy" / "Chưa tải được từ máy chủ…" | wt | Khóa cache `@tasks_cache_<uid>` không đổi |
| MW-009 | GIỮ | Header › nút `RefreshCw` aria "Làm mới danh sách nhiệm vụ" (syncAll + tải lại) | wt | Icon đổi từ ClipboardList |
| MW-010 | GIỮ | `RefreshControl` + dòng "kéo xuống để làm mới" | — | |
| MW-011 | GIỮ — restyle | `TaskCard`: tên, chip, mô tả 2 dòng, thanh tiến độ, "x/y điểm hẹn", "Tạo dd/mm/yyyy" | wt | Nhãn thống nhất "Đang thực hiện" |
| MW-012 | GIỮ | `TaskCard` `Card onPress` → `TaskDetail {task, userId}` | wt (aria) | |
| MW-013 | GIỮ | `StateView empty` "Chưa có nhiệm vụ" + Làm mới | wt | Lỗi/403 không còn hiện như rỗng |
| MW-014 | GIỮ | `ScreenHeader` "Chi tiết công việc", phụ đề tên, Quay lại | wt | |
| MW-015 | GIỮ | Thẻ thông tin: chip, tên, mô tả, "x/y điểm hẹn · Tạo …" | wt | |
| MW-016 | GIỮ | `Button` "Bắt đầu làm" (aria "Bắt đầu làm nhiệm vụ") → `queueTaskUpdate('TASK',…,'IN_PROGRESS')` | wt | API `PUT /tasks/:id/status` không đổi |
| MW-017 | GIỮ | "Hoàn thành việc" (aria "Hoàn thành nhiệm vụ"); hoàn thành → "Không có thao tác lùi trạng thái" | wt | |
| MW-018 | GIỮ | Danh sách điểm theo `order` (không còn sort tại chỗ trên params), số/✓, tọa độ 5 số lẻ | wt | Tọa độ null hiện "—" thay vì crash; rỗng: "Nhiệm vụ này không có điểm cần đến" |
| MW-019 | GIỮ | "Đánh dấu đã đến" (aria "Đánh dấu đã đến điểm {tên}") → chip "Đã đến"; chip "Chờ đồng bộ" khi còn trong hàng đợi | wt | API `PUT /tasks/points/:id/status` không đổi |
| MW-020 | ĐỔI hiển thị | `StateView error` "Không thể cập nhật trạng thái / điểm đến" + Thử lại (thay Alert) | — | Theo artboard |
| MW-021 | GIỮ | `TaskDetailScreen` đọc `user.id` từ AsyncStorage khi params thiếu | — | |
| MW-022 | GIỮ | `initTaskQueue` — schema `task_updates` không đổi | wt (SQLite thật `node:sqlite`) | |
| MW-023 | GIỮ | `queueTaskUpdate` không đổi | wt | |
| MW-024 | SỬA (§5.4, ma trận §3 #12) — xong | `syncTaskUpdates`: 400/403/404/409 vẫn gỡ khỏi hàng đợi (không chặn FIFO) **nhưng ghi** vào `@task_rejected_updates_<uid>` kèm mã, lý do tiếng Việt, thông điệp server, giờ bấm/giờ bị từ chối; mạng/5xx/401 giữ + dừng như cũ | wt (403/400/404/409, 500/401/mạng, FIFO tiếp tục) | Ghi danh sách lỗi thất bại → giữ item trong hàng đợi |
| MW-025 | GIỮ | Gửi ngay sau thao tác; xong thì đọc lại trạng thái hàng đợi | — | |
| MW-026 | GIỮ | `SyncService` phase 3 không đổi | — | |
| MW-027 | GIỮ | Cô lập theo `userId`; NULL không gửi | wt | |
| MW-028 | CẦN LÀM RÕ — không đổi | Hôm nay (nhóm khác) | — | |
| MW-029 | GIỮ | `ScreenHeader onBack` | wt | |
| MW-030 | GIỮ | Nút "+"/"X" 44 px, aria "Tạo đơn xin nghỉ mới"/"Đóng form tạo đơn" | wt | |
| MW-031 | GIỮ | `Sheet` "Tạo đơn xin nghỉ phép"; đóng bằng X/nền/vuốt/Back không xóa nội dung | — | |
| MW-032 | GIỮ | 4 radio (`accessibilityRole="radio"`, `aria-checked`), mặc định Nghỉ phép năm | — | |
| MW-033 | GIỮ | "Từ ngày"; chọn sau "Đến ngày" thì xóa "Đến ngày" | — | |
| MW-034 | GIỮ | "Đến ngày", ngày trước "Từ ngày" bị khóa | wt (DatePicker minDate) | |
| MW-035 | GIỮ — đổi chỗ vẽ | `DatePickerModal inline` trong sheet (không modal lồng); ngày khóa gạch ngang, aria "Ngày d tháng m năm y, không chọn được", Tháng trước/sau, ô 44 | wt | Ngày tính bằng UTC, không lệch múi giờ |
| MW-036 | GIỮ | Ô "Lý do xin nghỉ" | — | |
| MW-037 | GIỮ | "Gửi đơn xin nghỉ" → `POST /leaves` payload không đổi; thành công: đóng sheet, Toast "Đã tạo đơn xin phép" | — | |
| MW-038 | CẦN LÀM RÕ — giữ hành vi | Tự gửi lại 2 lần (2 s, 4 s); 409 sau gửi lại = "Đã tạo đơn xin phép (từ lần gửi trước)" | — | |
| MW-039 | GIỮ — đổi hiển thị | Thẻ "Lỗi gửi đơn" + Đóng/Thử lại trong sheet; 409/400 dịch tiếng Việt | — | |
| MW-040 | GIỮ | "Vui lòng nhập đầy đủ từ ngày, đến ngày và lý do" trong sheet; lý do chỉ khoảng trắng bị chặn | — | |
| MW-041 | GIỮ | GET `/leaves`; "Đang tải đơn nghỉ…" | wt | |
| MW-042 | SỬA (§5.4) — xong | Polling 20 s + khi active giữ; lỗi chỉ cập nhật thẻ trong màn, không Alert | wt (không còn `Alert.alert`, còn `setInterval 20000`) | |
| MW-043 | GIỮ | Kéo làm mới | — | |
| MW-044 | GIỮ — restyle | `LeaveCard`: loại, chip, "Từ dd/mm/yyyy — Đến dd/mm/yyyy", lý do 3 dòng | wt | |
| MW-045 | GIỮ | "Từ chối: {lý do}" | wt | |
| MW-046 | GIỮ — đổi hiển thị | "Hủy đơn xin nghỉ" (chỉ PENDING) → sheet "Xác nhận"/"Hủy"·"Đồng ý"; lỗi riêng "Không thể hủy đơn…" | wt | `POST /leaves/:id/cancel` không đổi |
| MW-047 | GIỮ | "Chưa có đơn xin phép" + nút "Tạo đơn xin nghỉ" | — | |
| MW-048 | GIỮ | Thử lại 1 lần sau 2 s; thẻ "Không tải được danh sách đơn" + Thử lại; 403 có thẻ riêng | — | 429 → "Máy chủ đang bận" |
| MW-049 | THÊM (§5.2) — xong | Seg "Chờ duyệt (n)" cho MANAGER/ADMIN/SUPER_ADMIN/IT; `ApprovalCard` tên, Mã NV, loại, ngày, lý do, giờ gửi; "Duyệt"/"Từ chối" → sheet xác nhận; từ chối bắt buộc lý do; đơn của mình không vào hàng chờ (dòng "không tự duyệt được") | wt (payload `PUT /leaves/:id/status` = web) | Server vẫn kiểm `leave.approve` + phạm vi; 400/409 → "Đơn này đã được xử lý trước đó" |
| MW-050 | THÊM — xong | Ô chọn mỗi thẻ (`checkbox`), "Chọn tất cả (≤50)", thanh "Đã chọn n đơn · tối đa 50" + Duyệt (n)/Từ chối (n)/Bỏ chọn → `POST /leaves/bulk-decision {ids,status,rejectReason}`; báo số thành công/bỏ qua | wt | Như web |
| MW-051 | SỬA — xong | "Đơn của tôi" = `userId === mình` với mọi vai trò; đơn người khác chỉ ở "Chờ duyệt" | wt | |
| MW-052 | GIỮ | Header "Báo cáo ngày" + Quay lại | wt | |
| MW-053 | GIỮ | Thẻ "Báo cáo hôm nay" + ô nội dung | wt | |
| MW-054 | SỬA — xong | Ngày "hôm nay" theo giờ VN (`vnDateKey`), chỉ lấy báo cáo của chính mình; chip "Đã gửi lúc HH:mm (có thể sửa)" / "Chưa gửi"; dòng "Thứ …, dd/mm/yyyy · giờ Việt Nam" | wt | |
| MW-055 | GIỮ | "Lưu báo cáo hôm nay" → `POST /reports {content}` | wt | |
| MW-056 | GIỮ | "Vui lòng nhập nội dung báo cáo" dưới ô | — | |
| MW-057 | GIỮ — đổi hiển thị | Tự gửi lại 2 lần; thẻ "Lỗi gửi báo cáo" + Đóng/Thử lại, nội dung vẫn trong ô | — | |
| MW-058 | GIỮ | Toast "Đã lưu báo cáo ngày hôm nay" | — | |
| MW-059 | GIỮ | "Lịch sử báo cáo" (của mình) + khung xương | wt | |
| MW-060 | SỬA (§5.4) — xong | `nextDraft`: tự làm mới chỉ điền ô khi chưa gõ; dòng "Đang soạn, chưa lưu…"; gõ trong lúc lưu vẫn là nháp; không Alert theo chu kỳ | wt | |
| MW-061 | GIỮ | Kéo làm mới | — | |
| MW-062 | GIỮ | "Chưa có báo cáo nào" | — | |
| MW-063 | GIỮ | Thử lại 1 lần; thẻ "Không tải được lịch sử báo cáo" + Thử lại | — | |
| MW-064 | THÊM (ĐỀ XUẤT đã duyệt) — một phần | Seg "Của tôi · Của đội" (vai trò Đội): báo cáo hôm nay của người khác trong phạm vi server trả (tên, Mã NV, giờ gửi, nội dung), "n đã gửi" | — | Không có danh sách "chưa gửi" (cần roster) |
| MW-065 | GIỮ | Header "Đội", phụ đề "Giám sát đội ngũ · {phạm vi}" | wt | |
| MW-066 | GIỮ | Nút làm mới aria "Làm mới dữ liệu giám sát" | wt | |
| MW-067 | GIỮ | Kéo làm mới | — | |
| MW-068 | GIỮ | `/admin/employees` + `/admin/dashboard` (không đổi) | api | |
| MW-069 | GIỮ | Thẻ lỗi "Không tải được dữ liệu đội ngũ" + 3 câu cũ + Thử lại; 403 → `noPermission` + "Quay lại Hôm nay" | — | |
| MW-070 | CẦN LÀM RÕ — giữ công thức | Ô "Tổng nhân sự" | — | |
| MW-071 | GIỮ | Ô "Đã vào ca" | — | |
| MW-072 | CẦN LÀM RÕ — giữ công thức | Ô "Tín hiệu cũ" | — | |
| MW-073 | GIỮ + THÊM | Ô "Chưa vào ca" (công thức cũ) + ô riêng "Vị trí đang ẩn" (PRIVACY_PAUSED/AFTERNOON_PENDING/GPS_PENDING) | wt | |
| MW-074 | GIỮ | "Danh sách nhân viên (n)" + khung xương | — | |
| MW-075 | GIỮ | "Chưa có nhân viên" | — | |
| MW-076 | GIỮ | `EmployeeCard`: avatar/chữ cái, tên, "{phòng ban} • {đội}" | wt | |
| MW-077 | SỬA — xong | `employeeStatusChip`: nhãn tiếng Việt của server (10 loại), tone theo nhóm; riêng tư không còn gộp "CHƯA CA" | wt | |
| MW-078 | SỬA — xong | "Check-in hôm nay: n" · "Gần nhất: HH:mm" giờ VN, khác ngày "HH:mm dd/mm", null "Chưa có" | wt | |
| MW-079 | GIỮ | Server che vị trí; ghi chú giờ ẩn trên màn | wt | |
| MW-080 | THÊM (ĐỀ XUẤT đã duyệt) — một phần | Ô "Tìm trong đội" (lọc trên máy); bấm thẻ → sheet chi tiết (trạng thái, check-in, gần nhất, "Vị trí đang ẩn…") | wt | Bỏ "Lịch sử check-in & ca", "Lộ trình hôm nay" (xem §6) |
| MW-081 | GIỮ | `StaffScreen` header "Danh bạ nhân sự" + Quay lại; trong Đội: seg "Danh bạ" (`StaffDirectory`) | wt | |
| MW-082 | SỬA — xong | `staffFromResponse`: đọc mảng trực tiếp (chịu được `{data}`) | wt | |
| MW-083 | GIỮ quyền — đổi hiển thị | 403 → `noPermission` "(cần users.view)" + "Quay lại"/"Quay lại Hôm nay" (thay Alert + tự quay lại) | — | |
| MW-084 | GIỮ | Thử lại 1 lần sau 2 s; thẻ "Không tải được danh bạ" + Thử lại | — | |
| MW-085 | GIỮ | Tìm "Tìm theo tên, mã NV, SĐT..." (`filterStaff`) | wt | |
| MW-086 | SỬA — xong | Danh sách lọc là giá trị suy ra (`useMemo`) → kéo làm mới giữ từ khóa | wt | |
| MW-087 | SỬA — xong | `staffRoleLabel`: `rbacRole.name` → `roleName` → `role`, không phân biệt hoa thường: Nhân viên/Quản lý/Quản trị viên/Super Admin/IT/Kế toán | wt | |
| MW-088 | GIỮ | Nút gọi `tel:` aria "Gọi điện thoại cho {tên}"; lỗi → Toast "Không thể thực hiện cuộc gọi"; không SĐT → "Không có SĐT" | wt | |
| MW-089 | GIỮ | "Không tìm thấy nhân viên" | — | |
| MW-090 | GIỮ | `ScreenReveal`, `FadeInDown` danh sách, nhấn `Card`/`Button` (motionSpec), `Sheet` — tôn trọng Giảm chuyển động | motion-preference, mobile-motion | |
| MW-091 | GIỮ | `hapticFeedback` touch/selection/action/success/warning/error | — | |
| MW-092 | GIỮ | Interceptor chung (không đổi) | token-session-hardening | |
| MW-093 | GIỮ | Vai trò đọc từ `AsyncStorage 'user'` (Nghỉ phép/Báo cáo/Đội); tab theo vai trò ở nền | fd | |
| MW-094 | CẦN LÀM RÕ — không đổi | Đăng xuất không xóa cache nhiệm vụ (và danh sách bị từ chối) | — | |
| MW-095 | SỬA (§5.4) — xong | Danh sách: dải "n cập nhật công việc chờ đồng bộ", thẻ "n cập nhật bị máy chủ từ chối" + "Xem lý do" → sheet "Cập nhật bị từ chối" (thao tác, nhiệm vụ, giờ bấm/gửi giờ VN, mã + lý do, "đã gỡ khỏi hàng đợi", Thử lại/Bỏ); chip "Chờ đồng bộ"/"Bị từ chối"; cập nhật chờ gửi phủ lên danh sách khi tải lại (`applyPendingUpdates`); chi tiết: thẻ "Máy chủ từ chối …" | wt | Thử lại = xếp lại cuối hàng đợi rồi gửi |
| MW-096 | GIỮ | `API_URL` + fallback không đổi | — | |
| MW-097 | CẦN LÀM RÕ — không đổi | Không có UI tạo/giao nhiệm vụ | — | |

## 2. Thay đổi hành vi (chỉ mục đã quyết định)
- **Cập nhật công việc bị từ chối (§3 #12)**: 400/403/404/409 không còn mất im lặng — lưu ở AsyncStorage `@task_rejected_updates_<userId>` (khóa **mới**, tối đa 50 mục; schema SQLite, khóa cũ, API không đổi), hiện ở Công việc/Chi tiết, người dùng Thử lại (xếp lại hàng đợi) hoặc Bỏ.
- **Duyệt nghỉ phép (§5.2)**: MANAGER/ADMIN/SUPER_ADMIN/IT có hàng chờ duyệt, duyệt/từ chối đơn lẻ (`PUT /leaves/:id/status`) và hàng loạt ≤50 (`POST /leaves/bulk-decision`), payload giống hệt web. Không tự duyệt (lọc ở máy + server chặn).
- **"Đơn của tôi"** chỉ đơn của mình; **báo cáo hôm nay** theo giờ VN, chỉ của mình, không bị tự làm mới ghi đè; polling Nghỉ phép/Báo cáo không bật hộp thoại.
- **Đội**: nhãn trạng thái thật, ô "Vị trí đang ẩn" tách khỏi "Chưa vào ca", giờ check-in VN, lối tắt Duyệt nghỉ/Nghỉ phép/Báo cáo, seg Danh bạ, tìm trong đội + sheet chi tiết. Thêm 1 GET `/leaves` mỗi lần tab Đội được focus (đếm đơn chờ).
- **Danh bạ** đọc đúng mảng, nhãn vai trò đúng, từ khóa giữ khi làm mới; 403 hiện thẻ "không có quyền" thay vì Alert + tự quay lại.
- **Lọc công việc** (ĐỀ XUẤT đã duyệt): Tất cả / Chờ xử lý / Đang thực hiện / Hoàn thành, trên máy.
- Alert → thẻ/Toast trong màn (lỗi ghi hàng đợi, gửi đơn, gửi báo cáo, hủy đơn, gọi điện); xác nhận hủy đơn bằng sheet.

## 3. Kiểm bằng mắt (bản web Expo)
- [ ] Công việc: header "Công việc" + nút làm mới, chip lọc kèm số, thẻ trắng hairline, chip trạng thái tint; tắt mạng → dải "đang xem danh sách lưu trên máy".
- [ ] Chi tiết: nút navy "Bắt đầu làm"/"Hoàn thành việc" cao 56; điểm đánh số, nút "Đánh dấu đã đến" viền; điểm không tọa độ hiện "—".
- [ ] Giả 403 khi gửi cập nhật → thẻ đỏ "1 cập nhật bị máy chủ từ chối" → "Xem lý do" mở sheet, Thử lại/Bỏ chạy.
- [ ] Nghỉ phép (USER): không có seg; "+" mở sheet, lịch hiện ngay trong sheet; lỗi gửi hiện thẻ trong sheet.
- [ ] Nghỉ phép (MANAGER): seg "Đơn của tôi · Chờ duyệt (n)"; chọn nhiều → thanh dưới; Từ chối không lý do → báo "Vui lòng nhập lý do từ chối".
- [ ] Báo cáo: gõ rồi đợi >20 s → nội dung không bị thay; dòng "Đang soạn, chưa lưu…"; chip "Đã gửi lúc HH:mm"; vai trò Đội có seg "Của đội".
- [ ] Đội: 3 lối tắt, seg Giám sát/Danh bạ, 5 ô số, ngoài giờ thẻ ghi "Tạm dừng để bảo vệ riêng tư" (không "CHƯA CA"), "Gần nhất: 08:05".
- [ ] Danh bạ: có dữ liệu, chip vai trò đúng, tìm rồi kéo làm mới vẫn lọc.

## 4. Kết quả xác minh
- `node tests/mobile-work-team.test.cjs`: PASS (SQLite thật qua `node:sqlite`; payload duyệt; ngày VN; 10 nhãn trạng thái; shape danh bạ; render RN-web).
- `node tests/*.cjs`: 21/24 pass. 3 fail **không thuộc mảng này**, do nhóm khác đang sửa song song: `background-gps-reliability`, `background-service-lifecycle` (kiểm `services/BackgroundTasks.ts`), `mobile-presentation` (`HomeDashboard` nay kéo `expo-blur` thật). Lúc bắt đầu (mốc của tôi) cả 22 file đều pass; 3 file này không import file nào của mảng 03.
- `npx tsx tests/*.ts`: 8 pass, 7 hỏng sẵn đúng như mốc (`developer-tools`, `gap001-mobile-sqlite-ownership`, `gap002b-sync-403-quarantine`, `gap004-retention-and-retry`, `mobile-identity`, `syncLocationsOnly`, `watchdog`).
- `npx tsc --noEmit`: 0 lỗi trong file của mảng này; lần chạy cuối còn 1 lỗi ở `src/screens/TrackingScreen.tsx:1857` (prop `policy` của `TrackingInstrument`, nhóm Ca làm đang sửa).

## 5. Ghi chú kỹ thuật
- `/admin/employees` thực tế trả `roleName` (phẳng) chứ không có object `rbacRole` như `00-BACKEND.md` §3 ghi; `staffRoleLabel` đọc cả hai.
- Helper giờ VN (`vnDateKey`, `formatVnTime`, `formatVnDate`, `formatDay`, `formatVnWeekday`) export từ `DatePickerModal.tsx` để không thêm file.
- Các màn trong mảng không còn import `CUSTOM_TAB_BAR_HEIGHT` lúc nạp module (dùng `theme.TAB_BAR_HEIGHT`), tránh vòng import với `AppNavigator`; `TEAM_ROLES` chỉ đọc lúc chạy.

## 6. Bỏ qua & rủi ro
- Bỏ: MW-080 "Lịch sử check-in & ca"/"Lộ trình hôm nay" (cần API `tracking.history` + màn mới chưa có trên mobile); MW-064 danh sách "chưa gửi" (cần roster). Hàng chờ duyệt hiện Mã NV thay "phòng/đội" vì `GET /leaves` chỉ trả `fullName/employeeCode`.
- Rủi ro: danh sách bị từ chối không xóa khi đăng xuất (cùng quy tắc cache nhiệm vụ, MW-094 chưa chốt); Đội thêm 1 GET `/leaves` mỗi lần focus; duyệt hiện theo vai trò — tài khoản Đội thiếu `leave.approve` chỉ thấy lỗi 403 khi bấm.
