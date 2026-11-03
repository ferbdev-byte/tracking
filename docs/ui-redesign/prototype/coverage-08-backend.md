# Coverage — 08 Backend (năng lực ẩn, lệch quyền, lệch hợp đồng) → Artboard prototype

Ngày: 2026-11-03. Tài liệu này **chỉ ánh xạ** 145 dòng RB-xxx của `docs/ui-redesign/parity/08-backend-hidden-and-mismatches.md` sang artboard `.dc.html` đã đăng ký ở `docs/ui-redesign/prototype/_CONVENTIONS.md` §5, để người vẽ/kiểm tra artboard đối chiếu — **không sửa API/RBAC**, không chạy server, không commit, không đọc file `.dc.html` (các artboard đang được agent khác vẽ song song).

Nguồn: `docs/ui-redesign/parity/08-backend-hidden-and-mismatches.md` (145 dòng, RB-253…RB-327, RB-357…RB-387) · `docs/ui-redesign/TARGET-IA.md` (mã vị trí §1–2) · `_CONVENTIONS.md` §3 (ký hiệu bảo toàn), §5 (tên artboard).

## Quy ước đọc bảng dưới

- **Artboard = `— (hạ tầng)`**: dòng thuần backend/cron/socket không có UI, hoặc endpoint chỉ phục vụ app di động nhân viên (sản phẩm riêng — không phải phiên bản responsive mobile của web-admin, nên không khớp tên artboard `*Mobile` nào ở §5). Không artboard nào vẽ dòng này; cột Ghi chú nêu màn web-admin nào (nếu có) hiển thị **hệ quả**.
- Khi một dòng có nhiều mã vị trí, Artboard nêu nơi **chính** (điều khiển thật); Ghi chú nêu nơi phụ/deep-link.
- Marker bắt buộc theo `_CONVENTIONS.md` §3, viết tắt trong cột "Điều gì phải thấy": `mk new` = `<span class="mk new">ĐỀ XUẤT</span>` (CHƯA CÓ UI) · `mk role` = `<span class="mk role">THEO QUYỀN · …</span>` (ẨN THEO QUYỀN, chỉ khi màn không có role switcher) · `mk broken` = `<span class="mk broken">ĐANG HỎNG</span>` · `mk ask` = `<span class="mk ask">?</span>` (CẦN LÀM RÕ). GIỮ NGUYÊN/ĐỔI CHỖ/GỘP không cần marker, chỉ cần điều khiển có mặt.

---

## Bảng ánh xạ đầy đủ (145/145)

### A. Endpoint admin không có UI (RB-253…RB-270, 25 dòng)

| ID | Trạng thái bảo toàn | Vị trí (mã) | Artboard | Điều gì phải thấy được trên artboard | Ghi chú |
|---|---|---|---|---|---|
| RB-253 | CHƯA CÓ UI | PY-ADJ | PayrollAdjust | Nút "Yêu cầu điều chỉnh" trên phiếu đã phát hành (server tính delta, phiếu gốc không đổi) + `mk new` | 1/6 endpoint điều chỉnh lương mới; TaskInbox hiện chỉ hiện nhóm, không bấm được |
| RB-254-a | CHƯA CÓ UI | PY-ADJ | PayrollAdjust | Tab "Điều chỉnh" trong drawer phiếu: danh sách điều chỉnh của phiếu đó + `mk new` | 2/6 |
| RB-254-b | CHƯA CÓ UI | PY-ADJ, KT-CXL | PayrollAdjust | Bảng danh sách điều chỉnh toàn tổ chức + bộ lọc PENDING/APPROVED/REJECTED/CANCELLED + `mk new` | 3/6; deep-link từ Worklist (nhóm "Điều chỉnh lương") |
| RB-255-a | CHƯA CÓ UI | PY-ADJ, KT-TQ | PayrollAdjust | Nút "Duyệt" trong drawer điều chỉnh, chỉ SUPER_ADMIN (người gửi ≠ người duyệt) + `mk new` + `mk role` | 4/6; cũng xuất hiện ở Main ("Cần bạn duyệt") |
| RB-255-b | CHƯA CÓ UI | PY-ADJ | PayrollAdjust | Nút "Từ chối" + ô lý do ≥5 ký tự, chỉ SUPER_ADMIN + `mk new` + `mk role` | 5/6 |
| RB-256 | CHƯA CÓ UI | PY-ADJ | PayrollAdjust | Nút "Rút lại" chỉ hiện cho người gửi, yêu cầu đang PENDING + `mk new` | 6/6 |
| RB-257-a | CẦN LÀM RÕ | PY-DET (ứng viên) | PayrollDetail | Vẽ theo khả năng tạo/thay phiếu lương kế toán từ dữ liệu có cấu trúc, nếu còn dùng + `mk ask` | Còn cần không, hay đã thay bằng import Excel + `prepare-salary`? |
| RB-257-b | CẦN LÀM RÕ | PY-IMP (ứng viên) | PayrollImport | Vẽ theo khả năng tạo/thay hàng loạt phiếu lương, nếu còn dùng + `mk ask` | như RB-257-a |
| RB-258 | ĐANG HỎNG | PY-DET | PayrollDetail | Nút "Gán tệp" trong tệp đính kèm vẫn vẽ + `mk broken` | UI gọi sai URL → 404, trùng RB-296 (mục D); 2 hướng sửa |
| RB-259 | GỘP | PY-IMP | PayrollImport | Control import hồ sơ lương dùng chung với RB-359-n (`/bulk-upsert`) | bí danh của cùng handler `importAdminSalaryProfiles` |
| RB-260 | GỘP | — (hạ tầng) | — (hạ tầng) | không vẽ | mount thứ hai của router payroll admin, không ai gọi; mọi dòng PY-* đã bao phủ qua mục F |
| RB-261-a | CHƯA CÓ UI | ORG-ST, DB-MAP | Organization | Nút "Sửa" trong drawer geofence + `mk new` | mở cùng drawer khi vào từ Dashboard (lớp geofence) |
| RB-261-b | CHƯA CÓ UI | ORG-ST | Organization | Nút "Xóa" + ConfirmModal trong drawer geofence + `mk new` | |
| RB-262-a | CHƯA CÓ UI | ORG-ST | Organization | Drawer chi tiết phòng ban (đọc 1 bản ghi) + `mk new` | rủi ro thấp — danh sách đã đủ dữ liệu |
| RB-262-b | CHƯA CÓ UI | ORG-ST | Organization | Drawer chi tiết đội + `mk new` | |
| RB-263 | CHƯA CÓ UI | KT-HS | Entries | Nút "Sửa đối tác" trong tab Thông tin của drawer hồ sơ (tên, mã số thuế, optimistic `version`) + `mk new` | có kế hoạch màn sửa không? |
| RB-264 | CHƯA CÓ UI | KT-TL | AccountingSettings | Nút "Xử lý hộp thư ngay" ở Kết nối ngân hàng, chỉ SUPER_ADMIN + `mk new` + `mk role` | cron đã làm mỗi phút (RB-324); đây là xử lý thủ công bổ sung |
| RB-265-a | CHƯA CÓ UI | KT-DT | Cashflow | Nút "Hoàn tất chuyển quỹ" trong drawer giao dịch (hoàn tất vế thiếu của chuyển quỹ một chiều) + `mk new` | |
| RB-265-b | CHƯA CÓ UI | KT-DT | Cashflow | Nút "Gỡ liên kết" + ConfirmModal (gỡ chuyển quỹ khớp sai) + `mk new` | |
| RB-266 | CẦN LÀM RÕ | SYS-DEV (ứng viên) | Dev | Mục "GPS riêng tư › lịch sử" (20 dòng pause/resume gần nhất), nếu giữ + `mk ask` | hiển thị ở đâu hay chỉ phục vụ kiểm thử? danh tính developer cứng có vĩnh viễn? |
| RB-267 | CẦN LÀM RÕ | — (hạ tầng) | — (hạ tầng) | không vẽ (mobile app nhân viên, chưa có nơi gọi thực tế) | tăng ca bắt đầu bằng đường nào trong thực tế (mobile, máy trạng thái ca, thủ công)? |
| RB-268 | CẦN LÀM RÕ | SH-NOTI (ứng viên) | Shell | Nút "Đánh dấu tất cả đã đọc" trong ngăn thông báo, nếu giữ + `mk ask` | web có cần nút này hay giữ biên nhận `web/read`? mobile có dùng? |
| RB-269-a | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | ping đánh thức máy chủ (mobile), không ảnh hưởng UI web-admin |
| RB-269-b | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | readiness probe nội bộ, dùng trong test, không hiển thị UI |
| RB-270 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ control riêng | URL webhook hiển thị dạng text tại AccountingSettings (Kết nối ngân hàng) để dán cho nhà cung cấp |

### B. Endpoint tự phục vụ chỉ mobile dùng (RB-271…RB-282, 34 dòng)

Toàn bộ mục này là app di động nhân viên (`TrackingScreen.tsx`, `SyncService.ts`, …) — sản phẩm khác, ngoài phạm vi vẽ web-admin. Backend không phân biệt client (token web gọi được), nhưng redesign không thêm UI web cho các dòng này trừ RB-272.

| ID | Trạng thái bảo toàn | Vị trí (mã) | Artboard | Điều gì phải thấy được trên artboard | Ghi chú |
|---|---|---|---|---|---|
| RB-271-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | web sửa người khác qua Employee (hồ sơ nhân sự) — không cùng luồng |
| RB-271-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | tải ảnh đại diện của chính mình, mobile only |
| RB-272 | CHƯA CÓ UI | SH-HEAD | Shell | Mục "Đổi mật khẩu" trong menu tài khoản của header + `mk new` | 5 lần/10 phút; không thu hồi phiên khác (RB-304) |
| RB-273-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | lưu token đẩy thiết bị, mobile only |
| RB-273-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | gỡ token đẩy, mobile only |
| RB-274 | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | tự đăng ký qua Firebase, mobile only |
| RB-275-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | web không có UI nhiệm vụ (Task); ai tạo Task? |
| RB-275-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | cập nhật trạng thái nhiệm vụ (chủ sở hữu), mobile only |
| RB-275-c | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | cập nhật trạng thái điểm nhiệm vụ, mobile only |
| RB-276-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | gửi lô tọa độ; hệ quả hiển thị tại Dashboard (bản đồ/danh sách) và Employee |
| RB-276-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | check-in kèm ảnh; hệ quả tại Dashboard (modal ảnh check-in) và Gallery |
| RB-276-c | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | check-in theo lô (offline replay), mobile only |
| RB-276-d | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | đọc ca hiện tại của chính mình, mobile only |
| RB-276-e | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | bắt đầu ca; hệ quả tại Dashboard (panel Hoạt động) |
| RB-276-f | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | kết thúc ca, mobile only |
| RB-276-g | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | bắt đầu nghỉ, mobile only |
| RB-276-h | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | kết thúc nghỉ, mobile only |
| RB-276-i | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | nhịp tim thiết bị; hệ quả tại Dashboard (panel Danh sách) |
| RB-277-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | tạo đơn nghỉ phép (PENDING); hệ quả tại Leaves (duyệt) |
| RB-277-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | hủy đơn của chính mình, mobile only |
| RB-277-c | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | gửi báo cáo ngày; hệ quả tại Reports |
| RB-278-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | đọc ngày nghỉ miễn chấm công của chính mình; hệ quả tại Dashboard (drawer nhân viên) |
| RB-278-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | tạo ngày nghỉ miễn chấm công, mobile only |
| RB-278-c | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | xóa ngày nghỉ miễn chấm công, mobile only |
| RB-279 | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | đánh dấu một thông báo đã đọc; web dùng biên nhận riêng tại Shell |
| RB-280-a | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | phiếu công của chính mình, mobile only |
| RB-280-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | chi tiết phiếu công của chính mình, mobile only |
| RB-280-c | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | phiếu lương của chính mình, mobile only |
| RB-280-d | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | chi tiết phiếu lương của chính mình, mobile only |
| RB-281 | GIỮ NGUYÊN | SH-GAL | Gallery | Viết lại URL ảnh lưu đĩa cục bộ khi hiển thị (URL là năng lực, không xác thực) | |
| RB-282-a | GIỮ NGUYÊN | SYS-DEV | Dev | Tổng quan hệ thống cho developer | |
| RB-282-b | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | trạng thái tạm dừng GPS của developer (mobile); hệ quả tại Dashboard (ẩn marker) |
| RB-282-c | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | tạm dừng/tiếp tục GPS của developer (mobile); cùng hệ quả RB-282-b |
| RB-282-d | ẨN THEO QUYỀN | — (hạ tầng) | — (hạ tầng) | không vẽ | gửi snapshot chẩn đoán (mobile); hệ quả tại Dev (mục thiết bị/snapshots) |

### C. Lệch quyền FE/BE và quan sát backend (RB-283…RB-295, RB-301…RB-309, 22 dòng)

| ID | Trạng thái bảo toàn | Vị trí (mã) | Artboard | Điều gì phải thấy được trên artboard | Ghi chú |
|---|---|---|---|---|---|
| RB-283 | CẦN LÀM RÕ | SH-LOGIN, SH-RAIL, SH-CMD, SH-NOTI | Login | Cổng đăng nhập chặn MANAGER như hôm nay + `mk ask` | tương tự giữ mảng `roles` hiện tại trong nav/lệnh/thông báo ở Shell |
| RB-284 | CẦN LÀM RÕ | SH-RAIL | Shell | Giữ ẩn IT khỏi 4 mục nav như hôm nay + `mk ask` | Leaves/Reports/Organization/Accounts vẫn phải vào được bằng URL trực tiếp cho IT |
| RB-285 | CẦN LÀM RÕ | PY-PER | PayrollPeriods | Thông điệp "Không có quyền" hiện cho IT dù copy màn hình nhắc IT + `mk ask` | sửa copy hay cấp quyền IT? liên quan `payrollRun` IT (RB-297) |
| RB-286 | CẦN LÀM RÕ | ORG-ST | Organization | Màn fallback "Yêu cầu quyền system.manage" khi 403 + `mk ask` | cùng điều kiện cho Dashboard (geofence) và ShellDialogs (Cài đặt) |
| RB-287 | CẦN LÀM RÕ | ORG-ACC | Accounts | Nút đặt lại mật khẩu/khóa-mở/xóa hiện trên MỌI dòng + `mk ask`; khi 403 hiện lỗi dễ hiểu (creator-only, không bao giờ với IT/SUPER_ADMIN) | vô hiệu hóa nút theo người tạo/vai trò hay giữ nguyên? |
| RB-288 | CẦN LÀM RÕ | DB, PY-WS, SH-GAL | Dashboard | Trạng thái "Không có quyền" (không phải số 0/khung trống) cho ACCOUNTANT + `mk ask` | cùng áp dụng Timesheets (Kiểm tra chấm công) và Gallery |
| RB-289 | CẦN LÀM RÕ | SYS-SES | Sessions | Nút "Buộc đăng xuất" hiện cho developer (UI) nhưng backend chỉ cần vai trò IT + `mk ask` | thu hồi có nên gate developer như danh sách? |
| RB-290 | CẦN LÀM RÕ | SYS-AUD | AuditLog | Bộ lọc hành động hẹp (USER_*, LEAVE_*, GEOFENCE_*) + `mk ask`; cần thêm nhóm tài chính cho SUPER_ADMIN, nhóm kỹ thuật cho IT | danh sách bộ lọc theo vai trò? |
| RB-291 | CẦN LÀM RÕ | SYS-AUD | AuditLog | Ghi rõ các action đã ghi nhưng không ai xem được qua bộ lọc hiện tại + `mk ask` | SUPER_ADMIN có được xem các action này? |
| RB-292 | CẦN LÀM RÕ | ORG-ACC | Accounts | Ma trận quyền (tài liệu) gắn nhãn "tài liệu, không phải nguồn sự thật"; thiếu cột ACCOUNTANT + `mk ask` | cập nhật nội dung tĩnh hay đổi thành dữ liệu đọc từ RolePermission? |
| RB-293 | ĐANG HỎNG | — (hạ tầng) | — (hạ tầng) | không vẽ (SocketProvider) | web không nghe `force_logout` → hệ quả tại Shell: header KHÔNG đăng xuất tức thì khi admin bị khóa; cùng RB-320 |
| RB-294 | CẦN LÀM RÕ | ORG-ACC, EMP | Accounts | Bộ chọn vai trò hiện "USER" (UI) / DB lưu "EMPLOYEE" + `mk ask`; giữ cả hai tên như hôm nay | cùng áp dụng Employee (hồ sơ nhân sự › vai trò) |
| RB-295 | CẦN LÀM RÕ | DB-LIST, PY-DR, PY-WS, PY-IMP | Dashboard | Roster/bảng công không có dòng cho MANAGER/ACCOUNTANT (lọc legacy role) + `mk ask` | cùng áp dụng DailyReconciliation, Timesheets, PayrollImport (Xuất bảng công) |
| RB-301 | CẦN LÀM RÕ | ORG-ACC | Accounts | Giữ khóa "Lưu trữ dữ liệu" dưới mục khóa như hôm nay, không thêm đường vào + `mk ask` | cần permission riêng + audit? |
| RB-302 | CẦN LÀM RÕ | SH-SET | ShellDialogs | Nút "Lưu" cài đặt nhận bất kỳ khóa, không whitelist, không audit + `mk ask` | cần whitelist khóa + audit? |
| RB-303 | CẦN LÀM RÕ | ORG-ST | Organization | Ghi cấu trúc tổ chức (phòng ban/đội/gán quản lý) không audit + `mk ask`; AuditLog ghi rõ "không có dòng tương ứng" | cố ý không audit? |
| RB-304 | CẦN LÀM RÕ | ORG-ACC, SH-HEAD | Accounts | Đặt lại mật khẩu (admin) không thu hồi JWT/AuthSession khác + `mk ask` | cùng áp dụng Shell (Đổi mật khẩu, RB-272) |
| RB-305 | CẦN LÀM RÕ | EMP | Employee | Upload avatar chạy multer trước khi kiểm quyền (ghi file rồi mới 403) + `mk ask` | bảo mật, ngoài phạm vi redesign — chỉ ghi nhận |
| RB-306 | CẦN LÀM RÕ | KT-HS, PY-DET, SYS-DEV, SH-NOTI | Entries | GET đọc nhưng ghi dòng audit/history/biên nhận + `mk ask`; drawer/preview KHÔNG được prefetch/auto-refresh | cùng áp dụng PayrollDetail, Dev, Shell |
| RB-307 | CẦN LÀM RÕ | DB-DRW | Dashboard | Tạo/xóa ngày nghỉ miễn chấm công hộ chỉ kiểm `users.manage`, không kiểm `attendance.exempt.manage` + `mk ask` | có nên yêu cầu khóa riêng? |
| RB-308 | CẦN LÀM RÕ | KT-HS | Entries | Tab "Lịch sử" trong drawer hồ sơ hiện sự kiện AccountingHistory + `mk ask`; AuditLog ghi rõ "không có dòng tương ứng" | có cần gộp/liên kết sang Nhật ký cho SUPER_ADMIN? |
| RB-309 | CẦN LÀM RÕ | EMP | Employee | Trường "chế độ chấm công" hiện "Không có quyền" khi ADMIN thiếu `attendance.exempt.manage` + `mk ask` | ai được cấp khóa này trong production? |

### D. Lệch hợp đồng: client gọi URL không có route (RB-296…RB-300, 5 dòng)

| ID | Trạng thái bảo toàn | Vị trí (mã) | Artboard | Điều gì phải thấy được trên artboard | Ghi chú |
|---|---|---|---|---|---|
| RB-296 | ĐANG HỎNG | PY-DET | PayrollDetail | Nút "Gán tệp" vẽ + `mk broken` | web gọi `/salary-files/assign` (sai), route thật `/assign-salary-file` → 404; cùng RB-258 |
| RB-297 | ĐANG HỎNG | PY-DET | PayrollDetail | Mục "Lập phiếu" (xem trước/lưu) vẽ + `mk broken` | controller tồn tại nhưng chưa mount → 404; IT được phép trong controller (lệch với toàn bộ payroll) |
| RB-298 | ĐANG HỎNG | SH-CMD | ShellDialogs | Tìm nhân viên trong bảng lệnh vẽ + `mk broken` | gọi route không tồn tại, lỗi bị nuốt → không bao giờ hiện nhân viên |
| RB-299 | ĐANG HỎNG | — (hạ tầng) | — (hạ tầng) | không vẽ (mobile app nhân viên) | cổng điều khoản mobile 404 vì controller chưa mount → khóa toàn bộ workspace cho người chưa có cache |
| RB-300 | ĐANG HỎNG | SH-SET | ShellDialogs | Cập nhật trực tiếp sau khi lưu cài đặt vẽ như kỳ vọng + `mk broken` | server phát phòng socket sai → không bao giờ tới, phải tải lại tay |

### E. Sự kiện WebSocket và cron (RB-310…RB-327, 18 dòng) — toàn bộ hạ tầng

Mọi job chạy trên **mọi** instance API (không leader election). Payload socket qua `privateLiveEvent` (ẩn tọa độ ngoài giờ hành chính, kiểm GPS tạm dừng developer).

| ID | Trạng thái bảo toàn | Vị trí (mã) | Artboard | Điều gì phải thấy được trên artboard | Ghi chú |
|---|---|---|---|---|---|
| RB-310 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | handshake socket, không UI |
| RB-311 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | nguồn dữ liệu cho Dashboard (bản đồ), không tự có UI |
| RB-312 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Dashboard (bản đồ/danh sách), Shell (thông báo) |
| RB-313 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Employee (timeline/phát lại tuyến) |
| RB-314 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Shell (thông báo), Dashboard (trợ lý cảnh báo) |
| RB-315 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Shell, Employee, Dashboard (modal ảnh check-in) |
| RB-316 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Shell, Dashboard (panel Hoạt động) |
| RB-317 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Dashboard (panel Danh sách, dải KPI) |
| RB-318 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Dashboard (chấm online trong panel Danh sách) |
| RB-319 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Dashboard (ẩn marker trên bản đồ) |
| RB-320 | ĐANG HỎNG | — (hạ tầng) | — (hạ tầng) | không vẽ | web không lắng nghe `force_logout` → hệ quả tại Shell: header KHÔNG đăng xuất tức thì (chỉ mobile phản ứng); cùng RB-293 |
| RB-321 | ĐANG HỎNG | — (hạ tầng) | — (hạ tầng) | không vẽ | phát tới phòng không ai join → hệ quả tại ShellDialogs: Cài đặt không tự cập nhật, phải tải lại tay; cùng RB-300 |
| RB-322 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | ảnh hưởng Dev (mục snapshots, TTL 7 ngày) |
| RB-323 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Dashboard (panel Hoạt động), DailyReconciliation, SystemHealth (lần chạy cuối) |
| RB-324 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Cashflow, Reconcile, AccountingSettings (Kết nối ngân hàng) |
| RB-325 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại AccountingSettings (trạng thái đồng bộ) |
| RB-326 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | tiêu thụ tại Cashflow (trạng thái đồng bộ) |
| RB-327 | GIỮ NGUYÊN | — (hạ tầng) | — (hạ tầng) | không vẽ | cùng ý định RB-301 (Accounts › Lưu trữ dữ liệu); ảnh hưởng Employee (lịch sử) |

### F. Endpoint chưa có test tự động (RB-357…RB-360, 41 dòng)

| ID | Trạng thái bảo toàn | Vị trí (mã) | Artboard | Điều gì phải thấy được trên artboard | Ghi chú |
|---|---|---|---|---|---|
| RB-357-a | GIỮ NGUYÊN | HR-RP | Reports | Báo cáo ngày theo phạm vi trong tab Báo cáo công việc | cũng poll tại Dashboard (trợ lý cảnh báo), Shell (thông báo) |
| RB-357-b | GIỮ NGUYÊN | HR-LV | Leaves | Chọn nhiều đơn → "Duyệt"/"Từ chối" hàng loạt | |
| RB-358-a | GIỮ NGUYÊN | PY-DR | DailyReconciliation | Đối soát chấm công theo ngày | |
| RB-358-b | GIỮ NGUYÊN | PY-WS, PY-DR | Timesheets | Bảng công theo khoảng ngày, nguồn cho Kiểm tra chấm công | cũng dùng ở DailyReconciliation (modal Xuất bảng công) |
| RB-358-c | GIỮ NGUYÊN | HR-RP, DB-KPI | Reports | Số liệu tổng hợp kỳ trong tab Tổng quan hoạt động | cũng cấp dữ liệu Dashboard (dải KPI) |
| RB-358-d | GIỮ NGUYÊN | EMP | Employee | Phát lại tuyến đường | |
| RB-358-e | GIỮ NGUYÊN | EMP | Employee | Bảng tọa độ phân trang | |
| RB-358-f | GIỮ NGUYÊN | EMP | Employee | Tải ảnh đại diện hộ nhân viên | multer chạy trước permission (RB-305) |
| RB-358-g | GIỮ NGUYÊN | DB-MAP, ORG-ST | Dashboard | Danh sách vùng chấm công hiển thị trên bản đồ | cũng ở Organization (geofence), Shell (thông báo) |
| RB-358-h | GIỮ NGUYÊN | DB-MAP, ORG-ST | Dashboard | Vẽ vùng chấm công mới | cũng nút "Tạo" ở Organization |
| RB-358-i | GIỮ NGUYÊN | SH-SET | ShellDialogs | Đọc cài đặt hệ thống khi mở modal | |
| RB-358-j | GIỮ NGUYÊN | SH-SET | ShellDialogs | Nút "Lưu" cài đặt | không whitelist khóa, không audit (RB-302) |
| RB-358-k | ẨN THEO QUYỀN | SH-SET, SYS-HLT | ShellDialogs | Tab "Máy chủ" chỉ hiện cho developer + `mk role` | cũng ở SystemHealth |
| RB-358-l | ẨN THEO QUYỀN | SYS-SES | Sessions | Danh sách phiên đang hoạt động, chỉ developer + `mk role` | |
| RB-358-m | ẨN THEO QUYỀN | SYS-SES | Sessions | Nút "Buộc đăng xuất", UI chỉ developer nhưng BE chỉ cần IT + `mk role` | cùng câu hỏi RB-289 |
| RB-358-n | GIỮ NGUYÊN | DB-DRW | Dashboard | Ngày nghỉ miễn chấm công của một nhân viên (đọc) | |
| RB-358-o | GIỮ NGUYÊN | DB-DRW | Dashboard | Nút "Thêm" ngày nghỉ miễn chấm công hộ | không kiểm `attendance.exempt.manage` (RB-307) |
| RB-358-p | GIỮ NGUYÊN | DB-DRW | Dashboard | Nút "Xóa" ngày nghỉ miễn chấm công hộ | |
| RB-358-q | ẨN THEO QUYỀN | SYS-HLT | SystemHealth | Tổng quan hệ thống, gate vai trò IT trong controller + `mk role` | |
| RB-359-a | GIỮ NGUYÊN | PY-PER | PayrollPeriods | Danh sách kỳ lương | |
| RB-359-b | GIỮ NGUYÊN | PY-DET | PayrollDetail | Chi tiết kỳ lương | |
| RB-359-c | ẨN THEO QUYỀN | PY-PER | PayrollPeriods | Nút "Tạo kỳ", chỉ SUPER_ADMIN + `mk role` | |
| RB-359-d | ẨN THEO QUYỀN | PY-PER, PY-DET | PayrollPeriods | Nút "Sửa" kỳ, chỉ SUPER_ADMIN + `mk role` | cũng ở PayrollDetail |
| RB-359-e | ẨN THEO QUYỀN | PY-PER | PayrollPeriods | Nút "Xóa" + ConfirmModal, chỉ SUPER_ADMIN + `mk role` | |
| RB-359-f | ẨN THEO QUYỀN | PY-PER | PayrollPeriods | Nút "Phát hành", chỉ SUPER_ADMIN + `mk role` | |
| RB-359-g | ẨN THEO QUYỀN | PY-PER | PayrollPeriods | Nút "Thu hồi", chỉ SUPER_ADMIN + `mk role` | |
| RB-359-h | ẨN THEO QUYỀN | PY-PER | PayrollPeriods | Nút "Mở lại", chỉ SUPER_ADMIN + `mk role` | |
| RB-359-i | GIỮ NGUYÊN | PY-IMP | PayrollImport | Import bảng công Excel → phiếu | guard nới SA→ACCOUNTANT trong working tree |
| RB-359-j | GIỮ NGUYÊN | PY-DET | PayrollDetail | Nút "Tải lên" tệp lương (≤100 tệp × 5MB) | |
| RB-359-k | GIỮ NGUYÊN | PY-DET | PayrollDetail | Nút "Thay tệp" lương của một phiếu | |
| RB-359-l | GIỮ NGUYÊN | PY-DET | PayrollDetail | Nút "Xem" tệp lương | ghi dòng mỗi lần xem (RB-306) — tránh prefetch |
| RB-359-m | GIỮ NGUYÊN | PY-IMP | PayrollImport | Danh sách hồ sơ lương | |
| RB-359-n | GIỮ NGUYÊN | PY-IMP | PayrollImport | Nút "Import" hồ sơ lương hàng loạt | dùng chung control với bí danh RB-259 |
| RB-359-o | GIỮ NGUYÊN | PY-IMP | PayrollImport | Nút "Xem trước" import hồ sơ lương | |
| RB-359-p | GIỮ NGUYÊN | PY-IMP | PayrollImport | Nút "Xóa" hồ sơ lương | |
| RB-359-q | GIỮ NGUYÊN | PY-DET | PayrollDetail | Nút "Ghi đè" số tiền một khoản (row-lock) | |
| RB-359-r | GIỮ NGUYÊN | PY-DET | PayrollDetail | Nút "Bỏ ghi đè" | |
| RB-359-s | GIỮ NGUYÊN | PY-DET | PayrollDetail | Nút "Phát hành lương" (PUBLISHED + thông báo + đẩy) | |
| RB-360-a | GIỮ NGUYÊN | KT-DT | Cashflow | Danh sách chuyển quỹ | |
| RB-360-b | GIỮ NGUYÊN | KT-BC | AccountingReports | Nút "Xuất Excel giao dịch ngân hàng" (≤10.000 dòng, ≤366 ngày) | |
| RB-360-c | GIỮ NGUYÊN | KT-HS | Entries | Nút "Tải thêm" lịch sử hồ sơ (phân trang offset) trong tab Lịch sử | |

---

## Các ĐỀ XUẤT (CHƯA CÓ UI) cần có mặt trên artboard

15 dòng `CHƯA CÓ UI`, gom theo artboard để người kiểm tra đối chiếu khi artboard đó được vẽ:

**PayrollAdjust** (6 — toàn bộ nghiệp vụ "Điều chỉnh lương" là màn mới)
- RB-253 "Yêu cầu điều chỉnh" (trên phiếu đã phát hành)
- RB-254-a tab "Điều chỉnh" trong drawer phiếu
- RB-254-b bảng danh sách điều chỉnh toàn tổ chức + bộ lọc trạng thái
- RB-255-a "Duyệt" (chỉ SUPER_ADMIN)
- RB-255-b "Từ chối" + ô lý do (chỉ SUPER_ADMIN)
- RB-256 "Rút lại" (chỉ người gửi)

**Organization** (4)
- RB-261-a "Sửa" geofence
- RB-261-b "Xóa" geofence + ConfirmModal
- RB-262-a drawer chi tiết phòng ban
- RB-262-b drawer chi tiết đội

**Cashflow** (2)
- RB-265-a "Hoàn tất chuyển quỹ"
- RB-265-b "Gỡ liên kết" + ConfirmModal

**Entries** (1)
- RB-263 "Sửa đối tác" trong tab Thông tin

**AccountingSettings** (1)
- RB-264 "Xử lý hộp thư ngay" (chỉ SUPER_ADMIN)

**Shell** (1)
- RB-272 "Đổi mật khẩu" trong menu tài khoản

Ngoài 15 dòng trên, 3 dòng `CẦN LÀM RÕ` có ứng viên UI nhưng chưa quyết (không tính vào 15): RB-257-a/PayrollDetail, RB-257-b/PayrollImport, RB-266/Dev, RB-268/Shell — vẽ theo hành vi hiện tại + `mk ask`, không coi là đề xuất đã chốt.

---

## Câu hỏi RB chưa trả lời (gom theo nhóm)

**Nhóm 1 — Vai trò & phân quyền (RBAC)**
- RB-364 (RB-288, Dashboard/Timesheets/Gallery) — ACCOUNTANT được thấy gì; Role có `RolePermission` nào trong production?
- RB-365 (RB-286, RB-309, Organization/Employee) — ai tạo Role `IT/ACCOUNTANT/SUPER_ADMIN` và permission `system.manage`/`attendance.exempt.manage` trong production?
- RB-366 (RB-283, Login/Shell) — MANAGER có dùng web-admin không?
- RB-367 (RB-284, Shell) — IT có giữ bypass toàn bộ `requirePermission` dù web ẩn trang?
- RB-377 (RB-307, RB-309, Dashboard/Employee) — `attendance.exempt.manage` có nên bắt buộc?
- RB-378 (RB-295, Dashboard/DailyReconciliation/Timesheets/PayrollImport) — vì sao MANAGER/ACCOUNTANT bị loại khỏi roster/bảng công? `STAFF` còn thật không?
- RB-387 (toàn mục B) — có nên ràng buộc client web vs mobile?
- Không có số: RB-287 (Accounts) vô hiệu hóa nút theo người tạo/vai trò?; RB-292 (Accounts) ma trận quyền tĩnh hay đọc từ `RolePermission`?; RB-294 (Accounts/Employee) tên hiển thị vai trò chính thức "USER" hay "EMPLOYEE"?

**Nhóm 2 — Payroll: quy trình & endpoint chưa mount**
- RB-368 (RB-297, RB-299, PayrollDetail/mobile) — `terms.ts`, `payrollRun.ts` chưa mount: phát hành theo thứ tự nào?
- RB-369 (RB-258, RB-296, PayrollDetail) — `assign-salary-file` vs `/salary-files/assign`: bên nào đổi?
- RB-370 (RB-285, RB-297, PayrollPeriods/PayrollDetail) — `payrollRun` cho IT có chủ ý không (lệch toàn bộ payroll)?
- RB-371 (RB-253…256, PayrollAdjust) — yêu cầu/duyệt/rút điều chỉnh lương đặt ở đâu; TaskInbox "Xem điều chỉnh" có nên bấm được?
- RB-372 (RB-257-a/b, PayrollDetail/PayrollImport) — 2 endpoint tạo/thay phiếu lương còn cần không?

**Nhóm 3 — Hợp đồng API lệch & UI chưa có kế hoạch**
- RB-373 (RB-298, ShellDialogs) — bảng lệnh đổi sang `/admin/employees` hay backend thêm bí danh?
- RB-374 (RB-261…265, Organization/Entries/Cashflow/AccountingSettings) — có dự kiến UI cho sửa đối tác, sửa/xóa geofence, gỡ/hoàn tất chuyển quỹ, xử lý hộp thư tay?

**Nhóm 4 — Audit & ghi vết**
- RB-382 (RB-290, RB-291, AuditLog) — SUPER_ADMIN có được xem các action kỹ thuật/nghiệp vụ hiện bị ẩn khỏi bộ lọc?
- RB-383 (RB-301, RB-302, RB-303, Accounts/ShellDialogs/Organization) — ghi cấu trúc tổ chức, `PUT /admin/settings`, `DELETE /admin/data/retention` có nên bắt buộc audit?
- Không có số: RB-306 (Entries/PayrollDetail/Dev/Shell) drawer/hover-preview mới có nên tránh gọi GET gây ghi audit thừa?; RB-308 (Entries) có cần gộp lịch sử kế toán vào Nhật ký cho SUPER_ADMIN?

**Nhóm 5 — Bảo mật & phiên đăng nhập (ngoài phạm vi redesign, chỉ ghi nhận)**
- RB-384 (RB-304, Accounts/Shell) — đặt lại/đổi mật khẩu có nên thu hồi phiên hiện có?
- RB-385 (RB-305, Employee) — upload avatar chạy multer trước kiểm quyền — đã biết/chấp nhận?
- Không có số: RB-289 (Sessions) — thu hồi phiên có nên gate developer như danh sách?

**Nhóm 6 — Hạ tầng & vận hành**
- RB-379 (RB-266, Dev) — danh tính developer cứng `vongoccuong` có vĩnh viễn không?
- RB-380 (toàn mục E) — cron chạy trên mọi instance: production có đúng 1 instance không?
- RB-381 (RB-300, RB-321, ShellDialogs) — `settings:updated` nên phát tới phòng nào?

**Nhóm 7 — Nghiệp vụ khác chưa rõ**
- RB-375 (RB-267, hạ tầng) — tăng ca bắt đầu bằng đường nào trong thực tế?
- RB-376 (RB-275-a, hạ tầng) — ai tạo `Task`/`TaskPoint`?
- RB-386 (không gắn dòng matrix cụ thể) — `GET /accounting/context` trả `canApproveNow` hard-code `true`: quy tắc duyệt sẽ đổi thế nào, UI có cần biến thể theo vai trò?
- Không có số: RB-268 (Shell) — web có cần nút "Đánh dấu tất cả đã đọc" hay giữ biên nhận `web/read`?
