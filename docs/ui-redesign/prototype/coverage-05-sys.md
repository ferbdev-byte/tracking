# Coverage 05 — Hệ thống: Nhật ký, Phiên đăng nhập, Sức khỏe hệ thống, Dev (prefix `SY`)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/05-audit-sessions-health-dev.md` (214 dòng: SY-001…155, SY-EP-01…16, SY-EV-01…22, SY-H-01…12, SY-CL-01/02/04/07/08/09/10/11/20). Artboard sở hữu: `AuditLog.dc.html`, `Sessions.dc.html`, `SystemHealth.dc.html`, `Dev.dc.html` (desktop 1360×960, rail + header dùng chung từ `Shell.dc.html`, role switcher 5 vai trò, seg Trạng thái 5 mức: Bình thường · Trống · Lỗi · Không có quyền · Đang tải).

Viết tắt artboard: **AL** = AuditLog, **SE** = Sessions, **SH** = SystemHealth, **DV** = Dev. "Khác" = artboard của mảng khác (ShellDialogs, ShellMobile, Shell, Accounts, Help…) — chỉ ghi vị trí, không vẽ ở mảng 05.

## Bảng phủ

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
| --- | --- | --- | --- |
| SY-001 | AL, SE, SH, DV | Rail › nhóm Hệ thống › "Nhật ký" (`aria-current="page"` ở AL); role switcher ẩn với ACCOUNTANT | ẨN THEO QUYỀN — hiện với IT / SUPER_ADMIN / ADMIN |
| SY-002 | Khác (ShellMobile) | Thanh tab dưới / sheet "Thêm" | ĐỔI CHỖ — mobile, không thuộc artboard desktop mảng 05 |
| SY-003 | Khác (ShellDialogs) | Bảng lệnh Ctrl+K › "Nhật ký hệ thống" | ẨN THEO QUYỀN — header mỗi artboard có nút "Tìm kiếm nhanh… Ctrl K" làm lối vào |
| SY-004 | AL, SE, SH, DV | Rail › nhóm Nhà phát triển › "Dev" — chỉ hiện khi switcher = IT + developer (`aria-current` ở DV) | ẨN THEO QUYỀN |
| SY-005 | AL, SE, SH, DV | Rail › "Hệ thống" (chỉ IT + developer; `aria-current` ở SH) | ẨN THEO QUYỀN — cổng kép IT + devOnly giữ nguyên |
| SY-006 | AL, SE, SH, DV | Rail › "Phiên đăng nhập" (chỉ IT + developer; `aria-current` ở SE) | ẨN THEO QUYỀN |
| SY-007 | — | Sidebar cũ gộp vào rail (cùng `NAV_ITEMS`) | GỘP — không vẽ riêng; "Đăng xuất" ở chân rail mang `?` (SY-097) |
| SY-008 | Khác (Login/Shell) | Cổng `isAuthenticated` | ẨN THEO QUYỀN — hạ tầng khung; các artboard chỉ mô phỏng 5 vai trò hợp lệ |
| SY-009 | SE, SH, DV | Trạng thái "Không có quyền" và mọi vai trò ≠ IT + developer: `<p role="status">Trang này yêu cầu quyền nhà phát triển đã xác minh.</p>` + danh sách vai trò bị chặn; SE › trạng thái Đang tải có dòng "Đang xác minh quyền nhà phát triển…" `ĐỀ XUẤT` | ẨN THEO QUYỀN — thông điệp giữ nguyên, bổ sung trạng thái tải |
| SY-010 | AL | Switcher ACCOUNTANT hoặc seg "Không có quyền" → thẻ "Không có quyền" chặn render + "Về Bảng điều khiển" | ẨN THEO QUYỀN — thay cho nội dung hiện thoáng qua rồi redirect |
| SY-011 | AL | `h1` "Nhật ký thao tác (Audit Log)" + phụ đề; header route "Nhật ký" | GIỮ NGUYÊN |
| SY-012 | AL | Thanh công cụ › "Làm mới" (disabled + "Đang tải…" khi Đang tải; giữ bộ lọc, về trang 1) | GIỮ NGUYÊN |
| SY-013 | AL | Banner "Lưu ý: Bạn đang xem bản rút gọn." khi switcher = ADMIN / SUPER_ADMIN, kèm câu phạm vi theo vai trò + `THEO QUYỀN` | ẨN THEO QUYỀN — thêm câu phạm vi, logic không đổi |
| SY-014 | AL | Trạng thái Lỗi › hộp đỏ "Không thể tải nhật ký thao tác" + "Yêu cầu thất bại (500)" + nút "Đóng"; bảng cũ vẫn hiện; "Làm mới" là thử lại | GIỮ NGUYÊN |
| SY-015 | AL | Thẻ "Bộ lọc tra cứu" | GIỮ NGUYÊN |
| SY-016 | AL | Seg khoảng ngày › "Hôm nay" + `?` | CẦN LÀM RÕ — múi giờ trình duyệt vs "(Giờ VN)" |
| SY-017 | AL | Seg › "7 ngày qua" (mặc định khi mở: 27/10 → 03/11) | GIỮ NGUYÊN |
| SY-018 | AL | Seg › "30 ngày qua" | GIỮ NGUYÊN |
| SY-019 | AL | Seg › "Tùy chọn" (chỉ đổi preset, giữ ngày; sửa ô ngày cũng chuyển sang Tùy chọn) | GIỮ NGUYÊN |
| SY-020 | AL | Ô "Từ ngày (Giờ VN)" `type=date` | GIỮ NGUYÊN |
| SY-021 | AL | Ô "Đến ngày (Tối đa 90 ngày)" `type=date` | GIỮ NGUYÊN |
| SY-022 | AL | Select "Loại thao tác" (aria "Lọc theo loại thao tác"); tuỳ chọn dựng theo vai trò: ALL + 7 nghiệp vụ; IT/SUPER_ADMIN thêm 5 mã tài khoản; IT thêm Đặt lại mật khẩu; thêm các mục "(đề xuất)" + `?`/`ĐỀ XUẤT` | GIỮ NGUYÊN — mở rộng theo SY-CL-08 chỉ là đề xuất |
| SY-023 | AL | Select "Người thực hiện" + `?`; người xem không phải IT không thấy tài khoản IT | CẦN LÀM RÕ — lỗi nạp im lặng → dropdown rỗng (ghi ở câu hỏi) |
| SY-024 | AL | Link "Xóa tất cả bộ lọc" trong thẻ bộ lọc (khi có lọc) và trong trạng thái Trống | GIỮ NGUYÊN |
| SY-025 | AL | Dải chip bộ lọc đang áp dụng (Hành động / Người thực hiện / Khoảng ngày, nút ×) + `ĐANG HỎNG` | ĐANG HỎNG — hôm nay tính nhưng không render |
| SY-026 | AL | Nút bản mẫu "Mô phỏng khoảng > 90 ngày" → thông báo đỏ "Khoảng thời gian tra cứu không được vượt quá 90 ngày…"; không gọi API, bảng giữ dữ liệu cũ | GIỮ NGUYÊN — from > to không kiểm client (ghi chú) |
| SY-027 | AL | Nguồn dữ liệu: bảng mô phỏng `GET /admin/audit-logs` (from/to/limit 20/action/actorId/cursor) | GIỮ NGUYÊN — logic không đổi |
| SY-028 | AL | Đổi preset/ngày/action/actor → bảng tính lại ngay (trang 1), không polling | GIỮ NGUYÊN |
| SY-029 | AL | Bảng 6 cột Thời gian / Người thực hiện / Hành động / Đối tượng / Địa chỉ IP / Chi tiết trong hộp `overflow-x:auto` | GIỮ NGUYÊN — biến thể thẻ mobile thuộc artboard mobile (chưa đăng ký cho mảng 05) |
| SY-030 | AL | Ô Thời gian là `.rowbtn` mở drawer; dòng chọn tô `--tint`, hover `--sunk` | GIỮ NGUYÊN |
| SY-031 | AL | Nút "Xem ›" cột Chi tiết | GIỮ NGUYÊN |
| SY-032 | AL | Trạng thái Đang tải › bảng khung xương 6 dòng | GIỮ NGUYÊN |
| SY-033 | AL | Trạng thái Trống (hoặc lọc hết) › "Không tìm thấy nhật ký thao tác" + mô tả + "Xóa tất cả bộ lọc" khi đang lọc | GIỮ NGUYÊN — minh hoạ 3D thay bằng icon SVG |
| SY-034 | AL | Chân bảng › "Xem thêm các thao tác cũ hơn" (hiện khi còn dữ liệu; bản mẫu 6 dòng/trang để thấy nút) | GIỮ NGUYÊN — 20/trang ghi ở chân bảng |
| SY-035 | AL | Cột Thời gian `dd/MM/yyyy HH:mm:ss` mono | GIỮ NGUYÊN |
| SY-036 | AL | Cột Người thực hiện: avatar chữ cái + tên; dòng mẫu r11 actor null → nghiêng "Hệ thống" | GIỮ NGUYÊN |
| SY-037 | AL | Chip hành động theo `ACTION_CONFIG` (13 mã có nhãn); mã lạ → chip xám mã thô | GIỮ NGUYÊN — 9 màu Tailwind ánh xạ về 5 tông chip Calm Enterprise (ghi ở Quyết định) |
| SY-038 | AL | Cột Đối tượng: `resourceType` + `<code>` 8 ký tự + "..." | GIỮ NGUYÊN |
| SY-039 | AL | Cột Địa chỉ IP: "—" với ADMIN/SUPER_ADMIN, có IP với IT; tiêu đề cột gắn `THEO QUYỀN · IT` khi bị mask | ẨN THEO QUYỀN |
| SY-040 | AL | `aside.drawer role="dialog" aria-modal` "Chi tiết nhật ký thao tác": nút ×, nút chân "Đóng"; ghi chú Esc/bẫy focus bổ sung | GIỮ NGUYÊN |
| SY-041 | AL | Drawer › pill "Log ID: …" (title "Sao chép Log ID") → toast "Đã chép: Log ID: …" | GIỮ NGUYÊN — toast lỗi "Không thể sao chép" không mô phỏng |
| SY-042 | AL | Drawer › khối "Hành động thực hiện" (chip) + "Mã sự kiện" (mono) | GIỮ NGUYÊN |
| SY-043 | AL | Drawer › "Tóm tắt thao tác (máy chủ sinh)"; ẩn khi rỗng (r9, r10, r14) | GIỮ NGUYÊN |
| SY-044 | AL | Drawer › thẻ "Thời gian (Giờ VN)" | GIỮ NGUYÊN |
| SY-045 | AL | Drawer › thẻ "Địa chỉ IP" + pill sao chép, chỉ IT + khi có IP, gắn `THEO QUYỀN · IT` | ẨN THEO QUYỀN |
| SY-046 | AL | Drawer › thẻ "Loại tài nguyên" | GIỮ NGUYÊN |
| SY-047 | AL | Drawer › thẻ "Mã đối tượng" pill sao chép hoặc "N/A" (r10) | GIỮ NGUYÊN |
| SY-048 | AL | Drawer › khối "Người thực hiện" avatar, tên, `@username • ROLE` (ghi rõ là cột `User.role`); null → "Hệ thống hoặc người dùng đã bị xóa" | GIỮ NGUYÊN |
| SY-049 | AL | Drawer › `<pre>` "Dữ liệu chi tiết (Metadata JSON)" + "Sao chép mã" → "Đã chép!"; dòng lương có thêm hai `<pre>` Trước/Sau; khi bị mask → thẻ nét đứt "Máy chủ không trả metadata cho vai trò này" | ẨN THEO QUYỀN — IT, hoặc SUPER_ADMIN với hành động lương |
| SY-050 | AL | Trạng thái "Không có quyền": câu 403 "Bạn không có quyền truy cập nhật ký thao tác" | GIỮ NGUYÊN — logic BE |
| SY-051 | AL | Ô ngày + thông báo 90 ngày (SY-026) | GIỮ NGUYÊN — logic BE, không vẽ thêm |
| SY-052 | AL | Dữ liệu mẫu lọc theo vai trò: ADMIN chỉ nghiệp vụ; SUPER_ADMIN + tài khoản + lương/kế toán; IT mọi mã trừ PAYROLL/ACCOUNTING | GIỮ NGUYÊN — logic BE mô phỏng trong `visibleFor` |
| SY-053 | AL | Dòng của actor IT (levanc, vongoccuong) ẩn với SUPER_ADMIN/ADMIN trừ dòng lương; dropdown actor cũng bỏ IT | GIỮ NGUYÊN — logic BE mô phỏng |
| SY-054 | AL | Dòng `DEV_VIEW` (r10) chỉ hiện khi switcher = IT + developer | GIỮ NGUYÊN — logic BE mô phỏng |
| SY-055 | AL | Mask IP/metadata theo vai trò (SY-039, SY-045, SY-049) | GIỮ NGUYÊN — logic BE mô phỏng |
| SY-056 | AL | Drawer › dòng chú thích dưới JSON: khoá nhạy cảm bị loại, cắt 2048 byte | GIỮ NGUYÊN — hạ tầng, chỉ ghi chú |
| SY-057 | Khác (Accounts → ShellDialogs) | Modal "Vô hiệu hóa tài khoản" | GIỮ NGUYÊN — mảng 04/01 |
| SY-058 | Khác (Accounts → ShellDialogs) | Modal "Xóa tài khoản vĩnh viễn" | GIỮ NGUYÊN — mảng 04/01 |
| SY-059 | Khác (ShellDialogs) | ConfirmModal › đếm ngược 3 s | GIỮ NGUYÊN — mảng 01 |
| SY-060 | Khác (ShellDialogs) | ConfirmModal › textarea lý do | GIỮ NGUYÊN — mảng 01 |
| SY-061 | Khác (ShellDialogs) | ConfirmModal › checkbox trách nhiệm | GIỮ NGUYÊN — mảng 01 |
| SY-062 | Khác (ShellDialogs) | ConfirmModal › thông báo "Thao tác nhạy cảm…" + nút | GIỮ NGUYÊN — mảng 01 |
| SY-063 | Khác (ShellDialogs) | ConfirmModal › reset state khi mở lại | ĐANG HỎNG — mảng 01 |
| SY-064 | Khác (ShellDialogs) | ConfirmModal › header tên hành động/đối tượng | ĐANG HỎNG — mảng 01 |
| SY-065 | — | Audit `USER_LOCK/UNLOCK/DELETE` | GIỮ NGUYÊN — hạ tầng; AL có dòng mẫu USER_LOCK (r2) với metadata `{isActive, username}` |
| SY-066 | SE | Boundary + ghi chú "Sau boundary, trang còn kiểm JWT role ≠ IT → về Bảng điều khiển" | ẨN THEO QUYỀN |
| SY-067 | SE | `h1` "Quản lý phiên đăng nhập" + chip đỏ "IT Exclusive" + phụ đề; header route "Phiên đăng nhập" | GIỮ NGUYÊN |
| SY-068 | SE | "Làm mới" (aria "Làm mới dữ liệu phiên"; disabled + "Đang tải…" khi Đang tải) | GIỮ NGUYÊN |
| SY-069 | SE | 3 thẻ thống kê "Tổng tài khoản hoạt động" / "Đang trực tuyến (Socket)" (chấm xanh) / "Đang trong ca làm việc"; luôn render (0 khi Trống/Lỗi) | GIỮ NGUYÊN |
| SY-070 | SE | Ô tìm kiếm (placeholder đúng) + nút × xoá; khớp username/tên/mã NV/phòng ban/vai trò | GIỮ NGUYÊN |
| SY-071 | SE | Seg "Tất cả (n) / Trực tuyến (n) / Trong ca (n)"; số đếm không phụ thuộc ô tìm | GIỮ NGUYÊN |
| SY-072 | SE | Trạng thái Lỗi › hộp "Không thể tải dữ liệu" + câu 403 / "Yêu cầu thất bại (status)" + "Thử lại" + `?` SY-121 | GIỮ NGUYÊN |
| SY-073 | SE | Trạng thái Đang tải › khung xương 6 dòng | GIỮ NGUYÊN |
| SY-074 | SE | Trạng thái Trống › "Chưa có phiên làm việc nào"; lọc không ra › "Không tìm thấy người dùng phù hợp" + "Đặt lại bộ lọc" | GIỮ NGUYÊN |
| SY-075 | SE | Bảng 6 cột Người dùng / Vai trò / Phòng ban / Kết nối Socket / Ca làm việc / Vị trí gần nhất / Thao tác IT (`overflow-x:auto`) | GIỮ NGUYÊN |
| SY-076 | SE | Ô Người dùng: avatar 2 chữ cái + chấm xanh (title "Đang kết nối Socket"), tên, chip "Bạn", `@username · Mã: NV-…` | GIỮ NGUYÊN |
| SY-077 | SE | Chip vai trò (IT đỏ, SUPER_ADMIN navy, ADMIN hổ phách, MANAGER xanh, khác xám) + phòng ban / "Chưa phân ban" | GIỮ NGUYÊN — bảng màu ánh xạ về 5 tông chip |
| SY-078 | SE | "Trực tuyến (n)" với chấm ping hoặc "Ngoại tuyến" | GIỮ NGUYÊN |
| SY-079 | SE | "Trong ca từ HH:mm:ss" + "Heartbeat: HH:mm:ss dd/MM" hoặc "-" | GIỮ NGUYÊN |
| SY-080 | SE | `lat, lng` 5 số lẻ + giờ hoặc "-"; tiêu đề cột `THEO QUYỀN · developer`; chân bảng ghi "mỗi lần đọc ghi 1 dòng audit DEV_VIEW/DevSessions" | GIỮ NGUYÊN |
| SY-081 | SE | Nút dòng "Buộc đăng xuất" (title đúng) → modal | GIỮ NGUYÊN — kèm `?` của SY-090 |
| SY-082 | SE | Chip "Chính mình" (title) / "Tài khoản IT" (title) thay nút | GIỮ NGUYÊN |
| SY-083 | SE | Modal `role="dialog"` "Xác nhận buộc đăng xuất" + phụ đề, thẻ đối tượng, 4 gạch đầu dòng, nút × (disabled khi thu hồi), backdrop không đóng, Esc bổ sung | GIỮ NGUYÊN |
| SY-084 | SE | Textarea "Lý do buộc đăng xuất (tùy chọn)" `maxlength=200` + bộ đếm `n / 200 ký tự` + placeholder đúng | GIỮ NGUYÊN |
| SY-085 | SE | "Hủy bỏ" / "Xác nhận thu hồi" ("Đang thu hồi..." khi gửi; cả hai disabled) | GIỮ NGUYÊN |
| SY-086 | SE | Toast "Đã buộc đăng xuất tài khoản @x thành công." sau xác nhận; câu lỗi ghi trong modal | GIỮ NGUYÊN |
| SY-087 | Khác (mobile) | Biến thể thẻ mobile | GIỮ NGUYÊN — không có artboard mobile đăng ký cho `/sessions`; desktop giữ đủ trường (kể cả Heartbeat) |
| SY-088 | SE | Chân bảng "Hiển thị {n} / {m} tài khoản" + "Dữ liệu chỉ cập nhật khi ấn Làm mới" | GIỮ NGUYÊN — sửa câu chữ theo ma trận |
| SY-089 | SE | Tab "Phiên đang hoạt động `/admin/sessions/active`"; ghi chú 200 dòng, thứ tự online → trong ca → username | GIỮ NGUYÊN — logic BE |
| SY-090 | SE | `?` cạnh "Buộc đăng xuất"; switcher = IT (không developer) › thẻ nét đứt `ĐỀ XUẤT` + `?` "IT thường: thu hồi phiên theo tài khoản" | CẦN LÀM RÕ — BE rộng hơn UI |
| SY-091 | Khác (Shell/ShellDialogs) | Menu tài khoản › "Thiết bị & phiên đăng nhập" (menu header có trong mọi artboard, hành vi ở ShellDialogs) | GIỮ NGUYÊN — mảng 01 |
| SY-092 | Khác (ShellDialogs) | Dialog "Thiết bị & phiên đăng nhập" | GIỮ NGUYÊN — SE › "Thêm" liên kết tới `ShellDialogs.dc.html` |
| SY-093 | Khác (ShellDialogs) | Dialog › nạp / lỗi / rỗng / 503 | CẦN LÀM RÕ — mảng 01 |
| SY-094 | Khác (ShellDialogs) | Dialog › "Tải lại" | GIỮ NGUYÊN — mảng 01 |
| SY-095 | Khác (ShellDialogs) | Dialog › thẻ phiên | GIỮ NGUYÊN — mảng 01 |
| SY-096 | Khác (ShellDialogs) | Dialog › "Đăng xuất phiên này" | GIỮ NGUYÊN — mảng 01 |
| SY-097 | Khác (Shell) | 5 lối "Đăng xuất" — chân rail mỗi artboard giữ nút "Đăng xuất" + `?` | CẦN LÀM RÕ — mảng 01 |
| SY-098 | — | `resolveAuthSession` | GIỮ NGUYÊN — hạ tầng, không vẽ |
| SY-099 | — | `POST /auth/logout` | GIỮ NGUYÊN — hạ tầng, không vẽ |
| SY-100 | SH | Trạng thái "Không có quyền" › dưới boundary: thẻ "Quyền truy cập bị giới hạn" với câu đúng + "Về Bảng điều khiển ngay" + ghi chú tự chuyển 2 s | ẨN THEO QUYỀN |
| SY-101 | SH | `h1` "Giám sát hệ thống (System Health)" + chip "Chỉ dành cho IT" + phụ đề; header route "Hệ thống" | GIỮ NGUYÊN |
| SY-102 | SH | Nút bật/tắt "Tự động làm mới (30s): BẬT/TẮT" (`aria-pressed`, chấm xanh khi bật; mặc định TẮT); bật → thẻ CSDL về "Chưa đo" | GIỮ NGUYÊN |
| SY-103 | SH | "Làm mới ngay" (probe=1; disabled khi Đang tải) → thẻ CSDL có số đo | GIỮ NGUYÊN |
| SY-104 | SH | Banner "Ghi chú hệ thống: …" + "Cập nhật lúc: 03/11/2026 09:42:10 (Giờ VN)" | GIỮ NGUYÊN |
| SY-105 | SH | Seg bản mẫu "Vượt ngưỡng" → cảnh báo đỏ "CẢNH BÁO TÀI NGUYÊN… (91% > 80%)" | GIỮ NGUYÊN — ngưỡng 80 |
| SY-106 | SH | Seg "Vượt ngưỡng" → cảnh báo hổ phách "CẢNH BÁO DATABASE… (1.240ms > 800ms)" | GIỮ NGUYÊN — ngưỡng 800 |
| SY-107 | SH | Trạng thái Lỗi › banner đỏ với 3 câu lỗi, dữ liệu cũ vẫn hiện + "Thử lại" | GIỮ NGUYÊN |
| SY-108 | SH | Thẻ KPI "Cơ sở dữ liệu": `{ms} ms`, chip healthy/unhealthy, "3 Pings:" chip màu theo ngưỡng; "Chưa đo" khi auto-refresh; viền đổi theo ngưỡng; `?` | CẦN LÀM RÕ — giữ probe cuối khi auto-refresh? |
| SY-109 | SH | Thẻ "Bộ nhớ hệ thống": %, thanh, `(used / total MB)`, Heap, RSS; đỏ khi > 80 | GIỮ NGUYÊN |
| SY-110 | SH | Thẻ "Thời gian chạy (Uptime)": `X ngày Y giờ Z phút S giây`, Node version, commit 7 ký tự | GIỮ NGUYÊN |
| SY-111 | SH | Thẻ "Kết nối thời gian thực": sockets đang mở + chấm ping "n nhân viên đang stream GPS (2m)" | GIỮ NGUYÊN |
| SY-112 | SH | Biểu đồ thanh ngang `div` "Độ trễ API Routes (p50 / p95 ms)": top 6 route, nhãn cắt 18 ký tự, "Tổng requests"; khung xương khi tải; "Chưa có dữ liệu gọi API để vẽ biểu đồ" khi Trống | GIỮ NGUYÊN — không thư viện |
| SY-113 | SH | Biểu đồ thanh xếp chồng "Hiệu suất Bộ nhớ đệm (Cache)" Hits/Misses cho Auth User / Permissions / Reports; "Chưa có dữ liệu cache" khi Trống | GIỮ NGUYÊN |
| SY-114 | SH | Thẻ "Dữ liệu Location (Tọa độ)" — "Ước lượng pg_class (cache 5p)"; "..." khi tải; "chưa có ước lượng" khi Trống | GIỮ NGUYÊN |
| SY-115 | SH | Thẻ "Dữ liệu AuditLog (Nhật ký)" | GIỮ NGUYÊN |
| SY-116 | SH | Thẻ "Dữ liệu Checkin (Chấm công)" | GIỮ NGUYÊN |
| SY-117 | SH | Bảng "Thống kê Hiệu năng API theo Route" + phụ đề 50 routes, chip `{n} routes`; cột đúng; 5xx > 0 chip đỏ; p95 > 800 đỏ / > 300 hổ phách; khung xương 4 dòng; rỗng "Chưa có lưu lượng API nào được ghi nhận" | GIỮ NGUYÊN |
| SY-118 | SH | Bảng "20 Lỗi 5xx Gần Nhất (Vòng đệm RAM)" + phụ đề sanitized, chip `{n} sự kiện`; cột đúng; khung xương 2 dòng; rỗng dấu check xanh "Hệ thống hoạt động ổn định…" | GIỮ NGUYÊN |
| SY-119 | SH | Drawer "Chi tiết kỹ thuật" › dòng `dbPingsData` (gợi ý, không bắt buộc) | GIỮ NGUYÊN — mã chết, không ảnh hưởng parity |
| SY-120 | SH, DV | Payload `/admin/system/overview` thể hiện qua thẻ KPI, biểu đồ, bảng, thẻ Cron, drawer kỹ thuật | GIỮ NGUYÊN — logic BE |
| SY-121 | SE, SH, DV | `?` trong hộp lỗi của SE/DV: "401/403/404 qua devFetch tắt toàn bộ UI developer" | CẦN LÀM RÕ |
| SY-122 | Khác (ShellDialogs) | Cài đặt › tab "Máy chủ" — SH "Thêm" và DV liên kết "Cài đặt › Máy chủ" tới `ShellDialogs.dc.html` | CẦN LÀM RÕ — mảng 01 |
| SY-123 | Khác (ShellDialogs) | Tab Máy chủ › thẻ CPU | GIỮ NGUYÊN — mảng 01 |
| SY-124 | Khác (ShellDialogs) | Tab Máy chủ › thẻ RAM | GIỮ NGUYÊN — mảng 01 |
| SY-125 | Khác (ShellDialogs) | Tab Máy chủ › thẻ Độ trễ Database | CẦN LÀM RÕ — mảng 01 |
| SY-126 | Khác (ShellDialogs) | Tab Máy chủ › thẻ Tiến trình & Lịch trình | CẦN LÀM RÕ — mảng 01; DV ghi chú "cron chạy mỗi phút, 17:30 là mốc cắt" |
| SY-127 | Khác (ShellDialogs) | Tab "Bảo mật & Phiên" › 2FA placeholder | GIỮ NGUYÊN — mảng 01 |
| SY-128 | Khác (ShellDialogs) | Tab "Bảo mật & Phiên" › Force Logout All placeholder | CẦN LÀM RÕ — mảng 01 |
| SY-129 | DV | Boundary cho mọi vai trò ≠ IT + developer; ghi chú "trang trả null tới khi cờ đúng, không kiểm JWT role" | ẨN THEO QUYỀN |
| SY-130 | DV | `h1` "Dev · Chẩn đoán hệ thống" + "Làm mới" ("Đang tải…"; aria nêu 2 gọi song song); header route "Dev" | GIỮ NGUYÊN |
| SY-131 | DV | Dòng phụ đề "Snapshot chỉ từ thiết bị dev, lưu 7 ngày…" | GIỮ NGUYÊN |
| SY-132 | DV | Hàng liên kết "Sức khỏe server" → `SystemHealth.dc.html`, "Phiên hoạt động" → `Sessions.dc.html` (+ "Cài đặt › Máy chủ" → `ShellDialogs.dc.html`) | GIỮ NGUYÊN |
| SY-133 | DV | Trạng thái Lỗi › `role="alert"` đỏ với 3 câu lỗi + `?` SY-121 + "Thử lại" | GIỮ NGUYÊN |
| SY-134 | DV | 4 thẻ số "Uptime (giây)" / "Socket" / "RAM RSS (MB)" / "GPS p95 (ms)" (số thô; "Chưa có mẫu" khi Trống) | GIỮ NGUYÊN |
| SY-135 | DV | Khối "Độ trễ GPS & cron đóng ca": câu đúng định dạng; "Chưa có kết quả" khi Trống | GIỮ NGUYÊN |
| SY-136 | DV | Mục "API /location/batch": `{total} request · 4xx · 5xx · p95 xử lý`; khi không có lưu lượng chỉ ghi chú (hôm nay không in gì) | GIỮ NGUYÊN |
| SY-137 | DV | Bảng "Thiết bị dev" caption sr-only, 8 cột đúng nhãn; ISO thô; "Đang chạy"/"Đã dừng"; rỗng "Chưa có snapshot. Mở modal chẩn đoán trên thiết bị dev để gửi." | GIỮ NGUYÊN |
| SY-138 | DV | Nút dòng "Xem" → drawer lịch sử (ghi 404 "Device not found" + `?` SY-121) | GIỮ NGUYÊN |
| SY-139 | DV | Chân bảng › "Thiết bị tiếp theo" (disabled khi tải; không có "trước") | GIỮ NGUYÊN |
| SY-140 | DV | Drawer "Lịch sử {deviceId8}": help đúng câu; mỗi snapshot `receivedAt · pending · cách ly · OTA`; chip `REASON: count (xx.x%)` hoặc "Không có điểm bỏ trong mẫu"; "Trang lịch sử tiếp theo" | GIỮ NGUYÊN — drawer theo nguyên tắc 3 |
| SY-141 | DV | Chip "Nguồn: mobile POST /dev/snapshots (≤16 KB, ±15 phút, zod strict)" ở đầu bảng thiết bị | GIỮ NGUYÊN — UI gửi ở mobile |
| SY-142 | DV | Thẻ nét đứt "Quyền riêng tư GPS (developer)" `ĐỀ XUẤT`: switch `role="switch"` tạm dừng/tiếp tục + danh sách sự kiện DEV_GPS_PAUSE/RESUME | CHƯA CÓ UI |
| SY-143 | DV | Ghi chú trong trạng thái Trống: "cron dọn snapshot > 7 ngày mỗi giờ (15 * * * *)" | GIỮ NGUYÊN — hạ tầng, chỉ ghi chú |
| SY-144 | SE, SH, DV | Câu giải thích cờ developer trong khối boundary; DV thẻ "Cờ môi trường" `ĐỀ XUẤT` + `?` (SY-CL-02) | GIỮ NGUYÊN — logic BE |
| SY-145 | — | Cờ `isDeveloper` trong login/`/auth/me` | GIỮ NGUYÊN — hạ tầng, không vẽ |
| SY-146 | — | `DeveloperAccessProvider` | GIỮ NGUYÊN — hạ tầng, không vẽ |
| SY-147 | — | Bộ đếm generation | GIỮ NGUYÊN — hạ tầng, không vẽ |
| SY-148 | SE, SH, DV | Câu "403 Developer access required / 404 khi cờ tắt" trong khối boundary | GIỮ NGUYÊN — logic BE |
| SY-149 | SE, SH, DV | Câu "404 'Not found' trước xác thực khi cờ tắt" trong khối boundary | GIỮ NGUYÊN — logic BE |
| SY-150 | DV | Chip "Rate limit 120 req/phút/IP · 2 snapshot/phút/user" | GIỮ NGUYÊN |
| SY-151 | DV, SH, SE | Chip "Mỗi lượt đọc = 1 dòng audit DEV_VIEW" (DV); banner SH "mỗi lần đọc = 1 dòng audit DEV_VIEW/DevOverview"; chân bảng SE | GIỮ NGUYÊN |
| SY-152 | Khác (Accounts) | Thẻ "Lưu trữ dữ liệu (khóa)" | ĐANG HỎNG — mảng 04 |
| SY-153 | Khác (Accounts) | `DELETE /admin/data/retention` | CẦN LÀM RÕ — mảng 04 |
| SY-154 | SH | Thẻ "Cron (tác vụ nền)" `ĐỀ XUẤT`: Tự đóng ca (ok · 3 ca · giờ), "Xoá Location theo thời hạn (03:00)" (kết quả hoặc "Tắt (LOCATION_RETENTION_ENABLED=false)"), scheduledTime; ghi "job không ghi audit" | CHƯA CÓ UI |
| SY-155 | DV | Câu "Cron đóng ca: ok · 3 ca · 2026-11-02T17:30:02+07:00" + ghi chú chạy mỗi phút; SH thẻ Cron | GIỮ NGUYÊN |
| SY-EP-01 | AL | Bảng + bộ lọc (SY-027) | GIỮ NGUYÊN |
| SY-EP-02 | SE | Tab "Phiên đang hoạt động `/admin/sessions/active`" + "Làm mới" | GIỮ NGUYÊN |
| SY-EP-03 | SE | Switcher = IT (không developer) › thẻ `ĐỀ XUẤT` "IT thường: thu hồi phiên theo tài khoản" | CHƯA CÓ UI |
| SY-EP-04 | SH | "Làm mới ngay" (probe=1) / tự làm mới (không probe) | GIỮ NGUYÊN |
| SY-EP-05 | Khác (ShellDialogs) | Cài đặt › Máy chủ | GIỮ NGUYÊN — SH/DV chỉ liên kết |
| SY-EP-06 | DV | "Làm mới" → `/dev/overview` | GIỮ NGUYÊN |
| SY-EP-07 | DV | Bảng "Thiết bị dev" | GIỮ NGUYÊN |
| SY-EP-08 | DV | Drawer lịch sử thiết bị | GIỮ NGUYÊN |
| SY-EP-09 | DV | Chip nguồn snapshot mobile (SY-141) | GIỮ NGUYÊN — chỉ tiêu thụ |
| SY-EP-10 | DV | Thẻ "Quyền riêng tư GPS (developer)" `ĐỀ XUẤT` (SY-142) | CHƯA CÓ UI |
| SY-EP-11 | Khác (ShellDialogs) | Dialog phiên của tôi | GIỮ NGUYÊN — mảng 01 |
| SY-EP-12 | Khác (ShellDialogs/Shell) | Thu hồi phiên của tôi / Đăng xuất | GIỮ NGUYÊN — mảng 01 |
| SY-EP-13 | — | `GET /auth/me` | GIỮ NGUYÊN — hạ tầng, không vẽ |
| SY-EP-14 | Khác (Accounts) | Data retention | ĐANG HỎNG — mảng 04 |
| SY-EP-15 | AL | Select "Người thực hiện" (danh sách tài khoản) | GIỮ NGUYÊN |
| SY-EP-16 | Khác (Accounts) | Khoá/mở khoá/xoá tài khoản | GIỮ NGUYÊN — mảng 04; AL có dòng mẫu USER_LOCK/USER_CREATE |
| SY-EV-01 | AL | Dòng r13 `USER_CREATE` chip "Tạo tài khoản"; tuỳ chọn lọc IT/SUPER_ADMIN | GIỮ NGUYÊN |
| SY-EV-02 | AL | Tuỳ chọn lọc "Xóa tài khoản" (IT/SUPER_ADMIN); chip đỏ trong `ACTION_CONFIG` | GIỮ NGUYÊN — không có dòng mẫu, tuỳ chọn có |
| SY-EV-03 | AL | Dòng r2 `USER_LOCK` chip hổ phách; tuỳ chọn Khóa/Mở khóa | GIỮ NGUYÊN |
| SY-EV-04 | AL | Dòng r4 `USER_PASSWORD_RESET` chỉ hiện với IT; tuỳ chọn chỉ IT | CẦN LÀM RÕ — câu hỏi SUPER_ADMIN có cần thấy (SY-CL-08) |
| SY-EV-05 | AL | Dòng r7 `USER_ROLE_CHANGE` chip "Đổi vai trò" | GIỮ NGUYÊN |
| SY-EV-06 | AL | Mã chỉ IT đọc, hiện mã thô (không có dòng mẫu riêng; cùng nhóm `cat:'it'` như r9/r14) | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-07 | AL | Như SY-EV-06 | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-08 | AL | Dòng r5 `USER_FORCE_LOGOUT` chip xám mã thô + tóm tắt "Buộc đăng xuất tài khoản @hoange (…)"; tuỳ chọn lọc "(đề xuất)" cho IT | GIỮ NGUYÊN |
| SY-EV-09 | AL | Mã chỉ IT đọc, hiện mã thô (không dòng mẫu riêng) | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-10 | AL | Dòng r1 `LEAVE_APPROVE` chip xanh; tuỳ chọn lọc cho mọi vai trò | GIỮ NGUYÊN |
| SY-EV-11 | AL | Dòng r8 `LEAVE_BULK_REJECTED` chip đỏ; tuỳ chọn lọc | GIỮ NGUYÊN |
| SY-EV-12 | AL | Dòng r6 `GEOFENCE_UPDATE`, r11 `GEOFENCE_DELETE`; tuỳ chọn lọc | GIỮ NGUYÊN |
| SY-EV-13 | AL | Dòng r14 `EXEMPT_DAY_OFF_ADMIN_CREATE` mã thô, chỉ IT (hiện khi chọn Tùy chọn/30 ngày không — r14 cách 40 ngày, cần "Mô phỏng > 90 ngày" rồi chỉnh ngày hợp lệ, hoặc xem qua tuỳ chọn lọc "(đề xuất)") | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-14 | AL | Mã chỉ IT đọc, mã thô (không dòng mẫu riêng) | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-15 | AL | Như SY-EV-14 | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-16 | AL | Dòng r9 `MOBILE_TERMS_ACCEPTED` mã thô, chỉ IT; tuỳ chọn "(đề xuất)" | CẦN LÀM RÕ — SY-CL-08 |
| SY-EV-17 | AL | Dòng r10 `DEV_VIEW` chỉ với IT + developer; không tuỳ chọn lọc | GIỮ NGUYÊN |
| SY-EV-18 | AL, DV | `DEV_GPS_PAUSE/RESUME`: DV danh sách sự kiện trong thẻ GPS; AL không có dòng mẫu (cùng quy tắc r10) | GIỮ NGUYÊN |
| SY-EV-19 | AL | Dòng r3 `PAYROLL_PERIOD_PUBLISH` chỉ SUPER_ADMIN, metadata + Trước/Sau; tuỳ chọn lọc "(đề xuất)" | GIỮ NGUYÊN |
| SY-EV-20 | AL | Cùng quy tắc `cat:'pay'` (không dòng mẫu riêng) | GIỮ NGUYÊN |
| SY-EV-21 | AL | Dòng r12 `ACCOUNTING_BANK_IMPORT` chỉ SUPER_ADMIN; tuỳ chọn "(đề xuất)" | GIỮ NGUYÊN |
| SY-EV-22 | AL | Không ai đọc được → không có dòng mẫu; ghi trong câu chú thích bộ lọc (SY-CL-08) | CẦN LÀM RÕ |
| SY-H-01 | DV | Thẻ "Cờ môi trường (chỉ đọc)" `ĐỀ XUẤT` + `?` liệt kê 6 cờ; boundary ở SE/SH/DV | ẨN THEO QUYỀN — cùng cờ, logic không đổi |
| SY-H-02 | AL, SH | Mã chết: SY-025 vẽ với `ĐANG HỎNG`; SY-119 ghi ở drawer kỹ thuật | GIỮ NGUYÊN |
| SY-H-03 | DV | Câu "Boundary cũng bảo vệ /dev/* dù chưa có trang con" trong khối boundary | GIỮ NGUYÊN |
| SY-H-04 | SH | Thẻ "Cron (tác vụ nền)" › "Xoá Location theo thời hạn" `ĐỀ XUẤT` | CHƯA CÓ UI |
| SY-H-05 | SH | Drawer "Chi tiết kỹ thuật" `ĐỀ XUẤT` (menu "Thêm"): heapTotalMB, externalMB, platform, nodeEnv, caches size/maxItems/ratio, errors4xx theo route, locationLatency | CHƯA CÓ UI |
| SY-H-06 | Khác (Help) | Hướng dẫn chương 13 | CẦN LÀM RÕ — mảng 01; AL/DV liên kết `Help.dc.html` |
| SY-H-07 | Khác (Help/ShellDialogs) | Chủ đề trợ giúp `itOnly` | GIỮ NGUYÊN — mảng 01 |
| SY-H-08 | AL, SE, SH | Desktop: AL bảng cuộn ngang; SE bảng; SH "Cập nhật lúc" luôn hiện | GIỮ NGUYÊN — biến thể mobile không có artboard đăng ký cho mảng 05 |
| SY-H-09 | AL, SE, SH, DV | Định dạng ngày: AL/SH `dd/MM/yyyy HH:mm:ss`; SE `HH:mm:ss dd/MM`; DV giữ ISO thô đúng hiện trạng | GIỮ NGUYÊN — helper chung là quyết định của SH (SY-016) |
| SY-H-10 | DV | Toàn bộ `/dev` vẽ lại bằng token Calm Enterprise, hành vi y nguyên | GIỮ NGUYÊN |
| SY-H-11 | — | GSAP motion | GIỮ NGUYÊN — hạ tầng trình bày, không vẽ |
| SY-H-12 | — | Đối ứng mobile (`apps/mobile`) | GIỮ NGUYÊN — ngoài phạm vi web-admin, không vẽ |
| SY-CL-01 | SE, SH | Chip `THEO QUYỀN · IT + developer` cạnh tiêu đề; boundary nêu IT thường bị chặn | CẦN LÀM RÕ |
| SY-CL-02 | DV | Thẻ "Cờ môi trường" › câu hỏi developer thứ hai + `?` | CẦN LÀM RÕ |
| SY-CL-04 | SE | Modal thu hồi › dòng "Để trống → máy chủ ghi 'Quản trị viên IT buộc đăng xuất'" (lý do chỉ lưu ở force-logout) | CẦN LÀM RÕ — phần ConfirmModal thuộc mảng 01/04 |
| SY-CL-07 | SE | Tab "Theo thiết bị (AuthSession)" + `?` → thẻ nét đứt giải thích chưa có BE, liên kết dialog tự quản | CẦN LÀM RÕ |
| SY-CL-08 | AL | Câu chú thích dưới bộ lọc + các tuỳ chọn "(đề xuất)" + `?` cạnh "Loại thao tác" | CẦN LÀM RÕ |
| SY-CL-09 | AL | Drawer › dòng r11 actor null "Hệ thống hoặc người dùng đã bị xóa" minh hoạ hệ quả Cascade | CẦN LÀM RÕ — câu hỏi schema |
| SY-CL-10 | AL | Không có dòng/tuỳ chọn đăng nhập (đúng hiện trạng); ghi ở phần câu hỏi | CẦN LÀM RÕ |
| SY-CL-11 | AL | Menu "Thêm" › "Xuất nhật ký (CSV)" + `?` | CẦN LÀM RÕ — hôm nay không có xuất |
| SY-CL-20 | Khác (Accounts) | Thẻ Data Retention | CẦN LÀM RÕ — mảng 04 |

**Hạ tầng — không vẽ** (chỉ ghi chú trong artboard hoặc không xuất hiện): SY-008, SY-056, SY-065, SY-098, SY-099, SY-145, SY-146, SY-147, SY-EP-13, SY-H-11, SY-H-12. Logic backend được **mô phỏng bằng dữ liệu mẫu** (không có điều khiển riêng): SY-027, SY-050–SY-055, SY-089, SY-120, SY-143, SY-144, SY-148, SY-149.

## Quyết định thiết kế / giả định

1. **Role switcher** có mặt ở cả 4 artboard (AL để đổi phạm vi dữ liệu/IP/metadata/banner; SE/SH/DV để thấy `DeveloperRouteBoundary`). Vai trò mặc định: AL = IT (thấy đủ cột), SE/SH/DV = IT + developer.
2. **Seg Trạng thái** 5 mức ở cả 4 artboard. "Không có quyền" của AL nêu ACCOUNTANT (403 BE); của SE/SH/DV nêu SUPER_ADMIN/ADMIN/ACCOUNTANT/IT-không-developer (boundary). SH đặt thêm màn "Quyền truy cập bị giới hạn" (SY-100) ngay dưới boundary vì thực tế boundary chặn trước.
3. **Bảng màu hành động** (SY-037, SY-077): 9 màu Tailwind (blue/red/amber/emerald/purple/orange/rose/cyan/grey) ánh xạ về 5 tông chip `.ok/.warn/.dng/.info/.mute`; nhãn giữ nguyên. Purple (Đổi vai trò, SUPER_ADMIN) và cyan (Geofence) dùng `.info`.
4. **Phân trang AL**: bản mẫu dùng 6 dòng/trang để nút "Xem thêm các thao tác cũ hơn" hiện trong 14 dòng mẫu; chân bảng ghi rõ 20/trang thật.
5. **Validation 90 ngày** (SY-026): thêm nút bản mẫu "Mô phỏng khoảng > 90 ngày" vì ô ngày trong canvas không gõ được tin cậy; khi lỗi, bảng giữ kết quả 7 ngày (mô phỏng "dữ liệu cũ vẫn hiện").
6. **Kịch bản số liệu** SH ("Ổn định" / "Vượt ngưỡng") là điều khiển bản mẫu để thấy hai dải cảnh báo SY-105/106 và màu viền KPI; không phải tính năng.
7. **Biểu đồ** SH là thanh ngang `div` (p50/p95 hai thanh; cache thanh xếp chồng), không thư viện; nhãn route cắt 18 ký tự cuối đúng quy tắc.
8. **Tự làm mới** SH: bật → thẻ CSDL về "Chưa đo" (database:null); "Làm mới ngay" → có số đo. Chưa chọn phương án giữ probe cuối (SY-108 `?`).
9. **Drawer lịch sử thiết bị** DV (SY-140) thay cho khối inline, giữ đủ trường; "Trang lịch sử tiếp theo" vẫn là nút.
10. **Đề xuất (CHƯA CÓ UI)** được vẽ ở chỗ hợp lý và gắn `ĐỀ XUẤT`: SH thẻ Cron (SY-154/SY-H-04), SH drawer Chi tiết kỹ thuật (SY-H-05), DV thẻ Quyền riêng tư GPS (SY-142/SY-EP-10), DV thẻ Cờ môi trường (SY-H-01), SE thẻ IT thường thu hồi phiên (SY-EP-03), AL tuỳ chọn lọc "(đề xuất)" (SY-EV-08/19/21, SY-CL-08), SE dòng tải của boundary (SY-009).
11. **Câu chữ sửa theo ma trận**: SE chân bảng "Dữ liệu chỉ cập nhật khi ấn Làm mới" (SY-088); SH "Cập nhật lúc" hiện luôn (SY-104); các câu lỗi/rỗng khác giữ nguyên văn.
12. **Liên kết chéo**: DV → SystemHealth / Sessions / ShellDialogs (tab "Máy chủ"); SH "Thêm" → ShellDialogs / Dev / Sessions; SE "Thêm" → ShellDialogs (dialog phiên của tôi) / AuditLog; AL "Thêm" → Help. `ShellDialogs.dc.html`, `Help.dc.html`, `Dashboard.dc.html`, `Accounts.dc.html`… là file đã đăng ký nhưng do mảng khác viết — check báo "does not exist" cho tới khi các file đó có mặt.

## Không thể hiện được + lý do

- **Sao chép clipboard thật** (SY-041, SY-045, SY-047, SY-049): artboard không gọi `navigator.clipboard`; chỉ đổi nhãn/toast "Đã chép…". Toast lỗi "Không thể sao chép" không mô phỏng.
- **Đếm ngược/timer, polling 30 s, visibility** (SY-102, SY-122): không có timer trong artboard; "Tự động làm mới" chỉ đổi trạng thái hiển thị.
- **Biến thể mobile** của `/audit-log` (thẻ + bottom sheet) và `/sessions` (thẻ) (SY-029, SY-087, SY-H-08): không có tên artboard mobile đăng ký cho mảng 05; desktop giữ đủ trường.
- **Bảng lệnh, thanh tab dưới, dialog phiên của tôi, modal xác nhận có nhật ký, tab Cài đặt** (SY-002, SY-003, SY-057–064, SY-091–097, SY-122–128): thuộc `ShellDialogs`/`ShellMobile`/`Accounts` của mảng khác; mảng 05 chỉ đặt lối vào/liên kết.
- **Ô ngày `type=date`**: canvas có thể không nhận gõ tay; dùng seg preset + nút mô phỏng thay thế.
- **Dòng mẫu cho mọi mã audit** (SY-EV-06/07/09/14/15/20, SY-EV-22): 14 dòng mẫu không bao phủ từng mã; quy tắc hiển thị theo nhóm (`cat`) là như nhau nên chỉ cần đại diện. SY-EV-22 không ai đọc được nên cố ý không có dòng.
- **Minh hoạ 3D (EmptyState3D)**: thay bằng icon SVG stroke theo §1.
