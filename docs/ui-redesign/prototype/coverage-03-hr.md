# Coverage 03 — Nhân sự: Đơn nghỉ phép (HR-LV) & Báo cáo (HR-RP)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/03-leaves-reports.md` (204 dòng: 142 `LR-` + 7 `LR-R` + 18 `LR-H` + 16 `LR-B` + 21 `LR-C`). Artboard: `designs/fieldpulse-accounting-screens/project/Leaves.dc.html` (HR-LV desktop), `Reports.dc.html` (HR-RP desktop), `LeavesMobile.dc.html` (HR-LV phone).

Viết tắt artboard: **LV** = Leaves.dc.html · **RP** = Reports.dc.html · **LVM** = LeavesMobile.dc.html. Mọi số liệu/tên trong artboard là dữ liệu mẫu. Ký hiệu `mk` = nhãn bản mẫu (`ĐANG HỎNG` / `ĐỀ XUẤT` / `?` / `THEO QUYỀN`).

## 4A. Trang Đơn nghỉ phép (`/leaves`)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-001 | — | hạ tầng — không vẽ (xem hàng gộp cuối bảng) | Chuyển hướng `/login` thuộc `SH-LOGIN`; rail/menu tài khoản giữ như Shell |
| LR-002 | — | hạ tầng — không vẽ | Cache SWR; bản mẫu vẽ khung xương (LR-024) thay spinner |
| LR-003 | LV, LVM | `main › bảng đơn` (LV) / danh sách thẻ (LVM); lỗi → banner `role="alert"` trạng thái "Lỗi" | Toàn bộ đơn trong phạm vi, mới nhất trước, không phân trang (dòng chú "Không sắp xếp / phân trang") |
| LR-004 | LV, LVM | Dòng `.note` cạnh tiêu đề: "Cập nhật 09:42 · tự làm mới mỗi 20 s khi tab hiển thị, ngay khi quay lại tab" | Hook `useVisibilityInterval` — hạ tầng, chỉ hiện trạng thái |
| LR-005 | LV, LVM | `header.top › h1` "Đơn nghỉ phép" (ĐỔI CHỖ sang SH-HEAD) + `main › h1` 24 px + dòng phụ nguyên văn | Theo quy ước §2.4 giữ cả h1 24 px trong `main` |
| LR-006 | LV, LVM | `main › Lọc nhanh theo trạng thái › tile "Chờ xử lý"` (`aria-pressed`) → status PENDING, xóa ngày + lựa chọn | Hiện `…` ở trạng thái Đang tải; không xóa ô tìm / đơn từ thông báo |
| LR-007 | LV, LVM | `tile "Đã duyệt"` → APPROVED | Không có thẻ Từ chối/Đã hủy (giữ nguyên) |
| LR-008 | LV, LVM | `tile "Tất cả đơn"` → ALL | |
| LR-009 | LV, LVM | `seg aria-label="Chế độ xem đơn nghỉ" › "Danh sách đơn"` (`aria-pressed`) → queue, xóa ngày, status PENDING, xóa lựa chọn | |
| LR-010 | LV, LVM | `seg "Lịch nghỉ"` → calendar, status ALL, xóa lựa chọn | |
| LR-011 | LV, LVM | `section aria-label="Lịch nghỉ phép"` › h2 "Lịch nghỉ trong tháng" + ghi chú nguyên văn; chỉ vẽ khi chế độ Lịch và trạng thái Bình thường | Dùng toàn bộ đơn đã tải, bỏ qua tìm/lọc |
| LR-012 | LV, LVM | `input type="month" aria-label="Tháng lịch nghỉ" min="1900-01" max="2099-12"` nhãn "Tháng"; đổi tháng xóa ngày + lựa chọn; giá trị rỗng bỏ qua | Bản mẫu có dữ liệu lưới cho 2026-10 / 11 / 12 |
| LR-013 | LV, LVM | Hàng thứ `T2 T3 T4 T5 T6 T7 CN` trong `.cal`, lưới bắt đầu Thứ Hai | Ghi chú "khác popover Báo cáo bắt đầu CN — cố ý" |
| LR-014 | LV, LVM | Nút ô ngày `button.day` (`aria-pressed`) → `day`, status ALL, xóa lựa chọn; bấm lại không bỏ chọn | |
| LR-015 | LV, LVM | Dòng "{n} đã duyệt" trong ô ngày (LVM rút gọn "{n} đd") — đếm người distinct có đơn APPROVED phủ ngày | Bao phủ theo ngày lịch thuần, ghi chú dưới lịch |
| LR-016 | LV, LVM | Dòng "Có đơn chờ" (LV) / chấm cam có `aria-label` (LVM) khi có đơn PENDING phủ ngày | Không cộng vào "đã duyệt" |
| LR-017 | LV, LVM | `banner.info` "Đơn trong ngày {YYYY-MM-DD} · {n} người đã được duyệt nghỉ" + nút "Bỏ lọc ngày" (`mk ?` ngày in thô) | Bảng/thẻ cũng lọc theo ngày |
| LR-018 | LV, LVM | `banner.info` "Đang xem đơn được mở từ thông báo." + "Xem tất cả đơn" (chỉ reset state; chú thích URL giữ nguyên) | |
| LR-019 | LV, LVM | Mô phỏng `?request=`: `header › chuông › panel Trung tâm thông báo › "Xem đơn"` → chỉ hiện 1 đơn + mở drawer/sheet | Id ngoài phạm vi → rơi vào trạng thái rỗng (LR-026, có nhánh ĐỀ XUẤT) |
| LR-020 | LV, LVM | Cùng nút "Xem đơn" trong panel thông báo (status ALL, xóa tìm/ngày/lựa chọn, không đổi chế độ xem) | Sự kiện `notification-open-record` — hạ tầng |
| LR-021 | LV, LVM | Trạng thái "Lỗi": `banner.dng role="alert"` in nguyên văn `[500] Lỗi kết nối API` + "Thử lại"; chú thích 403 đi sang "Không có quyền" | |
| LR-022 | LV, LVM | `input type="search"` placeholder "Tìm tên, mã nhân viên..." — khớp chuỗi con trên tên/mã, **không bỏ dấu**; gõ xóa lựa chọn | Khác Reports (bỏ dấu) — giữ nguyên |
| LR-023 | LV / LVM | LV: `select aria-label="Lọc trạng thái đơn"` 5 tùy chọn, mặc định Chờ duyệt; LVM: hàng chip `aria-label="Lọc trạng thái đơn"` cùng 5 giá trị | Đổi xóa lựa chọn |
| LR-024 | LV, LVM | Trạng thái "Đang tải": bảng khung xương 5 dòng × 6 cột (`tr.animate-pulse`) / 5 thẻ khung xương | |
| LR-025 | LV, LVM | Rỗng có bộ lọc: "Không tìm thấy đơn xin phép phù hợp" + mô tả + "Xóa bộ lọc" (reset tìm + trạng thái → ALL; chú thích không bỏ lọc ngày/thông báo) | Hiện khi gõ tìm không khớp hoặc chip/lọc không có kết quả |
| LR-026 | LV, LVM | Trạng thái "Trống": "Chưa có đơn xin phép nào" + mô tả + minh họa thùng (SVG inline thay SpaceCrate); nhánh ngữ cảnh ngày/thông báo: cùng copy + `banner.warn` ĐỀ XUẤT copy riêng | |
| LR-027 | LV | `thead`: (checkbox) · Nhân viên · Loại nghỉ · Thời gian · Lý do · Trạng thái · Thao tác; không sắp xếp/phân trang | LVM: thẻ gộp các cột |
| LR-028 | LV, LVM | Checkbox đầu bảng `title/aria-label="Chọn tất cả đơn chờ duyệt đang hiển thị"`, chọn mọi dòng PENDING đang hiển thị, `disabled` khi không có PENDING | Tri-state `indeterminate` là thuộc tính JS, không vẽ được trong markup |
| LR-029 | LV, LVM | Checkbox dòng `title="Chọn đơn của {tên}"` chỉ với PENDING, dòng khác "—"; lựa chọn sống qua polling | |
| LR-030 | LV, LVM | Ô/thẻ "Nhân viên": tên + mã NV viết hoa (`rowbtn` mở drawer) | |
| LR-031 | LV, LVM | Ô "Loại nghỉ": map SICK/ANNUAL/UNPAID/OTHER → "Nghỉ ốm / Nghỉ phép năm / Nghỉ không lương / Khác" | Dùng chung map cho panel thông báo (NotificationCenter hôm nay ghi "Nghỉ khác") |
| LR-032 | LV, LVM | Ô "Thời gian": "Từ: YYYY-MM-DD" / "Đến: YYYY-MM-DD" (ISO thô, không số ngày); drawer có `mk ?` định dạng | → LR-C09 |
| LR-033 | LV, LVM | Ô "Lý do": `.ell` cắt 200 px + `title` đủ chữ (LV) / `.clamp2` (LVM); drawer hiện đủ | |
| LR-034 | LV, LVM | Dòng "Từ chối: {rejectReason}" đỏ, `title` đủ, chỉ khi REJECTED có lý do | |
| LR-035 | LV, LVM | `chip` Chờ duyệt (warn) / Đã duyệt (ok) / Từ chối (dng) / Đã hủy (mute); mã lạ → mute thô | |
| LR-036 | LV, LVM | Nút dòng "Duyệt" `.ibtn.ok` icon Check, `title` + `aria-label="Duyệt đơn của {tên}"` chỉ với PENDING; LVM nút chữ 44 px | Drawer có `mk ?` "ẩn nút trên đơn của mình" (→ LR-C06) |
| LR-037 | LV, LVM | Nút dòng "Từ chối" `.ibtn.dng` icon X → modal từ chối lẻ | |
| LR-038 | LV, LVM | Modal/sheet "Xác nhận duyệt" / "Bạn có chắc chắn muốn duyệt đơn xin phép này?" / "Hủy" · "Xác nhận" · X | Mở từ cột Thao tác và từ drawer |
| LR-039 | LV, LVM | Xác nhận → dòng đổi APPROVED tại chỗ + toast `role="status"` "Đã duyệt đơn thành công"; id **không** gỡ khỏi lựa chọn | → LR-B15 |
| LR-040 | LV, LVM | Ghi chú trong modal duyệt: 400/409 → "Đơn này đã được xử lý trước đó" `mk ĐANG HỎNG` (gộp cả "đơn của chính mình") | ĐANG HỎNG |
| LR-041 | LV, LVM | Cùng ghi chú: lỗi khác → chuỗi tiếng Anh máy chủ hoặc "Failed to approve" (cần Việt hóa) | |
| LR-042 | LV, LVM | Modal/sheet "Từ chối đơn xin phép": `label` "Lý do từ chối *" + `textarea` placeholder "Nhập lý do bắt buộc..." + "Hủy"/"Từ chối" | GỘP vào SH-SUP: ghi chú "thêm Esc + focus trap" |
| LR-043 | LV, LVM | "Từ chối" với lý do trống/khoảng trắng → toast "Bắt buộc nhập lý do từ chối", modal giữ | |
| LR-044 | LV, LVM | Nút "Từ chối" trong modal → dòng REJECTED + lý do | PUT status REJECTED — logic |
| LR-045 | LV, LVM | Thành công: đóng modal, toast "Đã từ chối đơn", dòng hiện "Từ chối: …" | |
| LR-046 | LV, LVM | Ghi chú modal từ chối: 400/409 → "Đơn này đã được xử lý trước đó" `mk ĐANG HỎNG` | ĐANG HỎNG |
| LR-047 | LV, LVM | Cùng ghi chú: lỗi khác → `error` máy chủ / "Failed to reject", modal giữ | |
| LR-048 | LV / LVM | LV: `.bulk` sticky đáy `main` (`role="region" aria-label="Hành động hàng loạt"`): badge n, "Đã chọn {n} đơn chờ duyệt", "Bỏ chọn", "Duyệt ({n})", "Từ chối ({n})"; LVM: `.bulk` sticky `bottom:64px` **nằm trên** thanh tab | LVM ghi chú `mk ?` đè thanh tab (→ LR-C19) |
| LR-049 | LV, LVM | Modal "Xác nhận duyệt hàng loạt" / "Bạn có chắc chắn muốn duyệt {n} đơn xin phép đã chọn?" | |
| LR-050 | LV, LVM | Modal "Từ chối hàng loạt ({n} đơn)": `banner.warn` "Lưu ý: Lý do này sẽ áp dụng cho tất cả {n} đơn…" (icon SVG thay emoji), "Lý do từ chối chung *", "Hủy" / "Xác nhận từ chối ({n})" `disabled` khi trim rỗng | GỘP SH-SUP |
| LR-051 | LV, LVM | Thanh hàng loạt: chữ "UI không chặn >50 đơn/lần" + `mk ĐANG HỎNG` + `mk ?` "giới hạn 50 hay chia lô"; ghi chú modal "POST /leaves/bulk-decision, tối đa 50 id/lần, lỗi theo từng đơn" | ĐANG HỎNG |
| LR-052 | LV, LVM | Xác nhận bulk → dòng thành công đổi trạng thái, gỡ khỏi lựa chọn; dòng lỗi (không còn PENDING) giữ chọn; modal đóng | Mô phỏng trong `runBulk()` |
| LR-053 | LV, LVM | Toast bulk: "Đã duyệt/từ chối thành công {n} đơn" · "Đã xử lý {a}/{b} đơn. {k} đơn lỗi (vui lòng kiểm tra lại)" · "Thất bại: {lý do đầu} ({k} đơn lỗi)"; ghi chú modal đề xuất drawer "Kết quả xử lý" liệt kê đủ `errors[]` `mk ĐỀ XUẤT` | |
| LR-054 | — | hạ tầng — không vẽ | `leaves-updated` sau mỗi quyết định; badge rail/tab trong bản mẫu tính lại từ dữ liệu |
| LR-055 | LV, LVM | Mọi handler đổi tìm/trạng thái/thẻ/chế độ xem/tháng/ngày/banner/thông báo gọi `withClear()` (xóa lựa chọn); polling & duyệt lẻ không xóa | |
| LR-056 | — | hạ tầng — không vẽ | Vô hiệu cache |
| LR-057 | LV, RP | `nav.rail › mục "Đơn nghỉ phép" › .bdg chip` = số PENDING (`aria-label="{n} đơn nghỉ phép chờ duyệt"`); chỉ hiện với SUPER_ADMIN/ADMIN qua role switcher | ẨN THEO QUYỀN |
| LR-058 | LVM | `nav role="tablist" › tab "Đơn nghỉ phép" › chip` `aria-label="{n} đơn nghỉ phép"`; chỉ khi mục trong 4 tab đầu; sheet "Thêm" ghi chú không có badge `mk ?` | ẨN THEO QUYỀN; → LR-C18 |
| LR-059 | LV, LVM | `header › chuông › panel "Trung tâm thông báo"`: mỗi đơn PENDING → mục "{tên} nộp đơn xin phép" / "{loại}: {lý do} ({từ} đến {đến})" + "Xem đơn"; ghi chú tổng hợp client, `mk THEO QUYỀN · SUPER_ADMIN, ADMIN, MANAGER, IT` | ẨN THEO QUYỀN |
| LR-060 | — | thuộc `DB-ALERT` (artboard Dashboard/DashboardMobile của mảng 02) — không vẽ ở mảng 03 | DashboardMobile đã liên kết "Mở đơn" → LeavesMobile |
| LR-061 | — | thuộc `DB-KPI` (mảng 02) — không vẽ ở mảng 03 | |
| LR-062 | LV, RP, LVM | Menu/sheet "Thêm" › "Làm mới ngay" `mk ĐỀ XUẤT` + ghi chú "Lệnh 'Làm mới dữ liệu' ở bảng lệnh chỉ xóa cache, trang không nghe refresh-data" `mk ĐANG HỎNG` | ĐANG HỎNG (SH-CMD) |
| LR-063 | LV | `<main data-fp-motion-scope>` | Motion — hạ tầng, chỉ giữ hook attribute |
| LR-064 | LV, LVM | Trạng thái "Trống" ghi chú "Nhân viên tạo đơn từ ứng dụng di động (POST /leaves)" | Backend mobile — logic không đổi |
| LR-065 | LV, LVM | Drawer/sheet, nhánh đơn không PENDING: "'Đã hủy' do nhân viên tự hủy trên di động khi còn chờ duyệt"; web không thu hồi APPROVED | |

## 4B. Báo cáo — khung chung (`/reports`)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-066 | RP | Khởi tạo query: panel thông báo › "Đọc báo cáo" đặt tab daily + ngày + `focusedReport` (mô phỏng `?tab=daily&date=&report=`) | Chuyển hướng `/login` — hạ tầng |
| LR-067 | RP | `header.top › h1` "Báo cáo" (ĐỔI CHỖ) + `main › h1` 24 px + phụ đề nguyên văn | |
| LR-068 | RP | `div.tabs role="tablist" aria-label="Chọn chế độ báo cáo"` › "Tổng quan hoạt động" / "Báo cáo công việc" (`aria-selected`), nội dung mỗi tab trong `sc-if`; chú "đồng bộ ?tab= khi đổi" `mk ĐỀ XUẤT` | |
| LR-069 | RP | Menu "Thêm" › "Xem hướng dẫn bằng hình ảnh" `mk ĐỔI CHỖ` → dialog: "FIELDPULSE · HƯỚNG DẪN TỪNG BƯỚC", tiêu đề theo tab, `select` "Các phần Báo cáo", nav bước 01…0N, "PHẦN n / N", ảnh `role="img" aria-label="Ảnh minh họa thao tác"` + "Phóng to ảnh"/"Thu gọn ảnh", caption nguyên văn, "Kết quả cần kiểm tra", footer "Tải hướng dẫn (.html)", "Đóng, không tự hiện lại", "Trước", "Tiếp" / "Đã hiểu, bắt đầu thao tác", X `aria-label="Đóng hướng dẫn báo cáo"` | Nội dung bước là placeholder `[… reportGuideContent.json]`; ảnh `/reports-guide/v1/*` không nhúng được |
| LR-070 | RP | Dòng `.note` dưới thanh tab, chữ nguyên văn cho summary / daily | |
| LR-071 | RP | `a.btn` "Công & Lương tháng {N} →" → `Timesheets.dc.html` (tháng của `from`), chỉ hiện với SUPER_ADMIN/ACCOUNTANT qua role switcher + `mk THEO QUYỀN · ACCOUNTANT, SUPER_ADMIN` | ẨN THEO QUYỀN; ACCOUNTANT rơi vào Không có quyền nên thực tế chỉ SUPER_ADMIN thấy (ghi chú trong trạng thái Không có quyền) |
| LR-072 | RP | Tab daily › `banner.info` "Đang xem báo cáo được mở từ thông báo." + "Xem tất cả báo cáo" (chỉ xóa `focusedReport`) | |
| LR-073 | RP | Panel thông báo › "Đọc báo cáo" (đổi tab daily, đặt `focusedReport`, xóa tìm, đặt ngày) | Sự kiện — hạ tầng |

## 4C. Báo cáo › Tổng quan hoạt động

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-074 | RP | `section aria-label="Chọn kỳ báo cáo"` › nhãn "1. Chọn kỳ báo cáo" | |
| LR-075 | RP | `seg role="radiogroup" aria-label="Chọn khoảng thời gian báo cáo"` › Tuần này / Tuần trước / Tháng này / Tháng trước / Tùy chọn (`aria-checked` + `aria-pressed`); mặc định Tuần này; "Tùy chọn" không đổi ngày | |
| LR-076 | RP | `PRESETS` trong logic: this_week 02/11–03/11, last_week 26/10–01/11, this_month 01/11–03/11, last_month 01/10–31/10 (hôm nay mẫu 03/11/2026) | Toán preset — logic không đổi |
| LR-077 | RP | Nút icon lịch + "DD/MM/YYYY – DD/MM/YYYY" `aria-haspopup="dialog" aria-expanded` | Ngày sau hôm nay `disabled` |
| LR-078 | RP | `div.pop role="dialog" aria-label="Bộ chọn khoảng ngày"`: pill "Bắt đầu/Kết thúc" ("Chọn ngày"), tiêu đề "Tháng N YYYY", nút `aria-label` "Tháng trước"/"Tháng sau", hàng thứ CN T2…T7, lưới `aria-label=ISO` `aria-pressed`, footer tóm tắt / "Nhấp để chọn khoảng ngày", "Áp dụng" (`disabled` tới khi chọn start; chỉ start → from=to); click 1 start, click 2 sớm hơn hoán, click 3 làm lại; "Áp dụng" đặt preset Tùy chọn; chú "đóng khi bấm ngoài, thêm Esc" `mk ĐỀ XUẤT` | Xem trước khi rê chuột (LR-H12) không mô phỏng được tĩnh — ghi chú |
| LR-079 | RP | Nhãn "2. Xem theo" + `seg aria-label="Phân nhóm báo cáo"` Nhân viên / Đội nhóm / Phòng ban (`aria-pressed` thêm); đổi → bảng gộp lại | |
| LR-080 | RP | `.ibtn aria-label="Làm mới báo cáo" title="Lấy số liệu mới nhất"` → toast "Đã làm mới dữ liệu báo cáo!"; `disabled` khi Đang tải | |
| LR-081 | RP | Nút "Xuất Excel toàn kỳ" / "Đang xuất…" + `mk ĐANG HỎNG` + `mk ?` tên file; `disabled` khi đang xuất/tải/không dữ liệu/lệch kỳ; ghi chú sheet "Tổng hợp {nhóm}" + "Biểu đồ theo ngày", exporter đọc `label/code` | ĐANG HỎNG; → LR-C20 |
| LR-082 | RP | Nguồn dữ liệu — hạ tầng; thể hiện qua dòng "Kỳ đang xem" + bộ lọc nâng cao `department/team` (LR-H06) | |
| LR-083 | RP | `banner.dng role="alert"` dưới thanh kỳ: thông điệp kiểm tra (bản mẫu bắn "Khoảng thời gian tối đa được chọn là 62 ngày" khi chọn > 62 ngày) + liệt kê 4 thông điệp | |
| LR-084 | RP | Ghi chú trong banner lỗi tab: "Lệch kỳ: 'Dữ liệu chưa khớp kỳ đang chọn. Vui lòng tải lại.' + khung xương" | Guard — logic không đổi |
| LR-085 | RP | Dòng "Kỳ đang xem: DD/MM/YYYY – DD/MM/YYYY · Theo {đơn vị}" + phải "Đang tải số liệu…" / "Cập nhật lúc 09:42:10 03/11/2026 (có thể cũ tới 45 s do cache máy chủ)" | |
| LR-086 | RP | Trạng thái "Lỗi" tab summary: "Không thể tải báo cáo" + `[500] …` + "Thử lại"; không vẽ gì khác của tab | |
| LR-087 | RP | `banner.info` "Lưu ý khi đọc báo cáo:" + 3 câu nguyên văn | Luôn hiện ở trạng thái Bình thường |
| LR-088 | RP | Trạng thái "Đang tải": khung xương 4 KPI + chart + bảng (`aria-busy`) | |
| LR-089 | RP | Trạng thái "Trống": "Không có dữ liệu trong khoảng thời gian này" + "Từ ngày {from} đến {to} chưa ghi nhận … phạm vi quản lý của bạn." + "Xem dữ liệu tháng này" (→ Tháng này) | |
| LR-090 | RP | `card.kpi` "Tổng giờ làm việc": số vi-VN 1 thập phân + "giờ"; phụ "Cần kiểm tra kết thúc ca: {n} lần" + `mk ?` "lần vs ngày" | → LR-B11 |
| LR-091 | RP | KPI "Tỷ lệ đúng giờ": `{onTimeRate}%`; phụ "Số lượt đi trễ: {n} lượt" (công thức server tái hiện trong logic) | |
| LR-092 | RP | KPI "Tổng giờ tăng ca (OT)": giờ + phụ "Tăng ca ngoài khung giờ hành chính" | |
| LR-093 | RP | KPI "Nghỉ phép & Vắng mặt": "{n} ngày phép"; phụ "Vắng chưa có phép ghi nhận: {n} ngày" + `mk ?` phép tính cả CN | → LR-C14 |
| LR-094 | RP | `section aria-label="Đối soát báo cáo"` › h2 "Những mục cần xem trước" + "{n} {đơn vị} có số liệu cần đối soát trong kỳ." / "Chưa có mục nào cần đối soát theo dữ liệu của kỳ này." + " Kiểm tra tại Bảng công trước khi chốt kỳ." | `reviewCount` = late/vắng/quên kết ca > 0 |
| LR-095 | RP | Nút "Xem mục cần đối soát" → lọc `review`, xóa tìm (scrollIntoView không mô phỏng) | |
| LR-096 | RP | 3 `tile aria-pressed` "Kiểm tra kết thúc ca" / "Vắng chưa có phép ghi nhận" / "Có lượt vào ca trễ" ("{n} {đơn vị}") + chú thích nguyên văn; dùng chung state lọc với chip LR-100 | GỘP (giữ số đếm + chú thích) |
| LR-097 | RP | `section#detail` › h2 "Chi tiết theo {đơn vị}" + `span role="status"` "{lọc}/{tổng} {đơn vị}" | |
| LR-098 | RP | `input aria-label="Tìm trong báo cáo tổng hợp"` placeholder "Tìm {đơn vị}, mã hoặc phòng ban…" + `mk ĐANG HỎNG`; bỏ dấu/hoa thường/đ trong logic | ĐANG HỎNG (label/code) |
| LR-099 | RP | `select aria-label="Sắp xếp báo cáo"` nhãn "Sắp xếp": Giờ làm nhiều nhất / Tên A–Z / Lượt vào trễ nhiều nhất + `mk ĐANG HỎNG`; hòa → tên; không mutate | ĐANG HỎNG |
| LR-100 | RP | `.chips role="group" aria-label="Lọc trường hợp báo cáo"`: Tất cả / Cần đối soát / Có lượt vào trễ / Vắng chưa có phép ghi nhận / Kiểm tra kết thúc ca + "Xóa bộ lọc" khi có tìm/lọc | Control chung với LR-096 |
| LR-101 | RP | Rỗng có bộ lọc: "Không có kết quả phù hợp" / "Thử đổi từ khóa hoặc xóa bộ lọc. Tổng quan phía trên vẫn là số liệu toàn kỳ." / "Hiện tất cả {đơn vị}" | |
| LR-102 | RP | `table` trong hộp `overflow-x:auto`, `min-width:680px`, `caption.sro` "Tổng hợp theo {đơn vị}; các chỉ số dựa trên kỳ đã chọn"; cột {đơn vị} · Ngày công · Giờ làm · Tăng ca (giờ) · Cần đối soát / chi tiết; số vi-VN 1 thập phân | |
| LR-103 | RP | `th scope="row"` › `rowbtn`: `label` + `mk ĐANG HỎNG` + dòng phụ (user: "mã · phòng ban"; team/dept: "{n} thành viên"); ghi chú `key/label/code` vs `id/name/employeeCode` + `mk ?` LR-C01 | ĐANG HỎNG — đúng chỗ ô đầu dòng |
| LR-104 | RP | Cột "Cần đối soát / chi tiết": dòng amber "Kiểm tra kết thúc ca: {n} ngày" / "Vắng chưa có phép ghi nhận: {n} ngày" / "Vào ca trễ: {n} lượt"; không có → "Chưa có mục cần đối soát" | |
| LR-105 | RP | `<details>` "Xem đủ chỉ số" trong ô: Đúng giờ %, Nghỉ phép đã duyệt, Vào ca trễ, Kiểm tra kết thúc ca, Vắng chưa có phép ghi nhận; thêm drawer "Chi tiết {đơn vị}" khi bấm ô đầu dòng (giữ cả hai) | |
| LR-106 | RP | Nút "Xem thêm {min(20, còn lại)} {đơn vị}" (20 dòng đầu; dữ liệu mẫu 24 nhân viên → "Xem thêm 4 nhân viên"); reset khi đổi dữ liệu/tìm/lọc/sắp xếp | |
| LR-107 | RP | Chú thích "Bộ lọc chỉ thay đổi danh sách này. Xuất Excel lấy toàn bộ kỳ và cách phân nhóm đã chọn." | |
| LR-108 | RP | `<details class="card">` "Xem xu hướng theo ngày" đóng mặc định; ghi chú nạp lười + "Đang tải biểu đồ xu hướng…" | |
| LR-109 | RP | Thẻ: h3 "Biểu đồ xu hướng giờ làm việc & Tăng ca", phụ "Tổng hợp toàn bộ nhân sự theo từng ngày trong giai đoạn từ {from} đến {to}", legend "Giờ làm việc" (navy token) / "Tăng ca (OT)" (token warn) | Màu → token theme |
| LR-110 | RP | `.bars role="img"`: cột đôi work/OT theo ngày, nhãn "DD/MM", `title` tooltip "DD/MM/YYYY · Giờ làm việc: {h}h · Tăng ca (OT): {h}h · Số lượt trễ: {n}"; rỗng "Chưa có dữ liệu theo ngày"; `<details>` "Bảng số liệu theo ngày (truy cập bàn phím)" `mk ĐỀ XUẤT` | Vẽ bằng div thay Recharts; CN = 0 |

## 4D. Báo cáo › Báo cáo công việc

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-111 | RP | Dòng `.note` cạnh trạng thái: "Tải 100 báo cáo mới nhất, không gửi limit/page/date; server bỏ qua date" `mk ĐANG HỎNG` + `mk ?`; nút "Tải thêm báo cáo cũ hơn" `mk ĐỀ XUẤT` | ĐANG HỎNG; → LR-H07, LR-C10 |
| LR-112 | RP | Cùng dòng: "tự làm mới mỗi 20 s khi tab mở" | Hook — hạ tầng |
| LR-113 | RP | `div role="status"` "Đang hiển thị {n} báo cáo ngày DD/MM/YYYY" / "… trong tất cả ngày" | |
| LR-114 | RP | `seg` › "Hôm nay" (`aria-pressed` khi ngày = 03/11/2026) | |
| LR-115 | RP | `seg` › "Tất cả ngày" (`aria-pressed` khi không có ngày) | |
| LR-116 | RP | `input aria-label="Tìm báo cáo công việc"` placeholder "Tìm tên, mã hoặc nội dung…" — bỏ dấu trên tên + mã + nội dung | |
| LR-117 | RP | `input type="date" aria-label="Lọc ngày báo cáo công việc" max="2026-11-03"` + icon lịch; lọc `date.startsWith` | |
| LR-118 | RP | Nút "Xóa bộ lọc" → xóa ngày + tìm (không xóa `focusedReport`) | |
| LR-119 | RP | Trạng thái "Lỗi" tab daily: `banner.dng` `[500] {"error":…}` thô + "Thử lại" | |
| LR-120 | RP | Trạng thái "Đang tải": lưới 6 thẻ khung xương (`aria-busy`) + ghi chú `dailyLoading` khởi đầu false | |
| LR-121 | RP | Rỗng có bộ lọc: "Không tìm thấy báo cáo phù hợp" + 'Không có báo cáo nào khớp với ngày "{YYYY-MM-DD}" hoặc từ khóa…' + "Xem tất cả báo cáo"; ghi chú `focusedReport` cũ cũng rơi vào đây | |
| LR-122 | RP | Trạng thái "Trống": "Chưa có báo cáo nào" / "Hiện chưa có nhân sự nào gửi báo cáo công việc trên hệ thống." | |
| LR-123 | RP | `article.card` › avatar chữ cái, tên (fallback "Không xác định"), mã viết hoa (fallback "Không có mã NV"), `chip.info` ngày DD/MM/YYYY | Thẻ `rp-108` minh họa fallback |
| LR-124 | RP | Nội dung `.clamp` 5 dòng `pre-wrap`; khi > 360 ký tự: "Đọc báo cáo đầy đủ" / "Thu gọn báo cáo" (`aria-expanded`); mọi thẻ có "Mở trong ngăn chi tiết" → drawer "Báo cáo công việc" | Drawer = ứng viên theo nguyên tắc 3 |
| LR-125 | RP | Chân thẻ "Cập nhật: {dd/mm/yyyy hh:mm}" + `mk ?` múi giờ trình duyệt | → LR-C15 |
| LR-126 | RP | Trạng thái "Trống" ghi chú "Nhân viên nộp báo cáo từ di động (POST /reports, một báo cáo/người/ngày, lần sau ghi đè)" | Backend — logic không đổi |
| LR-127 | RP | Panel thông báo › mục DAILY_REPORT cho mọi báo cáo ("{tên} đã nộp báo cáo ngày", 70 ký tự đầu, "Đọc báo cáo"); ghi chú "gọi ?date=hôm nay nhưng server bỏ qua" `mk ĐANG HỎNG` | ĐANG HỎNG |

## 4E. Quy tắc tổng hợp phía server · 4F. Ngày nghỉ linh hoạt · 4G. Điểm tiêu thụ chung

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-128 | — | hạ tầng — không vẽ (tập người tổng hợp) | → LR-C12 ghi ở mục CLARIFY |
| LR-129 | RP | Banner "Lưu ý khi đọc báo cáo" câu 2 "Ca làm qua đêm được tính theo ngày bắt đầu ca." | Logic không đổi |
| LR-130 | RP | Banner lưu ý câu 1 + 3; KPI "Nghỉ phép & Vắng mặt" `mk ?` phép tính cả CN | Logic không đổi |
| LR-131 | RP | Drawer "Chi tiết {đơn vị}" ghi chú "Khung công 08:00–11:30 & 13:00–17:30 (tối đa 8 h), trễ sau 08:15, OT sau 17:30, CN nghỉ, chưa trừ lễ" | Logic không đổi |
| LR-132 | RP | Cùng ghi chú drawer: "EXEMPT = 8 h cố định + 2 ngày nghỉ/tháng" | Logic không đổi |
| LR-133 | RP | 4 thẻ KPI tổng per-user; `totalEmployees/totalWorkDays` hiện ở dòng "Kỳ đang xem" `mk ĐỀ XUẤT` (LR-H05) | |
| LR-134 | RP | `mk ĐANG HỎNG` trên ô đầu dòng + ghi chú dưới ô tìm/sắp xếp (server `id/name/employeeCode`, không `key/label/code`) | Ứng viên "bên chuẩn" cho LR-C01 |
| LR-135 | RP | Dòng "Cập nhật lúc … (có thể cũ tới 45 s do cache máy chủ)"; nút "Làm mới báo cáo" bỏ cache | Logic không đổi |
| LR-136 | — | thuộc `DB-DRW` (artboard Dashboard/Employee của mảng 02) — không vẽ ở mảng 03 | |
| LR-137 | — | thuộc `DB-DRW` (mảng 02) | GỘP ConfirmModal/toast ghi ở mảng 02 |
| LR-138 | — | thuộc `DB-DRW` (mảng 02) | |
| LR-139 | — | thuộc `DB-DRW` (mảng 02) | |
| LR-140 | — | hạ tầng — không vẽ (endpoint mobile `/exempt-days/my*`) | |
| LR-141 | — | thuộc `DB-KPI` (mảng 02) — cùng endpoint summary, hợp đồng `dailyTrends[]` giữ như RP vẽ | |
| LR-142 | — | thuộc `DB-KPI` (mảng 02) — ĐANG HỎNG ghi ở mảng 02 | |

## §9. Góc nhìn vai trò

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-R01 | LV, RP, LVM | Rail/tab lấy `roles: ['SUPER_ADMIN','ADMIN','MANAGER']` như `NAV_ITEMS`; role switcher không có MANAGER (không đăng nhập web) | ẨN THEO QUYỀN; → LR-C02 |
| LR-R02 | — | hạ tầng — không vẽ (scope MANAGER) | Drawer LV ghi "cần `leave.approve` và đơn trong phạm vi" |
| LR-R03 | LV, RP, LVM | Role switcher IT / IT + developer: rail/tab ẩn mục nhưng trang đầy đủ chức năng + `banner.warn` "IT vào được bằng URL/thông báo…" `mk ?` | ẨN THEO QUYỀN; → LR-C03 |
| LR-R04 | LV, RP, LVM | Role switcher ACCOUNTANT ép trạng thái "Không có quyền": nêu vai trò bị từ chối, permission thiếu, `[403]` thô hôm nay, nút "Về Bảng điều khiển", `mk THEO QUYỀN · SUPER_ADMIN, ADMIN, IT`; RP ghi chú liên kết Công & Lương nếu được cấp | ẨN THEO QUYỀN |
| LR-R05 | LV, LVM | Ghi chú trạng thái Trống / drawer (nhân viên tạo/hủy trên di động) | Login từ chối — SH-LOGIN |
| LR-R06 | LV, LVM | Drawer "Nhật ký & thông báo" + menu "Thêm" › "Nhật ký duyệt đơn" → `AuditLog.dc.html` + `mk THEO QUYỀN · ADMIN, SUPER_ADMIN, IT` | ẨN THEO QUYỀN |
| LR-R07 | LV, RP | Role switcher "IT + developer" chỉ thêm nhóm "Nhà phát triển" ở rail; nội dung trang không đổi | |

## §10. Ẩn / điều kiện / legacy

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-H01 | — | hạ tầng — không vẽ (`Sidebar.tsx` legacy) | GỘP vào badge rail LR-057 |
| LR-H02 | — | hạ tầng — không vẽ (`AuthGuard.tsx` legacy) | |
| LR-H03 | — | thuộc `DB-KPI` (mảng 02) | |
| LR-H04 | LV, LVM | Drawer/sheet: avatar chữ cái + "Gửi lúc {createdAt}" `mk ĐỀ XUẤT` | CHƯA CÓ UI → vẽ chỗ đề xuất |
| LR-H05 | RP | Dòng "Kỳ đang xem" › "24 nhân sự · 42 ngày công" `mk ĐỀ XUẤT` | CHƯA CÓ UI |
| LR-H06 | RP | Menu "Thêm" › "Lọc phòng ban / đội nhóm" `mk ĐỀ XUẤT` + `mk ?` → thanh lọc `aria-label="Bộ lọc nâng cao (đề xuất)"` với 2 `select` | CHƯA CÓ UI; → LR-C13 |
| LR-H07 | RP | Nút "Tải thêm báo cáo cũ hơn" `mk ĐỀ XUẤT` (dùng `page/limit`) | CHƯA CÓ UI; → LR-C10 |
| LR-H08 | RP | Chân thẻ "Ảnh đính kèm: chưa có nguồn ghi" `mk ĐỀ XUẤT`; drawer báo cáo cùng ghi chú | CHƯA CÓ UI |
| LR-H09 | LV, RP, LVM | Menu "Thêm" ghi chú `refresh-data` không có listener `mk ĐANG HỎNG` (cùng LR-062) | ĐANG HỎNG |
| LR-H10 | LV, LVM | Ghi chú drawer/trạng thái Trống về endpoint chỉ mobile | Logic không đổi |
| LR-H11 | RP | Nút "Đọc báo cáo đầy đủ" chỉ khi > 360 ký tự (`sc-if c.long`) | |
| LR-H12 | RP | Popover khoảng ngày › ghi chú "rê chuột xem trước khoảng khi đã chọn một đầu" | Không mô phỏng được hover tĩnh |
| LR-H13 | RP | Dialog hướng dẫn › ghi chú "không lọc theo vai trò" | |
| LR-H14 | — | hạ tầng — không vẽ (`NEXT_PUBLIC_API_URL`) | |
| LR-H15 | — | hạ tầng — không vẽ (không dùng localStorage) | |
| LR-H16 | RP | Ghi chú cạnh tab "←/→/Home/End chuyển tab"; radiogroup kỳ giữ `role="radio"` | Bàn phím không vẽ được, chỉ ghi |
| LR-H17 | LV, RP, LVM | Bảng đơn & bảng đối soát trong hộp `overflow-x:auto` (`min-width` 860/680); LVM thanh hàng loạt `sticky bottom:64px` trên thanh tab; badge tab chỉ 4 tab đầu | → LR-C18, LR-C19 |
| LR-H18 | RP | `mk ĐANG HỎNG` trên ô đầu dòng, ô tìm, select sắp xếp, nút Xuất Excel + ghi chú hợp đồng | ĐANG HỎNG; → LR-C01 |

## §11. Điểm chạm nghiệp vụ (không đổi)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-B01 | LV, LVM | Drawer nhánh không PENDING: "Đơn đã ở trạng thái cuối — không thu hồi, sửa hay mở lại"; nút Duyệt/Từ chối chỉ với PENDING | |
| LR-B02 | LV, LVM | Drawer ghi chú "Cần `leave.approve` và đơn trong phạm vi" | |
| LR-B03 | LV, LVM | Cột Thời gian không hiện số ngày/số dư/nửa ngày; không thêm gì | → LR-C08 |
| LR-B04 | LV, LVM | Lịch: ghi chú "bao phủ theo ngày lịch thuần, không có logic cuối tuần/lễ; lưới bắt đầu Thứ Hai"; regex tháng qua `min/max` input | |
| LR-B05 | LV, LVM | Ghi chú lịch "đơn chờ duyệt chưa phải lịch nghỉ chính thức"; RP KPI đếm phép APPROVED | |
| LR-B06 | LV, LVM | Drawer "Nhân viên hiện không nhận thông báo kết quả duyệt/từ chối" `mk ?` | → LR-C05 |
| LR-B07 | LV, LVM | Drawer "Nhật ký & thông báo": `LEAVE_APPROVE`/`LEAVE_REJECT` mỗi đơn, bulk một dòng `LEAVE_BULK_*` | |
| LR-B08 | LV, LVM | Modal bulk ghi chú "tối đa 50 đơn/lần; lỗi theo từng đơn"; thanh hàng loạt `mk ĐANG HỎNG` | |
| LR-B09 | RP | Banner kiểm tra kỳ (4 thông điệp), ngày sau hôm nay `disabled`, nút Xuất `disabled` khi lệch kỳ | |
| LR-B10 | RP | Drawer "Chi tiết {đơn vị}" ghi chú định nghĩa chỉ số công + banner lưu ý "chưa trừ lễ" | |
| LR-B11 | RP | Nhãn "Vắng chưa có phép ghi nhận", "Cần kiểm tra kết thúc ca", "Cần đối soát" + "chưa phải kết luận vi phạm" giữ nguyên câu chữ; `mk ?` "lần vs ngày" | |
| LR-B12 | LV, RP, LVM | Mã NV viết hoa trong mọi bảng/thẻ (dữ liệu mẫu đã hoa) | `sanitizeUser` — hạ tầng |
| LR-B13 | RP | Dòng ghi chú tab daily "Tải 100 báo cáo mới nhất" + trạng thái "trong tất cả ngày" | → LR-C10 |
| LR-B14 | LV, RP, LVM | Dòng "Cập nhật … tự làm mới mỗi 20 s" (LV/LVM); "Cập nhật lúc … (có thể cũ tới 45 s)" (RP) | |
| LR-B15 | LV, LVM | Thanh hàng loạt: "đơn duyệt lẻ vẫn nằm trong lựa chọn" `mk ĐANG HỎNG`; logic giữ id sau duyệt lẻ, bulk sau đó báo "k đơn lỗi" | ĐANG HỎNG — mô phỏng được |
| LR-B16 | LV, LVM | Ghi chú modal duyệt/từ chối lẻ: 400 và 409 cùng thông điệp `mk ĐANG HỎNG` | ĐANG HỎNG |

## §12. CLARIFY

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| LR-C01 | RP | `mk ?` "bên nào là chuẩn (LR-C01)" dưới ô tìm/sắp xếp bảng chi tiết | |
| LR-C02 | LV, RP, LVM | Role switcher không có MANAGER; rail/tab giữ vai trò MANAGER trong mảng | Câu hỏi thuộc SH-LOGIN |
| LR-C03 | LV, RP, LVM | `banner.warn` vai trò IT + `mk ?` "IT vào qua URL dù nav ẩn" | |
| LR-C04 | LV, RP, LVM | Trạng thái "Không có quyền" nêu "theo seed" ngầm qua permission thiếu | Không vẽ thêm |
| LR-C05 | LV, LVM | Drawer `mk ?` "cần push/in-app cho nhân viên" | |
| LR-C06 | LV, LVM | Drawer `mk ?` "ẩn nút trên đơn của mình" + modal `mk ĐANG HỎNG` 400/409 | |
| LR-C07 | LV, LVM | Thanh hàng loạt `mk ?` "giới hạn 50 hay chia lô" | |
| LR-C08 | LV, LVM | Không vẽ số dư/nửa ngày; ghi ở đây | Không có control để đặt mark |
| LR-C09 | LV, LVM | Banner ngày `mk ?` "ngày in thô YYYY-MM-DD"; drawer "Đến ngày" `mk ?` | |
| LR-C10 | RP | Dòng ghi chú tab daily `mk ?` "phân trang + lọc ngày phía server" | |
| LR-C11 | — | thuộc `DB-KPI` (mảng 02) | |
| LR-C12 | — | hạ tầng (tập người tổng hợp) — ghi ở đây, không có control | |
| LR-C13 | RP | Menu "Thêm" › "Lọc phòng ban / đội nhóm" `mk ?` | |
| LR-C14 | RP | KPI "Nghỉ phép & Vắng mặt" `mk ?` "phép tính cả CN" | |
| LR-C15 | RP | Chân thẻ báo cáo `mk ?` "múi giờ trình duyệt" | |
| LR-C16 | — | thuộc `DB-DRW` (mảng 02) | |
| LR-C17 | — | thuộc `DB-DRW` (mảng 02) | |
| LR-C18 | LVM | Sheet "Thêm" ghi chú "SUPER_ADMIN: Báo cáo chỉ nằm ở đây; badge không hiện trên mục trong Thêm" `mk ?` | |
| LR-C19 | LVM | Thanh hàng loạt ghi chú "Nằm trên thanh tab (hôm nay cùng z-3000, đè nhau)" `mk ?` | Bản mẫu đặt `bottom:64px` |
| LR-C20 | RP | Nút Xuất Excel `mk ?` "tên file có dấu" | |
| LR-C21 | LV, LVM | Menu/sheet "Thêm" › "Hướng dẫn quản trị §8" → `Help.dc.html` + `mk ?` "nhãn 'Duyệt đã chọn' khác UI" | |

## Hàng gộp: hạ tầng — không vẽ

LR-001, LR-002, LR-054, LR-056, LR-128, LR-140, LR-R02, LR-H01, LR-H02, LR-H14, LR-H15, LR-C12 (provider/cache/sự kiện/legacy/cấu hình/logic server thuần). Các dòng LR-004, LR-020, LR-063, LR-066, LR-073, LR-076, LR-082, LR-084, LR-112, LR-126 là hạ tầng nhưng đã có chỗ thể hiện (dòng trạng thái, panel thông báo, attribute, ghi chú) nên liệt kê riêng ở trên.

Dòng thuộc artboard mảng khác (không vẽ ở mảng 03, chỉ ghi): LR-060, LR-061, LR-136–139, LR-141, LR-142, LR-H03, LR-C11, LR-C16, LR-C17 (Dashboard / DashboardMobile / Employee — mảng 02).

**Tổng: 204/204 ID có hàng.** Có chỗ trong artboard mảng 03: 180 (gồm LR-C02, LR-C04, LR-C08 chỉ có ghi chú/trạng thái, không có control riêng để đặt mark); hạ tầng không vẽ: 12; thuộc artboard mảng 02: 12.

## Quyết định thiết kế / giả định

1. **Hai `h1`** trên mỗi màn desktop (header route theo Shell + h1 24 px trong `main`) đúng quy ước §2.2/§2.4; LR-005/067 ghi ĐỔI CHỖ tiêu đề sang SH-HEAD.
2. **Drawer là mục tiêu phụ**, bảng/danh sách là mục tiêu chính. Drawer đơn (LV) mở từ ô Nhân viên, từ "Xem đơn" trong panel thông báo (deep link `?request=`); Duyệt/Từ chối trong drawer dùng lại modal SH-SUP (GỘP LR-042/050) thay vì form riêng. Drawer RP "Chi tiết {đơn vị}" và "Báo cáo công việc" là ứng viên theo nguyên tắc 3; `<details>` "Xem đủ chỉ số" và clamp 5 dòng vẫn giữ.
3. **Role switcher** 5 vai trò trên cả 3 artboard. ACCOUNTANT luôn ép trạng thái "Không có quyền" (LR-R04); IT / IT + developer hiện banner `?` (LR-R03). MANAGER không có trong switcher vì không đăng nhập web (LR-R01/C02).
4. **Seg trạng thái** 5 mục (Bình thường · Đang tải · Trống · Lỗi · Không có quyền) ở cả 3 artboard; RP áp cho tab đang mở. Nhánh rỗng-có-bộ-lọc tính từ dữ liệu (tìm/chip không khớp), không phải mục seg.
5. **Bộ lọc nâng cao** LV/LVM (loại, phòng ban, khoảng ngày) là ĐỀ XUẤT — ma trận chỉ có ô tìm + trạng thái; trường `dept` trong dữ liệu mẫu phục vụ đề xuất này và được đánh dấu ĐỀ XUẤT ở drawer. Khoảng ngày trong bộ lọc là ô nhập tĩnh (không lọc).
6. **Thanh hàng loạt** LV sticky đáy `main`; LVM sticky `bottom:64px` để nằm trên SH-TAB (đề xuất sửa LR-C19), vẫn giữ mark `?`.
7. **Hôm nay mẫu = 03/11/2026**; lịch nghỉ có dữ liệu lưới cho 10–12/2026, popover khoảng ngày cho 09–11/2026 (đủ để tái hiện lỗi > 62 ngày). Preset kỳ tính cứng theo hôm nay mẫu.
8. **Biểu đồ xu hướng** vẽ bằng div (không Recharts), màu đổi sang token (`--navy`, `--wt`); tooltip qua `title`, thêm bảng số trong `<details>` (ĐỀ XUẤT) để truy cập bàn phím.
9. **Hướng dẫn hình ảnh**: cấu trúc dialog giữ đủ nhãn; nội dung bước/ảnh là placeholder `[… reportGuideContent.json]` vì không nhúng được asset và không bịa copy.
10. Mô phỏng kết quả bulk: đơn đã duyệt lẻ còn trong lựa chọn → bulk sau đó báo "k đơn lỗi" (đúng hành vi server, LR-B15/052/053).

## Những gì không thể hiện được và lý do

- `indeterminate` của checkbox đầu bảng (LR-028): thuộc tính JS, markup `.dc.html` không đặt được; chỉ có checked/unchecked.
- Xem trước khoảng khi rê chuột (LR-078/H12), `scrollIntoView` (LR-095), phím tắt ←/→/Home/End (LR-H16), Esc/focus trap: hành vi runtime — chỉ ghi chú.
- Polling/cache/sự kiện (LR-002/004/054/056/062/112/B14): chỉ dòng trạng thái và ghi chú.
- Ảnh hướng dẫn `/reports-guide/v1/*.png`, minh họa `SpaceCrate` (LR-026), tệp `.html` hướng dẫn: không nhúng asset ngoài; dùng placeholder/SVG inline.
- Thông điệp lỗi máy chủ 400/409/403 (LR-040/041/046/047): chỉ hiện ở ghi chú trong modal, không mô phỏng được HTTP.
- Dashboard consumers (LR-060/061/141/142, 4F): thuộc artboard mảng 02, không vẽ ở đây.
- Giới hạn > 50 đơn (LR-051/C07): dữ liệu mẫu 10 đơn nên không tái hiện được, chỉ đánh dấu.
