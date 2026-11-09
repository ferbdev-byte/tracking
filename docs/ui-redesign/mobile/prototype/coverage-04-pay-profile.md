# Coverage 04 — Lương & phiếu lương + Tôi + Developer (mobile)

Ngày: 2026-11-03. Artboard: `MobilePay`, `MobilePayDetail`, `MobileProfile`, `MobileDev` (`designs/fieldpulse-accounting-screens/project/*.dc.html`). Nguồn: `mobile/parity/04-payroll.md` (MP-001…MP-082, đủ 82) + các dòng `mobile/parity/01-shell-login-profile.md` có vị trí `M-PROFILE` / `M-DEV` (kèm vài dòng liên quan trực tiếp: MS-025, MS-033, MS-034, hạ tầng developer).

Điều khiển bản mẫu chung cả 4 artboard: seg vai trò (Nhân viên · MANAGER · ADMIN · SUPER_ADMIN · IT; `MobileProfile`/`MobileDev` thêm "IT + developer"), seg trạng thái (Bình thường · Đang tải · Trống · Lỗi · Không có quyền · Offline). Thanh tab: Nhân viên = Hôm nay · Ca làm · Công việc · **Lương** · Tôi; vai trò khác = Đội · Hôm nay · Ca làm · Công việc · **Tôi** (Lương trong Tôi, `MobilePay` có nút quay lại Tôi).

## A. Lương & phiếu lương (MP)

| ID | Artboard | Vị trí / điều khiển | Ghi chú |
|---|---|---|---|
| MP-001 | MobileHome (mảng 02) · MobilePay | Lối tắt "Phiếu lương" thuộc Hôm nay; ở mảng này: chấm đỏ trên tab **Lương** (Nhân viên) / tab **Tôi** (vai trò khác) khi có phiếu mới | ẨN THEO QUYỀN cũ (không có HomeTab với MANAGER/ADMIN) nay hết lệch: mọi vai trò có chấm qua tab |
| MP-002 | MobileHome (mảng 02) · MobilePay | Như MP-001, ô "Bảng công" | như trên |
| MP-003 | — | hạ tầng — không vẽ | tính chưa đọc + tìm thông báo lương |
| MP-004 | MobileHome (mảng 02) | Thẻ "Lương đã về" ở Nhịp hoạt động → đích là `MobilePay` (tab Phiếu lương) | đích vẽ ở đây; thẻ thuộc artboard Hôm nay |
| MP-005 | MobileHome (mảng 02) | Thẻ "Bảng công đã có" → `MobilePay` (tab Bảng công) | như trên |
| MP-006 | MobileProfile | Nhóm "Lương" › hàng "Phiếu lương của tôi" + chip "MỚI" → `MobilePay` | mọi vai trò; vai trò ≠ Nhân viên có dòng giải thích "không có tab Lương" |
| MP-007 | MobileProfile | Nhóm "Lương" › hàng "Bảng công của tôi" + "MỚI" → `MobilePay` | như trên |
| MP-008 | — | hạ tầng — không vẽ | kiểm tra "MỚI"; hiển thị ở MP-006/007 (trạng thái Trống của Tôi = không có "MỚI") |
| MP-009 | MobilePayDetail | Đích deep link đẩy `SALARY_SLIP` (có slipId) = artboard này; không slipId → `MobilePay` | không vẽ thông báo đẩy (M-NOTI) |
| MP-010 | MobilePay | Đích deep link `PAYROLL` = sheet "Chi tiết bảng công" / tab Bảng công | như trên |
| MP-011 | — | hạ tầng — không vẽ | sự kiện `payroll-data-changed` |
| MP-012 | — | hạ tầng — không vẽ | 4 route giữ tên cho deep link; prototype gộp 4 màn thành 2 artboard (xem quyết định) |
| MP-013 | MobilePay | Tab "Bảng công" + đầu mục "Bảng công của tôi"; nút quay lại về Tôi khi vai trò ≠ Nhân viên | Nhân viên: là tab gốc nên không có nút quay lại |
| MP-014 | MobilePay | Danh sách thẻ Bảng công (trạng thái Bình thường) | |
| MP-015 | MobilePay | Dòng "Kéo xuống để làm mới" + nút icon "Làm mới danh sách" ở đầu trang | mới: làm mới được cả khi trống (nút "Làm mới" trong trạng thái Trống) |
| MP-016 | MobilePay | Trạng thái Đang tải: "Đang tải bảng công..." + khung xương | |
| MP-017 | MobilePay | Trạng thái Trống "Chưa có bảng công" + mô tả; trạng thái **Lỗi** riêng (Mạng · 429 · Máy chủ) + "Thử lại"; Offline riêng | ĐANG HỎNG → đã sửa theo quyết định §5.4: lỗi không còn hiện như trống |
| MP-018 | MobilePay | Thẻ: "Bảng công tháng 10/2026" + dòng `periodName` | thay chữ "bảng lương"→"Bảng công" giữ ở dữ liệu |
| MP-019 | MobilePay | Chip "MỚI" (thẻ đầu, chưa xem; viền navy) / "Đã phát hành"; chip "MỚI" cả trên nhãn tab con | chạm thẻ đầu → hết "MỚI" (bản mẫu chạy được) |
| MP-020 | MobilePay | Thẻ › "CÔNG TÍNH" số lớn + "min(thực tế, chuẩn)" | |
| MP-021 | MobilePay | Thẻ › 4 ô: Công chuẩn / Công thực tế / Nghỉ "2 ngày (16h)" / Tăng ca "6h" | đơn vị thống nhất "công" (nhãn mới, xem quyết định) |
| MP-022 | MobilePay | Chân thẻ "Phát hành: 04/11/2026" hoặc "Đã hoàn tất" + "Xem chi tiết ›" | thẻ 9/2026 minh hoạ "Đã hoàn tất" |
| MP-023 | MobilePay | Chạm thẻ (cả thẻ là `<button>`) → sheet "Chi tiết bảng công", thẻ đầu ghi đã xem | |
| MP-024 | MobilePay | Sheet đáy "Chi tiết bảng công" + nút Đóng (thay "Quay lại") | |
| MP-025 | MobilePay | Nội dung sheet (seg "Có dữ liệu") | |
| MP-026 | — | hạ tầng — không vẽ | ĐANG HỎNG → sửa: chỉ mở phiếu mới nhất mới xoá "MỚI" (bản mẫu chỉ xoá khi chạm thẻ đầu) |
| MP-027 | — | M-NOTI — không vẽ | CẦN LÀM RÕ: đánh dấu đọc thông báo khi mở chi tiết; giữ câu hỏi (inventory §12.7) |
| MP-028 | MobilePay | Sheet › seg "Đang tải": "Đang tải chi tiết bảng công..." | |
| MP-029 | MobilePay | Sheet › seg "Lỗi 404" ("Không tìm thấy phiếu lương") / "Lỗi 429" (thông điệp máy chủ) + "Thử lại" | |
| MP-030 | MobilePay | Sheet › "Kéo xuống để làm mới" + nút icon "Làm mới chi tiết bảng công" | |
| MP-031 | MobilePay | Sheet › thẻ chính: kỳ, `periodName`, "Đã phát hành", "CÔNG TÍNH TRONG THÁNG", "min(công thực tế, công chuẩn)", "Ngày phát hành" | |
| MP-032 | MobilePay | Sheet › "Thông tin công & Giờ làm" (4 ô) | |
| MP-033 | MobilePay | Sheet › ghi chú vượt chuẩn (mở thẻ 9/2026: thực tế 27 > chuẩn 26, vượt 1 ngày) | |
| MP-034 | MobilePay | Sheet › "Thời gian nghỉ trong tháng" (Số ngày nghỉ, Số giờ nghỉ + giải thích) | |
| MP-035 | MobilePay | Sheet › "Ghi chú từ quản trị" (ẩn khi rỗng — thẻ 9/2026) | |
| MP-036 | MobilePay | Tab "Phiếu lương" + đầu mục; h1 "Lương" | |
| MP-037 | MobilePay | Danh sách thẻ Phiếu lương | |
| MP-038 | MobilePay | Như MP-015 | |
| MP-039 | MobilePay | Đang tải: "Đang tải danh sách phiếu lương..." | |
| MP-040 | MobilePay | Trống "Chưa có phiếu lương" + mô tả; Lỗi riêng (Mạng/429/Máy chủ); Offline riêng | ĐANG HỎNG → đã sửa |
| MP-041 | MobilePay | Thẻ "Phiếu lương tháng 10/2026" + `periodName` | |
| MP-042 | MobilePay | Chip "MỚI" / "Đã phát hành" | |
| MP-043 | MobilePay | Chip loại tệp có icon: "TÀI LIỆU PDF" (10/2026), "ẢNH GỐC" (9/2026), "ĐIỆN TỬ" (8/2026) + dòng chú thích MIME → nhãn | ĐANG HỎNG → đã sửa: so khớp MIME `application/pdf` / `image/*` |
| MP-044 | MobilePay | Thẻ › "Thực lĩnh" + số tiền mono | |
| MP-045 | MobilePay | Thẻ › "25/27 công"; thẻ 8/2026 "24 công" (chuẩn null → bỏ "/x") | |
| MP-046 | MobilePay | Chân thẻ "Phát hành: …" / "Tháng 8/2026" + "Xem chi tiết ›" | |
| MP-047 | MobilePay | Cả thẻ là `<a href="MobilePayDetail.dc.html">`; thẻ đầu ghi đã xem | |
| MP-048 | MobilePayDetail | Header "Chi tiết phiếu lương" + nút quay lại (về `MobilePay`) | |
| MP-049 | MobilePayDetail | Header › nút icon mở tệp, `aria-label` "Mở tệp phiếu lương gốc (PDF) bằng ứng dụng ngoài" / "(ảnh)"; ẩn khi không có liên kết | thêm nhãn trợ năng như ma trận yêu cầu |
| MP-050 | MobilePayDetail | Toàn bộ nội dung trạng thái Bình thường | |
| MP-051 | MobilePayDetail | Đang tải: "Đang tải chi tiết phiếu lương..." | |
| MP-052 | MobilePayDetail | Lỗi (seg Mạng · 429 · Máy chủ) + "Thử lại"; 404 ở "Không có quyền" | |
| MP-053 | MobilePayDetail | "Kéo xuống để làm mới (lấy lại liên kết tệp, hiệu lực 10 phút)" | |
| MP-054 | MobilePayDetail | Thẻ chính: "Phiếu lương tháng 10/2026", `periodName`, "Đã phát hành" | |
| MP-055 | MobilePayDetail | Thẻ chính › "Thực lĩnh" 32 px | |
| MP-056 | MobilePayDetail | Thẻ chính › họ tên, "Mã NV: NV0001 • Phòng Kỹ thuật (mẫu)" | |
| MP-057 | MobilePayDetail | Thẻ chính › "Phát hành: 05/11/2026" | |
| MP-058 | MobilePayDetail | "Chi tiết các khoản lương" › 2 ô Công chuẩn / Công thực tế ("… công") | |
| MP-059 | MobilePayDetail | Trạng thái **Trống**: "Phiếu lương chi tiết đang được kế toán cập nhật", không có khối tổng | |
| MP-060 | MobilePayDetail | Nhóm "Các khoản thu nhập" | |
| MP-061 | MobilePayDetail | Nhóm "Các khoản khác" | |
| MP-062 | MobilePayDetail | Nhóm "Các khoản khấu trừ", số tiền "−…" màu đỏ | |
| MP-063 | MobilePayDetail | Ghi chú xám dưới khoản (Phụ cấp xăng xe, Trừ tạm ứng) | |
| MP-064 | MobilePayDetail | Khối tổng: Tổng thu nhập · Tổng khoản khác · Tổng khấu trừ · Thực lĩnh + chú thích "chỉ hiện khi > 0" | |
| MP-065 | MobilePayDetail | Thẻ "Phiếu lương bản gốc" + phụ đề + chip "PDF"/"ẢNH"; seg bản mẫu "Tệp PDF · Tệp ảnh · Không tệp · Liên kết lỗi" | |
| MP-066 | MobilePayDetail | Tệp PDF › nút "Xem file PDF" + gợi ý mở bằng ứng dụng ngoài | |
| MP-067 | MobilePayDetail | Tệp ảnh › "Xem file ảnh" / "Thu gọn ảnh" (bật/tắt, `aria-expanded`) | |
| MP-068 | MobilePayDetail | Tệp ảnh › "Mở ảnh gốc" (cả trong trình xem toàn màn) | |
| MP-069 | MobilePayDetail | Ảnh trong app + nút "Phóng to" → trình xem toàn màn: −, "Vừa màn hình", +, mức %, gợi ý 2 ngón / chạm đúp; Android back đóng | ĐANG HỎNG → đã sửa: thu phóng chạy cả Android; thêm nút +/− cho người không dùng cử chỉ |
| MP-070 | MobilePayDetail | Thẻ "Thông tin bảo mật" cuối trang | |
| MP-071 | — | hạ tầng — không vẽ | `formatVND` "1.234.567 ₫" dùng cho mọi số tiền mẫu |
| MP-072 | — | hạ tầng — không vẽ | CẦN LÀM RÕ: hàm " đ" không dùng; artboard chỉ dùng " ₫" |
| MP-073 | — | hạ tầng — không vẽ | helper thông báo |
| MP-074 | MobilePay · MobilePayDetail | (hạ tầng) thể hiện bằng lỗi 429: "Bạn đã xem phiếu lương quá nhiều lần. Vui lòng thử lại sau 15 phút." + chú thích giới hạn 60/15 phút dùng chung | |
| MP-075 | MobilePay · MobilePayDetail | (hạ tầng) thể hiện bằng trạng thái Offline "không lưu trên máy (bảo mật)" | audit không hiển thị cho nhân viên |
| MP-076 | MobilePayDetail | (hạ tầng) seg "Liên kết lỗi": cảnh báo hết hạn/không lấy được liên kết + "Lấy liên kết mới" | mới: hôm nay mở thất bại im lặng / ẩn thẻ tệp |
| MP-077 | MobilePay · MobilePayDetail | (hạ tầng) trạng thái "Không có quyền" nói 401/ACCOUNT_DISABLED → về Đăng nhập | |
| MP-078 | MobilePayDetail | Khối viền đứt "Thông tin thêm từ phiếu" › "Tạm ứng còn lại" + `ĐỀ XUẤT` | CHƯA CÓ UI |
| MP-079 | MobilePayDetail | Cùng khối: Nghỉ trong kỳ, Tăng ca, Ghi chú kế toán; thẻ chính: "Chức vụ" + ảnh/chữ cái đầu + `ĐỀ XUẤT` | CHƯA CÓ UI |
| MP-080 | MobilePayDetail | Không hiển thị điều chỉnh; chú thích "điều chỉnh lương nội bộ không hiển thị ở đây" | ẨN THEO QUYỀN (giữ ẩn với mọi vai trò mobile) |
| MP-081 | MobilePay · MobilePayDetail | "Công chuẩn" đọc từ API: 10/2026 = 27, 9/2026 = 26 (ngày − 4), chú thích "app không tự tính" | CẦN LÀM RÕ → đã chốt (§5.5) và backend đã sửa fallback ở `0c6dbc30`; không gắn "?" |
| MP-082 | MobilePay | Thẻ/sheet Bảng công không có số tiền + chú thích | ẨN THEO QUYỀN |

## B. Tôi (M-PROFILE) và Developer (M-DEV) (MS)

| ID | Artboard | Vị trí / điều khiển | Ghi chú |
|---|---|---|---|
| MS-025 | cả 4 | Tab "Tôi" (đổi nhãn từ "Cá nhân") → `MobileProfile` | M-TAB; nhãn mới theo IA §1 |
| MS-033 | MobileProfile | "Việc của tôi" › "Lịch sử check-in" → `MobileHistory` | CHƯA CÓ UI → lối vào đã chốt trong IA §1 + §5.4 (sửa "không có lối vào"); không gắn ĐỀ XUẤT |
| MS-034 | MobileProfile | "Việc của tôi" › Nghỉ phép / Báo cáo ngày / Danh bạ hiện cho MANAGER, ADMIN, SUPER_ADMIN, IT | CẦN LÀM RÕ → đã chốt §5.1; MANAGER thêm chip "2 chờ duyệt" (§5.2) |
| MS-076 | MobileProfile | Thẻ hồ sơ: chữ cái đầu/ảnh, họ tên, "MÃ: NV0001" | trạng thái Trống: username thay họ tên |
| MS-077 | MobileProfile | Chip vai trò: Nhân viên / Quản lý / Quản trị viên / Quản trị cấp cao / Kỹ thuật viên IT (+ chip "developer") | ĐANG HỎNG → đã sửa (so chữ hoa); ACCOUNTANT = "Kế toán" (không có trong seg) |
| MS-078 | — | hạ tầng — không vẽ | nạp `/auth/me`; lỗi thể hiện ở trạng thái Lỗi (banner "Chưa tải được hồ sơ mới nhất") |
| MS-079 | MobileProfile | Chip "MỚI" ở 2 hàng Lương + chấm đỏ trên tab | |
| MS-080 | MobileProfile | "Tài khoản & bảo mật" › "Chỉnh sửa hồ sơ" (Offline: chip "Cần mạng") | |
| MS-081 | MobileProfile | "Tài khoản & bảo mật" › "Đổi mật khẩu" | |
| MS-082 | MobileProfile | Sheet "Đổi mật khẩu": 3 ô có nhãn + "Cập nhật mật khẩu" + quy tắc (≥ 8, 5 lần/10 phút, phiên khác không bị thu hồi) | nhãn nút đổi từ chữ hoa sang câu thường |
| MS-083 | MobileProfile | "Thông tin liên hệ": Email, Số điện thoại, Mã nhân viên ("Chưa cập nhật" ở Trống) | |
| MS-084 | MobileProfile | "Phiếu lương của tôi" → `MobilePay` | |
| MS-085 | MobileProfile | "Bảng công của tôi" → `MobilePay` | |
| MS-086 | MobileProfile | "Thông tin công việc": Phòng ban, Chức vụ ("Chưa thiết lập"), Đội nhóm ("Không có") | |
| MS-087 | MobileProfile | Seg "Linh hoạt" › "Giờ làm việc — Linh hoạt, không giới hạn khung giờ" | ẨN THEO QUYỀN: chỉ EXEMPT |
| MS-088 | MobileProfile | Seg "Linh hoạt" › hàng "Ngày nghỉ — Nghỉ 4 Chủ nhật đầu tháng (chạm để xem)" + chip "Chỉ xem" → sheet | chỉ EXEMPT (máy chủ trả 400 với người khác) |
| MS-089 | MobileProfile | Seg "Thường" › "Khu vực hoạt động" `?`, "Lịch làm việc" `?`, "Giờ tiêu chuẩn" theo quy tắc thật (vào ca 07:30–08:15, nghỉ trưa 11:30–13:00, kết thúc 17:30; GPS từ 07:30; tăng ca tới 22:00) | CẦN LÀM RÕ: khu vực/lịch vẫn là chữ cứng; giờ đã sửa theo §5 (đối chiếu `ShiftPrivacy.ts`: 11:30 nghỉ, 13:00 chiều, 17:30 kết thúc) |
| MS-090 | MobileProfile | "Thiết bị & phiên đăng nhập" → sheet | |
| MS-091 | MobileProfile | "Thông báo đẩy": chip "Đang bật"/"Đã tắt" theo quyền thật của máy (seg bản mẫu "TB bật · TB tắt") + nút "Mở cài đặt thông báo của máy" khi tắt | CẦN LÀM RÕ → đã chốt §5.4 (sửa "chữ cứng") |
| MS-092 | MobileProfile | "Quyền riêng tư — Bảo vệ vị trí sau giờ làm" → sheet giải thích khung giờ + "Đọc lại điều khoản quyền riêng tư" (`MobileLogin`) | CẦN LÀM RÕ: giữ `?` ở tiêu đề sheet (nội dung sheet là đề xuất cách hiển thị) |
| MS-093 | MobileProfile | "Phiên bản & cập nhật" › ô "Phiên bản ứng dụng 1.0.5" | GỘP với MS-094, MS-122 |
| MS-094 | MobileProfile | Nút "Kiểm tra cập nhật ứng dụng" → "Đang kiểm tra…" → "Đang tải bản cập nhật…" → "Bản mới đã tải · Xem cập nhật" (liên kết `MobileSystem`) | chạm liên tiếp để xem 4 trạng thái |
| MS-095 | MobileProfile | Seg "IT + developer" › nhóm "Dành riêng cho IT" › "Phòng kỹ thuật" → `MobileDev` | ẨN THEO QUYỀN |
| MS-096 | MobileProfile | Nút "Đăng xuất khỏi thiết bị — Dữ liệu chưa đồng bộ sẽ được giữ lại" → sheet xác nhận "Bạn có chắc chắn muốn đăng xuất?" [Hủy] [Đăng xuất] | |
| MS-097 | MobileProfile | (hạ tầng) chú thích trong sheet đăng xuất: "Đã đăng xuất trên máy" / "Phiên hiện tại đã bị khóa"; số mục chờ giữ lại | luồng đăng xuất không vẽ |
| MS-098 | MobileDev | "Thông tin bản cài" › "OTA: embedded \| Runtime: 1.0.5" | ĐỔI CHỖ từ cuối trang Hồ sơ |
| MS-099 | — | không vẽ (chuyển động) | ĐANG HỎNG → sửa: vào màn theo `ScreenReveal`, tắt khi Reduce Motion; canvas không thể hiện chuyển động |
| MS-100 | MobileProfile | Sheet "Cập nhật hồ sơ" › "Thông tin cá nhân": Họ và tên, Email, Số điện thoại (input + label thật) | |
| MS-101 | MobileProfile | Sheet › "Ảnh đại diện" + "Tải ảnh lên" (thư viện, cắt vuông, ≤ 5 MB) | |
| MS-102 | MobileProfile | Sheet › "Lưu thay đổi" (`aria-label` "Lưu thay đổi hồ sơ") → thông báo thành công; chú thích lỗi tải ảnh | |
| MS-103 | MobileProfile | Sheet › nút Đóng icon tương phản đủ, `aria-label`; chú thích Android back đóng | ĐANG HỎNG → đã sửa |
| MS-104 | — | hạ tầng — không vẽ | CẦN LÀM RÕ (ghi đè role thô); nhãn vai trò trên thẻ vẫn đúng sau khi nạp lại |
| MS-105 | MobileProfile | Sheet "Ngày nghỉ" + phụ đề "Nghỉ 4 Chủ nhật đầu tháng" + Đóng | |
| MS-106 | MobileProfile | Sheet › ‹ "Tháng 11 / 2026" › + "Công chuẩn: 26 công" (10/2026: 27, 12/2026: 27) | công chuẩn từ API = ngày − 4 |
| MS-107 | MobileProfile | Sheet › băng "Quy tắc tháng này: Nghỉ 4 Chủ nhật đầu tháng" / "Theo ngày đã chọn (tháng cũ)" | |
| MS-108 | MobileProfile | Sheet (tháng 10/2026) › "Ngày nghỉ đã chọn (1)": ngày, ghi chú, "Đặt bởi: …" | chỉ tháng cũ |
| MS-109 | MobileProfile | Sheet › "Chủ nhật nghỉ (4)": 01, 08, 15, 22/11/2026 + mô tả; tháng 10: "Ngày nghỉ bù tự động (1)" | |
| MS-110 | MobileProfile | Sheet › seg "Có dữ liệu · Đang tải · Lỗi" ("Đang tải dữ liệu ngày nghỉ..." / "Không thể tải danh sách ngày nghỉ" + Thử lại, nội tuyến thay Alert) | không có trạng thái rỗng, như hôm nay |
| MS-111 | — | không vẽ (cố ý, quyết định #12) | sheet ghi "Chỉ xem: không chọn hay xoá ngày nghỉ (đã đóng từ 11/2026)" |
| MS-112 | MobileProfile | Sheet "Thiết bị & phiên đăng nhập": giới thiệu, seg "Có phiên · Đang tải · Trống · Lỗi · Lỗi thu hồi" | lỗi gồm 503 tắt tính năng |
| MS-113 | MobileProfile | Sheet › "Tải lại danh sách" | |
| MS-114 | MobileProfile | Sheet › thẻ phiên: "FieldPulse 1.0.5 · android · Máy này", Ghi nhận, Hoạt động gần nhất | |
| MS-115 | MobileProfile | Sheet › "Đăng xuất phiên này" → xác nhận nội tuyến "Đăng xuất phiên này?" + nhãn thiết bị [Hủy] [Đăng xuất]; "Lỗi thu hồi": "Chưa xác nhận thu hồi. Hãy tải lại trước khi thử tiếp." | phiên máy này: nói rõ sẽ về Đăng nhập |
| MS-116 | — | hạ tầng — không vẽ | header `X-Device-Label` (nguồn nhãn thiết bị ở MS-114) |
| MS-122 | MobileProfile | "Phiên bản & cập nhật": "Bản cập nhật: Bản đi kèm APK", "Ngày bản cập nhật: Theo bản cài", "Ghi chú phát hành" (mở/thu) | GỘP; ghi chú phát hành hôm nay viết cứng |
| MS-124 | MobileDev · MobileProfile | Seg vai trò: chỉ "IT + developer" thấy nội dung / mục Phòng kỹ thuật; còn lại "Không có quyền" nêu điều kiện (cờ developer + đúng tài khoản + IT) | ẨN THEO QUYỀN; không ghi username thật trong artboard (dữ liệu mẫu) |
| MS-125 | MobileDev | Tab "Chẩn đoán" › "Thông số & kiểm tra kỹ thuật" / "Dev · Realtime Inspection", nút làm mới, "tự làm mới mỗi 60 s"; Đang tải "Đang đọc dữ liệu chẩn đoán..." | modal cũ → tab trong màn |
| MS-126 | MobileDev | "1. Trạng thái hệ thống hiện tại" (AppState, Policy, isSyncing, Background Task, Cũ nhất chờ gửi) | |
| MS-127 | MobileDev | "2. Số lượng điểm trong SQLite" (Chờ gửi (0), Đã gửi (1), Cách ly (-1)) | |
| MS-128 | MobileDev | "3. Background task gần nhất" + "Điểm bị bỏ gần nhất (n)" | |
| MS-129 | MobileDev | "4. Đồng bộ gần nhất (SyncService)": thời gian, kết quả; trạng thái Lỗi hiện "Lỗi: {json}" | |
| MS-130 | MobileDev | "5. Nhật ký gần nhất" (50 dòng / bộ đệm 200); Trống: "Chưa có log nào được ghi nhận." | |
| MS-131 | MobileDev | Nút "Sao chép / Chia sẻ" + chú thích không tọa độ, không log thô | |
| MS-132 | MobileDev | Nút "Xóa log" → sheet "Xóa nhật ký chẩn đoán" [Hủy] [Xóa] | |
| MS-133 | MobileDev | Tab "Phòng kỹ thuật" › thẻ "GPS riêng tư": chip trạng thái (Theo lịch làm việc / Đã dừng trên máy / Đang xác minh), nút "Dừng GPS và ẩn trên bản đồ" ↔ "Bật lại GPS" / "Đang xác nhận…", thông điệp kết quả; Offline: dừng cục bộ, gửi sau | |
| MS-134 | MobileDev | Nút "Xác nhận lại trạng thái GPS" | |
| MS-135 | MobileDev | Thẻ "Thông tin bản cài": thiết bị, phiên bản cấu hình/build, runtime/kênh, OTA | |
| MS-136 | MobileDev | Phép thử "Kiểm tra GPS và quyền chạy nền" + kết quả "Đo lúc …" | chạm 1 lần = "Đang kiểm tra…", lần 2 = kết quả |
| MS-137 | MobileDev | Phép thử "Kiểm tra mạng và Socket" | |
| MS-138 | MobileDev | Phép thử "Kiểm tra hàng đợi và đồng bộ" ("Chỉ đọc; không gửi lại, xóa, giải cách ly.") | |
| MS-139 | MobileDev | Phép thử "Đọc thông số server" | Lỗi/Offline: "Không đọc được thông số. Kiểm tra mạng hoặc quyền Dev ở server." |
| MS-140 | MobileDev | Phép thử "Kiểm tra kết nối DB" | |
| MS-141 | MobileDev | Phép thử "Đo độ trễ lịch JS" (không mạng, vẫn chạy khi Offline) | |
| MS-142 | MobileDev | (hạ tầng) trạng thái "Không có quyền" nói 401/403/404 từ /dev/* tắt quyền ngay | |
| MS-143 | — | hạ tầng — không vẽ | CẦN LÀM RÕ: `sendDeveloperSnapshot` mồ côi |
| MS-144 | MobileDev | Thẻ GPS riêng tư › hàng "Lịch sử bật/tắt GPS riêng tư" `?` "API có, chưa có UI" | CẦN LÀM RÕ (RB-266) |
| MS-166 | MobileProfile | "Cài đặt ứng dụng" › "Hỗ trợ & báo lỗi" `ĐỀ XUẤT` → sheet: "Thông tin hệ thống gửi kèm" (Người báo cáo, Hệ điều hành, Kênh cập nhật, Mã phiên bản (OTA)), ô "Mô tả chi tiết vấn đề / Góp ý", "Gửi báo cáo", lỗi rỗng | CẦN LÀM RÕ: backend **không có** endpoint (đã grep `apps/api-server/src/routes`) → ĐỀ XUẤT; không giả lập gửi thành công |
| MS-048, MS-145, MS-148 | — | hạ tầng — không vẽ | làm mới trạng thái dừng GPS 30 s; sổ tạm dừng GPS 37 h; bộ đệm log 200 dòng (nguồn MS-125…131) |

Tổng: MP 82/82; MS 70 dòng (64 dòng nhóm G–K/M/O của parity 01 có vị trí M-PROFILE/M-DEV hoặc hạ tầng của chúng + MS-025/033/034 liên quan + MS-048/145/148 hạ tầng developer), tất cả có vị trí hoặc được ghi "hạ tầng — không vẽ".

## Quyết định thiết kế / giả định
1. **4 màn lương → 2 artboard**: `MobilePay` gộp danh sách Phiếu lương + Bảng công thành 2 tab con; chi tiết Bảng công (ít nội dung, không tiền, không tệp) là sheet đáy trong `MobilePay`; chi tiết Phiếu lương là `MobilePayDetail`. Tên route `SalaryList/SalaryDetail/PayrollList/PayrollDetail` giữ nguyên cho deep link (MP-012).
2. Lối vào: Nhân viên dùng tab Lương; vai trò khác vào từ Tôi › Lương (có nút quay lại Tôi). Chấm "có mục mới" đặt trên tab Lương (Nhân viên) hoặc tab Tôi (vai trò khác) — giải quyết câu hỏi inventory §12.8 (MANAGER/ADMIN trước đây không có nhắc chưa đọc).
3. Các dòng ĐANG HỎNG được vẽ như đã sửa (quyết định §5.4): MP-017/040 (lỗi tách khỏi trống, có Offline riêng), MP-043 (nhãn tệp theo MIME), MP-069 (thu phóng Android + nút +/−), MP-026 (chỉ phiếu mới nhất xoá "MỚI"), MS-077 (nhãn vai trò), MS-103 (nút đóng), MS-099 (Reduce Motion).
4. Đơn vị số công thống nhất "công" ở cả danh sách, sheet và phiếu lương (hôm nay: số trơn / "ngày" / "công"). Riêng "Phần vượt (… ngày)" giữ nguyên câu nghiệp vụ.
5. Công chuẩn hiển thị đúng số API trả; số mẫu theo quy tắc ngày − 4 (10/2026 = 27, 9/2026 = 26, 11/2026 = 26, 12/2026 = 27). Phiếu lương trả null → ẩn "/x" (thẻ 8/2026).
6. "Không có quyền" của Lương: không vai trò nào bị chặn; trạng thái này vẽ phiên hết hạn (401/ACCOUNT_DISABLED) ở `MobilePay` và 404 "phiếu không thuộc về bạn" ở `MobilePayDetail`.
7. Liên kết tệp lỗi/hết hạn (MP-076) có trạng thái riêng "Lấy liên kết mới" thay vì mở thất bại im lặng.
8. Hỗ trợ & báo lỗi đánh dấu ĐỀ XUẤT vì máy chủ chưa có API; Thông báo đẩy hiện quyền thật của máy + nút mở cài đặt.
9. Ngày nghỉ: chỉ xem, 3 tháng mẫu (10/2026 là tháng cũ có ngày chọn + bù tự động; 11, 12/2026 là 4 Chủ nhật đầu tháng).
10. Danh bạ hiện cho mọi vai trò khác Nhân viên (máy chủ đòi `users.view`); Nghỉ phép của MANAGER ghi thêm "duyệt đơn trong phạm vi đội" (§5.2).
11. Không ghi tên tài khoản developer thật trong artboard; điều kiện "đúng tài khoản được cấp" ghi bằng lời.

## Không thể hiện được
- Thông báo đẩy và deep link (MP-009/010, MS-040/041): canvas không mô phỏng đẩy; chỉ vẽ màn đích.
- Lối tắt/thẻ thông báo lương ở Hôm nay (MP-001/002/004/005) thuộc artboard `MobileHome` của mảng 02; ở đây chỉ vẽ đích và chấm trên tab.
- Liên kết giữa artboard không mang tham số: chạm thẻ phiếu nào cũng mở cùng `MobilePayDetail` (phiếu 10/2026); hàng "Bảng công của tôi" ở Tôi mở `MobilePay` ở tab Phiếu lương mặc định (bấm tab Bảng công).
- Kéo để làm mới, cử chỉ 2 ngón, chạm đúp, kéo sheet: chỉ có chú thích + nút tương đương.
- Chuyển động vào màn (MS-099) và haptic.
- Mở ứng dụng ngoài (PDF/ảnh gốc), bảng chia sẻ hệ thống (MS-131), trang cài đặt thông báo của máy: chỉ đổi chữ trạng thái.
- Liên kết tới `MobileTeam` và `MobileSystem` (artboard mảng khác) chưa tồn tại lúc chạy `check`.
