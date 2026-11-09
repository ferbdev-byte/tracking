# Ma trận bảo toàn mobile 03 — Công việc, nghỉ phép, báo cáo ngày, quản lý (MANAGER), nhân sự

- Mảng: 03 — Công việc, nghỉ phép, báo cáo ngày, màn quản lý (MANAGER), nhân viên (prefix `MW`)
- Nguồn: `docs/ui-redesign/mobile/inventory/03-work-leave-manager.md`
- Số dòng: 97
- Theo trạng thái: GIỮ NGUYÊN 73 · ĐỔI CHỖ 0 · GỘP 0 · ẨN THEO QUYỀN 3 · ĐANG HỎNG 9 · CHƯA CÓ UI 5 · CẦN LÀM RÕ 7

Viết tắt vai trò: EMP = EMPLOYEE/USER, MGR = MANAGER, ADM = ADMIN, SA = SUPER_ADMIN, IT, ACC = ACCOUNTANT. "Home-roles" = vai trò có tab Trang chủ (mọi vai trò trừ MGR/ADM).

| ID | Màn hình hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| MW-001 | Thanh tab | Tab "Công việc" | Mọi vai trò / — | `M-TAB › tab "Công việc"` | GIỮ NGUYÊN | CHƯA CÓ → RN render (tab theo vai trò) |
| MW-002 | Thanh tab | Tab "Giám sát" thay "Trang chủ" | MGR, ADM / `users.view` + `reports.view` | `M-TAB › tab đầu (MANAGER/ADMIN)` | ẨN THEO QUYỀN | CHƯA CÓ → RN render (tab theo vai trò) |
| MW-003 | Trang chủ | Lối tắt "Xin phép" | Home-roles / — | `M-HOME › Lối tắt › "Xin phép"` | GIỮ NGUYÊN | `apps/mobile/tests/mobile-presentation.test.cjs` (chỉ "Lối tắt của bạn") |
| MW-004 | Trang chủ | Lối tắt "Báo cáo" | Home-roles / — | `M-HOME › Lối tắt › "Báo cáo"` | GIỮ NGUYÊN | `apps/mobile/tests/mobile-presentation.test.cjs` (chỉ "Lối tắt của bạn") |
| MW-005 | Trang chủ | Lối tắt "Nhân sự" | Home-roles khác EMPLOYEE / `users.view` | `M-HOME › Lối tắt › "Nhân sự"` | ẨN THEO QUYỀN | `apps/mobile/tests/mobile-presentation.test.cjs:39,45` |
| MW-006 | (thiếu) | Lối vào Nghỉ phép / Báo cáo / Danh bạ cho MANAGER, ADMIN | Không / MGR, ADM có quyền | `M-MGR › lối tắt cá nhân` hoặc `M-PROFILE` — chờ quyết định | CHƯA CÓ UI | CHƯA CÓ → RN render (điều hướng MANAGER) |
| MW-007 | Công việc | Tải danh sách nhiệm vụ khi focus | Mọi vai trò / `tracking.view`, scope `User` (self) | `M-TASK › danh sách` | GIỮ NGUYÊN | `apps/api-server/tests/api-idor-regression.test.ts:135-138` (backend) |
| MW-008 | Công việc | Dùng cache khi offline / lỗi API | Mọi vai trò / — | `M-TASK › danh sách (trạng thái offline)` | GIỮ NGUYÊN | CHƯA CÓ → unit (`fetchTasks` offline) |
| MW-009 | Công việc | Nút làm mới (đồng bộ + tải lại) | Mọi vai trò / như MW-007 | `M-TASK › header › nút làm mới` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-010 | Công việc | Kéo để làm mới | Mọi vai trò / như MW-007 | `M-TASK › danh sách › kéo làm mới` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-011 | Công việc | Thẻ nhiệm vụ (trạng thái, mô tả, tiến độ, điểm hẹn, ngày) | Mọi vai trò / — | `M-TASK › thẻ nhiệm vụ` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-012 | Công việc | Bấm thẻ → chi tiết | Mọi vai trò / — | `M-TASK › thẻ nhiệm vụ › mở chi tiết` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-013 | Công việc | Rỗng "Chưa có nhiệm vụ" | Mọi vai trò / — | `M-TASK › trạng thái rỗng` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-014 | Chi tiết công việc | Header "Chi tiết công việc" + quay lại | Mọi vai trò / — | `M-TASK › chi tiết › header` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-015 | Chi tiết công việc | Thẻ thông tin + nhãn trạng thái | Mọi vai trò / — | `M-TASK › chi tiết › thẻ thông tin` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-016 | Chi tiết công việc | "BẮT ĐẦU LÀM" | Người được giao (PENDING) / chỉ `assignedTo = mình`, không cần permission | `M-TASK › chi tiết › nút chính "Bắt đầu làm"` | GIỮ NGUYÊN | CHƯA CÓ → RN render + API integration (`PUT /tasks/:id/status`) |
| MW-017 | Chi tiết công việc | "HOÀN THÀNH VIỆC" | Người được giao (IN_PROGRESS) / như MW-016 | `M-TASK › chi tiết › nút chính "Hoàn thành việc"` | GIỮ NGUYÊN | CHƯA CÓ → RN render + API integration |
| MW-018 | Chi tiết công việc | Danh sách "Các điểm cần đến" (tên, tọa độ, trạng thái) | Mọi vai trò / — | `M-TASK › chi tiết › dòng thời gian điểm` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-019 | Chi tiết công việc | "Đánh dấu đã đến" | Người được giao / như MW-016 | `M-TASK › chi tiết › điểm › nút "Đánh dấu đã đến"` | GIỮ NGUYÊN | CHƯA CÓ → RN render + API integration (`PUT /tasks/points/:id/status`) |
| MW-020 | Chi tiết công việc | Alert lỗi ghi hàng đợi | Mọi vai trò / — | `M-TASK › chi tiết › thông báo lỗi` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-021 | Chi tiết công việc | Lấy `userId` dự phòng từ bộ nhớ | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-022 | Hạ tầng | Khởi tạo SQLite `fieldpulse.db` / `task_updates` + migration | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | `apps/mobile/tests/gap001-mobile-sqlite-ownership.test.ts` |
| MW-023 | Hạ tầng | Ghi cập nhật vào hàng đợi | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | `apps/mobile/tests/gap001-mobile-sqlite-ownership.test.ts` |
| MW-024 | Hạ tầng | Đồng bộ FIFO + phân loại lỗi giữ/xóa | — / như MW-016/019 | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | `apps/mobile/tests/gap001-mobile-sqlite-ownership.test.ts` (chỉ thành công); CHƯA CÓ → unit (400/403/404/409/5xx/401) |
| MW-025 | Hạ tầng | Đồng bộ ngay sau thao tác | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-026 | Hạ tầng | Phase 3 của `syncAll` | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → unit (thứ tự phase) |
| MW-027 | Hạ tầng | Cô lập theo `userId`, NULL không gửi | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | `apps/mobile/tests/gap001-mobile-sqlite-ownership.test.ts:245-293` |
| MW-028 | Trang chủ | "mục đang chờ đồng bộ" không tính task | — / — | `M-HOME › dòng trạng thái đồng bộ` | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MW-029 | Nghỉ phép | Nút "Quay lại" | Home-roles / — | `M-LEAVE › header › quay lại` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-030 | Nghỉ phép | Nút "+" mở/đóng form | Home-roles / `leave.create` | `M-LEAVE › header › nút "Tạo đơn"` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-031 | Nghỉ phép | Sheet "Tạo đơn xin nghỉ phép" (X, nền, vuốt, Back) | Home-roles / — | `M-LEAVE › sheet tạo đơn` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-032 | Nghỉ phép | "Loại nghỉ phép" (4 loại) | Home-roles / Zod enum | `M-LEAVE › sheet tạo đơn › loại nghỉ` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-033 | Nghỉ phép | "Từ ngày" | Home-roles / Zod ngày | `M-LEAVE › sheet tạo đơn › từ ngày` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-034 | Nghỉ phép | "Đến ngày" (≥ từ ngày) | Home-roles / 400 nếu end<start | `M-LEAVE › sheet tạo đơn › đến ngày` | GIỮ NGUYÊN | `apps/api-server/tests/leave-report.test.ts` (end<start) |
| MW-035 | Nghỉ phép | Lịch "Chọn ngày" | Home-roles / — | `M-LEAVE › sheet tạo đơn › bộ chọn ngày` | GIỮ NGUYÊN | CHƯA CÓ → RN render (`DatePickerModal` minDate) |
| MW-036 | Nghỉ phép | "Lý do xin nghỉ" | Home-roles / `reason.min(1)` | `M-LEAVE › sheet tạo đơn › lý do` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-037 | Nghỉ phép | "GỬI ĐƠN XIN NGHỈ" | Home-roles / `leave.create`, tạo cho chính mình, 409 trùng | `M-LEAVE › sheet tạo đơn › nút gửi` | GIỮ NGUYÊN | `apps/api-server/tests/leave-report.test.ts` (backend); CHƯA CÓ → RN render |
| MW-038 | Nghỉ phép | Tự gửi lại + 409 sau gửi lại = thành công | Home-roles / — | `M-INFRA (không vẽ)` | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MW-039 | Nghỉ phép | Alert 'Lỗi gửi đơn' + 'Thử lại' | Home-roles / — | `M-LEAVE › sheet tạo đơn › thông báo lỗi` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-040 | Nghỉ phép | Kiểm tra thiếu trường | Home-roles / — | `M-LEAVE › sheet tạo đơn › lỗi trường` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-041 | Nghỉ phép | Tải danh sách đơn + skeleton | Home-roles / `leave.view` + `resolveScope` | `M-LEAVE › danh sách đơn` | GIỮ NGUYÊN | `apps/api-server/tests/leave-report.test.ts` (scope) |
| MW-042 | Nghỉ phép | Polling 20s + khi app active (Alert lặp khi mất mạng) | Home-roles / như MW-041 | `M-INFRA (không vẽ)` | ĐANG HỎNG | CHƯA CÓ → unit (polling + lỗi) |
| MW-043 | Nghỉ phép | Kéo để làm mới | Home-roles / như MW-041 | `M-LEAVE › danh sách › kéo làm mới` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-044 | Nghỉ phép | Thẻ đơn (loại, trạng thái, ngày, lý do) | Home-roles / — | `M-LEAVE › thẻ đơn` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-045 | Nghỉ phép | "Từ chối: {lý do}" | Home-roles / — | `M-LEAVE › thẻ đơn › lý do từ chối` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-046 | Nghỉ phép | "Hủy đơn xin nghỉ" + xác nhận | Home-roles (đơn PENDING) / `leave.create`, chỉ đơn của mình | `M-LEAVE › thẻ đơn › nút hủy` | GIỮ NGUYÊN | `apps/api-server/tests/leave-report.test.ts` (cancelLeave) |
| MW-047 | Nghỉ phép | Rỗng "Chưa có đơn xin phép" | Home-roles / — | `M-LEAVE › trạng thái rỗng` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-048 | Nghỉ phép | Lỗi tải + thử lại 1 lần | Home-roles / — | `M-LEAVE › trạng thái lỗi` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-049 | (thiếu) | Duyệt / từ chối đơn | Không / MGR (phòng/đội), ADM, SA, IT có `leave.approve` | `M-MGR › Đơn chờ duyệt › duyệt/từ chối` (nếu được chấp thuận) | CHƯA CÓ UI | `apps/api-server/tests/leave-report.test.ts` (updateLeaveStatus) |
| MW-050 | (thiếu) | Duyệt / từ chối hàng loạt | Không / `leave.approve` | `M-MGR › Đơn chờ duyệt › chọn nhiều` (nếu được chấp thuận) | CHƯA CÓ UI | CHƯA CÓ → API integration (`bulk-decision`) |
| MW-051 | Nghỉ phép | Danh sách lẫn đơn người khác (không tên), hủy đơn người khác → 403 | SA, IT (thực tế) / scope tổ chức | `M-LEAVE › danh sách đơn` | ĐANG HỎNG | CHƯA CÓ → RN render theo vai trò |
| MW-052 | Báo cáo ngày | Header "Báo cáo ngày" + quay lại | Home-roles / — | `M-REPORT › header` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-053 | Báo cáo ngày | "BÁO CÁO HÔM NAY" + ô nội dung | Home-roles / `content.min(1)` | `M-REPORT › thẻ báo cáo hôm nay › ô nội dung` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-054 | Báo cáo ngày | "Đã gửi (có thể sửa)" + điền sẵn (lệch ngày UTC/VN) | Home-roles / — | `M-REPORT › thẻ báo cáo hôm nay › nhãn đã gửi` | ĐANG HỎNG | CHƯA CÓ → unit (ngày VN) |
| MW-055 | Báo cáo ngày | "LƯU BÁO CÁO HÔM NAY" | Home-roles / `report.create`, upsert của mình | `M-REPORT › thẻ báo cáo hôm nay › nút lưu` | GIỮ NGUYÊN | `apps/api-server/tests/leave-report.test.ts` (upsert giờ VN) |
| MW-056 | Báo cáo ngày | Kiểm tra nội dung rỗng | Home-roles / — | `M-REPORT › thẻ báo cáo hôm nay › lỗi trường` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-057 | Báo cáo ngày | Tự gửi lại + Alert 'Lỗi gửi báo cáo' | Home-roles / — | `M-REPORT › thông báo lỗi` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-058 | Báo cáo ngày | Alert 'Đã lưu báo cáo ngày hôm nay' | Home-roles / — | `M-REPORT › thông báo thành công` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-059 | Báo cáo ngày | "LỊCH SỬ BÁO CÁO" + skeleton | Home-roles / `report.view` + `resolveScope` | `M-REPORT › lịch sử` | GIỮ NGUYÊN | CHƯA CÓ → API integration (`GET /reports` scope) |
| MW-060 | Báo cáo ngày | Polling 20s ghi đè bản nháp + Alert lặp | Home-roles / — | `M-INFRA (không vẽ)` | ĐANG HỎNG | CHƯA CÓ → unit (không ghi đè nháp) |
| MW-061 | Báo cáo ngày | Kéo để làm mới | Home-roles / — | `M-REPORT › lịch sử › kéo làm mới` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-062 | Báo cáo ngày | Rỗng "Chưa có báo cáo nào" | Home-roles / — | `M-REPORT › trạng thái rỗng` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-063 | Báo cáo ngày | Lỗi tải + thử lại 1 lần | Home-roles / — | `M-REPORT › trạng thái lỗi` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-064 | (thiếu) | MANAGER xem báo cáo của đội | Không / MGR `report.view` phòng/đội | `M-MGR › Báo cáo của đội` (nếu được chấp thuận) | CHƯA CÓ UI | CHƯA CÓ → API integration |
| MW-065 | Giám sát | Header "Giám sát đội ngũ" | MGR, ADM / — | `M-MGR › header` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-066 | Giám sát | Nút làm mới | MGR, ADM / như MW-068 | `M-MGR › header › nút làm mới` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-067 | Giám sát | Kéo để làm mới | MGR, ADM / như MW-068 | `M-MGR › kéo làm mới` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-068 | Giám sát | Tải nhân viên + tổng quan | MGR, ADM / `users.view` + `reports.view`, scope phòng/đội (MGR) hoặc tổ chức | `M-MGR › tổng quan đội` | GIỮ NGUYÊN | `apps/api-server/tests/api-idor-regression.test.ts:142-160`; `apps/api-server/tests/tracking-it-roster.test.ts` |
| MW-069 | Giám sát | Hộp lỗi (403 / mạng / khác) | MGR, ADM / — | `M-MGR › trạng thái lỗi` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-070 | Giám sát | "Tổng nhân sự" (lệch do lọc IT) | MGR, ADM / `reports.view` | `M-MGR › ô chỉ số "Tổng nhân sự"` | CẦN LÀM RÕ | CHƯA CÓ → API integration |
| MW-071 | Giám sát | "Đã vào ca" | MGR, ADM / `reports.view` | `M-MGR › ô chỉ số "Đã vào ca"` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-072 | Giám sát | "Tín hiệu cũ" (fallback `idle` ngoài giờ) | MGR, ADM / `reports.view` | `M-MGR › ô chỉ số "Tín hiệu cũ"` | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MW-073 | Giám sát | "Chưa vào ca" | MGR, ADM / `reports.view` | `M-MGR › ô chỉ số "Chưa vào ca"` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-074 | Giám sát | "Danh sách nhân viên (n)" + spinner | MGR, ADM / — | `M-MGR › danh sách nhân viên › tiêu đề` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-075 | Giám sát | Rỗng "Chưa có nhân viên" | MGR, ADM / — | `M-MGR › danh sách nhân viên › trạng thái rỗng` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-076 | Giám sát | Thẻ nhân viên (avatar, tên, phòng ban • đội) | MGR, ADM / — | `M-MGR › thẻ nhân viên` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-077 | Giám sát | Nhãn theo dõi (trạng thái riêng tư bị gộp thành "CHƯA CA") | MGR, ADM / — | `M-MGR › thẻ nhân viên › nhãn trạng thái` | ĐANG HỎNG | CHƯA CÓ → unit (ánh xạ nhãn) |
| MW-078 | Giám sát | "Check-in hôm nay" / "Gần nhất" (ISO thô) | MGR, ADM / — | `M-MGR › thẻ nhân viên › chân thẻ` | ĐANG HỎNG | CHƯA CÓ → RN render |
| MW-079 | Giám sát | Che vị trí theo khung riêng tư (server) | MGR, ADM / server | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → API integration (privacy employees) |
| MW-080 | (thiếu) | Chi tiết / lịch sử / lộ trình nhân viên, tìm kiếm | Không / `tracking.history` | `M-MGR › thẻ nhân viên › mở chi tiết` (nếu được chấp thuận) | CHƯA CÓ UI | CHƯA CÓ → RN render |
| MW-081 | Danh bạ | Header "Danh bạ nhân sự" + quay lại | Home-roles khác EMP / — | `M-MGR › nhân viên › header` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-082 | Danh bạ | Tải danh bạ (đọc sai `data.data` → luôn rỗng) | Home-roles khác EMP / `users.view` | `M-MGR › nhân viên › danh sách` | ĐANG HỎNG | CHƯA CÓ → unit (định dạng response) |
| MW-083 | Danh bạ | 403 → 'Không có quyền' + quay lại | Vai trò thiếu `users.view` / 403 | `M-MGR › nhân viên › trạng thái không có quyền` | ẨN THEO QUYỀN | CHƯA CÓ → RN render |
| MW-084 | Danh bạ | Lỗi mạng + thử lại 1 lần | Home-roles khác EMP / — | `M-MGR › nhân viên › trạng thái lỗi` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-085 | Danh bạ | Tìm "Tìm theo tên, mã NV, SĐT..." | Home-roles khác EMP / — | `M-MGR › nhân viên › ô tìm` | GIỮ NGUYÊN | CHƯA CÓ → unit (lọc) |
| MW-086 | Danh bạ | Kéo làm mới (bỏ qua từ khóa đang nhập) | Home-roles khác EMP / — | `M-MGR › nhân viên › kéo làm mới` | ĐANG HỎNG | CHƯA CÓ → unit |
| MW-087 | Danh bạ | Thẻ nhân viên (nhãn vai trò luôn "Nhân viên") | Home-roles khác EMP / — | `M-MGR › nhân viên › thẻ` | ĐANG HỎNG | CHƯA CÓ → RN render |
| MW-088 | Danh bạ | Gọi điện `tel:` | Home-roles khác EMP / — | `M-MGR › nhân viên › thẻ › nút gọi` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-089 | Danh bạ | Rỗng "Không tìm thấy nhân viên" | Home-roles khác EMP / — | `M-MGR › nhân viên › trạng thái rỗng` | GIỮ NGUYÊN | CHƯA CÓ → RN render |
| MW-090 | Chung | Chuyển động (reveal, fade danh sách, nhấn, sheet) + Giảm chuyển động | Mọi vai trò / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | `apps/mobile/tests/motion-preference.test.cjs`, `apps/mobile/tests/mobile-motion.test.cjs` (chung, không riêng màn này) |
| MW-091 | Chung | Rung phản hồi | Mọi vai trò / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-092 | Chung | 401 / `ACCOUNT_DISABLED` → đăng xuất | Mọi vai trò / middleware | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | `apps/mobile/tests/token-session-hardening.test.cjs` (chung) |
| MW-093 | Chung | Đọc vai trò từ bộ nhớ, kiểm tra lại khi active | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-094 | Chung | Đăng xuất không xóa cache nhiệm vụ | — / — | `M-INFRA (không vẽ)` | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MW-095 | Chi tiết công việc | Cập nhật lạc quan, cache không sửa, lỗi 4xx bị xóa im lặng | Mọi vai trò / — | `M-TASK › chi tiết › trạng thái chờ đồng bộ` | CẦN LÀM RÕ | CHƯA CÓ → unit |
| MW-096 | Chung | Địa chỉ API + fallback | — / — | `M-INFRA (không vẽ)` | GIỮ NGUYÊN | CHƯA CÓ → unit |
| MW-097 | (thiếu) | Tạo / giao nhiệm vụ | — / không có API | `M-TASK` — chờ quyết định | CẦN LÀM RÕ | CHƯA CÓ → API integration |
