# Coverage 02 — Trang chủ, ca làm & GPS, check-in, lịch sử (+ M-LOGIN / M-TAB / M-SYS / M-NOTI của mảng 01)

Ngày: 2026-11-03. Artboard: `MobileLogin`, `MobileHome`, `MobileShift`, `MobileHistory`, `MobileSystem` (`designs/fieldpulse-accounting-screens/project/*.dc.html`). `artifact.mjs check`: 0 problems.

Phạm vi: toàn bộ `parity/02-home-tracking.md` (MT-001…MT-099, 99 dòng) + 63 dòng của `parity/01-shell-login-profile.md` có vị trí `M-LOGIN`, `M-TAB`, `M-SYS`, `M-NOTI`. Tổng **162 ID, phủ 162** (35 dòng MT là hạ tầng, gom một hàng).

Ký hiệu cột Ghi chú: "§5.x" = quyết định đã chốt trong `MOBILE-TARGET-IA.md` §5, vẽ như hành vi mới, không gắn ĐANG HỎNG.

## A. Mảng 02 (MT)

| ID | Artboard | Vị trí / điều khiển | Ghi chú |
|---|---|---|---|
| MT-001 | MobileHome (+ mọi artboard có thanh tab) | Thanh tab › "Hôm nay"; seg vai trò đổi thanh tab | §5.1: nhân viên tab 1 "Hôm nay"; MANAGER/ADMIN/SUPER_ADMIN/IT có "Đội" đứng đầu, "Hôm nay" tab 2. Nhãn mới "Hôm nay" thay "Trang chủ"; "Giám sát" → "Đội". |
| MT-002 | MobileHome | Đầu trang › logo + "FieldPulse" + nút avatar "Mở hồ sơ cá nhân" → MobileProfile | |
| MT-003 | MobileHome | Lời chào "Chào A," + tiêu đề theo trạng thái ca + ngày "Thứ Ba, 03/11/2026" | Bỏ emoji vẫy tay (quy tắc không emoji); hai câu dẫn giữ nguyên. |
| MT-004 | MobileHome | Thẻ "Ca làm hôm nay" › chip trạng thái (Chưa vào ca / Trong ca / Tạm nghỉ / Tăng ca / Đã kết thúc); seg "Ca hôm nay" | Thêm nhãn "Đã kết thúc" cho ENDED (hôm nay hiện "Chưa vào ca"). |
| MT-005 | MobileHome | Thẻ ca › "Thời gian làm việc" `HHh MMm` + ghi chú quy tắc | Chặn 17:30 / 22:00 khi tăng ca, trừ tạm rời (đối chiếu `HomeScreen.tsx:60-101`, `ShiftPrivacy.ts`). |
| MT-006 | MobileHome | Thẻ ca › dòng gợi ý dưới đồng hồ | |
| MT-007 | MobileHome | Thẻ ca › nút chính: "Bắt đầu ca" (07:30–08:15, IT không giới hạn) / khoá + cảnh báo khung giờ / "Mở Ca làm" / "Mở Ca làm để tiếp tục" / "Xem lịch sử check-in & ca" | §5.4 (sửa MATRIX §3 #10): nút làm đúng điều nhãn nói — "Bắt đầu ca" thật sự bắt đầu ca (cùng luồng quyền/GPS/API với Ca làm) rồi mở Ca làm. Không gắn "?". |
| MT-008 | MobileHome | Thẻ ca › dòng đồng bộ (đã đồng bộ / n mục chờ / Ngoại tuyến · Dữ liệu được giữ trên thiết bị) + banner offline | Trạng thái "Offline". |
| MT-009 | MobileHome | Thẻ ca › cảnh báo "Chưa có quyền vị trí. Kiểm tra quyền trước khi vào ca." → MobileSystem | Bật bằng ô "Mô phỏng: máy chưa cấp quyền vị trí". Chỉ kiểm tra, không hỏi quyền. |
| MT-010 | MobileHome | Lối tắt "Phiếu lương" + chấm đỏ → MobilePay | |
| MT-011 | MobileHome | Lối tắt "Bảng công" + chấm đỏ → MobilePay | |
| MT-012 | MobileHome | Lối tắt "Xin phép" → MobileLeave | |
| MT-013 | MobileHome | Lối tắt "Báo cáo" → MobileReport | |
| MT-014 | MobileHome | Lối tắt "Nhân sự" → MobileTeam (chỉ khi seg vai trò ≠ Nhân viên) | ẨN THEO QUYỀN qua seg vai trò. Với quản lý/admin danh bạ cũng ở tab Đội (§5.1). |
| MT-015 | MobileHome | Chấm đỏ + aria "có phiếu mới chưa xem" + ghi chú quy tắc | Trống/Lỗi: không có chấm. |
| MT-016 | MobileHome | "Nhịp hoạt động" › thẻ phiếu lương / bảng công chưa đọc → MobilePayDetail (mở đúng phiếu, đánh dấu đã đọc) | Thông báo không mã phiếu → danh sách Lương (ghi chú). |
| MT-017 | MobileHome | "Nhịp hoạt động" › thẻ trống ("Mọi thứ đã sẵn sàng" / "Ca làm của bạn đang mở" / "Bạn đang tạm nghỉ…") | Trạng thái "Trống"; câu theo seg ca. |
| MT-018 | MobileHome | Thẻ "Công việc có nhịp. Riêng tư có ranh giới." → MobileShift | |
| MT-019 | MobileHome | Dòng "Kéo xuống để làm mới…" + nút "Làm mới" | Nút là lối thay thế cử chỉ kéo (a11y). |
| MT-020 | MobileHome | Ghi chú "tự làm mới khi quay lại màn và khi có thông báo lương mới" | Hành vi nền, không phải nút. |
| MT-021 | MobileHome | Ghi chú cuối trang về chuyển động/rung theo Giảm chuyển động | Không vẽ được chuyển động. |
| MT-022 | MobileHome | Thẻ "Thời tiết": khu vực (Rạch Giá), mô tả, nhiệt độ, chip "Dữ liệu cũ · chưa cập nhật được"; Đang tải "Đang tải thời tiết…"; Trống "Chưa có dữ liệu thời tiết"; Lỗi "Chưa tải được dữ liệu mới…" | |
| MT-023 | MobileHome | Thẻ thời tiết › ghi chú tự cập nhật (theo trong ca / ngoài ca) | Không vẽ thành nút. |
| MT-024 | MobileHome | Nút "Nơi tôi đang ở" → sheet "Thời tiết nơi bạn đang ở" ["Hủy","Cập nhật một lần"] + 3 thông điệp lỗi | "Cập nhật một lần" đổi khu vực thành "Khu vực gần bạn (~5 km)". |
| MT-025 | MobileHome | Liên kết "MET Norway · CC BY 4.0" (https://api.met.no/doc/License) | |
| MT-026 | mọi artboard có thanh tab | Thanh tab › "Ca làm" → MobileShift | |
| MT-027 | MobileShift | Chưa vào ca › "Ca làm của bạn / Bắt đầu ca khi bạn sẵn sàng." + thẻ "Ca làm & quyền riêng tư" (giờ thật) + 2 biến thể ghi chú (ô "theo dõi không cần ca") | §5.4 (MATRIX §3 #9): bỏ chữ cứng "08:00 - 17:30", hiện vào ca 07:30–08:15, GPS 07:30–11:30 / 13:00–17:30, kết thúc 17:30, tăng ca 17:00–17:29 → 22:00 (đối chiếu `trackingPolicy.ts`, `ShiftPrivacy.ts`, `attendance.ts:startOvertime`). |
| MT-028 | MobileShift | "Bắt đầu ca làm" (bật/khoá theo khung, IT bỏ qua; Đang tải: các bước "Kiểm tra quyền... / Đang lấy vị trí GPS... / …"; Lỗi: "Chưa được vào ca"; Offline: lưu chờ đồng bộ; Ngoài khung giờ: khoá) | |
| MT-029 | MobileSystem (gọi từ MobileShift) | "Quyền thiết bị" › sheet "Cần quyền vị trí" và "Cần quyền 'Luôn cho phép'" ["Để sau","Mở cài đặt"] + bước quyền thông báo Android 13+ | |
| MT-032 | MobileShift | Trong ca › "Đang trong ca làm," + "A" + giờ + ngày | |
| MT-033 | MobileShift | Thẻ đo: tiêu đề theo pha, "CÓ TÍN HIỆU VỊ TRÍ / TẠM DỪNG GHI VỊ TRÍ / ĐANG CHỜ TÍN HIỆU", "THỜI GIAN LÀM VIỆC", "VỊ TRÍ GẦN NHẤT", "ĐỘ CHÍNH XÁC", "KẾT NỐI MẠNG / ĐANG NGOẠI TUYẾN" | Ô "Mô phỏng: chưa có tín hiệu GPS". |
| MT-034 | MobileShift | Nút icon "Đồng bộ dữ liệu" + phản hồi (offline: "Ngoại tuyến · Thiết bị đang không có kết nối mạng.") | Thêm dòng phản hồi khi bấm (tôn trọng backoff); xem mục quyết định. |
| MT-035 | MobileShift | Thẻ đo › `HH:MM:SS` | |
| MT-036 | MobileShift | Dòng chính sách dưới thẻ đo ("Nghỉ trưa 11:30 - 13:00…" / "Ngoài giờ GPS (07:30 - 11:30, 13:00 - 17:30)" / tăng ca) | |
| MT-037 | MobileShift | "Check-in ảnh" (khoá ngoài giờ GPS / dev pause / không quyền) | Quyền camera: MobileSystem › Camera. |
| MT-038 | MobileShift | Lớp toàn màn "Chụp ảnh tại điểm check-in", hướng dẫn, 2 dòng thông tin, X, "Chụp ảnh" | |
| MT-039 | MobileShift | Xem trước: "XÁC NHẬN CHECK-IN"/"XÁC NHẬN TĂNG CA", "Tải lên", "Chụp lại", "Hủy", X, ghi chú các bước tải; kết quả "Đã Check-in" / "Đã lưu offline, chưa gửi lên server" | |
| MT-040 | MobileShift | "Tải lên" → hộp "Chưa có vị trí GPS" ["Thử lại","Vẫn gửi (Không GPS)"]; Lỗi: "Lỗi máy chủ … ảnh vẫn được giữ"; Offline: lưu hàng đợi | Dev pause: thông điệp "GPS đang tạm dừng. Bật lại GPS trong Phòng kỹ thuật…". |
| MT-041 | MobileShift | Pha "Tăng ca 19:40" › "Check-in ảnh" + `?` | §5.3 cho GPS tới 22:00; server hôm nay từ chối check-in sau 17:30 — cần chốt check-in tăng ca có mở tới 22:00 không. |
| MT-042 | MobileShift | Pha tăng ca › nhãn "XÁC NHẬN TĂNG CA" + dòng nhật ký "CHECK-IN TĂNG CA" | CẦN LÀM RÕ: nhánh check-in tăng ca không ảnh/không GPS vẫn chưa có nút gọi; không vẽ nút riêng (ghi ở mục G). |
| MT-043 | MobileShift | "Tạm rời ca" (khoá khi offline: "Cần có kết nối mạng để tạm rời ca.") + thông báo "Tạm rời ca · Hệ thống đã dừng ghi nhận vị trí…" | |
| MT-044 | MobileShift | Pha "Tạm rời 10:15" › dải "ĐANG TẠM RỜI CA (GPS TẠM DỪNG)" + "Tiếp tục làm việc"; Offline: ghi chú "Đã ghi nhận trên máy…"; nghỉ trưa: hộp "GPS đang tắt để bảo vệ riêng tư" | |
| MT-045 | MobileShift | Pha "Chiều 13:05" › dải "TIẾP TỤC LÀM VIỆC CHIỀU…" + "Tiếp tục làm việc" | |
| MT-046 | MobileShift | Pha "Tăng ca 19:40" › dải "ĐANG TĂNG CA · GPS THEO DÕI ĐẾN 22:00", chip "GPS đang ghi · tăng ca tới 22:00" | §5.3: GPS thực sự ghi tới 22:00. Không gắn ĐANG HỎNG. |
| MT-047 | MobileShift | "Kết thúc ca" → sheet "Xác nhận / Kết thúc ca làm việc hôm nay?" ["Hủy","Kết thúc"] → pha "Đã kết thúc" | |
| MT-048 | MobileShift | Pha "17:32" › nút khoá "Ca đã kết thúc lúc 17:30" | |
| MT-049 | MobileShift | Pha "17:15" › hộp "Nhắc nhở kết thúc ca" ["Đã hiểu"], ghi chú 17:15/17:25 | Câu nhắc thêm hướng dẫn "Bắt đầu tăng ca" (§5.3). |
| MT-050 | MobileShift | "Nhật ký hoạt động" (ảnh, giờ, toạ độ / "Vị trí không xác định", chip "Đã đồng bộ máy chủ / Lỗi mạng / Đang tải lên... / Chờ đồng bộ") + "Lịch sử →" | Trống: "Chưa có hoạt động nào trong ca."; `?` ở "Lỗi mạng" (C9: bản ghi bị cách ly vẫn hiện "Lỗi mạng"). |
| MT-051 | MobileSystem (+ thẻ ở MobileShift) | Sheet "Cần tắt tiết kiệm pin" (gộp thẻ "Mẹo duy trì GPS khi khóa máy") | GỘP. |
| MT-052 | MobileSystem | Sheet "Cần tắt tiết kiệm pin": 3 bước, cảnh báo OFFLINE, "Mở cài đặt Pin", "Bỏ qua, không nhắc lại", X | |
| MT-053 | MobileShift | Seg "IT + developer" › nút "DIAGNOSTIC ACTIVE" (đếm 5 chạm) → "Mở chẩn đoán" → MobileDev | ẨN THEO QUYỀN; bỏ ký tự tia sét (không emoji). |
| MT-054 | MobileSystem | "Khởi động & khôi phục" › "Lỗi khôi phục ca / Lỗi khởi động ca" ["Thoát ca","Thử lại"] | |
| MT-059 | MobileShift | Ô "Tài khoản được theo dõi không cần ca" → chip "GPS đang ghi · không cần ca" + ghi chú quyền riêng tư | §5.4: theo dõi không cần ca chạy thật trong khung 07:30–11:30 / 13:00–17:30. Không gắn ĐANG HỎNG. |
| MT-060 | MobileShift | Seg "IT + developer" › ô "GPS đang tạm dừng (Phòng kỹ thuật)" → chip GPS, check-in khoá, thông điệp | ẨN THEO QUYỀN. |
| MT-061 | MobileHistory (+ MobileShift, MobileHome) | Màn "Lịch sử check-in & ca"; lối vào: nút lịch sử ở đầu Ca làm, "Lịch sử →" ở nhật ký, "Xem lịch sử" ở Hôm nay (ca đã kết thúc); từ Tôi: seg "Mở từ Tôi" (nút quay lại về MobileProfile) | §5.4 (MATRIX §3 #8): có lối vào. Mục "Lịch sử check-in" trong MobileProfile do artboard Tôi vẽ. |
| MT-062 | MobileHistory | Danh sách theo ngày, ảnh có dấu giờ/toạ độ, chip "Đã đồng bộ / Chờ đồng bộ / Lỗi đồng bộ"; dòng không GPS hiện "Không có vị trí GPS"; sheet chi tiết | §5.4: không còn crash với check-in không GPS. Dòng tóm tắt ca theo ngày gắn ĐỀ XUẤT. |
| MT-063 | MobileSystem | "Thông báo & đường dẫn mở" › "Tiếp tục làm việc chiều" 13:00/13:05/13:10 (nguyên văn) | |
| MT-064 | MobileSystem | Cùng dòng → "Ca làm" (MobileShift) | |
| MT-065 | MobileSystem | Dòng "FieldPulse — Đang theo dõi vị trí" (thường trực, không mở màn) + ghi chú iOS chỉ báo xanh trong sheet vị trí nền | Thông báo của hệ điều hành — chỉ mô tả. |
| MT-066 | MobileSystem | "Khung giờ làm việc" (câu đã sửa giờ thật 07:30 - 11:30, 13:00 - 17:30, tăng ca tới 22:00) | §5.4 (MATRIX §3 #9). |
| MT-067 | MobileSystem | "Lưu ý hệ thống" (điểm GPS nền bị bỏ lỡ) | |
| MT-068 | MobileSystem | "Lỗi khôi phục ca" ["Thoát ca","Thử lại"] | |
| MT-097 | MobileShift | Pha "17:15" › "Bắt đầu tăng ca" ĐỀ XUẤT → sheet xác nhận → pha tăng ca | §5.3. Khung 17:00–17:29, ca ACTIVE không tạm rời (theo `attendance.ts:startOvertime`). |
| MT-099 | MobileSystem | Sheet vị trí / vị trí nền / camera › lời xin quyền nguyên văn | |
| MT-030, MT-031, MT-055, MT-056, MT-057, MT-058, MT-069, MT-070, MT-071, MT-072, MT-073, MT-074, MT-075, MT-076, MT-077, MT-078, MT-079, MT-080, MT-081, MT-082, MT-083, MT-084, MT-085, MT-086, MT-087, MT-088, MT-089, MT-090, MT-091, MT-092, MT-093, MT-094, MT-095, MT-096, MT-098 | — | hạ tầng — không vẽ | Thể hiện qua trạng thái: chip GPS/đồng bộ/riêng tư, "Đang đối soát ca với máy chủ…" (MT-055/089), "n mục chờ đồng bộ" (MT-074…079), ghi chú lưu 7 ngày/ảnh 24 giờ (MT-081, MobileHistory/MobileShift), "Phiên hiện tại đã bị khóa" (MT-090, MobileHome › Không có quyền), "Yêu cầu vào ca bị từ chối → về Chưa vào ca" (MT-031, ghi chú MobileShift). MT-082/MT-096 giữ nguyên (CẦN LÀM RÕ, file chết). |

## B. Mảng 01 — dòng M-LOGIN / M-TAB / M-SYS / M-NOTI (MS)

| ID | Artboard | Vị trí / điều khiển | Ghi chú |
|---|---|---|---|
| MS-003 | MobileSystem | "Khởi động & khôi phục" › "Màn chờ khởi động" | |
| MS-005 | MobileSystem | "Khởi tạo ứng dụng thất bại" + "Lỗi: …" + "Thử lại" | |
| MS-007 | MobileSystem | "Lưu ý hệ thống" | Cùng hộp với MT-067. |
| MS-009 | MobileSystem | "Cảnh báo bảo mật" (root/jailbreak, chỉ cảnh báo) | Câu chữ mẫu. |
| MS-017 | MobileSystem | Thẻ "Thanh tab theo vai trò" › ghi chú thanh trạng thái `?` | Phần bọc gốc là hạ tầng — không vẽ. |
| MS-018 | MobileSystem | Thẻ điều hướng › "Tên route giữ nguyên vì đường dẫn thông báo dùng" | |
| MS-019 | MobileSystem | Thẻ điều hướng › chuyển màn iOS/Android 220 ms, tắt khi Giảm chuyển động | |
| MS-021 | mọi artboard có thanh tab | Tab "Hôm nay" (seg vai trò) | §5.1. |
| MS-022 | mọi artboard có thanh tab | Tab "Đội" → MobileTeam với MANAGER/ADMIN/SUPER_ADMIN/IT | §5.1: thay "Giám sát", SUPER_ADMIN và IT cũng có. |
| MS-023 | mọi artboard có thanh tab | Tab "Ca làm" | |
| MS-024 | mọi artboard có thanh tab | Tab "Công việc" → MobileTasks | |
| MS-025 | mọi artboard có thanh tab | Tab "Tôi" → MobileProfile (nhãn mới thay "Cá nhân") | |
| MS-026 | MobileSystem (+ seg vai trò mọi artboard) | Thẻ điều hướng › quy tắc chọn tab, khung xương trước khi đọc vai trò | §5.1 giải quyết CẦN LÀM RÕ. |
| MS-027 | mọi artboard có thanh tab | `nav.tabbar`: link + `aria-current`, nền nhấn tab chọn | Rung chọn: ghi chú MobileSystem. |
| MS-028 | MobileSystem | Ghi chú chuyển động tab | Không vẽ được chuyển động. |
| MS-029 | mọi artboard có thanh tab | Một chiều cao tab (60 px + vùng an toàn) | GỘP hai hằng 88/72/76 thành một token. |
| MS-032 | MobileLogin | Màn "Điều khoản" đứng trước thanh tab | |
| MS-034 | MobileHome, MobileSystem | Lối tắt Xin phép/Báo cáo/Nhân sự hiện cho mọi vai trò ở Hôm nay; thẻ điều hướng ghi các màn nằm trong Tôi | §5.1 giải quyết CẦN LÀM RÕ. |
| MS-036 | MobileSystem | "Thông báo & đường dẫn mở" › ghi chú đăng ký sau khi đồng ý điều khoản, hỏi quyền 1 lần; sheet "Thông báo đẩy" | |
| MS-037 | MobileSystem | Cùng ghi chú: đăng ký lại khi token đổi / mở lại app | Hành vi nền. |
| MS-038 | MobileSystem | Banner trong app "Phiếu lương tháng 10/2026 đã sẵn sàng" → MobilePayDetail | |
| MS-039 | MobileSystem | Dòng "Tiếp tục làm việc chiều" → Ca làm | |
| MS-040 | MobileSystem (+ MobileHome) | "Phiếu lương mới (có mã)" → MobilePayDetail; "(không có mã)" → MobilePay; thẻ "Nhịp hoạt động" ở Hôm nay | |
| MS-041 | MobileSystem | "Bảng công mới (có mã / không mã)" → MobilePayDetail | |
| MS-042 | MobileSystem | Ghi chú mở từ thông báo khi app tắt + bỏ qua thông báo của tài khoản khác | |
| MS-044 | MobileSystem | "Đổi chức vụ / phòng ban" → chỉ mở app (Hôm nay / Đội theo vai trò) | |
| MS-047 | MobileSystem | Cùng dòng MT-063 | |
| MS-049 | MobileLogin | Điều khoản › Đang tải "Đang tải điều khoản…"; Lỗi "Chưa tải được điều khoản…" | §5.4: `/auth/terms*` được mount — vẽ tải được, không ĐANG HỎNG. |
| MS-050 | MobileLogin | Điều khoản › khiên, "FIELDPULSE / QUYỀN RIÊNG TƯ", "Minh bạch trước. Đồng hành sau.", 6 mục, "Phiên bản 2026-10-25.1 · …" | Thân mục rút gọn (nội dung đầy đủ do máy chủ trả). |
| MS-051 | MobileLogin | Ô "Tôi đã đọc, hiểu và đồng ý…" | |
| MS-052 | MobileLogin | "Đồng ý và tiếp tục" (khoá tới khi tích) → MobileHome (nhân viên) / MobileTeam (vai trò khác); lỗi lưu "Chưa lưu được xác nhận…" | §5.4. |
| MS-053 | MobileLogin | Điều khoản › Lỗi › "Thử tải lại điều khoản" | |
| MS-054 | MobileLogin | "Không đồng ý · Đăng xuất" | |
| MS-057 | MobileLogin | Nút "Mô phỏng: đóng rồi mở lại app" + kết quả theo "Duy trì đăng nhập" | |
| MS-058 | MobileLogin | Đầu trang "KHÔNG GIAN LÀM VIỆC CỦA BẠN", "Chào ngày mới.", câu phụ | |
| MS-059 | MobileLogin | Ô "Tài khoản" ("Tên đăng nhập hoặc email") | |
| MS-060 | MobileLogin | Ô "Mật khẩu" + nút "Hiện/Ẩn mật khẩu" (đổi type thật) | |
| MS-061 | MobileLogin | Ô "Duy trì đăng nhập" (có tác dụng thật: tắt → mở lại app phải đăng nhập lại) | §5.4 (MATRIX §3 #13). Không ĐANG HỎNG. |
| MS-062 | MobileLogin | "Đăng nhập" / Đang tải "ĐANG XÁC THỰC..." / "ĐĂNG NHẬP THÀNH CÔNG" | |
| MS-063 | MobileLogin | Bấm khi thiếu ô → "Vui lòng nhập đầy đủ thông tin." (cũng ở trạng thái Trống) | Lỗi tại chỗ thay Alert. |
| MS-064 | MobileLogin | Lỗi: "Đăng nhập thất bại" 401 + các mã khác; Không có quyền: 403 vô hiệu hoá; Offline: lỗi mạng | |
| MS-065 | MobileLogin | Đang tải › "Máy chủ đang khởi động, vui lòng đợi…" | |
| MS-066 | MobileLogin | Hộp "ĐĂNG NHẬP THÀNH CÔNG" + "Tiếp tục" | Phần lưu phiên là hạ tầng. |
| MS-067 | MobileLogin | Ô Tài khoản có "@" → ghi chú đăng nhập email; cờ tắt → "Đăng nhập mới chưa được cấu hình…" | |
| MS-068 | MobileLogin | "Tiếp tục bằng Google" (chỉ khi cờ đăng ký bật) | Seg "Đăng ký: bật/tắt" + tweak `selfRegistration`. |
| MS-069 | MobileLogin | "Chưa có tài khoản? Đăng ký" → màn Đăng ký | |
| MS-070 | MobileLogin | "Gửi lại email xác minh" (khi Tài khoản có "@") | GỘP với MS-072. |
| MS-071 | MobileLogin | Đăng ký › "Họ và tên", "Email", "Mật khẩu · ít nhất 8 ký tự", "Nhập lại mật khẩu", "Tạo tài khoản"/"Đang tạo tài khoản…", lỗi "Chưa đăng ký được" | |
| MS-072 | MobileLogin | "Kiểm tra email của bạn", "Đã xác minh · Về đăng nhập", "Gửi lại email xác minh" → "Đã gửi lại" | |
| MS-073 | MobileLogin | Nút X "Đóng đăng ký" + ghi chú nút Quay lại Android | |
| MS-074 | MobileLogin | Ghi chú bàn phím (chạm ngoài ẩn, iOS đẩy form) | Không vẽ được hành vi bàn phím. |
| MS-075 | MobileLogin | Ghi chú chuyển động/rung + `?` | Đề xuất cho rung theo Giảm chuyển động như phần còn lại; vẫn CẦN LÀM RÕ. |
| MS-091 | MobileSystem | "Quyền thiết bị" › "Thông báo đẩy" chip trạng thái thật + sheet | §5.4 (MATRIX §3 #13): thay chữ "Bật" cố định. Dòng ở trang Tôi do artboard Tôi vẽ. |
| MS-117 | MobileSystem | Sheet "Cập nhật ứng dụng" › 7 trạng thái (seg bản mẫu) + "Giữ đăng nhập và dữ liệu chờ đồng bộ." | |
| MS-118 | MobileSystem | Trạng thái "Sẵn sàng" › cảnh báo "Bạn đang có ca làm…" + ghi chú tự mở | |
| MS-119 | MobileSystem | "Cập nhật ngay" / "Để sau" | |
| MS-120 | MobileSystem | "Đang tải" › thanh tiến độ `progressbar` + "Đã tải 64%" | |
| MS-121 | MobileSystem | "Thử lại" (Lỗi), "Đã hiểu" (Mới nhất / Không hỗ trợ), "Tiếp tục sử dụng" (Đang tải) | |
| MS-123 | MobileSystem | Sheet "Cần tắt tiết kiệm pin" (gọi từ thẻ Android ở MobileShift) | ĐỔI CHỖ; cùng sheet MT-052. |
| MS-162 | MobileLogin, MobileHome, MobileSystem | Logo ghim + chữ F (SVG `aria-hidden`) | |
| MS-167 | MobileSystem | "Quyền thiết bị" › ghi chú danh sách quyền Android / chế độ nền iOS | |
| MS-168 | MobileSystem | Lời xin quyền nguyên văn trong sheet vị trí, vị trí nền, camera/thư viện ảnh | |
| MS-171 | MobileLogin | Cờ đăng ký tắt: ẩn Google/Đăng ký, "Đăng nhập mới chưa được cấu hình trên bản cài này." / "Đăng nhập Google chưa được cấu hình…" | Cấu hình env là hạ tầng. |

## C. Quyết định thiết kế / giả định
1. **Hành vi đã chốt §5 vẽ như mới, không ĐANG HỎNG**: cổng điều khoản tải và lưu được (MS-049/052); "Duy trì đăng nhập" có tác dụng thật (MS-061, có nút mô phỏng mở lại app); nút Hôm nay thật sự bắt đầu ca (MT-007); giờ thật 07:30 thay "08:00" (MT-027/066); tăng ca có nút + GPS tới 22:00 (MT-046/097); theo dõi không cần ca chạy thật (MT-059); lịch sử có lối vào, không crash dòng không GPS (MT-061/062); trạng thái thông báo đẩy thật (MS-091). "Bắt đầu tăng ca" vẫn gắn ĐỀ XUẤT vì là UI mới (CHƯA CÓ UI).
2. **Giờ**: vào ca 07:30–08:15 (IT bỏ qua, `trackingPolicy.ts:4-10`); GPS 07:30–11:30, 13:00–17:30; nghỉ trưa 11:30–13:00; chiều cần xác nhận "Tiếp tục làm việc" (`ShiftPrivacy.ts:15-18`); tự kết thúc 17:30 (`ShiftPrivacy.ts:35`); đăng ký tăng ca 17:00–17:29 khi ACTIVE (`attendance.ts:startOvertime`), GPS tới 22:00 theo §5.3. Đồng hồ chặn 17:30 / 22:00, trừ tạm rời.
3. **Thanh tab theo vai trò** (§5.1): nhân viên Hôm nay · Ca làm · Công việc · Lương · Tôi; vai trò khác Đội · Hôm nay · Ca làm · Công việc · Tôi. Sau điều khoản, nhân viên vào Hôm nay, vai trò khác vào Đội. MobileHistory/MobileSystem là màn con: giữ thanh tab, tab Tôi (hoặc Ca làm theo seg "Mở từ") sáng.
4. **"Việc hôm nay"** ở Hôm nay (báo cáo chưa gửi, đơn nghỉ đang chờ, đơn cần duyệt cho MANAGER/ADMIN/SUPER_ADMIN, công việc mở) lấy từ IA §1, gắn ĐỀ XUẤT vì hôm nay không có khối này.
5. **Lỗi không che thành trống**: Hôm nay hiện lỗi tải thông báo lương (hôm nay nuốt lỗi) và thông điệp 429; MobileHistory có trạng thái Lỗi riêng.
6. **"Đồng bộ dữ liệu"** thêm dòng phản hồi (không ép, giải thích chờ backoff) — C9 trong inventory; không đổi hành vi đồng bộ.
7. Tóm tắt ca theo ngày trong MobileHistory gắn ĐỀ XUẤT (hôm nay màn chỉ có check-in); nguồn dữ liệu (máy hay máy chủ) vẫn `?` (C5).
8. Không emoji: bỏ biểu tượng vẫy tay ở lời chào và tia sét ở "DIAGNOSTIC ACTIVE".
9. MobileSystem gom mọi hộp hệ thống thành danh sách "chạm để xem"; trong app thật các hộp tự hiện đúng lúc (ghi trên từng hộp).

## D. Không thể hiện được (và lý do)
- Hộp xin quyền của chính hệ điều hành (iOS/Android) và thông báo trên màn khoá / thanh thông báo: không phải UI của app; chỉ mô tả nguyên văn chuỗi (MT-029, MT-063, MT-065, MS-168).
- Chuyển động, rung, hiệu ứng vào trang, vệt trượt tab, cử chỉ kéo-làm-mới và vuốt (MT-019, MT-021, MS-019, MS-027, MS-028, MS-075): canvas tĩnh; ghi chú tại chỗ.
- Hành vi bàn phím (MS-074), khung camera thật (MT-038), đếm 5 chạm trong 2 giây (MT-053 chỉ đếm số chạm, không đo thời gian).
- Đồng hồ chạy theo giây và làm mới theo giờ (MT-035, MT-036): số tĩnh theo pha mẫu.
- Toàn bộ dịch vụ nền (mục A, hàng hạ tầng) và thứ tự đồng bộ: không vẽ, chỉ thể hiện qua chip/trạng thái.
- MT-042 (check-in tăng ca không ảnh/không GPS): nhánh chưa có nút gọi; không tự đặt nút vì chưa có quyết định — đi cùng câu hỏi check-in tăng ca sau 17:30 (MT-041 `?`).
- Liên kết tới artboard của mảng khác (MobileTeam, MobileTasks, MobilePay, MobilePayDetail, MobileLeave, MobileReport, MobileProfile, MobileDev) trỏ đúng tên đã đăng ký; nội dung do mảng đó vẽ.
