# Coverage 06a — Công & Lương: workspace `/timesheets`, tab Kiểm tra chấm công, đối soát ngày `/reconciliation`, xuất bảng công

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/06-payroll-timesheets.md` (các dòng có "Vị trí" PY-WS / PY-DR + dòng hạ tầng chung của mảng 06). Artboard: `Timesheets.dc.html` (TS), `DailyReconciliation.dc.html` (DR), `TimesheetsMobile.dc.html` (TSM) trong `designs/fieldpulse-accounting-screens/project/`.

Ký hiệu cột Artboard: TS = Timesheets, DR = DailyReconciliation, TSM = TimesheetsMobile. "Role switcher" = seg 5 vai trò ở hàng banner mẫu (TS, DR) hoặc select "Vai trò (bản mẫu)" (TSM). "Seg trạng thái" = Bình thường · Trống · Lỗi · Không có quyền · Đang tải.

## 4.A Khung workspace + tab "Kiểm tra chấm công" (PY-WS)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-001 | TS, DR, TSM | Ô "Kỳ làm việc" `type=month` (2026-10, min 2000-01, max 2100-12) + dòng gợi ý URL `?month=` thắng `?date=` | Logic chọn tháng không đổi; ghi ở hint dưới ô |
| PY-002 | TS, DR | Thanh `.tabs` phụ + ghi chú "Tab mặc định: /timesheets → payroll (FIN) hoặc month · /reconciliation → review · ?tab= luôn thắng" | `resolveWorkPayTab` giữ nguyên |
| PY-003 | TS | Trạng thái Đang tải › dòng `role="status"` "Đang mở Công & Lương…" | Suspense fallback |
| PY-004 | TS, DR, TSM | Eyebrow "QUẢN LÝ CÔNG VÀ LƯƠNG", H1 24 px "Công & Lương", intro y nguyên | DR dùng chung heading khung (xem PY-041) |
| PY-005 | TS, DR, TSM | Ô "Kỳ làm việc" + hint `router.replace('/timesheets?month=…&tab=…')` | TSM full width (PY-039) |
| PY-006 | TS, DR, TSM | Tab "Lập & gửi lương" = `<a href="PayrollPeriods.dc.html">` + `mk role THEO QUYỀN · FIN`; chỉ render khi role switcher = SUPER_ADMIN/ACCOUNTANT; khi ADMIN/IT hiện dòng chữ giải thích tab bị ẩn | ẨN THEO QUYỀN qua switcher |
| PY-007 | TS, DR, TSM | Tab "Kiểm tra chấm công" `aria-current="page"` (icon SVG; TSM không icon) | |
| PY-008 | TS, TSM | Nút "Xem hướng dẫn bằng hình ảnh" (`aria-haspopup="dialog"`, title theo guide) → `PayrollImport.dc.html`; cũng có trong menu "Thêm" | Dialog guide do 06b vẽ (PY-GUIDE) |
| PY-009 | TS, TSM | Seg "Chế độ xem công hệ thống" › "Tổng hợp nhân viên" (`aria-pressed`) | |
| PY-010 | TS, TSM | Seg › "Chi tiết từng ngày" (state cục bộ, không vào URL) | |
| PY-011 | TS, TSM | Seg › "Cần xác nhận (N)" + `mk ask ?`; N đếm **ngày** có cờ trên toàn bộ nhân viên (bỏ qua tìm kiếm) | CẦN LÀM RÕ (C21); dải tóm tắt ghi "đếm ngày; cột bảng đếm dấu hiệu" |
| PY-012 | TS, TSM | `<details>` "Công hệ thống · chưa phải bảng Excel / lương đã duyệt" + link "Mở kỳ Excel / phiếu lương" → `PayrollPeriods.dc.html` | Hiện cho mọi vai trò, ghi chú ADMIN/IT gặp panel từ chối |
| PY-013 | TS, TSM | Ô `type=search` "Tìm nhân viên" placeholder "Tên, mã NV, phòng ban…" + nút × xóa; lọc `toLocaleLowerCase('vi')` trong renderVals | |
| PY-014 | TS, TSM | Nút "Tải lại" (icon RefreshCw) trên toolbar | |
| PY-015 | TS, TSM | Menu "Thêm" › "Xuất công hệ thống toàn kỳ" + mô tả `Cong-he-thong-2026-10.xlsx · cả tháng, bỏ qua tìm kiếm/phân trang · "Đang xuất…"` | Lỗi "Không xuất được Excel…" ghi ở coverage, không vẽ toast |
| PY-016 | — | hạ tầng — không vẽ (GET /admin/timesheet-range ≤31 ngày, không polling); chân trang TS ghi tập hàng USER/STAFF/ADMIN/SUPER_ADMIN trong scope | |
| PY-017 | TS | Trạng thái Lỗi › dòng "Dữ liệu trả về không khớp kỳ đã chọn. Vui lòng tải lại." liệt kê cùng alert | Logic kiểm tra phản hồi không đổi |
| PY-018 | TS, TSM | Trạng thái Lỗi (`role="alert"`) "Không tải được bảng công. Vui lòng thử lại." + biến thể "Không thể tải dữ liệu."; trạng thái Không có quyền với copy 403 "Tài khoản chưa có quyền xem dữ liệu công từ app (reports.view). Quyền lương được kiểm tra riêng." | |
| PY-019 | TS, TSM | Trạng thái Đang tải › `role="status"` "Đang tổng hợp công tháng 2026-10…" + skeleton | |
| PY-020 | TS, TSM | Dải tóm tắt "{n} nhân viên", "{n} ngày cần xác nhận" + gợi ý theo chế độ xem; đếm trên dữ liệu chưa lọc | Thêm ô "Công chuẩn tham chiếu 28 · tháng − 2 = 29" + `?` (yêu cầu của mảng, C05) |
| PY-021 | TS; TSM | Bảng "Tổng hợp ghi nhận từ app tháng 2026-10 · chưa phải công Excel đã duyệt": Nhân viên / Ngày công hệ thống / Tổng giờ / Giờ tăng ca / Cần xác nhận ("n dấu hiệu") / Thao tác; TSM = danh sách thẻ nhân viên cùng số liệu | |
| PY-022 | TS | Hành động dòng "Xem từng ngày →" → đặt tìm kiếm = mã NV, chuyển "Chi tiết từng ngày" | TSM: bấm thẻ nhân viên mở sheet ngày |
| PY-023 | TS, TSM | Trạng thái Trống (chế độ Tổng hợp) "Không có nhân viên phù hợp với kỳ hoặc tìm kiếm." | |
| PY-024 | TS | Bảng "Bảng công hệ thống tháng 2026-10 — kéo ngang để xem các ngày": Nhân viên, 1…31, Tổng giờ; đầu bảng + cột đầu sticky; hộp `.grid` max-height 620 px, `overflow:auto` | TSM thay bằng lưới 7 cột trong sheet đáy |
| PY-025 | TS, TSM | Ô ngày = `<button class="cell">` text `h` + `•` khi có cờ, aria-label "{name}, ngày {d}, {h} giờ[, cần kiểm tra]" → mở drawer/sheet | Ô có cờ nền amber |
| PY-026 | TS, TSM | Ô trống "—" `title="Chưa có ghi nhận trong dữ liệu trả về"` (cuối tuần) | |
| PY-027 | TS, TSM | Trạng thái Trống (chế độ Từng ngày) "Không có nhân viên phù hợp. Thử bỏ tìm kiếm hoặc chọn kỳ khác." | |
| PY-028 | TS, TSM | Mục "Các ngày cần xác nhận" + mô tả y nguyên (chế độ Cần xác nhận) | |
| PY-029 | TS, TSM | Dòng `<button class="rowlink">` {fullName} / "dd/MM/yyyy · h giờ ghi nhận" / chip lý do "Cần xác nhận kết thúc ca" · "Có ghi nhận đi trễ" | Không có cờ vắng từ GPS (ghi ở drawer) |
| PY-030 | TS, TSM | Trạng thái Trống (chế độ Cần xác nhận) câu đầy đủ | |
| PY-031 | TS; TSM | Nút toggle "Tra cứu ca / số lần check-in từng ngày" ↔ "Đóng tra cứu ca từng ngày" (`aria-expanded`); TSM = link tới DR | Ghi chú "đóng khi đổi tháng/tab" |
| PY-032 | TS | Hộp "Đối soát ngày (nhúng)" + `?` khi mở toggle: ô "Chọn ngày", "Hôm nay", "Mở trang đối soát ngày" → `DailyReconciliation.dc.html`; ghi "tiêu đề gộp vào khung, không còn H1 thứ hai · ngày tự do, không khóa theo Kỳ làm việc" | CẦN LÀM RÕ (C26); toàn bộ DR vẽ ở artboard riêng |
| PY-033 | TS, TSM | `<nav aria-label="Phân trang dữ liệu công">` "{from}–{to} / {n} nhân viên / ngày cần kiểm tra" + "Trước"/"Tiếp" + ghi chú "chỉ hiện khi > 30 · cỡ trang 30" | Mẫu < 30 nên nút disabled |
| PY-034 | TS, TSM | Chú thích chân "— Chưa có ghi nhận · • Cần kiểm tra · Lương, tăng ca và khoản thưởng vẫn cần người có quyền duyệt." | Câu giữ đúng §11.4 |
| PY-035 | TS; TSM | `aside.panel role="dialog"` "CHI TIẾT CÔNG HỆ THỐNG" với 8 dòng Vào ca / Kết thúc / Giờ làm / Giờ tăng ca ghi nhận ("— chưa phải tiền tăng ca") / Địa điểm / Xin phép / Cần kiểm tra / Ghi chú server + chân "Chỉ xem bằng chứng…"; TSM = sheet đáy | ĐỔI CHỖ: `<dialog>` → drawer/sheet, nội dung y nguyên; ghi "chỉ mở khi ngày thuộc tháng" |
| PY-036 | TS, TSM | Nút × `aria-label="Đóng chi tiết ngày công"` `autofocus` + ghi chú Esc; nút "Đóng" | |
| PY-037 | TS, TSM | Link "Xem lộ trình & check-in ngày này" → `Employee.dc.html` | |
| PY-038 | — | hạ tầng — không vẽ (`changeContext`); hint ở ô Kỳ làm việc nhắc bỏ `date` khi đổi tháng | Logic không đổi |
| PY-039 | TSM | Toàn bộ artboard mobile: padding 16, month picker full width, toolbar wrap, tab không icon, sheet đáy, thanh tab dưới | |
| PY-040 | TS | Tab "Lập & gửi lương" → `PayrollPeriods.dc.html` | Trạng thái loading PP do 06b vẽ |

## 4.B Đối soát ngày (PY-DR)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-041 | DR | H1 khung "Công & Lương" + h2 vùng "Đối soát & Chấm công · Reconciliation Report"; dòng phụ ghi "Tiêu đề gộp vào khung, không còn H1 thứ hai (nhãn giữ)" | GỘP |
| PY-042 | DR, TS, TSM | Nút "Xuất bảng công" (icon FileSpreadsheet) → modal/sheet Xuất bảng công | DR: nút chính; TS: toolbar; TSM: menu Thêm |
| PY-043 | DR | Nút "Ngày trước" / "Ngày tiếp theo" (aria-label) + `?` + chú thích UTC/GMT+7 | CẦN LÀM RÕ (C14) |
| PY-044 | DR | Ô `type=date` id `dr-date` aria-label "Chọn ngày"; ghi "ô rỗng → server 400" | |
| PY-045 | DR | Nút "Hôm nay" (GMT+7) | |
| PY-046 | — | hạ tầng — không vẽ (GET /admin/reconciliation?date=); menu Thêm › "Tải lại ngày này" ghi "không auto-refresh" | |
| PY-047 | DR | Trạng thái Lỗi: "Lỗi tải dữ liệu" + `<pre>` `[500] {"error":…}` + "Thử lại" | |
| PY-048 | DR | 4 thẻ KPI "Tổng nhân sự" / "Hoạt động" / "Không HĐ" / "Lượt Check-in" tính trên cả ngày | Xem PY-H07 |
| PY-049 | DR | Ô search placeholder "Tìm nhân viên..." aria-label "Tìm kiếm nhân viên"; khớp username/UUID | |
| PY-050 | DR | `<select aria-label="Lọc theo trạng thái">` 5 tùy chọn + seg lọc nhanh đồng bộ | Seg là bổ sung trực quan, cùng state |
| PY-051 | DR | `role="status"` "{n} bản ghi" ("—" khi Đang tải) | |
| PY-052 | DR | Bảng Nhân sự / Trạng thái / Ca làm việc / Check-in / Hành động; `thead` sticky; ô nhân sự = avatar chữ cái đầu + username + 8 ký tự UUID | |
| PY-053 | DR | Chip trạng thái theo `getHistoricalStatus` (4 giá trị) + chú thích công thức dưới bảng | Logic không đổi |
| PY-054 | DR | Ô ca "HH:mm → HH:mm" / "… → ĐANG LÀM" / "—" | |
| PY-055 | DR | Ô check-in: chip "{n} lượt" + "đầu → cuối" | |
| PY-056 | DR | Hành động dòng "Chi tiết ›" → `Employee.dc.html` | Drawer "Chi tiết đối soát" là bổ sung chỉ đọc |
| PY-057 | DR | Trạng thái Đang tải: 6 dòng skeleton + `role="status"` | |
| PY-058 | DR | Trạng thái Trống: "Không có dữ liệu đối soát" + mô tả theo có/không bộ lọc + "Xóa bộ lọc"; minh họa = SVG stroke | SpaceCrate SVG không nhúng được (không fetch) |
| PY-059 | DR | Ghi chú dưới bảng "Hiệu ứng GSAP 12 dòng đầu là tùy chọn chuyển động (SH-GFX)" | Không vẽ chuyển động |

## 4.C Modal "Xuất bảng công" (PY-DR › modal; cũng đặt trong TS/TSM theo yêu cầu mảng)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-060 | DR, TS, TSM | `div.modal role="dialog"` "Xuất bảng công Excel" – "Tải file .xlsx gồm sheet Tổng hợp & Chi tiết ngày" + ghi chú GET /admin/employees, phòng ban distinct, nhãn "tên (MÃ)" | TSM = sheet đáy |
| PY-061 | DR, TS, TSM | Seg "Theo tháng" / "Khoảng ngày (Tối đa 31 ngày)" | |
| PY-062 | DR, TS, TSM | "Chọn tháng" `type=month` (không min/max) | |
| PY-063 | DR, TS, TSM | "Từ ngày" / "Đến ngày" `type=date` (mẫu 01/10 → 05/11) | |
| PY-064 | DR, TS, TSM | Select "Phòng ban / Đơn vị" ("Tất cả phòng ban") + ghi chú không reset NV đã chọn | |
| PY-065 | DR, TS, TSM | Select "Nhân viên cụ thể" | |
| PY-066 | DR, TS, TSM | Hộp "Quy tắc tính toán áp dụng:" 5 gạch đầu dòng | Phản chiếu `calculateDayWorkMetrics` |
| PY-067 | DR, TS, TSM | Banner `role="alert"` "Khoảng thời gian tối đa để xuất bảng công là 31 ngày" (mẫu khoảng > 31) + hai thông điệp còn lại ghi kèm | |
| PY-068 | DR, TS | Nút chính "Tải file .xlsx"; seg "Trạng thái modal (bản mẫu)" Nhập · Đang tạo ("Đang tạo file Excel...") · Thành công ("Đã xuất file thành công! Đang đóng cửa sổ..." 1,5 s) · Lỗi | TSM: ghi chú chữ thay seg |
| PY-069 | DR, TS | Trạng thái modal "Lỗi máy chủ": banner 403 "Bạn không có quyền thực hiện thao tác này (yêu cầu quyền reports.view)." + `<details>` liệt kê ánh xạ 404/401/≥500/khác/JSON hỏng/summary rỗng | |
| PY-070 | DR, TS, TSM | Dòng chân "Bang_Cham_Cong_2026-10-01_den_2026-10-31.xlsx · sheet Tổng hợp + Chi tiết ngày" | Cột sheet theo §8.4 không vẽ |
| PY-071 | DR, TS, TSM | "Hủy" + × (aria-label "Đóng xuất bảng công"); ghi "Hủy disabled khi đang tạo · không đóng bằng Esc/backdrop" | |

## 4.L / 4.M / §10 / §11 / §12 — dòng chung của mảng 06 thuộc PY-WS / PY-DR

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-272 | — | hạ tầng — không vẽ (`/admin/timesheet-range`, `/admin/reconciliation`, `/admin/employees`, `/admin/accounts` + `requirePermission`); quyền `reports.view` / `users.view` nêu trong panel Không có quyền và ghi chú modal xuất | |
| PY-273 | TSM | Thanh tab dưới `nav aria-label="Điều hướng chính"`: ≤4 tab chính theo vai trò (SA: Bảng điều khiển · Công & Lương · Kế toán · Đơn nghỉ phép; ADMIN: … Đơn nghỉ phép · Báo cáo; ACCOUNTANT: … Kế toán · Thư viện ảnh, **không có "Thêm"**; IT: … Nhật ký · Thư viện ảnh; IT+dev: … Nhật ký · Dev) + nút "Thêm"; "Công & Lương" `aria-current` | Theo inventory 01 §3.3 |
| PY-274 | TS, DR | Rail toàn cục copy từ Shell, mục "Công & Lương" `cur:'page'` (active cho /timesheets, /payroll*, /reconciliation) | |
| PY-275 | TS, DR | Nút "Tìm kiếm nhanh… Ctrl K" trong header (bảng lệnh ở Shell/ShellDialogs) | Lệnh "Công & Lương" do mảng 01 vẽ |
| PY-276 | TS, DR | H1 header 18 px: "Công & Lương" (TS) / "Đối soát" (DR) theo bảng tiêu đề route | |
| PY-H01 | DR | Ghi chú cạnh thanh tab: "URL /reconciliation?date= — alias legacy không có mục nav, mở tab review; tương tác đầu router.replace sang /timesheets (URL phải giữ)" | |
| PY-H02 | — | hạ tầng — không vẽ (Sidebar legacy); rail toàn cục thay thế | CẦN LÀM RÕ, ngoài phạm vi vẽ |
| PY-H07 | DR | 4 thẻ KPI vẽ là `div` (không bấm) + `mk broken ĐANG HỎNG` + ghi "bỏ cursor hoặc gắn lọc theo thẻ" | ĐANG HỎNG |
| PY-H08 | TS | Trạng thái Đang tải › chip "Đang đồng bộ phiên · tab mặc định chờ xác định vai trò" | Gating hydration |
| PY-H09 | TS | Hộp Bộ lọc ghi "hợp đồng query chỉ month · date · tab"; dayColumns/tìm kiếm/trang/tra cứu là state cục bộ | Không thêm vào URL |
| PY-H10 | — | hạ tầng — không vẽ (không localStorage/flag/polling); bản mẫu không thêm trạng thái ẩn | |
| PY-R10 | TS, TSM, DR | Chân drawer ngày công: "Cờ chỉ gồm đi trễ (bắt đầu sau 08:15, trừ ca ≥ 17:30) và quên kết thúc ca; không có cờ vắng từ GPS"; hộp "Quy tắc tính toán áp dụng" trong modal xuất | Logic không đổi |
| PY-R11 | TS, TSM | Seg "Cần xác nhận (N)" đếm ngày; cột bảng tổng hợp "n dấu hiệu"; dải tóm tắt ghi khác biệt + `?` | Giữ hai cách đếm tới khi C21 trả lời |
| PY-R12 | TS, DR | Ghi chú múi giờ cạnh điều hướng ngày (DR) và dòng chân modal xuất (≤31 ngày tính cả hai đầu) | |
| PY-R13 | TS, TSM | Dòng phân trang "cỡ trang 30" | |
| PY-R29 | TS, DR, TSM | Chân TS: "Tôn trọng hideAttendanceMode, mã NV in hoa, không mang lương"; câu "Lương, tăng ca và khoản thưởng vẫn cần người có quyền duyệt." (chú thích chân) và "Không có GPS không đồng nghĩa với nghỉ làm" (drawer DR) | Hai câu copy §11.4 giữ |
| PY-C01 | TS, DR, TSM | Role switcher = ACCOUNTANT → tab chấm công tự chuyển sang panel "Không có quyền xem công từ app" + `?` nêu rõ "resolveScope không có nhánh ACCOUNTANT, reports.view không seed → rỗng/403"; seg Không có quyền với vai trò khác cũng nêu ACCOUNTANT là vai trò bị từ chối | CẦN LÀM RÕ |
| PY-C18 | TS | Chân trang: "Hàng = user vai trò USER/STAFF/ADMIN/SUPER_ADMIN trong phạm vi; IT/ACCOUNTANT/MANAGER không là hàng; chưa lọc isActive…" + `?` | CẦN LÀM RÕ |

Tổng: 89 ID nhận (PY-001…PY-040, PY-041…PY-059, PY-060…PY-071, PY-272…PY-276, PY-H01/H02/H07/H08/H09/H10, PY-R10/R11/R12/R13/R29, PY-C01/C18); 82 vẽ có điều khiển/ghi chú trong artboard, 7 ghi "hạ tầng — không vẽ" (PY-016, PY-038, PY-046, PY-272, PY-H02, PY-H10 và phần endpoint của PY-272).

## Quyết định thiết kế / giả định

1. **Một mục tiêu chính** của tab Kiểm tra chấm công là soát ngày có cờ: lưới ngày + drawer bằng chứng ở giữa màn; "Xuất bảng công" và "Import bảng công" là nút toolbar (yêu cầu mảng), các hành động phụ (Xuất công hệ thống toàn kỳ, hướng dẫn, mở kỳ Excel, tra cứu DR) gom vào menu "Thêm" nhưng vẫn hiện.
2. **Drawer "Chi tiết công hệ thống"** thay `<dialog>` (PY-035 ĐỔI CHỖ) — nội dung và hành động y như ma trận (×, link nhân viên). Ma trận **không có** hành động sửa/duyệt ngày công; drawer ghi rõ "không có hành động ghi (đúng hành vi hiện tại)" và chỉ về Lập & gửi lương. Không bịa nút duyệt.
3. **DR drawer "Chi tiết đối soát"** là bổ sung chỉ đọc (ca sớm/muộn, số lượt, chênh lệch) + hai nút mờ "Xác nhận đã đối soát" / "Ghi chú đối soát" kèm `?`: ý định do mảng yêu cầu nhưng chưa có endpoint và chưa có dòng ma trận → chờ chủ sản phẩm.
4. **Bộ lọc phòng ban** trên tab chấm công hôm nay không tồn tại (chỉ ô tìm kiếm); vẽ sau nút "Bộ lọc" với `ĐỀ XUẤT`, không vào URL.
5. **Công chuẩn** "28 · tháng − 2 = 29" đặt ở dải tóm tắt với `?` (C05) theo yêu cầu mảng; không ảnh hưởng số liệu công hệ thống.
6. **Modal Xuất bảng công** vẽ trong cả ba artboard (DR là nguồn ma trận; TS/TSM theo yêu cầu mảng), nội dung giống nhau; TS/DR có seg "Trạng thái modal (bản mẫu)" để xem Đang tạo / Thành công / Lỗi máy chủ.
7. **ACCOUNTANT**: chuyển switcher sang ACCOUNTANT tự động thay bảng bằng panel "Không có quyền" + `?` (RB-288, PY-C01) ở TS, DR, TSM — thay cho bảng trống không giải thích hôm nay. IT/ADMIN: tab "Lập & gửi lương" và "Import bảng công" biến mất (FE), có dòng chữ nêu lý do.
8. **Mobile**: lưới 31 cột không khả thi ở 390 px → danh sách nhân viên → sheet đáy chứa lưới 7 cột ngày (chạm ≥ 44 px) → khối chi tiết ngày trong cùng sheet; thanh tab dưới theo vai trò, ACCOUNTANT không có "Thêm".
9. Dữ liệu mẫu: 8 nhân viên "(mẫu)", tháng 10/2026, cuối tuần "—", cờ sinh theo công thức cố định; DR 10 username mẫu + UUID giả.

## Không thể hiện được + lý do

- PY-058 minh họa `SpaceCrate-Metal-H-L-Stone100.svg`: không fetch/nhúng ảnh trong artboard → thay bằng icon SVG stroke, ghi chú tại chỗ.
- PY-059 hiệu ứng GSAP: artboard tĩnh, chỉ ghi chú.
- PY-068/069 toast và tự đóng 1,5 s: không có timer; mô phỏng bằng seg trạng thái modal.
- PY-015 trạng thái "Đang xuất…" và lỗi "Không xuất được Excel. Vui lòng thử lại.": ghi chữ trong menu, không vẽ toast.
- PY-033 phân trang chỉ hiện khi > 30: mẫu 8 dòng nên vẽ nav với nút disabled + ghi điều kiện.
- PY-043 hành vi nhảy/lặp ngày theo múi giờ: không mô phỏng được, ghi `?` + chú thích.
- PY-H08 nháy month→payroll khi hydrate: chỉ vẽ chip trong trạng thái Đang tải.
- Hàng ma trận là hạ tầng (PY-016, PY-038, PY-046, PY-272, PY-H02, PY-H10): không vẽ theo §3.

## Kết quả `check`

`node .claude/skills/claude-design/scripts/artifact.mjs check designs/fieldpulse-accounting-screens`: issue còn lại trên 3 file của mảng chỉ là "links to an artboard that does not exist" tới `PayrollImport.dc.html` (06b) và `DashboardMobile.dc.html` (02) — tên đã đăng ký trong `canvas.json`, bỏ qua theo §6.3. Không còn issue cấu trúc/thuộc tính nào nêu tên file của mảng.
