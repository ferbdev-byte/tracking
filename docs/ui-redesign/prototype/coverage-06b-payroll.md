# Coverage 06b — Công & Lương: kỳ lương, chi tiết kỳ, import, điều chỉnh, hướng dẫn (PY-PER · PY-DET · PY-IMP · PY-ADJ · PY-GUIDE)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/06-payroll-timesheets.md` (dòng có "Vị trí" PY-PER / PY-DET / PY-IMP / PY-ADJ / PY-GUIDE, kể cả dòng liên khu vực có nhắc các mã này), `parity/08-backend-hidden-and-mismatches.md` (RB-253…256, RB-296/297), `TARGET-IA.md` §2.2, `parity/00-RBAC-CROSS-CHECK.md` mục 5 (duyệt độc lập).

Artboard (tất cả PAGE 1360×960, gốc fluid):

| Artboard | Route | Nội dung chính |
|---|---|---|
| `PayrollPeriods.dc.html` | `/payroll` = `/timesheets?tab=payroll` | Khung workspace (thanh tab Kiểm tra chấm công → `Timesheets.dc.html` · Lập & gửi lương active, ô "Kỳ làm việc" ‹ ›, nút hướng dẫn), danh sách kỳ của tháng đang chọn, "Thêm", modal tạo kỳ, 4 hộp xác nhận cấp kỳ, thẻ "Luồng duyệt độc lập", banner 4 bước PayrollWorkflow (`?`), role switcher 5 vai trò, seg 5 trạng thái |
| `PayrollDetail.dc.html` | `/payroll/[id]` | Header + badge + hành động theo vai trò/trạng thái kỳ (seg DRAFT/PUBLISHED/REVOKED + checkbox "Phiếu lương đã phát hành"), 5 thẻ KPI, bảng phiếu (cuộn ngang) với cột File ĐANG HỎNG, drawer phiếu 3 tab, modal Đính kèm (2 bước, ĐANG HỎNG), 5 hộp xác nhận, thẻ "Chuẩn bị phiếu lương" chưa mount, Lịch sử |
| `PayrollImport.dc.html` | hộp thoại TIM / SPIM / PayrollGuide vẽ thành trang | 3 panel: Nhập bảng chấm công (4 bước, seg lối vào 28 vs theo file), Hồ sơ lương (lưới + Nhập từ Excel), Hướng dẫn (dialog 4 phần, ô ảnh placeholder có nhãn) |
| `PayrollAdjust.dc.html` | màn mới, chưa có route | ĐỀ XUẤT + chip "? vị trí PY-ADJ hay KT-CXL"; đường vào từ PayrollDetail / Worklist / Main; danh sách + seg trạng thái; drawer Duyệt/Từ chối (SA, ≠ người lập) / Hủy (người lập); modal Lập yêu cầu |

Ký hiệu cột "Artboard": PER = PayrollPeriods, DET = PayrollDetail, IMP = PayrollImport, ADJ = PayrollAdjust.

## 4.A Khung workspace — dòng thuộc PY-GUIDE / PY-PER

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-008 | PER, DET, ADJ, IMP | Nút "Xem hướng dẫn bằng hình ảnh" ở hàng thanh tab (PER/DET/ADJ là `<a>` sang IMP; IMP mở dialog thật) | `aria-haspopup="dialog"`, `title` theo guide của tab; không tự mở |
| PY-040 | PER | Seg Trạng thái › "Đang tải": dòng "Đang mở các kỳ lương…" + khung xương 5 dòng | |

## 4.D Danh sách kỳ "Lập & gửi lương" — PY-PER

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-072 | PER | Vai trò ADMIN / IT / IT + developer hoặc seg "Không có quyền": panel "Quyền truy cập bị từ chối" + "Quay lại Bảng điều khiển" → `Dashboard.dc.html`; tab "Lập & gửi lương" ẩn khỏi thanh tab | Copy "…hoặc IT được cấp quyền" giữ + `?` PY-C09 |
| PY-073 | PER | `<h1>` "Lập & gửi lương" + dòng phụ nguyên văn | |
| PY-074 | PER | Nút chính "Bắt đầu · Tải Excel chấm công" → `PayrollImport.dc.html` | |
| PY-075 | PER | Nút "Thêm" (menu `.menu`) thay `<details>` "Thiết lập & thao tác khác" | Nhãn mới "Thêm" (§2.4) |
| PY-076 | PER | Thêm › "Hồ sơ lương nhân viên" → IMP panel Hồ sơ lương | |
| PY-077 | PER | Thêm › "Tạo kỳ trống thủ công" → modal; chỉ SUPER_ADMIN, vai trò khác thấy mục disabled + `THEO QUYỀN · SUPER_ADMIN` | |
| PY-078 | PER | Hộp gợi ý "Bắt đầu ở đâu?…" dưới header | |
| PY-079 | PER | Nguồn dữ liệu — không vẽ; ghi chú toolbar "chỉ kỳ tháng đang chọn", banner Lỗi nêu "status sai → 500" | Hạ tầng fetch |
| PY-080 | PER | Seg Trạng thái › "Lỗi": banner đỏ "Lỗi khi tải danh sách kỳ lương…" + "Thử lại" | |
| PY-081 | PER | Ô tìm placeholder "Tìm theo tên kỳ công hoặc ghi chú..." | Tĩnh trong bản mẫu (không đọc giá trị ô) |
| PY-082 | PER | Seg "Tất cả trạng thái / Đang chuẩn bị / Đã gửi cho nhân viên / Đã thu hồi" | `<select>` → seg; ghi chú "lọc theo trạng thái bảng công" |
| PY-083 | PER | Bảng chỉ hiện kỳ của tháng đang chọn (0/1 dòng); đổi tháng bằng ‹ › cạnh ô "Kỳ làm việc" (11 DRAFT · 10 PUBLISHED+lương · 9 REVOKED · 8 PUBLISHED chưa gửi · 7 trống) | Logic giữ nguyên |
| PY-084 | PER | Khung xương 5 dòng | |
| PY-085 | PER | Seg "Trống" (hoặc tháng không có kỳ): "Chưa có kỳ công nào" + mô tả đổi theo có/không bộ lọc | |
| PY-086 | PER | Nút "Xóa tất cả bộ lọc" trong panel trống | |
| PY-087 | PER | Nút "Nhập Excel để bắt đầu" → IMP; ghi chú nút disabled "Chờ người có quyền lập kỳ" không tới được | |
| PY-088 | PER | Bảng Tên kỳ công (+ghi chú 1 dòng cắt) / Thời gian / Số phiếu / Trạng thái / Người tạo · Người phát hành / Thao tác | Thêm "Người phát hành" để lộ người lập ≠ người duyệt |
| PY-089 | PER | Tên kỳ là `<a>` → `PayrollDetail.dc.html`; ghi chú chân "cả dòng bấm được, nút stopPropagation" | |
| PY-090 | PER | Chip "Công: Bản nháp / Đã phát hành / Đã thu hồi" + dòng "Phiếu lương: Đã gửi / Chưa gửi / Chưa có thông tin" | Dòng REVOKED gắn `? PY-H05 "Đã thu hồi" không tới được` |
| PY-091 | PER | Nút dòng "Tiếp tục lập lương ›" (DRAFT) / "Xem kỳ đã xử lý ›" → DET | |
| PY-092 | PER | Cột Người tạo (`fullName \|\| username \|\| 'Hệ thống'`; tháng 8 = "Hệ thống") | |
| PY-093 | PER | Modal "Tạo kỳ công mới": Tháng (1–12), Năm (HTML 2020–2050, ghi chú JS 2000–2100), Tên kỳ công * (điền sẵn "Bảng công Tháng {m}/{y}"), Ghi chú; "Hủy bỏ" / "Tạo kỳ công"; × | Chỉ SUPER_ADMIN |
| PY-094 | PER | Hộp lỗi trong modal liệt kê 3 thông điệp client | |
| PY-095 | PER | Ghi chú trong modal: POST, lỗi trùng "Kỳ lương tháng {m}/{y} đã tồn tại trong tổ chức", audit | |
| PY-096 | PER | Toast `Đã tạo kỳ công "…" thành công` + nút "Mở kỳ /payroll/{id}" → DET | |
| PY-097 | PER → IMP | Nút chính mở IMP với seg "Lối vào › Từ danh sách kỳ · chuẩn 28"; banner `ĐANG HỎNG · PY-097/PY-C05` ở PER (banner 4 bước) và IMP; sau áp dụng: "Mở kỳ /payroll/{id}?prepare=1" | ĐANG HỎNG + `?` |
| PY-098 | PER | Thêm › "Hồ sơ lương nhân viên" → IMP (mount SPIM) | |

## 4.E Chi tiết kỳ — PY-DET

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-099 | DET | Vai trò ADMIN/IT/IT+dev hoặc seg "Không có quyền": panel "Quyền truy cập bị từ chối" nêu ACCOUNTANT/SUPER_ADMIN + "Quay lại trang chủ" → Dashboard; "không gọi máy chủ" | |
| PY-100 | DET | Seg "Đang tải": khung xương header + 4 thẻ + khối bảng | |
| PY-101 | DET | Seg "Lỗi": panel "Không tìm thấy kỳ công yêu cầu" + mô tả + "Quay lại danh sách kỳ công" → PER + "Thử lại" | |
| PY-102 | DET | Nguồn dữ liệu — không vẽ; refetch sau mutation mô phỏng bằng toast | Hạ tầng; `?` PY-C17 ghi ở drawer tab Thông tin |
| PY-103 | DET | Nút "Xem hướng dẫn bằng hình ảnh" (hàng thanh tab) → IMP, title guide `payroll-detail` | |
| PY-104 | DET | Link "‹ Danh sách kỳ công" → PER, kèm URL thật `/timesheets?month=2026-11&tab=payroll` | |
| PY-105 | DET | Chip "Bản nháp (DRAFT) / Đã phát hành (PUBLISHED) / Đã thu hồi (REVOKED)" theo seg kỳ; thêm chip "Phiếu lương: …" cấp kỳ + `? PY-C08` | Chip phiếu lương cấp kỳ là bổ sung nhỏ (hôm nay không hiện) |
| PY-106 | DET | `<h1>` tên kỳ + meta "Tháng 11/2026 • Tạo bởi • Phát hành lúc / Thu hồi lúc / Chưa phát hành" | |
| PY-107 | DET | Nút "Hồ sơ lương" → IMP | |
| PY-108 | DET | Nút "Đính kèm phiếu lương" → modal; `disabled` ở trạng thái Trống (0 phiếu) | |
| PY-109 | DET | Nút chính "Phát hành phiếu lương (19/24)" + title; disabled khi 0 phiếu; không khóa theo DRAFT/REVOKED | `? PY-C04` trên nút |
| PY-110 | DET | "Xóa kỳ công" (SUPER_ADMIN && DRAFT) → modal PY-143 | Vai trò khác: nhãn `THEO QUYỀN · SUPER_ADMIN` |
| PY-111 | DET | "Phát hành bảng công" (SA && DRAFT; disabled khi 0 phiếu) → modal PY-141 | |
| PY-112 | DET | "Thu hồi bảng công" (SA && PUBLISHED) → modal PY-145 | |
| PY-113 | DET | "Mở lại bản nháp" (SA && REVOKED) → modal PY-144 | |
| PY-114 | DET | Seg "Lỗi": banner đỏ lỗi hành động chỉ `message` + `? PY-H04` | |
| PY-115 | DET | Thẻ "Tổng số nhân viên" `{n} nhân sự` | |
| PY-116 | DET | Thẻ "Phiếu lương sẵn sàng" `19 / 24` + "5 chưa có hồ sơ lương · sẵn sàng = file ∨ hồ sơ ∨ ≥1 khoản" | |
| PY-117 | DET | Thẻ "Phiếu lương đính kèm" `14 / 24 có file` | |
| PY-118 | DET | Thẻ "Tổng giờ tăng ca" `36.5 giờ` + ghi chú float không làm tròn | |
| PY-119 | DET | Thẻ "Tổng ngày nghỉ" `12 ngày` | |
| PY-120 | DET | Ghi chú "Tổng luôn tính trên mọi phiếu của kỳ, không theo ô tìm kiếm" | |
| PY-121 | DET | Mục "Danh sách bảng công nhân viên" + mô tả + ô tìm "Tìm tên, mã NV, phòng ban..." | |
| PY-122 | DET | "Nhập bảng chấm công" (DRAFT) → IMP; khác: chip "Đã khóa chấm công" có `title`; banner vàng khi phiếu lương đã phát hành nêu 409 + `? PY-C23` | |
| PY-123 | DET | Seg "Trống": "Chưa có bảng công nào…" + lưu ý DRAFT + nút nhập | |
| PY-124 | DET | Bảng 8 cột trong hộp `overflow-x:auto`; `<th>` "Công chuẩn / Thực (min)" có `title` "tháng − 2" + `ĐANG HỎNG` | |
| PY-125 | DET | Ô nhân viên: avatar chữ cái, tên hoặc "Chưa cập nhật tên", mono mã hoặc "Không có mã" • phòng ban (dòng 5) | |
| PY-126 | DET | Chip "Chưa có hồ sơ lương" (dòng 3, 5) | |
| PY-127 | DET | Ô `.amt` "9.500.000 ₫" hoặc "Chưa tính" | |
| PY-128 | DET | Chip "Đã chỉnh tay" (dòng 2) + "{n} khoản" | |
| PY-129 | DET | Nút "Xem & Sửa khoản" (title) → drawer | |
| PY-130 | DET | Chip "PDF" / "Ảnh" + `ĐANG HỎNG · so 'pdf' với MIME → luôn "Ảnh"` | |
| PY-131 | DET | Nút icon mắt "Xem trước file phiếu lương" + `ĐANG HỎNG · đọc signedUrl, BE trả url` | |
| PY-132 | DET | Label-nút icon upload "Thay file phiếu lương" gắn input dòng | |
| PY-133 | DET | Label-nút "Đính kèm" (title) + "Chưa có file" | |
| PY-134 | DET | `<input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp">` ẩn mỗi dòng (`id="f-{id}"`) | Thông điệp >5 MB / thành công / 409 không vẽ toast riêng |
| PY-135 | DET | Ô "28 / 27" + "Tính: **27** công"; ghi chú chân bảng nêu công thức | |
| PY-136 | DET | Chip "i · vượt 1.5 công → Tăng ca" với `title` nguyên văn (dòng 2) | |
| PY-137 | DET | Ô Nghỉ "{n} ngày ({h}h)" | |
| PY-138 | DET | Ô Tăng ca "{x}h" / "-" | |
| PY-139 | DET | Chip "Công: Đã phát hành / Bản nháp" (REVOKED → Bản nháp) + chip "Lương: …" chỉ khi có file; không file → `? PY-C08` | |
| PY-140 | DET | Mục "Lịch sử thay đổi trạng thái kỳ công": "{from} → {to}", "bởi …", "Lý do: …", thời gian; rỗng khi DRAFT chưa phát hành | Dùng "→" thay "➔" (không emoji) |
| PY-141 | DET (+PER) | Modal "Xác nhận phát hành bảng công" + câu thông báo đẩy; "Xác nhận phát hành" / "Hủy bỏ" | |
| PY-142 | DET | Toast "Phát hành bảng công thành công! (24 nhân viên…)"; thất bại → banner PY-114 | |
| PY-143 | DET (+PER) | Modal "Xác nhận xóa kỳ công" (không gõ xác nhận) + toast → PER | |
| PY-144 | DET (+PER) | Modal "Mở lại kỳ công thành bản nháp" + ghi chú lý do cố định + toast | |
| PY-145 | DET (+PER) | Modal "Thu hồi bảng công": textarea "Lý do thu hồi *" placeholder, "Tối thiểu 3 ký tự", lỗi client; "Hủy bỏ" / "Xác nhận thu hồi"; toast | |
| PY-146 | DET | Modal "Xác nhận phát hành phiếu lương": 3 ô đếm, cảnh báo thiếu hồ sơ, câu "Lương đã về", "Xác nhận phát hành (19 phiếu)" | `? PY-C03` (người lập tự phát hành) |
| PY-147 | DET | Toast sau phát hành phiếu + `ĐANG HỎNG · PY-147 toast đọc readySlips/missingSlips → "undefined"`; nội dung toast vẽ theo đề xuất (đợt này / trước / thiếu) | `?` PY-C07 |
| PY-148 | DET → IMP | "Nhập bảng chấm công" mở IMP; seg Lối vào "Từ chi tiết kỳ · công chuẩn theo file" | |
| PY-149 | DET | Thêm › "Chuẩn bị phiếu lương (luồng chưa mount)" `?` + `ĐANG HỎNG` mở thẻ; IMP bước 4 nút "Mở kỳ /payroll/{id}?prepare=1" | |
| PY-150 | DET | Gốc fluid, hàng tiêu đề `flex-wrap`, bảng `overflow-x:auto`; không artboard mobile riêng | |

## 4.F Nhập bảng công Excel — PY-IMP › panel "Nhập bảng chấm công từ Excel"

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-151 | IMP | Seg "Đang tải": "Đang phân tích bảng chấm công... (tải GET /admin/accounts và /periods)"; "Đóng" → PER; panel từ chối ghi `? PY-C01 / PY-C02` | |
| PY-152 | IMP | Tiêu đề "Nhập bảng chấm công từ Excel" + dòng phụ; đuôi đổi theo seg Lối vào ("Áp dụng chuẩn 28 công…" / "Giữ công chuẩn theo file.") | |
| PY-153 | IMP | Bước 1: `<label class="drop">` cho `<input type="file" accept=".xlsx">` với hai câu nguyên văn | Kéo-thả thật — ghi chú |
| PY-154 | IMP | Seg "Lỗi": banner có × liệt kê 2 thông điệp client + lỗi parser | |
| PY-155 | IMP | Hộp "Cấu trúc file hỗ trợ:" 3 gạch đầu dòng nguyên văn | |
| PY-156 | IMP | Bước 2: thanh thông tin file (tên, "7 dòng nhân sự", "Công chuẩn mặc định: 28 công", chip "Tự động nhận diện từ tiêu đề file") | Biến thể "Chọn thủ công tháng/năm" chỉ ghi, không vẽ |
| PY-157 | IMP | Select "Áp dụng cho kỳ: Tháng" + "Năm" + ghi chú ghi đè | |
| PY-158 | IMP | Nút "Đổi file" (title "Chọn file khác") → bước 1, bỏ ack trùng | |
| PY-159 | IMP | Seg "Trạng thái kỳ đích" → 3 banner (chưa tồn tại / DRAFT đã có 24 phiếu / PUBLISHED đỏ) | |
| PY-160 | IMP | Banner mã trùng (NV001) + checkbox "Tôi xác nhận: Dòng sau sẽ ghi đè dòng trước" — chặn "Áp dụng" | |
| PY-161 | IMP | Bước 3: seg "Tất cả (7) / Khớp (5) / Không khớp (2) / Cảnh báo (n)" + ô "Lọc mã NV, họ tên..." | |
| PY-162 | IMP | Bảng 10 cột; công chuẩn "28*" + `title` "Tự động tính theo tháng - 2" khi tự tính; trạng thái Khớp / Vô hiệu hóa / Không tìm thấy; seg "Trống" → "Không có dòng nào khớp với bộ lọc hiện tại." | |
| PY-163 | IMP | Ghi chú chân đổi theo lối vào + câu "Backend sẽ tự động kiểm tra lại…" | |
| PY-164 | IMP | Chân: "Đóng", "Sẵn sàng cập nhật 5 nhân viên khớp", "Áp dụng vào bảng công" `disabled` khi kỳ khóa / chưa ack / 0 khớp / đang tải (title nêu lý do) | |
| PY-165 | IMP | Ghi chú "Kiểm tra trước áp dụng" với 2 thông điệp; kỳ có phiếu → modal | |
| PY-166 | IMP | Modal "Xác nhận cập nhật bảng chấm công" với câu cảnh báo + "Xác nhận cập nhật" / "Hủy bỏ" | Thêm câu "Khoản tiền tự động cũng được dựng lại" + `? PY-C16` |
| PY-167 | IMP | Toast "Nhập chấm công thành công! Đã cập nhật 5 nhân viên…" → bước 4; ghi chú POST/audit | |
| PY-168 | IMP | Seg "Lỗi": banner "Lỗi máy chủ (400)" liệt kê đủ thông điệp | |
| PY-169 | IMP | `<details>` "Quy tắc máy chủ khi ghi" gạch 1 | |
| PY-170 | IMP | Gạch 2–3 (upsert, tiền tự động) | |
| PY-171 | IMP | Gạch 4 (thông báo vận hành WEB_PAYROLL_IMPORT) | Hiển thị thật ở SH-NOTI (Shell) |
| PY-172 | IMP | `<details>` "Quy tắc đọc file" gạch 1 (nhận diện tháng/năm) | |
| PY-173 | IMP | Gạch 2 + banner Lỗi (dòng tiêu đề, sheet) | |
| PY-174 | IMP | Gạch 3 (đồng nghĩa cột) | |
| PY-175 | IMP | Gạch 4 (ranh giới bảng, Bảng 2) | |
| PY-176 | IMP | Gạch 5 (bỏ dòng, mã trùng) + dòng NV001 lặp trong bảng xem trước | |
| PY-177 | IMP | Gạch 6 (đọc số) + dòng NV004 "Ô Tăng ca không đọc được giá trị số ('x')" | |
| PY-178 | IMP | Gạch 7 + cảnh báo dòng NV001/NV002 (vượt), NV003 (lệch tổng giờ) | |
| PY-179 | IMP | Seg "Lối vào" đổi công chuẩn (28 ghi đè + cảnh báo "Công chuẩn trong file là 26…" / theo file, mặc định 30−2) + banner `ĐANG HỎNG · PY-097 / PY-179` + `? PY-C05` | |
| PY-180 | IMP | Gạch 8 (phân tích client, không upload) | |

## 4.G Hồ sơ lương — PY-IMP › panel "Hồ sơ lương nhân viên"

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-181 | IMP | Nút "Đóng" (header + chân); khi còn sửa → toast mô phỏng `confirm("Bạn có {n} thay đổi chưa lưu…")`; ghi chú không Esc | Hộp `confirm()` trình duyệt không vẽ |
| PY-182 | IMP | Header "Hồ sơ lương nhân viên" + chip "{n} thay đổi chưa lưu" + dòng phụ | |
| PY-183 | IMP | Tabs "Bảng chỉnh trực tiếp" / "Nhập từ Excel" | |
| PY-184 | IMP | Seg "Đang tải": "Đang tải danh sách nhân viên..."; "Lỗi": banner + "Thử tải lại danh sách" + câu dữ liệu sai | |
| PY-185 | IMP | Ô tìm "Tìm theo tên, mã NV, phòng ban..." (`type="search"`) | Nút ✕ riêng không vẽ |
| PY-186 | IMP | Checkbox "Chỉ hiện chưa có hồ sơ (2)" (lọc thật) | |
| PY-187 | IMP | "Hiển thị x / y nhân viên" | |
| PY-188 | IMP | "Tải file mẫu Excel" (title) ở toolbar + "Tải file mẫu (.xlsx)" ở tab import + toast; ghi chú tên file/UTC + `? PY-C17` | |
| PY-189 | IMP | "Hủy thay đổi" chỉ khi dirty (+ nút "Giả lập sửa 2 ô" của bản mẫu) | |
| PY-190 | IMP | "Lưu (n) thay đổi" + chân "Lưu thay đổi" / "Đóng" + toast; ghi chú 500 dòng | |
| PY-191 | IMP | Lưới STT / Họ và tên (+phòng ban • chức vụ) / Mã NV / Lương cơ bản / Thưởng công việc / Lương trách nhiệm / Tổng danh nghĩa / Ghi chú / Hồ sơ (+ Thao tác); seg "Trống" → câu rỗng | Không phân trang |
| PY-192 | IMP | Ô tiền `<input type="text" inputmode="numeric">`, nền vàng ô đã sửa; ghi chú quirk + `? PY-C19` | |
| PY-193 | IMP | Cột "Tổng danh nghĩa" `{n}đ` tính client | |
| PY-194 | IMP | Ô ghi chú placeholder "Ghi chú..." | |
| PY-195 | IMP | Chip "Đã sửa" / "Đã có" / "Chưa có" | |
| PY-196 | IMP | Chân "Gõ số trực tiếp vào ô…" + "Bạn có {n} nhân viên đã chỉnh sửa chưa lưu." | Không emoji |
| PY-197 | IMP | Intro tab "Nhập từ Excel" nguyên văn | |
| PY-198 | IMP | "Cách 1: Chọn file Excel / CSV" label + `<input accept=".xlsx,.xls,.csv">` + `ĐANG HỎNG` (kéo-thả không handler; .xls) | |
| PY-199 | IMP | "Cách 2" textarea + "Kiểm tra & Xem trước" + ghi chú thông điệp/tách cột | |
| PY-200 | IMP | Bảng xem trước minh họa VALID / EMPLOYEE_NOT_FOUND / DUPLICATE_ROW / INVALID_NUMBER | |
| PY-201 | IMP | Chip "3 dòng hợp lệ" / "2 dòng lỗi (sẽ bị bỏ qua)" + bảng Dòng / Mã NV & Họ tên / Lương cũ / Lương mới / Trạng thái / Lý do; "Chưa có hồ sơ" | |
| PY-202 | IMP | "Hủy" / "Xác nhận import (3 dòng)" + toast + về tab bảng | |
| PY-203 | IMP | Nút dòng "Xóa hồ sơ lương" `ĐỀ XUẤT` (title: endpoint, confirm, audit) | CHƯA CÓ UI |
| PY-204 | IMP + DET | Ghi chú "Sửa hồ sơ lương không tính lại phiếu nháp"; cảnh báo trong drawer DET nhắc "nhập lại bảng công" | |

## 4.H Drawer phiếu "Chi tiết khoản lương" — PY-DET

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-205 | DET | `aside.panel` "Chi tiết khoản lương nhân viên" – "{name} • Mã: … • {dept}"; × + "Đóng" | ĐỔI CHỖ modal → drawer |
| PY-206 | DET | Cảnh báo "Chưa có hồ sơ lương: …" (dòng 3, 5) | |
| PY-207 | DET | 3 thẻ "Tổng thu nhập" / "Tổng khấu trừ" / "Thực lĩnh (Net)" + ghi chú OTHER | |
| PY-208 | DET | Bảng Tên khoản / Nhóm / Số tiền / Nguồn tính / Thao tác (chỉ khi phiếu lương chưa phát hành) + "Ghi chú sửa"; rỗng 2 câu | Ghi chú `salaryStatus !== 'PUBLISHED'` |
| PY-209 | DET | Nút "Sửa" (title "Chỉnh sửa số tiền") → form | |
| PY-210 | DET | Form "Sửa khoản: {name}": "Số tiền mới (VNĐ) *" (number ≥0 step 1000, hiển thị trực tiếp), "Lý do / Ghi chú chỉnh sửa", banner "Đã chỉnh tay", "Hủy bỏ" / "Lưu thay đổi" + toast | |
| PY-211 | DET | Nút icon "Đặt lại về giá trị tự tính ban đầu" chỉ dòng đã sửa | `confirm()` trình duyệt không vẽ |
| PY-212 | DET | Ghi chú chân khi không nháp + nút "Yêu cầu điều chỉnh phiếu đã phát hành" → ADJ | |

## 4.I Modal "Đính kèm phiếu lương" — PY-DET

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-213 | DET | Header "Đính kèm phiếu lương cho nhân viên" – "Kỳ: … • Tự động khớp theo mã…"; × | |
| PY-214 | DET | Label vùng chọn cho `<input multiple accept>` + `ĐANG HỎNG · copy "kéo thả" nhưng không có handler` | |
| PY-215 | DET | Ghi chú lọc client (đuôi, 5 MB, không trùng, 100 file) | |
| PY-216 | DET | Danh sách 3 file (chip loại, tên mono, "(n KB)", nút thùng rác SVG) + "Xóa tất cả" | |
| PY-217 | DET | "Tải lên (3) file" / "Hủy bỏ" + ghi chú máy chủ (khớp tên file, unassigned/, audit) | |
| PY-218 | DET | Bước kết quả: 2 ô "Khớp mã NV tự động" / "Chưa nhận diện mã NV" + `ĐANG HỎNG` | |
| PY-219 | DET | Hàng chưa khớp: `<select>` "-- Chọn nhân viên để gán --" (`[CODE] name (Đã có file)`) + "Gán file" + `ĐANG HỎNG` ghi route đúng; bấm → toast 404 | |
| PY-220 | DET | "Đã tự động ghép cho 2 nhân viên:" `[CODE] fullName — tên file` + `ĐANG HỎNG` | |
| PY-221 | DET | "Hoàn tất & Cập nhật danh sách" (toast tải lại) và "Hủy bỏ (không tải lại danh sách)" | |

## 4.J Hướng dẫn hình ảnh — PY-GUIDE (IMP panel "Hướng dẫn bằng hình ảnh")

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-222 | IMP (+PER, DET, ADJ) | Nút "Xem hướng dẫn bằng hình ảnh" `aria-haspopup="dialog"` + `title` "Hướng dẫn bằng hình ảnh: {title}" | Ẩn theo vai trò: ADMIN/IT chỉ còn month/review |
| PY-223 | IMP | Dialog: eyebrow "FIELDPULSE · HƯỚNG DẪN TỪNG BƯỚC", tiêu đề, câu "Hướng dẫn chỉ mở khi bạn bấm…", × `aria-label="Đóng hướng dẫn bảng công"`, ghi chú Esc/GSAP | |
| PY-224 | IMP | `<select>` "Các phần Công & Lương" + seg đổi phần; payroll/payroll-detail chỉ khi FIN + nhãn `THEO QUYỀN` | |
| PY-225 | IMP | Danh sách bước "01 …" (bấm chuyển), "PHẦN n / total", ô ảnh placeholder nhãn `/payroll-guide/v2|v3/{section}-{nn}.png`, figcaption, "Thao tác", hộp "Kết quả cần kiểm tra" | Ảnh thật không nhúng |
| PY-226 | IMP | Nút "Phóng to ảnh" / "Thu gọn ảnh" `aria-pressed` (đổi chiều cao ô ảnh) | |
| PY-227 | IMP | Nút "Tải hướng dẫn (.html)" với title đường dẫn | Không vẽ `<a download>` vì chỉ được liên kết tới artboard đã đăng ký |
| PY-228 | IMP | Chân: "Đóng, không tự hiện lại", "Trước" (disabled bước 1), "Tiếp", bước cuối "Đã hiểu, bắt đầu thao tác" | |
| PY-229 | IMP | 4 guide, 23 bước đúng số lượng; bước mô tả control chưa mount gắn `? UI chưa mount`; ghi chú `? PY-C11` | Nội dung bước là tóm tắt mẫu |
| PY-230 | IMP | Ghi chú `payrollGuideSteps` không được import + `?` | |

## 4.K "Chuẩn bị phiếu lương" chưa mount — PY-DET / PY-PER

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-231 | DET | Thêm › "Chuẩn bị phiếu lương (luồng chưa mount)" mở thẻ "Chuẩn bị phiếu lương · BƯỚC 2 / KIỂM TRA BẢNG LƯƠNG" + `? PY-C10` + ghi chú pha 3/4, phụ đề 28 công | |
| PY-232 | DET | Nhãn `ĐANG HỎNG · POST /prepare-salary chưa có route` | |
| PY-233 | DET | Bảng sửa 1 dòng (Lương theo công, Tăng ca, Thưởng đủ ngày, Hỗ trợ khác, Khấu trừ, Thực lãnh; ô `inputmode="numeric"` "VND · kế toán duyệt") + đếm/tổng/lỗi nhập | |
| PY-234 | DET | Cảnh báo "Cần bổ sung dữ liệu trước khi tính lương" + link "Bổ sung mức lương ngay tại đây" → IMP + `?` | |
| PY-235 | DET | 6 nút chân (disabled vì chưa có route) | Thông điệp lỗi lưu không vẽ |
| PY-236 | DET | Checkbox cam kết nguyên văn + `?` | |
| PY-237 | DET | Panel xanh "Đã phát hành 1 phiếu lương" + 2 câu + `?` | |
| PY-238 | DET | Thẻ "PHIẾU LƯƠNG THÁNG 11/2026" liệt kê trường + câu chân + `? PY-C12` | Tóm tắt, không dựng đủ phiếu |
| PY-239 | PER | Thẻ "Chuẩn bị phiếu lương · 4 bước" (dashed): 4 bước, chip "BƯỚC TIẾP THEO: …" / "KỲ ĐÃ KHÓA BẢN NHÁP" theo trạng thái kỳ, 3 nút, `<details>` "Cần sửa công hoặc mức lương?", 2 câu tuyên bố; `? PY-239` | |
| PY-240 | DET | Ghi chú trong thẻ (API client gọi endpoint chưa có route) | Hạ tầng — gộp vào PY-232 |
| PY-241 | DET | Ghi chú "Guard dự kiến admit cả IT — nếu mount phải đặt sau router payroll (loại IT)" | |
| PY-242 | DET | Ghi chú "quy tắc tiền floor + chia phần dư khác thuật toán import" + `? PY-C13` | |

## 4.L Endpoint backend — PY-PER / PY-DET / PY-IMP / PY-ADJ

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-243 | PER | Nguồn dữ liệu — hạ tầng, không vẽ; ghi chú "chỉ kỳ tháng đang chọn" | |
| PY-244 | DET | Hạ tầng; 404 "Không tìm thấy kỳ lương" nêu ở trạng thái Lỗi | |
| PY-245 | DET | Drawer tab "Thông tin" `ĐỀ XUẤT` (GET /slips/:slipId, audit PAYROLL_SLIP_VIEW) | CHƯA CÓ UI |
| PY-246 | DET | Nút "Xem trước" (ghi "URL ký 600 s, mở tab mới") + `ĐANG HỎNG` client | |
| PY-247 | DET | Modal phát hành phiếu lương + toast | |
| PY-248 | IMP | Panel Hồ sơ lương (nguồn) — hạ tầng | |
| PY-249 | IMP | "Lưu thay đổi" / "Xác nhận import"; lỗi dòng ghi ở ghi chú | |
| PY-250 | IMP | Bảng xem trước import (POST /preview) | |
| PY-251 | IMP | Nút "Xóa hồ sơ lương" `ĐỀ XUẤT` | CHƯA CÓ UI |
| PY-252 | DET | Form sửa khoản (PATCH override) | |
| PY-253 | DET | Nút "Đặt lại" (DELETE override) | |
| PY-254 | PER | Modal tạo kỳ (POST /periods) | |
| PY-255 | DET | Thêm › "Sửa tên / ghi chú kỳ (chỉ bản nháp)" `ĐỀ XUẤT` + `SUPER_ADMIN`, disabled khi không DRAFT | CHƯA CÓ UI |
| PY-256 | DET | "Xóa kỳ công" | |
| PY-257 | DET | Thêm › "Thêm / sửa phiếu thủ công" `ĐỀ XUẤT` + `?` (title cảnh báo ghi đè khoản chỉnh tay) | CHƯA CÓ UI — cần quyết định |
| PY-258 | DET | "Phát hành bảng công" | |
| PY-259 | DET | "Thu hồi bảng công" | |
| PY-260 | DET | "Mở lại bản nháp" | |
| PY-261 | DET | Nút dòng "Xóa phiếu" `ĐỀ XUẤT` (SA && DRAFT; title nêu confirm) | CHƯA CÓ UI |
| PY-262 | ADJ (+DET) | Nút "Lập yêu cầu điều chỉnh" → modal (chọn phiếu đã phát hành, lý do 5–500, dòng 1–50 itemId hoặc name+group, Δ máy chủ tính, hộp lỗi 400); đường vào: DET drawer tab Điều chỉnh › "Lập yêu cầu điều chỉnh" | CHƯA CÓ UI → ĐỀ XUẤT |
| PY-263 | ADJ (+DET) | Bảng Mã YC / Phiếu / Lý do / Dòng / Δ / Người lập / Trạng thái / Ngày + seg trạng thái + ô lọc theo phiếu; DET drawer tab "Điều chỉnh" liệt kê yêu cầu của phiếu | |
| PY-264 | ADJ | Drawer: "Duyệt" / "Từ chối (ghi lý do)" + textarea ≥5 ký tự; chỉ SUPER_ADMIN; checkbox "Tôi là người lập" → nút disabled + banner 403; vai trò khác: `THEO QUYỀN · SUPER_ADMIN`; ghi chú "không đổi phiếu, không tạo thanh toán" | Người lập ≠ người duyệt — không đổi |
| PY-265 | ADJ | Drawer: "Hủy yêu cầu" chỉ khi là người lập và PENDING; ghi chú 403/400 | |
| PY-266 | IMP | "Áp dụng vào bảng công" (POST /import-timesheet) | |
| PY-267 | DET | Modal đính kèm › "Tải lên (3) file" | |
| PY-268 | DET | Modal đính kèm › "Gán file" (nhãn ghi route đúng `/assign-salary-file {fileKey, mimeType, slipId}`) | |
| PY-269 | DET | Thêm › "Lưu phiếu lương theo mã NV / hàng loạt" `ĐỀ XUẤT` + `?` | CHƯA CÓ UI — cùng cảnh báo PY-257 |
| PY-270 | DET | `<input type="file">` từng dòng (thay/đính kèm đơn) | |
| PY-271 | — | Ngoài web-admin (mobile tiêu thụ) — không vẽ | Hạ tầng |
| PY-272 | IMP | Hạ tầng; panel từ chối ghi "GET /admin/accounts (users.manage + scope) có thể rỗng/403" | |

## 4.M Điểm chạm liên khu vực có nhắc artboard của tôi (vị trí chính thuộc agent khác)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-277 | DET | Đích deep link `/payroll/{periodId}` của thông báo WEB_PAYROLL_* (chuông vẽ ở Shell) | SH-NOTI |
| PY-278 | PER | Đích link ngược "Nhập Excel / phát phiếu →" từ Kế toán › Hồ sơ | KT-HS |
| PY-280 | ADJ | Hàng đường vào: `Worklist.dc.html` ("Điều chỉnh lương") và `Main.dc.html` ("Cần bạn duyệt"); toast sau gửi nhắc nhóm "Điều chỉnh lương bạn đã gửi" | KT-CXL / KT-TQ |

## §10 Ẩn / legacy

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-H03 | DET, IMP | Hạ tầng (wrapper không caller) — thể hiện qua các nút `ĐỀ XUẤT` PY-245/251/255/257/261 | |
| PY-H04 | DET | Banner lỗi hành động (trạng thái Lỗi) + `? PY-H04 · chặn net âm đã bỏ` | |
| PY-H05 | PER, ADJ | `?` tại dòng REVOKED (PER) và ghi chú "SUPER_ADMIN duy nhất lập → không ai duyệt" / "không thu hồi được phiếu lương" (ADJ) | |
| PY-H06 | IMP | Bước 4 "Kết quả" `ĐỀ XUẤT` (đã cập nhật / chưa khớp / thiếu hồ sơ / tự tính) + `? PY-C24` | |
| PY-H10 | PER, DET, IMP, ADJ | Không localStorage/flag; mọi "cần gạt" là state bản mẫu; đóng bằng nút | |
| PY-H11 | IMP | Panel từ chối ghi "bản build dist cũ còn SA-only" + `? PY-C20` | |

## §11 Quy tắc nghiệp vụ (logic — không đổi)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-R01 | IMP | Seg Lối vào + banner ĐANG HỎNG/`?` + ghi chú chân bước 3 | |
| PY-R02 | DET, IMP | Ô Công "28 / 27 · Tính 27", chip vượt; cột Công tính ở xem trước | |
| PY-R03 | IMP | Cột Nghỉ ở xem trước tính `max(0, chuẩn − thực)`, giờ ×8; gạch quy tắc đọc file | |
| PY-R04 | IMP | Cảnh báo dòng NV003 "Tổng công (26) lệch…" | |
| PY-R05 | IMP | `<details>` quy tắc máy chủ gạch 3 | |
| PY-R06 | DET | Drawer: 3 thẻ + ghi chú "net = INCOME + OTHER − DEDUCTION (BigInt)" | |
| PY-R07 | DET, IMP | DET dùng "9.500.000 ₫" (`.amt`), IMP hồ sơ lương "9.500.000đ" (floor) | Ký hiệu ₫ theo §2.5 thay " đ" |
| PY-R08 | DET, IMP | Ghi chú form sửa khoản và ô tiền "≤ 999.999.999.999" | |
| PY-R09 | DET | Thẻ "Phiếu lương sẵn sàng" + modal phát hành phiếu | |
| PY-R14 | PER, DET, ADJ | Thẻ "Luồng duyệt độc lập · người lập ≠ người duyệt" (PER, 5 bước) + thẻ "Vòng đời yêu cầu" (ADJ) + cột Người tạo · Người phát hành + nhãn THEO QUYỀN trên mọi hành động SA | KHÔNG ĐƯỢC ĐỔI — giữ nguyên; `? PY-C03` ở bước 3 |
| PY-R15 | IMP, PER | Banner "Kỳ công chưa tồn tại… tự tạo DRAFT"; modal tạo kỳ SA | |
| PY-R16 | IMP, DET | Banner DRAFT đã có phiếu; drawer Sửa/Đặt lại chỉ khi phiếu lương chưa phát hành; banner khóa 409 | |
| PY-R17 | DET, PER | "Phát hành bảng công" chỉ DRAFT + modal + toast + lịch sử "Phát hành bảng công cho nhân viên" | |
| PY-R18 | DET, PER | "Thu hồi bảng công" chỉ PUBLISHED + textarea lý do + lịch sử có lý do | |
| PY-R19 | DET, PER | "Mở lại bản nháp" chỉ REVOKED + ghi chú lý do mặc định | |
| PY-R20 | DET | Nút "Phát hành bảng công" không hiện khi REVOKED; ghi chú trong modal | |
| PY-R21 | DET, PER | "Xóa kỳ công" chỉ DRAFT; ghi chú 409 khi phiếu lương đã phát hành | |
| PY-R22 | DET | "Phát hành phiếu lương" độc lập với trạng thái bảng công; modal + ghi chú idempotent/lịch sử/audit | |
| PY-R23 | DET → ADJ | Banner khóa 409 `PAYROLL_PUBLISHED_LOCKED` + link "Điều chỉnh lương"; drawer nút "Yêu cầu điều chỉnh" | |
| PY-R24 | ADJ | Ghi chú "không có cách thu hồi phiếu lương đã phát hành" + `? PY-C22` | |
| PY-R25 | ADJ | Modal lập yêu cầu + thẻ vòng đời "Lập · PENDING" | |
| PY-R26 | ADJ | Drawer Duyệt/Từ chối (SA ≠ người lập; phiếu còn PUBLISHED, thực lãnh gốc hiển thị) | |
| PY-R27 | ADJ | "Hủy yêu cầu" chỉ người lập | |
| PY-R29 | PER, DET, IMP, ADJ | Tiền chỉ hiện ở DET/IMP/ADJ (FIN); PER không mang lương; panel từ chối cho vai trò khác; ghi chú "Nhật ký payroll chỉ SUPER_ADMIN" + `? PY-C25` (ADJ) | Hai câu copy bắt buộc thuộc PY-WS (agent khác) |
| PY-R30 | PER, IMP, DET | Một kỳ/tháng (PER: 0/1 dòng; modal lỗi trùng); banner kỳ ở IMP; dòng NV001 lặp "dòng sau thắng"; hồ sơ lương "dòng đầu hợp lệ, dòng sau bị từ chối" | |

## §12 CLARIFY

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| PY-C01 | IMP | Panel từ chối: ghi chú ACCOUNTANT thật có thể rỗng/403 ở GET /admin/accounts + `?` | Màn PY-WS/PY-DR do agent khác |
| PY-C02 | IMP | Cùng ghi chú trên + `?` | |
| PY-C03 | DET, PER | `? PY-C03` trên nút/modal "Phát hành phiếu lương" và bước 3 thẻ luồng duyệt | |
| PY-C05 | IMP, DET | Seg Lối vào + banner ĐANG HỎNG + `?`; `<th>` công chuẩn DET | |
| PY-C06 | DET | 5 nhãn ĐANG HỎNG ở cột File và modal đính kèm | |
| PY-C07 | DET | Toast phát hành phiếu lương (nội dung đề xuất) + ĐANG HỎNG | |
| PY-C09 | PER | Panel từ chối giữ copy IT + `?` | |
| PY-C16 | IMP | Modal ghi đè thêm câu khoản tiền + `?`; gạch quy tắc máy chủ | |
| PY-C17 | DET, IMP | Drawer tab Thông tin (đề xuất audit xem) + ghi chú tải mẫu | |
| PY-C25 | ADJ | Ghi chú thẻ vòng đời + `?` | SYS-AUD do agent khác |

## Quyết định thiết kế / giả định

1. **Hành động cấp kỳ đặt thêm ở dòng danh sách** (PayrollPeriods › Thao tác: Phát hành / Thu hồi / Mở lại / Xóa, chỉ SUPER_ADMIN) theo TARGET-IA §2.2 "PY-PER: tạo/xóa/phát hành/thu hồi/mở lại"; chúng mở cùng 4 hộp xác nhận như PayrollDetail và vẫn giữ nguyên ở PayrollDetail. Quy tắc vai trò không đổi.
2. **Luồng duyệt độc lập hiện rõ** bằng thẻ 5 bước trên PayrollPeriods, thẻ vòng đời trên PayrollAdjust, cột "Người tạo · Người phát hành", nhãn `THEO QUYỀN · SUPER_ADMIN` cho mọi hành động SA khi xem bằng vai trò khác, và checkbox bản mẫu "Tôi là người lập" trên PayrollAdjust để thấy khóa tự duyệt (403 `PAYROLL_FORBIDDEN`).
3. **Hộp thoại import / hồ sơ lương / hướng dẫn vẽ thành một trang** (`PayrollImport`) với 3 panel và các "cần gạt" bản mẫu: seg Lối vào (28 vs theo file), seg bước, seg trạng thái kỳ đích. Trong sản phẩm chúng vẫn là modal/dialog mở từ PayrollPeriods / PayrollDetail; artboard chỉ để xem đủ bước.
4. **Drawer phiếu thay modal** (PY-205, ĐỔI CHỖ) và thêm hai tab ĐỀ XUẤT "Thông tin" (PY-245) và "Điều chỉnh" (PY-263) làm đường vào PY-ADJ.
5. **PayrollAdjust** là màn mới; vị trí cuối cùng (PY-ADJ hay KT-CXL) để chủ sản phẩm chốt — chip `?` ở tiêu đề; đường vào vẽ đủ cả ba (PayrollDetail drawer, Worklist, Main).
6. Dữ liệu mẫu: kỳ tháng 11/2026 (DRAFT, 24 phiếu) là mặc định; PayrollDetail chỉ vẽ 5 dòng đại diện (có file PDF / không file / không hồ sơ / chỉnh tay / thiếu tên & mã) và ghi "5 / 24 (mẫu)". Thẻ KPI tính trên "mọi phiếu" nên dùng số 24.
7. Ký tự "➔" của lịch sử đổi thành "→" (quy ước không emoji/dingbat). Số tiền dùng "₫" theo §2.5 thay cho " đ".
8. Role switcher dùng trên cả 4 artboard (mọi màn có điều khiển phụ thuộc vai trò); mặc định ACCOUNTANT cho PER/DET/IMP, SUPER_ADMIN cho ADJ.

## Không thể hiện được và lý do

- **Ô nhập tự do** (tìm kiếm, select Tháng/Năm, textarea lý do): vẽ là control thật nhưng không lọc/đổi dữ liệu vì DCLogic chỉ có `onClick`/`onChange` không đọc giá trị ô (§1); lọc dùng seg thay thế.
- **`confirm()` của trình duyệt** (PY-181, PY-189, PY-211): mô phỏng bằng toast/ghi chú, không vẽ hộp hệ thống.
- **Toast hệ thống**: vẽ thành dải `role="status"` trong main (một dải mỗi artboard).
- **Kéo-thả, tải file, mở tab mới, download HTML** (PY-153, PY-188, PY-227, PY-131): không thực thi trong artboard; chỉ control + ghi chú. "Tải hướng dẫn (.html)" là `<button>` vì `<a href>` chỉ được trỏ tới artboard đã đăng ký.
- **Ảnh hướng dẫn** (PY-225): ô placeholder có nhãn đường dẫn, không nhúng PNG thật.
- **Luồng "Chuẩn bị phiếu lương"** (PY-231…238): vẽ tóm tắt một thẻ (1 dòng bảng, 6 nút disabled, checkbox, panel hoàn tất, tóm tắt PayrollReceipt) vì chưa mount và đang CẦN LÀM RÕ; không dựng đủ 4 pha.
- **Thông báo chuông / deep link** (PY-171, PY-277): thuộc Shell (SH-NOTI); ở đây chỉ ghi chú và đích link.
- **Mobile**: cả 4 màn hôm nay không có component mobile riêng (PY-150); không có artboard mobile trong danh sách đăng ký cho PER/DET/IMP/ADJ — chỉ `TimesheetsMobile` (agent khác).
- **Hai câu copy bắt buộc của §11.4** ("Không có GPS…", "Lương, tăng ca và khoản thưởng…") thuộc PY-WS/PY-DR (Timesheets) — không lặp ở đây.
- `check` (§6.3): 0 issue nêu tên 4 file này; các issue còn lại là "does not exist" của file agent khác và liên kết tới chúng. Kiểm tra bổ sung bằng script stub `DCLogic` (cú pháp + `renderVals()` ở 49 tổ hợp trạng thái + mọi handler + hole chưa gán + emoji): 0 lỗi sau khi sửa "➔".
