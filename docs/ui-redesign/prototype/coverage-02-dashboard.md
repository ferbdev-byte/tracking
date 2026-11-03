# Coverage 02 — Bảng điều khiển, bản đồ, GPS, geofence, nhân viên (prefix `DB`)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/02-dashboard-tracking-employees.md` (242 dòng). Artboard: **D** = `Dashboard.dc.html` (1360×960, route `/`), **E** = `Employee.dc.html` (1360×960, `/employees/[id]`), **M** = `DashboardMobile.dc.html` (390×844).

Ký hiệu trong artboard theo `_CONVENTIONS.md` §3: `ĐANG HỎNG` / `ĐỀ XUẤT` / `?` / `THEO QUYỀN`. Mọi artboard có seg "Trạng thái (bản mẫu)" **Bình thường · Đang tải · Trống · Lỗi · Không có quyền**; D và E có role switcher 5 vai trò (ACCOUNTANT → trạng thái "Không có quyền" tự động, ghi `?`); M giữ role SUPER_ADMIN cố định. D và M có nút "Mô phỏng ngoài cửa sổ GPS" (lớp phủ riêng tư, danh sách (0), drawer đóng, nút "Chi tiết" cảnh báo disabled).

Tổng: **242 / 242 ID** có chỗ (162 dòng vẽ trực tiếp, 80 ID hạ tầng/logic gom ở hàng cuối bảng — trong đó 14 ID vẫn có ký hiệu `?`/`ĐANG HỎNG` nhìn thấy trên artboard, ghi ở cột Ghi chú của hàng đó).

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| DB-003 | D, M | Panel trái › trạng thái "Lỗi" › card `role=alert` "Lỗi tải dữ liệu" + "Thử lại" | `ĐANG HỎNG` (hôm nay trông như rỗng) — trạng thái lỗi bổ sung theo nguyên tắc 6 |
| DB-006 | D, M | Đầu panel trái (D) / header mobile (M) › pill "Cập nhật lúc 09:42:15" + nút icon `aria-label="Làm mới dữ liệu"` (disabled khi Đang tải) | ĐỔI CHỖ: từ header trang về đầu panel |
| DB-007 | D | Nút "Thêm" › menu › "Xin quyền thông báo trình duyệt" | `?` — hỏi tự động hay opt-in |
| DB-009 | D, M | Bản đồ › lớp phủ `role="status"` "Định vị đang tạm dừng để bảo vệ quyền riêng tư." (bật qua "Mô phỏng ngoài cửa sổ GPS") | |
| DB-011 | D | Bản đồ › góc dưới phải › seg `aria-label="Chọn engine bản đồ"` Leaflet / MapLibre + chú thích "Leaflet mặc định · MapLibre theo cờ"; `title` ghi điều kiện `?map=` / non-production | MapLibre gắn `?` (DB-010) |
| DB-012 | D, M | Panel trái › tab "Hoạt động" + chip đếm (`aria-label="Hoạt động, N mục"`) | GỘP: nút bật/tắt panel = chuyển tab; `resize` vẫn phát (coverage) |
| DB-013 | D | Tab "Hoạt động" › dòng nhỏ "sự kiện window toggle-activity-feed" | `ĐANG HỎNG` (listener chết) |
| DB-014 | D | Drawer › dòng "Mở từ: … bảng lệnh · ngăn thông báo (sự kiện window)" | |
| DB-015 | M | Chú thích dưới bản đồ "Chọn nhân viên sẽ cuộn lên bản đồ"; `main#dashboard-scroll` | |
| DB-016 | D, M | D: hàng flex 2 cột (panel ≤360 + cột phải bản đồ/cảnh báo), drawer `.panel` 420 px; M: xếp dọc bản đồ → KPI → danh sách → cảnh báo, sheet đáy `.sheet` (tay cầm trang trí) | ĐỔI CHỖ: hoạt động thành tab |
| DB-018 | D, E, M | Bản đồ › trạng thái "Đang tải" › "Loading Map…" / "Loading MapLibre…" (theo engine) | |
| DB-030 | D, M | Section "KHÔNG GIAN MẠNG LƯỚI GPS THỜI GIAN THỰC" một hàng 32 px + chấm xanh | Mặc định gọn |
| DB-031 | D, M | Hàng banner › nút "Hiện không gian 3D" / "Thu gọn" (`aria-expanded`); cũng có trong menu "Thêm" (D) | |
| DB-032 | D, M | Khi mở › khối 104 px nền navy + SVG chân trời + beacon màu theo KPI, chú thích "mờ theo thẻ KPI đang trỏ" | Vẽ bằng SVG tĩnh thay WebGL |
| DB-033 | D, M | Chú thích trong khối "fallback SVG khi đồ họa tắt / giảm chuyển động" (chính khối SVG là fallback) | |
| DB-040 | D, M | Dải KPI › tile "Vào ca" (`title="Lọc nhân viên vào ca"`, `aria-pressed`, số `aria-live`) | `?` (đếm cả admin) |
| DB-041 | D, M | Tile "Trực tuyến" | |
| DB-042 | D, M | Tile "Trễ tín hiệu" (viền hổ phách khi >0) | |
| DB-043 | D, M | Tile "Ngoại tuyến" (viền đỏ khi >0) | `?` (gồm cả tạm dừng riêng tư) |
| DB-060 | D, M | Card "Trợ lý AI" › tiêu đề + chip đếm; trạng thái "Đang tải" › "Đang quét..." + 2 skeleton | Không dùng emoji ✨ (quy ước) |
| DB-061 | D | Card › dòng chân "Nguồn phụ: /leaves và /reports?date=… (backend bỏ qua date, 403 → quy tắc 6 bắn cho tất cả)" | `ĐANG HỎNG` |
| DB-063 | D, M | Card › dòng tóm tắt "Mọi thứ ổn" / "Hôm nay: 4 đang làm, 1 trễ, N cần chú ý" (màu hổ phách khi N>0) | |
| DB-064 | D, M | Card › trạng thái "Trống": "Chưa có dữ liệu nhân viên hôm nay." / "Hệ thống bình thường, chưa có cảnh báo phát sinh." | |
| DB-065 | D, M | Card › 2 cảnh báo đầu (sắp xếp Cao > Vừa > Tin trong dữ liệu mẫu) | |
| DB-066 | D, M | Card › nút "Xem hết" (`title="Mở rộng danh sách cảnh báo"`), ẩn khi không có cảnh báo | |
| DB-067 | D, M | Dòng cảnh báo › nút tên (`rowbtn`) mở drawer/sheet; cảnh báo đơn nghỉ → nút "Mở đơn" → `Leaves.dc.html` / `LeavesMobile.dc.html` | Chặn khi mô phỏng ngoài cửa sổ GPS |
| DB-068 | D, M | Dòng cảnh báo › "Lộ trình" (`<a href="Employee.dc.html">`, `title="Xem lộ trình hôm nay"`) + "Chi tiết" (button, disabled ngoài cửa sổ GPS) | |
| DB-069 | D, M | Dòng cảnh báo đơn nghỉ › "Mở đơn" (`title="Mở trang đơn xin phép"`) | |
| DB-070 | D, M | Dữ liệu mẫu › cảnh báo "Chưa vào ca sau 08:15 (chưa có phép đã duyệt)" (Vừa) — modal ghi "Quy tắc 1 LATE_OR_ABSENT" | `?` |
| DB-071 | D, M | Cảnh báo "Đang làm nhưng mất tín hiệu > 15 phút (Trễ tín hiệu)" (Cao) — "Quy tắc 2" | `?` (kích hoạt từ >300 s) |
| DB-072 | D, M | Cảnh báo "Đã qua 17:30 nhưng chưa nộp báo cáo ngày" (Vừa) — "Quy tắc 6" | `ĐANG HỎNG` |
| DB-073 | D, M | Cảnh báo "Check-in ngoài vùng geofence cho phép" (Cao) — "Quy tắc 3" | `ĐANG HỎNG` (phụ thuộc DB-204) |
| DB-074 | D, M | Cảnh báo "Quá 17:30 chưa kết thúc ca (nghi quên kết thúc ca)" (Cao) — "Quy tắc 4" | |
| DB-075 | D, M | Cảnh báo gộp "2 đơn xin phép" / "Có đơn nghỉ phép đang chờ quản lý phê duyệt" (Vừa) — "Quy tắc 5" | |
| DB-076 | D, M | Cảnh báo "Đang làm việc tăng ca sau 17:30" (Tin) — "Quy tắc 7" | `?` (trùng quy tắc 4) |
| DB-077 | D, M | Card › `?` cạnh dòng tóm tắt (`title`: loại ADMIN/SUPER_ADMIN, không loại IT; KPI không loại ai); dữ liệu mẫu có "Quản trị viên (mẫu)" đếm trong KPI nhưng không có cảnh báo | `?` |
| DB-078 | D, M | Dòng cảnh báo › chip "Cao" / "Vừa" / "Tin" + icon SVG màu theo mức | Icon theo loại rút gọn thành một icon cảnh báo (mặc định AlertCircle) |
| DB-079 | D, M | Overlay › `role="dialog" aria-modal` "Bảng cảnh báo thông minh": chip "{n} cảnh báo", tóm tắt, danh sách đủ 7 cảnh báo (tên, `#mã`, chip phòng, lý do, mức, "Mở đơn"/"Lộ trình"/"Chi tiết"), bấm tên chạy hành động rồi đóng; rỗng "Không có cảnh báo nào trong hôm nay." | M: sheet đáy. Escape/focus trap: không mô phỏng được trong `.dc`, ghi là chuẩn `SH-SUP` |
| DB-080 | D, M | Modal › nút X (`aria-label="Đóng bảng cảnh báo"`) + nút chân "Đóng" | aria-label bổ sung |
| DB-081 | D, M | Modal › chân "Tự làm mới mỗi 30 giây" | `?` (thực tế 60 s) |
| DB-082 | D, M | Card › chấm trạng thái đổi màu (hổ phách khi có cảnh báo, xanh khi không) | Vệt động không vẽ |
| DB-090 | D, M | Panel trái › `role="tablist"` › tab "Danh sách (N)" (N = số dòng sau lọc, tính trong `renderVals`) | |
| DB-091 | D, M | Tab "Theo điểm" | |
| DB-092 | D, M | `<label for>` + `<input type="search" placeholder="Tìm theo tên, mã NV hoặc ID...">` (lọc thật theo tên/mã/id trong bản mẫu) | |
| DB-093 | D, M | Nút × `aria-label="Xóa tìm kiếm"`, chỉ hiện khi có chữ | aria-label bổ sung |
| DB-094 | D, M | `<select id="db-point">` "Lọc theo điểm": Tất cả điểm / Kho Bình Tân / Văn phòng Rạch Giá / Vùng cũ (inactive) / Khác (ngoài điểm) | Áp dụng cả 2 tab (bản mẫu lọc thật) |
| DB-095 | D, M | `<select id="db-status">` "Lọc theo trạng thái" 5 tùy chọn nguyên nhãn; nhãn gắn `ĐANG HỎNG`; chọn "Đã kết thúc ca" → danh sách rỗng (đúng hành vi hôm nay) | `ĐANG HỎNG` |
| DB-096 | D, M | Nút "Bộ lọc" › khối nâng cao › select "Phòng ban" / "Nhóm" | `?` + `ĐỀ XUẤT` |
| DB-098 | D, M | Tab Danh sách › trạng thái rỗng có lọc › chip gợi ý `Từ khóa "…"` / `Phòng …` / `Trạng thái: …` / `Vị trí: gf_… (id thô)` / `Theo dõi: LIVE (mã thô)` + "(+N kết quả)", `aria-label="Bỏ lọc …, hiển thị thêm N kết quả"`, `title="Bỏ bộ lọc này"` | N tính lại thật trong bản mẫu |
| DB-099 | D, M | Trạng thái rỗng có lọc › "Xóa toàn bộ bộ lọc" (hiện khi ≥2 gợi ý; reset tìm kiếm/phòng/trạng thái/điểm/KPI, không reset nhóm) | |
| DB-100 | D, M | Trạng thái rỗng có lọc › "Không tìm thấy nhân viên" + "Không có nhân viên nào thỏa mãn tất cả tiêu chí bộ lọc đang chọn." | |
| DB-110 | D, M | Tab Danh sách › nhóm "Cần chú ý" + chip cam (ẩn khi rỗng) | |
| DB-111 | D, M | Nhóm "Nhân viên" + chip đếm | |
| DB-112 | D, M | Dòng `<button class="rowbtn row" aria-pressed>`: avatar chữ cái + chấm, tên đậm, "Chưa phân phòng · nhóm · lần cuối", chevron khi chọn; disabled ngoài cửa sổ GPS | |
| DB-113 | D, M | Dòng › chip trạng thái "Trực tuyến" / "Gần đây" / "Trễ tín hiệu" / "Ngoại tuyến" / "Mất GPS" / "Chưa vào ca" (Phạm D — BACKGROUND — hiện "Chưa vào ca" + `?`) | `?` |
| DB-114 | D, M | Dòng chú ý › chip "⚠ 18m"; dòng Hoàng E (không GPS, hiện khi bật lọc KPI) › "⚠ NaNm" + `ĐANG HỎNG` | `ĐANG HỎNG` |
| DB-115 | D, M | Dòng › "Vừa xong" / "3 phút trước" / "18 phút trước" / "Chưa có tín hiệu" / "Mất tín hiệu" | |
| DB-116 | D, M | `.av` + `.dot` màu theo cat; avatar đang chọn tô navy (`.av.on`) | |
| DB-118 | D, M | Trạng thái "Đang tải" › 6 thanh skeleton `aria-busy` | |
| DB-119 | D, M | Trạng thái "Trống": "Chưa có nhân viên nào vào ca hôm nay"; không lọc nhưng rỗng: "Không có nhân viên trong danh sách" | |
| DB-120 | M | Tab Danh sách › dòng gợi ý "Kéo xuống để làm mới · Thả ra để làm mới · Đang cập nhật dữ liệu..." | Chỉ mobile (cảm ứng); D ghi nhận ở đây |
| DB-130 | D, M | Tab "Theo điểm" › card nhóm Kho Bình Tân / Văn phòng Rạch Giá / Khác: tên, "N thành viên", chip "● đang làm", chevron `aria-expanded` thu gọn; nhóm rỗng ẩn khi có lọc | |
| DB-131 | D, M | Nhóm › dòng thành viên: avatar, tên, mã mono, giờ check-in HH:mm hoặc "Chưa check-in", chip trạng thái; dòng chọn tô | |
| DB-132 | D, M | Dòng thành viên › chip "Đang làm" / "Đã check-out" / "Offline" (ACTIVE không GPS mới → "Offline" + `ĐANG HỎNG`) | `ĐANG HỎNG` |
| DB-134 | D, M | Tab nhóm dùng chung ô tìm, select điểm, select trạng thái; KPI bị bỏ qua, "Cần chú ý" → rỗng (mô phỏng thật) + dòng chú thích `ĐANG HỎNG` | `ĐANG HỎNG` |
| DB-135 | D, M | Tab nhóm › rỗng "Không tìm thấy nhân viên" + "Không có nhân viên nào phù hợp bộ lọc đang chọn." / "Chưa có nhân viên nào tại các điểm hôm nay." (Trống) / "Chưa có dữ liệu vị trí." (ngoài cửa sổ); trong nhóm "Chưa có nhân viên tại điểm này"; skeleton 3 nhóm | |
| DB-150 | D, M | Tab "Hoạt động" › tiêu đề `aria-label="Hoạt động gần đây"` + chip đếm; "Đang tải..." + skeleton 5 dòng | GỘP: nút đóng = chuyển tab |
| DB-151 | D, M | Dòng feed `<li>`: chấm màu (START_SHIFT xanh, END_SHIFT xám, khác navy), nút tên, chữ sự kiện, giờ HH:mm mono | ĐỔI CHỖ |
| DB-152 | D, M | Dòng feed › nút tên "Tên (MÃ)" mở drawer/sheet (chặn ngoài cửa sổ GPS) | |
| DB-153 | D, M | Chữ sự kiện "Check-in" + chip vị trí (Kho Bình Tân / Ngoài vùng / Không có GPS), "Bắt đầu ca", "Kết thúc ca", "Vượt rào Geofence"; dòng START_BREAK không nhãn (chỉ tên + giờ) + `?` | |
| DB-154 | D, M | Dòng check-in có ảnh › nút chip máy ảnh "Ảnh" (`aria-label="Xem ảnh check-in"`) → modal ảnh | |
| DB-155 | D, M | Trạng thái "Trống" › "Chưa có hoạt động" / "Hôm nay chưa có hoạt động check-in hoặc vào ca nào." | |
| DB-170 | D, M | Bản đồ placeholder `.card.mapbox` nền `var(--sunk)` + lưới đường SVG; chú thích "Leaflet mặc định · MapLibre theo cờ" | Tile ngoài không tải (quy ước) |
| DB-171 | D, M | Bản đồ › seg `aria-label="Lớp bản đồ"` "Vệ tinh" / "Hybrid" / "Phố" (`title="Chế độ …"`); M rút chữ VT/HB/Phố + `aria-label` | |
| DB-172 | D, M | Nút "Về Công ty" (`title="Đưa bản đồ về vị trí công ty"`) | |
| DB-173 | D, M | Nút "Fit tất cả" (`title="Hiển thị tất cả nhân viên"`), chỉ hiện khi có marker | |
| DB-174 | D, E, M | Nút "+" / "−" `aria-label="Phóng to"` / `"Thu nhỏ"` | |
| DB-175 | D, M | Chú giải "Trạng thái": GPS cập nhật gần đây / Điểm cũ / Văn phòng / Chưa có cập nhật + "{n} nhân viên"; thêm "Chạy nền (BACKGROUND)" và "Đang chọn" gắn `ĐỀ XUẤT`; M: nút "Chú giải" bật/tắt | |
| DB-179 | D, M | Marker công ty `<button class="mkr co" aria-label="Văn phòng công ty">` + popup "Văn phòng" / "Rạch Giá, An Giang" | `?` (chữ cứng) |
| DB-180 | D, M | Marker check-in chấm xanh (button có aria-label) + `ĐANG HỎNG` cạnh; popup "Check-in · UUID thô" | `ĐANG HỎNG` |
| DB-181 | D, M | Marker nhân viên `<button class="mkr live/stale/bg">` 2 chữ cái, viền theo trạng thái, chọn = ×1,25 + quầng xanh | Tween không vẽ |
| DB-182 | D, M | Popup marker: chữ cái, tên, chip trạng thái, phòng · nhóm, "Vị trí cuối lúc HH:MM", "Độ chính xác ±N m", tọa độ 5 số lẻ, ghi "Bấm marker không chọn nhân viên" | |
| DB-190 | D | Khi chọn MapLibre › card "Khi trình duyệt không hỗ trợ WebGL…" + nút "Chuyển về Leaflet" | |
| DB-191 | D | Chú thích engine + chọn MapLibre đổi chữ "Loading MapLibre…" | Lớp nền thật không vẽ |
| DB-192 | D | Cùng bộ control (DB-171…175) hiển thị cho cả hai engine | GỘP |
| DB-194 | D | Popup marker dùng chung (DB-182) | GỘP |
| DB-195 | D | Lớp geofence SVG dùng chung (chỉ đọc, nét đứt) | |
| DB-196 | D | Popup công ty + check-in dùng chung (DB-179/180) | GỘP |
| DB-203 | D | Tile KPI › dòng "Máy chủ: N" + `ĐỀ XUẤT` (đối chiếu bộ đếm server) | CHƯA CÓ UI |
| DB-204 | D | Popup marker check-in "marker bị xóa ở poll kế (15 s), rỗng sau tải lại trang" + `ĐANG HỎNG` | `ĐANG HỎNG` |
| DB-210 | D, M | Bản đồ › `<svg>` 2 `<polygon>` đỏ nét đứt fill 15 % + nhãn tên cố định `.fence-lbl`; chú giải "vùng tròn không vẽ" + `?` | `?` |
| DB-212 | D | Nút "Thêm" › "Công cụ vẽ geofence (Leaflet-Draw)" → bảng nổi trên bản đồ: "Vẽ đa giác" + `?`, `THEO QUYỀN · IT/SUPER_ADMIN` (hiện cho mọi người dù BE cần system.manage) | `?` |
| DB-213 | D | Bảng Leaflet-Draw › chú thích "Hoàn thành → POST tên tự sinh 'Vùng kiểm soát NNNN', lỗi im lặng" + `?` | `?` |
| DB-220 | D, M | `<aside class="panel" role="dialog" aria-modal aria-label="Chi tiết nhân viên <tên>">` 420 px (D) / `.sheet` 60 % + tay cầm (M); đóng khi mô phỏng ngoài cửa sổ GPS; dòng ghi "Escape/focus trap ĐỀ XUẤT" | |
| DB-221 | D, M | Đầu drawer: avatar chữ cái, tên, "MÃ • vai trò", nút × `aria-label="Đóng"` | |
| DB-222 | D, M | Banner trạng thái TRỰC TUYẾN / GẦN ĐÂY / TRỄ TÍN HIỆU / CHƯA VÀO CA / MẤT GPS / NGOẠI TUYẾN theo nhân viên chọn + "Cập nhật: Ns trước" + chip "STALE" + `?` | `?` |
| DB-223 | D, M | Banner "Chế độ: Miễn chấm công" + "Founder duyệt - Làm việc linh hoạt" + chip "EXEMPT" (nhân viên mẫu Nguyễn Văn A là EXEMPT) | |
| DB-224 | D, M | Card "Ngày nghỉ linh hoạt": chip "1 / 2 ngày", `<label for>` "Tháng:" + `<input type="month">`, "Chuẩn: 24 công"; tiêu đề gắn `?` (hiện không kiểm users.manage) | `?` |
| DB-225 | D, M | "Ngày nghỉ đã chọn (1)": 05/11/2026, ghi chú, "Đặt bởi: Quản trị viên (mẫu) lúc 08:12 03/11/2026" | Rỗng "Chưa chọn ngày nghỉ nào trong tháng này" ghi ở đây, không vẽ riêng |
| DB-226 | D, M | Nút "Xóa" (`title="Xóa ngày nghỉ"`, `aria-label` có ngày) + `?` (xác nhận qua ConfirmModal) | `?` |
| DB-227 | D, M | Khối "Ngày nghỉ bù tự động (1)" › "09/11/2026 · Chủ nhật mặc định" | |
| DB-228 | D, M | Form "+ Thêm ngày nghỉ (còn 1 ngày)" + `?`: `<input type="date" min max required>`, ô "Ghi chú (tùy chọn)", nút "Thêm"; chú thích lỗi inline thay alert | M rút thành nút "+ Thêm (còn 1)" |
| DB-229 | D, M | Hai card "Phòng ban" / "Nhóm" | Ẩn khi rỗng (dữ liệu mẫu luôn có) |
| DB-230 | D, M | Card "Ca làm việc hôm nay": chip ĐANG LÀM / KẾT THÚC / CHƯA VÀO CA + `ĐANG HỎNG`; "Check-in" / "Check-out" / "Heartbeat:" HH:MM:SS | `ĐANG HỎNG` (ACTIVE hiện CHƯA VÀO CA) |
| DB-231 | D, M | Mục "Dữ liệu Vị trí" › card "Vị trí Check-in": giờ, Lat/Lng 6 số lẻ, "Sai số: ±Nm" / "Chưa có vị trí check-in" | |
| DB-232 | D, M | Card "Vị trí Hiện tại" / "Vị trí Lần cuối" (khi stale): giờ, Lat/Lng, Sai số, "Tốc độ: N km/h" / "Không có dữ liệu GPS" | |
| DB-233 | D, M | Mục "Nhật ký Hoạt động": 3 dòng mới nhất trước HH:MM:SS; dòng chú thích endpoint + lỗi "Không tìm thấy dữ liệu" / "Không thể tải lịch sử" + rỗng "Không có hoạt động nào hôm nay" | Skeleton riêng của mục không vẽ (dùng trạng thái chung) |
| DB-234 | D, M | Dòng check-in › nút "Xem ảnh" → modal ảnh dùng chung | GỘP |
| DB-235 | D, M | Chân drawer › một nút "Xem lộ trình / Chi tiết" `<a href="Employee.dc.html">` | GỘP |
| DB-241 | D, E, M | Overlay › `role="dialog"` "Ảnh Check-in": seg mẫu Có ảnh / Đang tải ("Đang tải ảnh...") / Lỗi 404 ("Lỗi tải ảnh" + "Ảnh không khả dụng hoặc đã bị xóa." + "Thử tải lại") / Lỗi 403 ("Bạn không có quyền xem ảnh này." + các thông điệp khác); × `aria-label="Đóng ảnh check-in"`; ảnh placeholder `role="img"` | E và M rút gọn, trỏ về D cho đủ trạng thái |
| DB-302 | E | Trạng thái "Lỗi" › card `role=alert` "Lỗi tải dữ liệu" + thông điệp + "Thử lại" | |
| DB-303 | E | Trạng thái "Đang tải" › 4 card skeleton + khối bản đồ "Loading Map…" | |
| DB-304 | E | Đầu trang: `<a href="Dashboard.dc.html" aria-label="Về bảng điều khiển">`, avatar chữ cái, chú thích "Lộ trình trong ngày", `<h1>` tên, "#NV001 • nguyenvana" | ACCOUNTANT (không users.manage) → tên/mã "—" |
| DB-305 | E | Đầu trang › nút icon `aria-label="Chỉnh sửa hồ sơ"` + `?` → modal "Hồ Sơ Nhân Sự" | `?` (hiện không kiểm quyền) |
| DB-306 | E | Đầu trang › `<label>` "Nhân viên" + `<select aria-label="Chọn nhân viên xem lộ trình">`; ẩn khi role ACCOUNTANT; gắn `THEO QUYỀN · users.manage` | ẨN THEO QUYỀN |
| DB-307 | E | Thanh ngày › seg "Hôm nay" / "Hôm qua" (`aria-pressed`) | |
| DB-308 | E | Thanh ngày › "Hành trình đã ghi nhận" + seg `aria-label="Chọn engine bản đồ"` Leaflet (`title="Bản đồ Leaflet tiêu chuẩn"`) / MapLibre (`title="Bản đồ MapLibre GL (Thử nghiệm)"`), luôn hiện | |
| DB-309 | E | "Ngày trước" ‹ / `<input type="date" max="2026-11-03" aria-label="Chọn ngày xem lộ trình">` + label / "Ngày sau" › (disabled tại hôm nay); chú thích bỏ ngày tương lai, giữ `?date=&map=` | |
| DB-310 | E | Panel trái › dòng "Bấm một mốc để xem vị trí. Khoảng từ 5 phút không có điểm GPS được tách đoạn, không suy diễn đường đi." | |
| DB-311 | E | `<details>` "Hồ sơ nhân viên" (đóng mặc định): Điện thoại, Email, Chức vụ, "Kho • Kho Bình Tân" ("—" khi rỗng/không quyền) | |
| DB-312 | E | Lưới 4 card "Bắt đầu ca" 07:58 / "Kết thúc ca" "Đang làm" / "Quãng đường ước tính" 12.40 km / "Lần check-in" 2 | |
| DB-313 | E | Card "NHẬT KÝ HÀNH TRÌNH" (cũ nhất trước): nút mốc `aria-pressed` "Bắt đầu ca" / "Check-in" ("Độ chính xác: 12.0m", nút "Xem ảnh") / dòng trống "Không có dữ liệu 08:40 – 09:10"; bấm mốc → seek thanh thời gian + mở popup marker; rỗng "Chưa có hoạt động nào" | `?` về chú thích "newest first" (DB-H16) |
| DB-314 | E | `<details>` "Chi tiết GPS và bảng dữ liệu" (đóng mặc định) chứa DB-315/316 | |
| DB-315 | E | Card "GPS GHI NHẬN CUỐI TRONG NGÀY": Latitude/Longitude 8 số lẻ, Accuracy "± 12.0 m", Device Time; nút "COPY TỌA ĐỘ" + `?` (toast thay alert) | `?` |
| DB-316 | E | Bảng "Nhật ký Tọa độ" nhúng trong mục (DB-360) | |
| DB-317 | E | Dock phát lại › một nút "Xem toàn bộ" (`aria-label` fit tuyến) | GỘP với DB-333 |
| DB-318 | E | Trạng thái "Trống" › lớp phủ bản đồ "Không có dữ liệu GPS" / "Chưa có bản ghi lộ trình hoặc check-in nào trong ngày này." | |
| DB-319 | E | Timeline › "Xem ảnh" → modal ảnh dùng chung (DB-241) | GỘP |
| DB-320 | E | Bố cục flex: panel trái ≤380 px + cột bản đồ/dock; fluid | Mobile <768 không có artboard riêng (ghi ở cuối) |
| DB-321 | D, E, M | Toàn bộ dùng token `--canvas/--surface/--ink…` từ Shell (một nguồn sáng/tối) | GỘP; dark mode không vẽ |
| DB-330 | E | Dock › trạng thái "Trống": "Chưa có hành trình để xem lại" + "Chọn ngày khác hoặc chờ điểm GPS mới. Chỉ hiển thị dữ liệu được ghi nhận trong giờ làm việc." + `?`; "Đang tải hành trình…" = trạng thái Đang tải chung; "Chưa tải được hành trình" = trạng thái Lỗi chung | |
| DB-331 | E | Dock › nút "Xem lại" / "Tạm dừng" (`aria-label="Xem lại hành trình"` / `"Tạm dừng hành trình"`), chạy lại từ đầu khi t=100 | |
| DB-332 | E | Dock › nút icon `aria-label="Về đầu hành trình"` (reset t=0) | |
| DB-333 | E | Dock › nhãn giờ HH:MM (tính từ thanh trượt) + "Xem toàn bộ" | GỘP với DB-317 |
| DB-334 | E | Dock › `<label for="rp-speed">` "Tốc độ xem" + `<select aria-label="Tốc độ xem lại">` 1/2/4/8 phút / giây | |
| DB-335 | E | Dock › `<label for="rp-range">` + `<input type="range" min=0 max=100 step=1 aria-label="Chọn giờ trên hành trình" aria-valuetext>`; kéo → tạm dừng; chú thích "Bắt đầu 07:58" / "Ghi nhận cuối 09:41" | Bước 1000 ms mô phỏng bằng 1 % |
| DB-336 | E | Dock › `role="status"` "Không có điểm GPS tại HH:MM. Không suy đoán vị trí trong khoảng này." khi con trỏ trong hố 08:40–09:10; marker chuyển động ẩn trong hố | |
| DB-337 | E | Dock › nút "Chi tiết GPS" (`aria-expanded`) mở `aside.panel` "Chi tiết GPS": Ngày · Giờ Việt Nam · Điểm i/148 · "Dữ liệu đã giới hạn, chưa phải toàn bộ hành trình" · Ghi nhận gần nhất · Tốc độ · Sai số + điểm đang chọn từ bảng tọa độ | Drawer chi tiết của màn E |
| DB-340 | E | Modal "Hồ Sơ Nhân Sự" › nút "Lưu Thay Đổi" / "Đang lưu..." + hộp lỗi đỏ "Chỉ SUPER_ADMIN được thay đổi vai trò." (nút "Mô phỏng lỗi máy chủ") | |
| DB-341 | E | Modal › `<label for="prof-avatar">` "Chọn ảnh đại diện" + `<input type="file" accept="image/*">` + `ĐANG HỎNG` (Bearer null) | `ĐANG HỎNG` |
| DB-342 | E | Modal › "Họ và Tên", "Mã NV", "Số điện thoại", "Email" (`type=email`), "Chức vụ", select "Phòng ban" ("-- Chưa gán phòng ban --"), select "Đội ngũ (Team)" (disabled tới khi có phòng, "-- Chọn phòng ban trước --" / "-- Không gán Team --"), select "Phân quyền" chỉ khi role switcher = SUPER_ADMIN + `THEO QUYỀN · SUPER_ADMIN` | ẨN THEO QUYỀN |
| DB-343 | E | Modal › nút × `aria-label="Đóng hồ sơ nhân sự"` + `?` (hỏi khi chưa lưu); nút "Hủy" | |
| DB-350 | E | Bản đồ placeholder: lưới, marker công ty "C" (popup "Công ty" / "Rạch Giá, An Giang"), marker check-in (popup "Check-in" + giờ) | Geofence không vẽ ở Leaflet hôm nay → xem DB-H09 |
| DB-351 | E | Lớp phát lại SVG: tuyến nền xám nét đứt, tuyến đã đi xanh (`polyline` tính theo thanh trượt), marker "A" (popup "Điểm xuất phát (A)"), "B" ("Điểm ghi nhận cuối"), marker chuyển động (popup "Thời gian thực tế" / Vận tốc / Sai số), vòng sai số hổ phách tại B | |
| DB-352 | E | Lớp phủ rỗng › dòng "Fallback Leaflet: marker 'Vị trí hiện tại' (popup 'Cập nhật: giờ') + nét đứt qua locations nếu có" | Chỉ ghi chữ (trạng thái Trống không có locations) |
| DB-353 | E | Chú giải "BẮT ĐẦU / GHI NHẬN CUỐI / CHECK-IN / ĐÃ ĐI QUA" góc dưới trái; "Xem toàn bộ" ở dock | Fit/bay không vẽ |
| DB-354 | E | Khi chọn MapLibre › card "Nếu không hỗ trợ WebGL…" + "Chuyển về Leaflet" | GỘP với DB-190 |
| DB-355 | E | Chú thích engine góc dưới phải "MapLibre · CARTO positron/dark-matter theo theme · zoom + compass"; marker/popup dùng chung | Nhãn "Trụ sở công ty"/"Điểm kết thúc (B)" của MapLibre gộp về nhãn Leaflet |
| DB-356 | E | Lớp phát lại + chú giải dùng chung hai engine | GỘP |
| DB-360 | E | Mục Chi tiết GPS › bảng "Nhật ký Tọa độ" (`overflow-x:auto`): cột "Thời gian (Thiết bị)" (nút mở drawer), "Tọa độ (Lat, Lng)", "Độ chính xác", "Độ trễ"; phụ đề "Đang đồng bộ..." + `ĐANG HỎNG` + "(đúng: Tổng cộng: 148 bản ghi)"; nút "Tải thêm dữ liệu" disabled + `ĐANG HỎNG` | `ĐANG HỎNG` |
| DB-361 | E | Cột "Độ trễ" chip xanh "12s" / hổ phách "2m 5s" / đỏ "11m"; độ chính xác "±Nm" hoặc "—"; drawer ghi quy tắc 60 s / 600 s | |
| DB-H01 | — | Không vẽ: `DashboardAnalyticsSection` chưa bao giờ render; vị trí đề xuất `HR-RP` (mảng 04) | `ĐANG HỎNG` — ngoài artboard mảng này |
| DB-H02 | — | Không vẽ: `BentoChart`/`LucianBarChart` không import; vị trí đề xuất `HR-RP` | `ĐANG HỎNG` |
| DB-H03 | D, M | Đầu panel trái (D) / header (M) › chip "Socket: trực tuyến" + `ĐỀ XUẤT` | CHƯA CÓ UI |
| DB-H06 | D | = DB-013 | `ĐANG HỎNG` |
| DB-H07 | D | = DB-011 | |
| DB-H08 | E | Vòng sai số hổ phách tại B + popup ghi "(cả hai engine)" | GỘP với DB-351 |
| DB-H09 | E | Bản đồ › polygon "Văn phòng Rạch Giá" nét đứt mờ + nhãn gắn `ĐỀ XUẤT` (lớp geofence chỉ đọc cấp dữ liệu từ /admin/geofences) | CHƯA CÓ UI |
| DB-H10 | D | Bảng Leaflet-Draw › nút "Sửa / Xóa" + `ĐANG HỎNG` | `ĐANG HỎNG` |
| DB-H11 | D | Bảng Leaflet-Draw › `<a href="Organization.dc.html">` "Quản lý vùng" + `ĐỀ XUẤT` (đổi tên/kích hoạt/xóa geofence tại `ORG-ST`); dev GPS pause thuộc `SYS-DEV` | CHƯA CÓ UI |
| DB-C01 | D | Drawer › dòng "Mở từ … `?employee=`" + `ĐANG HỎNG` | `ĐANG HỎNG` |
| DB-C11 | D, M | Role switcher = ACCOUNTANT (D) / seg "Không có quyền" (D, M) › card "Không có quyền xem bảng điều khiển" nêu ACCOUNTANT, `DENY_UNKNOWN_ROLE`, không phòng socket + `?`; E: card "Không có quyền xem lịch sử di chuyển" (403 Forbidden G-HIST) | `?` |
| hạ tầng — không vẽ | — | Logic tải/cache/poll/socket/privacy/animation, hằng số, quy tắc tính toán, cấu hình: **DB-001, DB-002, DB-004, DB-005, DB-008, DB-010, DB-017, DB-034, DB-035, DB-036, DB-037, DB-044, DB-045, DB-046, DB-047, DB-062, DB-097, DB-117, DB-133, DB-156, DB-176, DB-177, DB-178, DB-183, DB-193, DB-197, DB-198, DB-199, DB-200, DB-201, DB-202, DB-211, DB-214, DB-215, DB-236, DB-240, DB-250, DB-251, DB-252, DB-253, DB-254, DB-255, DB-256, DB-257, DB-258, DB-260, DB-261, DB-262, DB-263, DB-264, DB-265, DB-266, DB-267, DB-268, DB-300, DB-301, DB-338, DB-H04, DB-H05, DB-H12, DB-H13, DB-H14, DB-H15, DB-H16, DB-L01, DB-L02, DB-L03, DB-L04, DB-L05, DB-L06, DB-L07, DB-L08, DB-L09, DB-L10, DB-L11, DB-L12, DB-L13, DB-L14, DB-L15, DB-C25** | Ghi chú riêng: DB-010 thể hiện gián tiếp qua seg engine (DB-011/308, MapLibre gắn `?`); DB-035 có nút "3D: Cao" ở rail (copy Shell); DB-202 có `?` ở chân tab Hoạt động và dòng "Vượt rào Geofence"; DB-268 và DB-300 có `?` ở chân dock / thanh ngày của E; DB-C25 có `?` ở drawer "Chi tiết GPS" của E; DB-H16 có `?` ở chân timeline (E) và chân modal cảnh báo (D/M); DB-251 mô phỏng bằng nút "Mô phỏng ngoài cửa sổ GPS"; DB-047 mô phỏng thật (bật lọc KPI → danh sách lấy toàn bộ nhân viên, bản đồ không đổi); DB-117 mô phỏng thật (không lọc → chỉ nhân viên có điểm live) |

## Quyết định thiết kế / giả định

1. **Bố cục dashboard 2 cột** theo TARGET-IA: panel trái (≤360 px) với 3 tab Danh sách / Theo điểm / Hoạt động; cột phải xếp bản đồ (440 px) rồi card Trợ lý cảnh báo. Nội dung cao hơn 960 (cuộn), không cắt.
2. **Bản đồ là placeholder** (nền `--sunk`, lưới SVG, geofence `<polygon>` inline, marker là `<button>` có `aria-label`, popup là card). Tile Esri/OSM/CARTO, tween, fitBounds, flyTo không mô phỏng.
3. **Trợ lý cảnh báo**: 7 cảnh báo mẫu, mỗi cảnh báo ứng với một quy tắc 1–7 (modal ghi tên quy tắc) để các dòng logic DB-070…076 có chỗ nhìn thấy. Sắp xếp Cao > Vừa > Tin. Không dùng emoji trong tiêu đề (quy ước §1).
4. **Lọc hoạt động thật trong bản mẫu** (tìm kiếm, điểm, trạng thái, KPI, phòng/nhóm, gợi ý "+N kết quả") để thấy đúng hành vi hôm nay, kể cả lỗi: "Đã kết thúc ca" rỗng, "Cần chú ý" rỗng ở tab nhóm, "NaNm" khi bật KPI với nhân viên không GPS.
5. **Role switcher**: ACCOUNTANT tự chuyển sang "Không có quyền" (D, E) vì backend trả rỗng; các vai trò khác không đổi gì trên dashboard (không có control theo vai trò ngoài geofence-draw đã gắn `THEO QUYỀN`). E: SUPER_ADMIN hiện "Phân quyền"; ACCOUNTANT ẩn select "Nhân viên" và làm rỗng tên/mã/hồ sơ (DB-301).
6. **Hero 3D**: một hàng 32 px + nút "Hiện không gian 3D"; khi mở là khối 104 px SVG (fallback). Nút cũng có trong menu "Thêm".
7. **Menu "Thêm" (D)** gom: hero 3D, xin quyền thông báo (DB-007), chất lượng đồ họa (SH-GFX), công cụ vẽ geofence (DB-212/213/H10/H11). Tất cả vẫn có mặt.
8. **Drawer nhân viên** giữ đủ mục theo kiểm kê §4.M (banner, EXEMPT + ngày nghỉ linh hoạt đủ list/bù/form/xóa, phòng/nhóm, ca hôm nay, vị trí check-in/hiện tại, nhật ký, một nút chân → `Employee.dc.html`). Rail trong E đặt "Bảng điều khiển" `aria-current` vì `/employees/[id]` thuộc mảng DB (hôm nay nav không highlight — ghi nhận).
9. **Trang nhân viên**: thanh trượt `<input type="range">` điều khiển thật giờ phát lại, polyline đã đi, marker chuyển động và thông báo hố 08:40–09:10; "Chi tiết GPS" mở drawer phải (chi tiết điểm + tổng quan DB-337). Bảng tọa độ cố ý chỉ 5 dòng mẫu + phụ đề "Đang đồng bộ..." kẹt và nút "Tải thêm" disabled để thấy DB-360.
10. **Mobile**: bản đồ 300 px → KPI 2×2 → panel 3 tab → cảnh báo; sheet đáy cho nhân viên, bảng cảnh báo, ảnh; thanh tab dưới Bảng điều khiển · Công & Lương · Kế toán · Đơn nghỉ phép · Thêm (SUPER_ADMIN). Bộ chuyển engine và công cụ vẽ geofence chỉ ở desktop (ghi chú trên màn).
11. Dữ liệu mẫu: 7 nhân viên (1 admin để minh họa DB-040/077), 2 geofence active + 1 inactive trong select, 7 hoạt động, 3 dòng nhật ký.

## Không thể hiện được + lý do

- **Escape / focus trap / bấm nền đóng** cho modal và drawer (DB-079, DB-220, DB-241): runtime `.dc` chỉ có `onClick`/`onChange`, không có listener bàn phím; ghi `ĐỀ XUẤT` chuẩn `SH-SUP`.
- **Chuyển động** (DB-017, 044, 045, 046, 082, 236, ScrambleText DB-030, pulse marker DB-181, tween DB-193/L15): không có animation trong bản mẫu.
- **WebGL / canvas 3D** (DB-032, 034, 037, 035 watchdog, 036 overlay chào): thay bằng SVG tĩnh; overlay "Chào mừng" thuộc `SH-GFX` (Shell).
- **Tile bản đồ thật, fit/flyTo, invalidateSize, đổi style MapLibre** (DB-170, 176–178, 191, 197, 199, 350, 353, 355): placeholder; chuyển lớp/engine chỉ đổi trạng thái nút và chú thích.
- **Leaflet-Draw tương tác vẽ** (DB-212/213): chỉ nút và chú thích; không vẽ được đa giác động.
- **Pull-to-refresh cảm ứng** (DB-120): chỉ dòng chữ 3 trạng thái trên mobile.
- **Bước 1000 ms của thanh trượt** (DB-335): mô phỏng bằng 1 % (103 phút tuyến mẫu ≈ 62 s/bước).
- **Bố cục mobile <768 px của `/employees/[id]`** (DB-320): không có artboard mobile đăng ký cho trang nhân viên; chỉ có E desktop (fluid).
- **Socket, cache, poll, đồng hồ riêng tư, quy tắc hợp nhất trạng thái, bộ đếm server, cấu hình build** (toàn bộ hàng "hạ tầng — không vẽ"): logic, không có bề mặt UI; giữ nguyên theo nguyên tắc 2 TARGET-IA.
- **Dark mode** (DB-321): token đã thống nhất từ Shell nhưng artboard chỉ vẽ sáng.
- **DB-H01/H02** (thành phần chết `DashboardAnalyticsSection`, `BentoChart`): vị trí đề xuất là `HR-RP` (mảng 04), không vẽ trong mảng này.
- **Upload avatar** (DB-341) nằm trong modal "Hồ Sơ Nhân Sự" của trang `/employees/[id]` (E) đúng theo kiểm kê; drawer dashboard (`EmployeeDetailModal`, DB-220…236) hôm nay không có upload avatar nên không thêm vào D/M.
