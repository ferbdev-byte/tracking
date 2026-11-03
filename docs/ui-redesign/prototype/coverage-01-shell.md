# Coverage 01 — Khung chung, đăng nhập, trợ giúp, thư viện ảnh (prefix `SH`)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/01-shell-login-help.md` (192 dòng). Artboard: `designs/fieldpulse-accounting-screens/project/{Shell, ShellDialogs, ShellMobile, Login, LoginMobile, Help, Gallery}.dc.html`.

- **Phủ:** 192 / 192 ID (156 ID có điều khiển/vùng vẽ, mỗi ID một hàng; 36 ID hạ tầng gom ở hàng cuối bảng, có ghi rõ).
- Ký hiệu: ĐANG HỎNG = `<span class="mk broken">`, ĐỀ XUẤT = `mk new`, ? = `mk ask`, THEO QUYỀN = `mk role` hoặc role switcher. "Seg trạng thái" = `role="group" aria-label="Trạng thái (bản mẫu)"`.
- Role switcher 5 vai trò có ở: Shell, ShellDialogs, ShellMobile, Help, Gallery. Login/LoginMobile không có vai trò (trang public) → seg trạng thái thay thế.

## Bảng phủ

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| SH-004 | ShellDialogs | Lớp "Toast + Hoàn tác" › vùng `aria-label="Thông báo hệ thống"`; thẻ "Quy tắc toast" ghi chữ ký `showToast(message, type, title?, actionLabel?, onAction?)`, mới nhất lên đầu | GIỮ NGUYÊN |
| SH-005 | ShellDialogs | 4 toast: success (`role=status`, "Thành công"), error (`role=alert`, "Đã xảy ra lỗi"), info ("Thông báo"), loading ("Đang xử lý...") | GIỮ NGUYÊN |
| SH-006 | ShellDialogs | Thanh đếm ngược `.bar` chỉ trên toast đầu; thẻ quy tắc: 4500 ms, loading không tự đóng, tạm dừng khi hover/focus | GIỮ NGUYÊN |
| SH-007 | ShellDialogs | Thẻ quy tắc: "vuốt ngang > 90 px để đóng" | GIỮ NGUYÊN — cử chỉ không vẽ được tĩnh |
| SH-008 | ShellDialogs | Toast lỗi có nút hành động "Thử lại" (actionLabel) | GIỮ NGUYÊN |
| SH-009 | ShellDialogs | Mỗi toast có nút `aria-label="Đóng thông báo"` | GIỮ NGUYÊN |
| SH-010 | ShellDialogs | Xếp chồng đúng 4 toast; thẻ quy tắc: hover/focus mở rộng cách 76 px | GIỮ NGUYÊN |
| SH-011 | ShellDialogs | Undo snackbar `role=status`: thông điệp + nút `aria-label="Hoàn tác thao tác"` có vòng đếm ngược SVG; ghi "5 s rồi thực hiện; trigger mới thực hiện cái cũ ngay" | GIỮ NGUYÊN; `useUndoAction` chưa có consumer (SH-C24) ghi ở mục quyết định |
| SH-015 | ShellMobile | Seg trạng thái "Không quyền" › thẻ "Trang này yêu cầu quyền nhà phát triển đã xác minh." + "Về Bảng điều khiển" | ẨN THEO QUYỀN; áp cho Dev/Hệ thống/Phiên (artboard mảng 06) |
| SH-017 | ShellDialogs; ShellMobile | Lớp "Overlay chào · 3D · Lỗi" › thẻ "Đang xác thực..." (spinner); ShellMobile seg "Đang tải" | GIỮ NGUYÊN |
| SH-018 | Shell; ShellMobile | Khung desktop (rail + header + main + ngăn thông báo); khung mobile (header + main padding đáy 96 px + tab bar) | GIỮ NGUYÊN; WelcomeOverlay và palette vẽ ở ShellDialogs |
| SH-019 | ShellMobile | Ghi chú trong "Vùng nội dung trang": nền sáng theo con trỏ chỉ desktop, tắt ở tier low/off | GIỮ NGUYÊN — hiệu ứng không vẽ (SH-GFX) |
| SH-020 | — (ghi chú) | Phản hồi nhấn scale 0.975 là hành vi runtime; ghi ở mục quyết định | GIỮ NGUYÊN — không vẽ tĩnh được |
| SH-027 | ShellDialogs; Shell | Dialog Thiết bị & phiên › ghi "Thu hồi 'Máy này' = đăng xuất và chuyển về /login"; Shell menu tài khoản ghi "'Đăng xuất' ở đây là đường duy nhất thu hồi phiên máy chủ" | GIỮ NGUYÊN |
| SH-030 | Login; LoginMobile | Trang không rail/header; nền tối gradient + địa cầu vẽ tĩnh; thẻ form `.card` | GIỮ NGUYÊN; thẻ chuyển nền sáng theo Calm Enterprise (xem quyết định) |
| SH-031 | Login; LoginMobile | `<label for="login-user">Tên đăng nhập</label>` + `?`; input `placeholder="username" autocomplete="username" required`; ghi chú "máy chủ chấp nhận cả mã nhân viên" | CẦN LÀM RÕ (SH-C09) |
| SH-032 | Login; LoginMobile | `<label for="login-pass">Mật khẩu</label>`; `<input type=password placeholder="••••••••" autocomplete="current-password">`; ghi chú glyph 120 ms giữ nguyên (SH-GFX) | GIỮ NGUYÊN |
| SH-033 | Login; LoginMobile | Nút mắt `aria-label` "Hiện mật khẩu"/"Ẩn mật khẩu", `aria-pressed`, đổi `type` text/password khi bấm | GIỮ NGUYÊN; lật 3D không vẽ |
| SH-034 | Login; LoginMobile | Checkbox "Ghi nhớ đăng nhập" mặc định checked; dòng phụ đổi theo trạng thái (localStorage / sessionStorage) | GIỮ NGUYÊN |
| SH-035 | Login; LoginMobile | Nút submit 3 trạng thái "Đăng nhập" → "Đang đăng nhập..." (disabled, spinner) → "Xác thực thành công" (disabled); ghi "Enter gửi form; noValidate; giới hạn 10 lần / 15 phút" | GIỮ NGUYÊN |
| SH-036 | Login; LoginMobile | Seg "Lỗi" › banner `role=alert` "Invalid username or password" + liệt kê các chuỗi nguyên văn khác và "Đăng nhập thất bại"; seg "Trống (400)" › "Vui lòng nhập tên đăng nhập" | GIỮ NGUYÊN |
| SH-037 | Login; LoginMobile | Seg "Lỗi mạng" › banner "Không thể kết nối đến máy chủ" (+ "cả khi proxy trả HTML") | GIỮ NGUYÊN |
| SH-038 | Login; LoginMobile | Khi lỗi: viền input đỏ `.inp.err`, viền thẻ đỏ (thay rung 600 ms), cung địa cầu đỏ `.globe.err` | GIỮ NGUYÊN — rung là animation, vẽ tĩnh |
| SH-039 | Login; LoginMobile | Seg "Thành công" › nút xanh "Xác thực thành công", dòng "Token đã lưu; chuyển về Bảng điều khiển sau 750 ms", địa cầu `.globe.ok` | GIỮ NGUYÊN — warp camera không vẽ |
| SH-040 | Login; LoginMobile | Seg "Vai trò bị từ chối" › banner "Bạn không có quyền truy cập FieldPulse Admin" + `?` + ghi "máy chủ đã cấp token và phiên (phiên mồ côi)" | CẦN LÀM RÕ (SH-C10) |
| SH-041 | Login; LoginMobile | `.globe` role=img "Địa cầu 3D (vẽ tĩnh)" phản ứng lỗi/thành công qua class; ghi chú tier Tắt/không WebGL → gradient tĩnh, dừng khi ẩn tab | GIỮ NGUYÊN — hiệu ứng giữ nguyên (SH-GFX) |
| SH-042 | Login | Ô logo "FP" + nhãn `fx` "logo nghiêng theo con trỏ" | GIỮ NGUYÊN — trang trí, vẽ tĩnh |
| SH-043 | Login; LoginMobile | Chữ "FieldPulse", "ADMIN COMMAND CENTER"; panel phải (Login): pill "VỆ TINH ĐỊA CẦU HOẠT ĐỘNG" + `?` + câu "Hệ thống giám sát nhân sự & ca làm việc thời gian thực."; LoginMobile ghi panel chỉ từ lg+ | CẦN LÀM RÕ (SH-C18) |
| SH-044 | Login; LoginMobile | Footer "FieldPulse Admin · Chỉ dành cho Quản trị viên" | GIỮ NGUYÊN |
| SH-045 | Login; LoginMobile | Nhãn `fx` đầu trang "scramble chữ, tia lửa… hiệu ứng giữ nguyên (SH-GFX)" | GIỮ NGUYÊN — không vẽ tĩnh được |
| SH-046 | Login; LoginMobile | Cùng nhãn `fx` ("stagger") | GIỮ NGUYÊN — không vẽ tĩnh được |
| SH-047 | Login; LoginMobile | Khối cuối form: dòng "Luồng vắng mặt (đã xác minh)…" + `?`; dòng "Backend có sẵn… đề xuất 'Hồ sơ & mật khẩu' / bước điều khoản" + ĐỀ XUẤT; seg "Điều khoản (đề xuất)" vẽ thẻ chấp nhận điều khoản phiên bản 2026-10-25.1 | CẦN LÀM RÕ (SH-C07/C08); chỗ đề xuất theo SH-H17 |
| SH-050 | Shell (và mọi PAGE) | `<header class="top">` dính, min-height 64 | GIỮ NGUYÊN |
| SH-051 | ShellMobile | Header › `<a title="Về Trang chủ" aria-label="Về Trang chủ">` icon nhà → DashboardMobile | GIỮ NGUYÊN |
| SH-052 | Shell; Help; Gallery; ShellMobile | Nhãn "Không gian làm việc" + `<h1>` theo bảng §3.6 ("Bảng điều khiển", "Hướng dẫn", "Thư viện ảnh", mobile "Công & Lương") | GIỮ NGUYÊN; không breadcrumb |
| SH-053 | Shell; ShellDialogs; Help; Gallery | Nút "Tìm kiếm nhanh..." + chip "Ctrl K", `title="Tìm kiếm nhanh hoặc gõ lệnh (Ctrl+K)"`; ở ShellDialogs bấm mở lớp Bảng lệnh | GIỮ NGUYÊN |
| SH-054 | ShellMobile | Header › nút icon `aria-label="Mở tìm kiếm nhanh"` → ShellDialogs | GIỮ NGUYÊN |
| SH-055 | Shell; ShellDialogs; Help; Gallery | Icon EKG `title="Hệ thống Real-time đang hoạt động"` + `?` | CẦN LÀM RÕ (SH-C18) — không gắn isConnected |
| SH-056 | Shell; ShellMobile | Nút chuông (xem SH-130) | GIỮ NGUYÊN |
| SH-057 | Shell; ShellMobile | Nút `aria-label="Menu tài khoản" aria-haspopup aria-expanded`; avatar đổi màu theo vai trò (SUPER_ADMIN vàng, IT tím, khác xanh) + `title` mô tả icon hôm nay; username + role | GIỮ NGUYÊN — ảnh `admin-icon.png`/`dev-icon.png` thay bằng ô màu |
| SH-058 | Shell; ShellDialogs; ShellMobile; Help; Gallery | Menu › "Cài đặt hệ thống" + `?`; ShellDialogs bấm mở lớp Modal Cài đặt | CẦN LÀM RÕ (SH-C03) |
| SH-059 | Shell; ShellDialogs; ShellMobile; Help; Gallery | Menu › "Hỗ trợ & Tài liệu"; ShellDialogs mở lớp Modal Hỗ trợ | GIỮ NGUYÊN |
| SH-060 | Shell; ShellDialogs; ShellMobile; Help; Gallery | Menu › "Thiết bị & phiên đăng nhập"; ShellDialogs mở lớp dialog phiên | GIỮ NGUYÊN |
| SH-061 | Shell; ShellDialogs; ShellMobile; Help; Gallery | Menu › "Đăng xuất" (đỏ); Shell ghi "đường duy nhất thu hồi phiên máy chủ" | GIỮ NGUYÊN |
| SH-062 | Shell | Menu › dòng cuối "Đóng bằng Esc hoặc nhấn ngoài" | GIỮ NGUYÊN — hành vi runtime, ghi chú |
| SH-070 | Shell và mọi PAGE | `<nav class="rail" aria-label="Điều hướng chính">`, 232 px / thu gọn 76 px | GIỮ NGUYÊN; aria-label rút gọn so với hôm nay (ghi ở quyết định) |
| SH-071 | Shell và mọi PAGE | Link "FP FieldPulse" `aria-label="FieldPulse, về Bảng điều khiển"` → Dashboard | GIỮ NGUYÊN |
| SH-072 | Shell và mọi PAGE | Danh sách `items` theo nhóm Hiện trường / Tài chính / Nhân sự / Tổ chức / Hệ thống / Nhà phát triển, lọc theo role switcher; `aria-current="page"` cho mục hiện tại | ĐỔI CHỖ theo TARGET-IA §3; mảng vai trò giữ nguyên NAV_ITEMS |
| SH-073 | Shell và mọi PAGE | Mục "Đơn nghỉ phép" › chip `aria-label="3 đơn nghỉ phép chờ duyệt"` (chỉ SUPER_ADMIN/ADMIN) | GIỮ NGUYÊN; poll 60 s là hạ tầng |
| SH-074 | Shell (sửa); ShellDialogs; Help; Gallery | Mọi link rail có `title="{{n.label}}"` → tooltip khi thu gọn | GIỮ NGUYÊN |
| SH-075 | Shell và mọi PAGE | Nút "Thu gọn" `aria-expanded` + `aria-label` "Thu gọn menu điều hướng"/"Mở rộng menu điều hướng"; prop `collapsed` | GIỮ NGUYÊN; lưu `fp_siderail_expanded` là hạ tầng |
| SH-076 | Shell; ShellDialogs | Chân rail › nút "3D: {Cao}" `aria-haspopup="menu" title="Hiệu ứng 3D: …"` + `?`; ở ShellDialogs bấm mở lớp popover 3D | CẦN LÀM RÕ (SH-C29) |
| SH-077 | Shell và mọi PAGE | Chân rail › avatar, username, role, nút "Đăng xuất" `aria-label="Đăng xuất (không thu hồi phiên máy chủ)"` + `?` | CẦN LÀM RÕ (SH-C11) |
| SH-078 | ShellMobile | `<nav role="tablist" aria-label="Điều hướng dưới cùng thiết bị di động">` 4 tab đầu theo vai trò (SA: BĐK/Kế toán/Công & Lương/Đơn nghỉ phép; AD: …/Báo cáo; AC: …/Thư viện ảnh; IT: …/Nhật ký/Thư viện ảnh; IT+dev giống IT, Dev vào "Thêm") | ĐỔI CHỖ theo TARGET-IA §3 |
| SH-079 | ShellMobile | Tab "Đơn nghỉ phép" › badge `aria-label="3 đơn nghỉ phép chờ duyệt"` | GIỮ NGUYÊN; dedupe poll là hạ tầng |
| SH-080 | ShellMobile | Nút tab "Thêm" `aria-haspopup="dialog" aria-expanded`; chỉ render khi > 4 mục (ACCOUNTANT: không có, dòng tóm tắt ghi "Đăng xuất chỉ còn ở menu tài khoản") | GIỮ NGUYÊN |
| SH-081 | ShellMobile | Sheet `role=dialog aria-modal aria-label="Danh mục chức năng mở rộng"`: tay cầm, tiêu đề "Chức năng khác", X `aria-label="Đóng bảng chức năng"`, lưới 3 cột mục phụ, ghi "chạm nền đóng, không Esc" | GIỮ NGUYÊN |
| SH-082 | ShellMobile | Sheet › nút "Đăng xuất" đỏ `aria-label="Đăng xuất (không thu hồi phiên máy chủ)"` + `?` | CẦN LÀM RÕ (SH-C11) |
| SH-100 | ShellDialogs | Thẻ "Ghi chú bảng lệnh": Ctrl+K/Cmd+K, Esc, sự kiện `open-command-palette`, reset ô tìm; nút tìm kiếm header mở lớp | GIỮ NGUYÊN — phím tắt là runtime |
| SH-101 | ShellDialogs | `role=dialog aria-label="Thanh tìm kiếm và điều hướng nhanh"`; input `placeholder="Tìm chức năng, nhân viên hoặc hành động... (Esc để đóng)"`; badge `.kbd` ESC; lớp phủ `.stage` | GIỮ NGUYÊN |
| SH-102 | ShellDialogs | Mục đầu `aria-selected="true"`; footer "↑ ↓ Chọn mục · ↵ Mở · Esc Đóng" + "FieldPulse Quick Command" | GIỮ NGUYÊN |
| SH-103 | ShellDialogs | Seg "Trống" hoặc gõ chuỗi lạ → "Không tìm thấy kết quả phù hợp cho "{q}"" | GIỮ NGUYÊN |
| SH-104 | ShellDialogs | Ô tìm lọc thật trên title+sub+keywords (không dấu `sang`, `toi`, `lam moi`, `thong bao`, `dang xuat`); ghi chú ở thẻ | GIỮ NGUYÊN |
| SH-105 | ShellDialogs | Nhóm "Điều hướng trang" › "Bảng điều khiển" (sub: Tổng quan giám sát GPS và chấm công) → Dashboard | GIỮ NGUYÊN |
| SH-106 | ShellDialogs | "Công & Lương" (sub: Bảng công tháng, cần kiểm tra và phát hành lương) → Timesheets | GIỮ NGUYÊN |
| SH-107 | ShellDialogs | "Không gian Kế toán" → Main; chỉ hiện với ACCOUNTANT/SUPER_ADMIN (role switcher) | ẨN THEO QUYỀN |
| SH-108 | ShellDialogs | "Đơn nghỉ phép" → Leaves; SUPER_ADMIN/ADMIN (MANAGER không đăng nhập được) | ẨN THEO QUYỀN |
| SH-109 | ShellDialogs | "Báo cáo" → Reports; SUPER_ADMIN/ADMIN | ẨN THEO QUYỀN |
| SH-110 | ShellDialogs | "Phòng ban & Đội nhóm" → Organization; SUPER_ADMIN/ADMIN | ẨN THEO QUYỀN |
| SH-111 | ShellDialogs | "Tài khoản" → Accounts; SUPER_ADMIN/ADMIN | ẨN THEO QUYỀN |
| SH-112 | ShellDialogs | "Nhật ký hệ thống" → AuditLog; IT/SUPER_ADMIN/ADMIN | ẨN THEO QUYỀN; nhãn khác rail ("Nhật ký") giữ nguyên |
| SH-113 | ShellDialogs | "Dev" → Dev; chỉ IT + developer | ẨN THEO QUYỀN |
| SH-114 | ShellDialogs | "Hệ thống" → SystemHealth; IT + developer | ẨN THEO QUYỀN |
| SH-115 | ShellDialogs | "Phiên đăng nhập" → Sessions; IT + developer | ẨN THEO QUYỀN |
| SH-116 | ShellDialogs | "Thư viện ảnh" → Gallery; mọi vai trò | GIỮ NGUYÊN |
| SH-117 | ShellDialogs | "Hướng dẫn sử dụng" → Help; SUPER_ADMIN/IT | ẨN THEO QUYỀN |
| SH-118 | ShellDialogs | Nhóm "Nhân viên hiện trường" + ĐANG HỎNG; 3 lệnh mẫu "Tên (MÃ)" / "Phòng ban: …" / "Xem vị trí & lịch sử nhân viên"; dòng ghi "GET /api/v1/employees 404 bị nuốt; ý định mở DB-DRW, tối đa 10"; seg "Đang tải" → khung xương | ĐANG HỎNG (SH-C06) |
| SH-119 | ShellDialogs | Nhóm "Hành động an toàn" › "Đổi giao diện Sáng / Tối" + ĐANG HỎNG | ĐANG HỎNG (SH-C17) |
| SH-120 | ShellDialogs | "Làm mới dữ liệu" + ĐANG HỎNG | ĐANG HỎNG (SH-C05) |
| SH-121 | ShellDialogs | "Xem thông báo mới" + ĐANG HỎNG | ĐANG HỎNG (SH-C04) |
| SH-122 | ShellDialogs | "Đăng xuất tài khoản" + `?`; thẻ ghi "chỉ xoá token cục bộ, không xác nhận" | CẦN LÀM RÕ (SH-C11) |
| SH-130 | Shell; ShellMobile | Nút chuông `aria-label="Trung tâm thông báo, {n} chưa đọc" aria-expanded`, badge đỏ; bấm mở ngăn | GIỮ NGUYÊN; chấm nhấp nháy vẽ tĩnh |
| SH-134 | Shell; ShellMobile | Hàng "Đơn phép" (Cần xử lý) "Nguyễn Văn A (mẫu) nộp đơn xin phép", nút "Xem đơn" → Leaves; chỉ SUPER_ADMIN/ADMIN/IT | ẨN THEO QUYỀN |
| SH-135 | Shell; ShellMobile | Hàng "Báo cáo" (Hoạt động) "… đã nộp báo cáo ngày", "Đọc báo cáo" → Reports + `?` | CẦN LÀM RÕ (SH-C13) |
| SH-136 | Shell; ShellMobile | Hàng "Mất tín hiệu" (Hệ thống) chỉ với IT + `?` | CẦN LÀM RÕ (SH-C19) |
| SH-137 | Shell; ShellMobile | Hàng "Ngoài vùng" (Hoạt động) chỉ SUPER_ADMIN/IT; mô tả "ADMIN thiếu system.manage nên không có loại này" | ẨN THEO QUYỀN; thêm ĐANG HỎNG vì đích `/?employee=` (SH-152) |
| SH-138 | Shell; ShellMobile | Hàng "Chưa chốt ca" (Cần xử lý) "Kiểm tra ca" | GIỮ NGUYÊN; ĐANG HỎNG của SH-152 |
| SH-139 | Shell; ShellMobile | Hàng "Tăng ca" (Hoạt động) "3 nhân viên đang làm sau 17:30" | GIỮ NGUYÊN; ĐANG HỎNG của SH-152 |
| SH-140 | Shell; ShellMobile | Hàng "Công & Lương" "Kỳ lương tháng 10 đã phát hành · WEB_PAYROLL_PUBLISHED", nút "Mở kỳ lương"/"Mở kỳ công/lương" → PayrollDetail | GIỮ NGUYÊN |
| SH-141 | Shell; ShellMobile; Help | Hàng "Hệ thống" "Bảo trì máy chủ…" → Help#notifications + ĐANG HỎNG; Help › trang từ chối ghi rõ liên kết dẫn tới | ĐANG HỎNG (SH-C12) |
| SH-143 | Shell; ShellMobile | `<aside class="panel" role=dialog aria-modal aria-label="Trung tâm thông báo">` min(540px,100%); tiêu đề, chip "{n} chưa đọc", X `aria-label="Đóng trung tâm thông báo"`; mobile toàn màn `.full` | GIỮ NGUYÊN; Esc/backdrop/focus trả về chuông là runtime |
| SH-144 | Shell; ShellMobile | Nút "Làm mới" `title="Làm mới dữ liệu"` | GIỮ NGUYÊN; xoay khi tải không vẽ |
| SH-145 | Shell; ShellMobile | Tablist "Thông báo" / "Hệ thống · Cập nhật" + chip `v2.5.0` | GIỮ NGUYÊN |
| SH-146 | Shell; ShellMobile | 4 `.tile` "Cần xử lý / Công & Lương / Hoạt động / Hệ thống" đếm trên cả feed, `aria-pressed` bật/tắt lọc | GIỮ NGUYÊN |
| SH-147 | Shell; ShellMobile | Nút "Tất cả nhóm" (Shell) / "Xem tất cả nhóm" (mobile); checkbox "Chỉ chưa đọc" | GIỮ NGUYÊN |
| SH-148 | Shell (sửa); ShellMobile | Dòng `role=status` "Đã đọc không đồng nghĩa đã xử lý. Kiểm tra lúc 09:42:10." / "Đang kiểm tra nguồn dữ liệu…" (seg Đang tải) | GIỮ NGUYÊN |
| SH-149 | Shell (sửa) | Seg "Trạng thái ngăn" › Lỗi: banner `role=alert` "Một số nguồn chưa tải được…" + liệt kê 3 thông điệp còn lại | GIỮ NGUYÊN |
| SH-150 | Shell (sửa); ShellMobile | Seg Đang tải: "Đang kiểm tra thông báo mới..." + khung xương; Trống: "Không có thông báo trong phạm vi đang xem." + gợi ý | GIỮ NGUYÊN |
| SH-151 | Shell (sửa); ShellMobile | Hàng: chấm chưa đọc, tiêu đề đậm, chip loại, mô tả, giờ tương đối với `title` giờ tuyệt đối, nhãn hành động; hàng đã đọc opacity .85 | GIỮ NGUYÊN; icon severity thay bằng tông chip |
| SH-152 | Shell (sửa); ShellMobile | Hàng tới `/?employee=` (Chưa chốt ca, Ngoài vùng, Tăng ca) gắn ĐANG HỎNG; `aria-label` nút hành động ghi "đánh dấu đã đọc khi mở" | ĐANG HỎNG (SH-C15) |
| SH-153 | Shell (sửa); ShellMobile | Footer ngăn › "Đã đọc các mục đang xem" (disabled khi không có mục chưa đọc đang hiện / đang tải / lỗi); ghi "Chỉ mục đang lọc; không xoá, không hoàn tác" | GIỮ NGUYÊN |
| SH-154 | Shell (sửa); ShellMobile | Footer › "{visible}/{total} mục đã tải" | GIỮ NGUYÊN |
| SH-155 | Shell (sửa) | Tab "Hệ thống · Cập nhật" › 9 mục: chip phiên bản, "Mới nhất", loại (Tính năng mới / Sửa lỗi / Cải tiến / Bảo mật), ngày, tiêu đề, mô tả; footer "Lịch sử cập nhật hệ thống FieldPulse"; 3 mục 2.5.0 | GIỮ NGUYÊN — nội dung mẫu, thật lấy từ SYSTEM_CHANGELOG |
| SH-170 | ShellDialogs | Lớp Modal Cài đặt: tiêu đề "Cài đặt hệ thống" + `?`; với ADMIN/ACCOUNTANT (hoặc seg Không có quyền) banner "không có system.manage: GET 403 → mặc định im lặng" | CẦN LÀM RÕ (SH-C03) |
| SH-171 | ShellDialogs | Footer › "Lưu thay đổi" + ĐANG HỎNG; seg Đang tải → "Đang lưu..." disabled; seg Lỗi → banner "alert('Lưu cài đặt thất bại') chỉ khi lỗi mạng; 403/500 không kiểm tra" | ĐANG HỎNG |
| SH-172 | ShellDialogs | Footer "Đóng", X header, dòng "Đóng bằng X, nền hoặc nút Đóng; không Esc, không hỏi thay đổi chưa lưu" | GIỮ NGUYÊN |
| SH-173 | ShellDialogs | Header modal › chip "Đồng bộ trực tiếp khi mở" + `?` (`title` socket settings:updated) | CẦN LÀM RÕ (SH-C28) |
| SH-174 | ShellDialogs | Tab Cơ bản › `<label for="set-company">Tên Công Ty / Tổ Chức</label>` + `?`, input "FieldPulse", ghi "chưa nơi nào đọc" | CẦN LÀM RÕ (SH-C02) |
| SH-175 | ShellDialogs | Tab Cơ bản › hàng "Múi giờ hệ thống" "Việt Nam (GMT+7 - Asia/Ho_Chi_Minh)", chip "Cố định nghiệp vụ", ghi chú quy tắc ca nguyên văn | GIỮ NGUYÊN |
| SH-176 | ShellDialogs | Tab Cơ bản › "Hiệu ứng 3D" radiogroup 4 lựa chọn + chip "Mức: …"/"Đã tắt" + ghi chú "*Tự động dừng render…"; cùng state `gfx` với popover rail | GỘP (một control, hai lối vào) |
| SH-177 | ShellDialogs | Tab Bản đồ & Geofence › switch `role=switch` "Bật cảnh báo Geofence Real-time" + `?` + mô tả nguyên văn + ghi "máy chủ phát vô điều kiện" | CẦN LÀM RÕ (SH-C02) |
| SH-178 | ShellDialogs | Tab Bản đồ › hàng "Provider Bản đồ tích hợp" chip "ArcGIS / OSM (Mặc định)" + `?` | CẦN LÀM RÕ (SH-C02) |
| SH-179 | ShellDialogs | Tab Thông báo › "Push Notifications (Expo Mobile)" chip "Tự động"/"Theo quyền thiết bị"; hàng vô hiệu "Email Báo Cáo Tuần" chip "Sắp ra mắt" switch disabled | GIỮ NGUYÊN |
| SH-180 | ShellDialogs | Tab Bảo mật & Phiên › vô hiệu "Bắt buộc Xác thực 2 Lớp (2FA)" "Sắp ra mắt"; "Đăng xuất hàng loạt (Force Logout All)" + `?` nút "Vô hiệu hóa" disabled + ghi copy lỗi thời; dialog phiên ghi tham chiếu chéo | CẦN LÀM RÕ (SH-C25) |
| SH-181 | ShellDialogs | Tab "Máy chủ" + THEO QUYỀN · developer (chỉ hiện khi role switcher = IT + developer): "Giám sát Máy chủ (Đo thật từ API)", chip poll 10 s, "Làm mới", thẻ CPU / RAM / Độ trễ Database ("PostgreSQL Kết nối tốt" + `?`), khối "Thông tin Tiến trình & Lịch trình" 6 dòng; seg Đang tải "Đang tải thông số máy chủ..."; seg Lỗi "Không thể lấy chỉ số máy chủ (yêu cầu quyền quản trị)." | ẨN THEO QUYỀN |
| SH-182 | ShellDialogs | Dải tab dọc `overflow-x:auto` (mobile cuộn ngang) | GIỮ NGUYÊN — mobile không vẽ riêng |
| SH-183 | ShellDialogs | `?` cạnh tiêu đề modal (ghi chung với SH-170); mục quyết định ghi "phải sửa thứ tự hook khi làm lại" | CẦN LÀM RÕ (SH-C01) |
| SH-200 | ShellDialogs | Lớp Modal Hỗ trợ: tiêu đề "Hỗ trợ & Tài liệu" / "Trung tâm trợ giúp FieldPulse", X, dòng "Đóng bằng X hoặc nền; không Esc" | GIỮ NGUYÊN |
| SH-201 | ShellDialogs | Thẻ `<a href="Help.dc.html">` "Tài liệu hướng dẫn nội bộ" + ĐANG HỎNG, mô tả nguyên văn, dòng phụ đổi theo vai trò ("sẽ rơi vào Không có quyền truy cập") | ĐANG HỎNG (SH-C12) |
| SH-202 | ShellDialogs | Thẻ "Hệ thống FieldPulse" "Phiên bản: v2.4.0 · Múi giờ: Asia/Ho_Chi_Minh" + `?` + "Changelog… là v2.5.0" | CẦN LÀM RÕ (SH-C14) |
| SH-203 | ShellDialogs | Thẻ `mailto:` "Kênh Hỗ trợ Kỹ thuật" + chip "theo env" + ghi "chỉ khi NEXT_PUBLIC_SUPPORT_EMAIL" | GIỮ NGUYÊN — vẽ ở trạng thái env có giá trị |
| SH-230 | ShellDialogs | Lớp dialog phiên: tiêu đề "Thiết bị & phiên đăng nhập", text giải thích nguyên văn; seg Đang tải "Đang xử lý…"; Lỗi "Chưa tải được phiên. Vui lòng thử lại."; Trống "Chưa có phiên được ghi nhận."; Không có quyền → 503 SESSION_FEATURE_DISABLED + `?`; nhãn thiết bị UA hoặc "Phiên cũ / thiết bị chưa xác định" | GIỮ NGUYÊN |
| SH-231 | ShellDialogs | Header dialog › "Tải lại", "Đóng" `aria-label="Đóng danh sách phiên"`; footer ghi "Esc đóng (dialog gốc)" | GIỮ NGUYÊN |
| SH-232 | ShellDialogs | Thẻ phiên `.ses`: nhãn (+ " · Máy này"), "Ghi nhận: dd/mm hh:mm", "Hoạt động gần nhất: …" (+ "máy chủ cập nhật mỗi 5 phút") | GIỮ NGUYÊN |
| SH-233 | ShellDialogs | Mỗi thẻ: "Đăng xuất phiên này" → hai nút "Hủy" / "Xác nhận đăng xuất phiên này" (state `revoke`); seg Lỗi thêm "Chưa xác nhận thu hồi. Tải lại để kiểm tra trước khi thử tiếp."; dòng "Thu hồi 'Máy này' = đăng xuất…" | GIỮ NGUYÊN |
| SH-240 | ShellDialogs | Lớp ConfirmModal: biến thể thường (icon, tiêu đề, X, "Hủy"/"Xác nhận") và destructive đỏ với ô `<label for="cfm-match">Nhập XOA để xác nhận</label>` — nút xác nhận chỉ bật khi khớp chính xác; thẻ ghi "nền và Esc không đóng; confirm chạy onConfirm rồi onCancel" | GIỮ NGUYÊN |
| SH-250 | Gallery | Seg "Modal ảnh" › "Ảnh Check-in (dùng chung)": tiêu đề "Ảnh Check-in", chip DB-PHOTO; seg Đang tải "Đang tải ảnh..."; Lỗi/Không có quyền → thẻ "Lỗi tải ảnh" với "Ảnh không khả dụng hoặc đã bị xóa." / "Bạn không có quyền xem ảnh này." + liệt kê thông điệp còn lại + "Thử tải lại"; X; ghi "không nền/Esc, không tải xuống" | GIỮ NGUYÊN — vị trí chính là DB-PHOTO (mảng 02); vẽ bản dùng chung ở đây |
| SH-251 | Gallery | Seg "Modal ảnh" › "Chứng thực 3 yếu tố": "Chứng thực Hiện trường 3 Yếu tố", "{tên} ({MÃ})", chip "Hợp lệ" + `?`; thẻ 1 GPS toạ độ, "Độ chính xác: ±12m", nút "Mở Google Maps ↗"; thẻ 2 Thời gian + chip "Đúng giờ" + `?`; thẻ 3 "Đã tải ảnh chụp"; ảnh ô giữ chỗ; ghi chú mã hoá nguyên văn; "Đóng"; X | CẦN LÀM RÕ (SH-C16); link Google Maps vẽ bằng nút (không link ngoài) |
| SH-260 | Gallery | Seg Đang tải › thẻ "Đang tải danh sách nhân viên…" ghi GET /admin/employees; seg Không có quyền › banner vai trò + `?`; roster trống ghi "không có thông điệp nào" + `?` | CẦN LÀM RÕ (SH-C20/C21) |
| SH-261 | Gallery | Aside "Thư viện ảnh hôm nay" / "Chọn nhân viên để xem ảnh"; `<input type=search aria-label="Tìm nhân viên" placeholder="Tìm nhân viên">` lọc thật; nút `.emp` avatar + tên + phòng ban/"Không phòng ban" + chevron; `aria-current` hàng đang chọn | GIỮ NGUYÊN |
| SH-262 | Gallery | Header chi tiết "Ngày hôm nay (03/11, theo ngày trình duyệt)" + `?`; ghi "tối đa 500, không phân trang, không chọn ngày" | CẦN LÀM RÕ (SH-C20) — không vẽ bộ chọn ngày vì chưa có |
| SH-263 | Gallery | Header chi tiết: tên, "Ngày hôm nay", chip "{n} ảnh", nút quay lại `aria-label="Quay lại danh sách (mobile)"` | GIỮ NGUYÊN |
| SH-264 | Gallery | Lưới `repeat(auto-fill,minmax(150px,1fr))` ô `.photo` icon camera + giờ `hh:mm:ss` + "ô giữ chỗ, không thumbnail"; bấm mở modal chứng thực | GIỮ NGUYÊN |
| SH-265 | Gallery | Modal chứng thực › dòng ảnh ghi "URL ký 60 s từ GET /files/checkins/<id>/url; ảnh /uploads/ qua route local không xác thực" + `?`; seg Lỗi › banner alert("Lỗi khi tải ảnh") | CẦN LÀM RÕ (SH-C22) |
| SH-266 | Gallery | Chưa chọn: "Chọn một nhân viên ở danh sách bên trái" + mô tả nguyên văn; seg Trống: "Chưa có ảnh chụp hôm nay" + mô tả; ghi "không lọc, không tải xuống, không xoá" | GIỮ NGUYÊN |
| SH-270 | Help | Seg Đang tải "Đang xác thực quyền truy cập..."; ADMIN/ACCOUNTANT (role switcher) hoặc seg Không có quyền → "Không có quyền truy cập", nêu SUPER_ADMIN và IT + vai trò hiện tại, nút "Quay lại Bảng điều khiển" | ẨN THEO QUYỀN |
| SH-271 | Help | "Hướng dẫn theo chức năng web" + chip "SUPER_ADMIN & IT" + phụ đề nguyên văn | GIỮ NGUYÊN |
| SH-272 | Help | `<input type=search placeholder="Tìm nội dung, thao tác...">` lọc thật; X `title="Xóa tìm kiếm"`; "Tìm thấy {n} mục khớp với từ khóa “{q}”" + "Xem tất cả"; seg Trống → "Không tìm thấy kết quả phù hợp" + "Xóa từ khóa tìm kiếm"; tìm mở rộng mọi chương | GIỮ NGUYÊN — không dấu là runtime |
| SH-273 | Help | Nút "In / Lưu PDF" `title="In ra giấy hoặc Lưu dưới dạng file PDF"`; thẻ nét đứt "Chỉ hiện khi in: TÀI LIỆU HƯỚNG DẪN QUẢN TRỊ VIÊN — FIELDPULSE · Ngày xuất bản" | GIỮ NGUYÊN — stylesheet in không vẽ |
| SH-274 | Help | Hàng "Mở nhanh:" các `<a aria-label="Mở chức năng từ hướng dẫn">Mở {chương} ↗</a>` cho chương có href + `?` (IT thấy link ngoài nav) | GIỮ NGUYÊN |
| SH-275 | Help | Aside dính "Các mục trên web" + chip "{n} mục"; mỗi chương: nút tên (`aria-current`) + nút chevron `aria-expanded`/`aria-label` "Mở rộng/Thu gọn …"; nút phần `.toc-sec`; chương đầu mở sẵn | GIỮ NGUYÊN — IntersectionObserver thay bằng state `active` |
| SH-276 | Help | Nút "Mục lục" chip "mobile" `aria-haspopup="dialog"` + `title` "Chỉ hiện dưới lg" | GIỮ NGUYÊN — drawer mobile không vẽ (không có artboard HelpMobile) |
| SH-277 | Help | `<section id="{chapterId}">`, `<div id="sec-{sectionId}">`; link "Deep link #notifications" → `Help.dc.html#notifications` | GIỮ NGUYÊN |
| SH-278 | Help | Header chương: ô icon, tiêu đề, "1 phần hướng dẫn", chip badge (chương Thư viện ảnh "Mọi vai trò"), nút "Mở {title} ↗" | GIỮ NGUYÊN; 11 chương đúng §6.3 |
| SH-279 | Help | Phần: tiêu đề, tóm tắt, "Các bước thực hiện:" thẻ `.step` đánh số, "Lưu ý:", "Cảnh báo:"; thẻ cuối ghi nhánh bảng/FAQ không tới được | GIỮ NGUYÊN |
| SH-280 | Help | Nút tròn dính góc dưới `title="Cuộn lên đầu trang"` | GIỮ NGUYÊN — ngưỡng 400 px là runtime |
| SH-281 | Help | Chương "Hệ thống", "Phiên đăng nhập" chỉ khi role switcher = IT / IT+dev, gắn THEO QUYỀN · IT; bắt đầu thu gọn | ẨN THEO QUYỀN |
| SH-282 | Help | 11 chương × 1 phần × 3 bước (nội dung mẫu rút gọn) | GIỮ NGUYÊN — chữ thật lấy từ WORKSPACE_HELP |
| SH-300 | ShellDialogs | Lớp "Overlay chào · 3D · Lỗi" › popover `role=menu aria-label="Hiệu ứng 3D"` radiogroup 4 lựa chọn với mô tả nguyên văn; cùng state với tab Cơ bản (chip "Đã tắt"/"Mức: …"); ghi bàn phím ↑/↓/Enter/Space/Esc, trả focus | GIỮ NGUYÊN |
| SH-301 | ShellDialogs | Popover 3D › dòng "Tự động: ≥ 8 lõi & 8 GB → Cao; ≥ 4 & 4 → Trung bình…; ép Tắt khi không WebGL / giảm chuyển động" | GIỮ NGUYÊN — logic, ghi chú |
| SH-302 | ShellDialogs; Login | Popover 3D › "canvas dừng khi ngoài màn hình hoặc ẩn tab"; Login panel phải ghi fallback gradient | GIỮ NGUYÊN — ghi chú |
| SH-303 | ShellDialogs | Overlay chào tối: "Chào mừng, vongoccuong", "Khởi tạo Trung tâm Chỉ huy FieldPulse · Sẵn sàng", "[Nhấn phím bất kỳ hoặc chạm để bỏ qua]", dòng sessionStorage + `?` | CẦN LÀM RÕ (SH-C23) |
| SH-304 | ShellDialogs; ShellMobile; Help | Thẻ `role=alert` "Đã xảy ra sự cố hiển thị" + `?`, mô tả nguyên văn, khối thông điệp thô + "Digest:", "Thử tải lại", "Về Trang chủ" | CẦN LÀM RÕ (SH-C27) |
| SH-H06 | Help | Thẻ cuối nội dung: "ADMIN_GUIDE_DATA (16 chương, FAQ, thuật ngữ) không còn render — giữ / khôi phục / bỏ?" + `?` | CẦN LÀM RÕ (SH-C12) |
| SH-H17 | Shell (sửa); ShellDialogs; ShellMobile; Help; Gallery; Login; LoginMobile | Menu tài khoản › mục mới "Hồ sơ & mật khẩu" + ĐỀ XUẤT (đổi mật khẩu / hồ sơ / avatar); Login › seg "Điều khoản (đề xuất)" thẻ chấp nhận điều khoản 2026-10-25.1 + ĐỀ XUẤT | CHƯA CÓ UI |
| SH-C30 | ShellDialogs | Lớp "Overlay chào · 3D · Lỗi" › thẻ lỗi ghi "chưa có not-found / loading / global-error trong shell" + `?` | CẦN LÀM RÕ |
| **Hạ tầng — không vẽ** | — | SH-001 (layout gốc), SH-002 (metadata), SH-003 (thứ tự provider), SH-012 (SocketProvider), SH-013 (DeveloperAccessProvider / heartbeat 60 s), SH-014 (devFetch), SH-016 (cổng route client), SH-021 (setToken), SH-022 (removeToken), SH-023 (isAuthenticated — `?` của nó hiện chung với SH-040 ở Login), SH-024 (authFetch 401), SH-025 (getUserInfo), SH-026 (helper quyền), SH-028 (AuthGuard không mount — GỘP), SH-083 (Sidebar.tsx không mount — GỘP), SH-131 (ghép feed 5 nguồn), SH-132 (nhịp 60 s / refocus), SH-133 (kích hoạt socket), SH-142 (định hình feed, cap 100, ẩn ngoài khung GPS), SH-290 / SH-291 / SH-292 / SH-293 (GuidePanel + errorCatalog — vẽ trong artboard Kế toán của mảng 03 tại KT-TQ / KT-HS), SH-305 (WebPerformance không mount — ĐANG HỎNG, giữ file), SH-306 (operationalCache), SH-307 (useVisibilityInterval), SH-308 (đồng hồ riêng tư GPS), SH-309 (next.config), SH-H04 (LucianNotificationBell không mount — GỘP), SH-H05 (data/changelog.ts không dùng — GỘP), SH-H12 (listener không có nơi phát — ĐANG HỎNG), SH-H13 (fallback loại lạ → kiểu DAILY_REPORT), SH-H15 (env NEXT_PUBLIC_*: thẻ mail đã vẽ ở SH-203), SH-H16 (cờ server: ghi ở dialog phiên 503 và ghi chú Gallery), SH-H18 (khoá storage), SH-H19 (shell không xử lý query/hash) | 36 ID; trạng thái bảo toàn giữ đúng ma trận; không có điều khiển để vẽ |

## Quyết định thiết kế / giả định

1. **ShellDialogs** gom 7 lớp phủ dùng chung vào một artboard, chuyển bằng seg "Lớp đang xem (bản mẫu)"; các lối vào thật (nút tìm kiếm header, menu tài khoản, nút "3D" chân rail) cũng chuyển lớp để thấy đường đi. Seg trạng thái dùng chung cho mọi lớp; lớp nào không có trạng thái tương ứng thì ghi rõ (ví dụ bảng lệnh không có trạng thái lỗi).
2. **Thứ tự rail / tab bar** theo TARGET-IA §3 (Kế toán lên trước Công & Lương; Dev / Hệ thống / Phiên cuối). Mảng vai trò giữ nguyên NAV_ITEMS; MANAGER/EMPLOYEE không có trong switcher vì bị chặn ở đăng nhập. Hệ quả mobile: IT+developer có Dev trong "Thêm" (SH-078 ĐỔI CHỖ).
3. **Bảng lệnh** giữ thứ tự lệnh hôm nay (không đổi theo rail) vì ma trận ghi GIỮ NGUYÊN cho từng lệnh.
4. **Login** giữ bố cục thẻ + nền tối + panel phải; thẻ form đổi sang nền sáng theo hệ Calm Enterprise (nền trang vẫn tối để giữ chỗ địa cầu). Mọi hiệu ứng 3D / chuyển động vẽ tĩnh với nhãn "hiệu ứng giữ nguyên (SH-GFX)".
5. **Luồng vắng mặt (SH-047, SH-H17):** không vẽ "Quên mật khẩu" / SSO / đăng ký vì backend không có; chỉ đề xuất hai chỗ có endpoint sẵn: mục "Hồ sơ & mật khẩu" trong menu tài khoản (mọi artboard có header) và bước chấp nhận điều khoản sau đăng nhập (seg "Điều khoản (đề xuất)" ở Login/LoginMobile, chỉ nếu SH-C07 = có).
6. **Gallery:** không vẽ bộ lọc ngày / phân trang / tải xuống / xoá vì hôm nay không có (SH-262, SH-266); chỗ "Ngày hôm nay" gắn `?` để chủ sản phẩm quyết định (SH-C20). Modal "Ảnh Check-in" (SH-250, vị trí chính DB-PHOTO) vẽ thêm bản dùng chung ở đây để mảng 01 tự phủ ID.
7. **Help:** nội dung 11 chương là bản rút gọn 3 bước / chương; chữ thật lấy từ `WORKSPACE_HELP`. Chương itOnly chỉ hiện với IT (không SUPER_ADMIN) đúng SH-281; "Mục lục" mobile chỉ vẽ nút vì không có artboard HelpMobile đăng ký.
8. **Shell.dc.html** chỉ bổ sung: `title` tooltip rail (SH-074), avatar theo vai trò (SH-057), mục menu "Hồ sơ & mật khẩu" (SH-H17), ngăn thông báo: dòng trạng thái, seg trạng thái ngăn, banner lỗi, loading, rỗng đúng chữ, tooltip giờ tuyệt đối, opacity đã đọc, ĐANG HỎNG cho hàng `/?employee=`, footer "Đã đọc các mục đang xem" + bộ đếm, danh sách changelog 9 mục. Cấu trúc, CSS và role switcher giữ nguyên; nút "Đánh dấu tất cả đã đọc" (không tồn tại hôm nay) thay bằng nút đúng nhãn SH-153.
9. `aria-label` rail rút còn "Điều hướng chính" (hôm nay "Điều hướng chính Side Rail") — giữ từ Shell gốc; nếu test `siderail-layout.test.ts` cần chuỗi cũ thì sửa khi làm lại component.
10. Link "Mở Google Maps" trong modal chứng thực vẽ bằng `<button>` vì prototype không trỏ link ngoài; khi làm thật vẫn là `<a target=_blank rel=noopener>`.
11. SH-183 (thứ tự hook) và SH-C01: thiết kế coi Cài đặt là nền tảng chạy được; khi làm lại component phải đưa `useRef`/`useGSAP` lên trước `return null`.

## Không thể hiện được + lý do

- **Hành vi runtime thuần:** phím tắt Ctrl+K (SH-100), Esc/click ngoài (SH-062, SH-143, SH-172), vuốt đóng toast (SH-007), đếm ngược (SH-006, SH-011), lọc không dấu (SH-104, SH-272), IntersectionObserver TOC (SH-275), ngưỡng cuộn 400 px (SH-280), poll 60 s / 10 s (SH-073, SH-132, SH-181), scale nhấn (SH-020), `window.print()` + stylesheet in (SH-273) — vẽ điều khiển và ghi chú, không mô phỏng.
- **Hiệu ứng 3D / chuyển động (SH-GFX):** địa cầu, logo động, scramble, tia lửa, stagger, rung, warp, nền theo con trỏ, lật nút mắt (SH-019, SH-038, SH-039, SH-041, SH-042, SH-043, SH-045, SH-046, SH-302) — vẽ tĩnh có nhãn "hiệu ứng giữ nguyên".
- **Ảnh thật / icon ảnh:** `admin-icon.png`, `dev-icon.png` (SH-057), thumbnail check-in (SH-250/251/264) — thay bằng ô màu / ô giữ chỗ có nhãn.
- **Hạ tầng (36 ID ở hàng cuối bảng):** provider, socket, cache, token, helper quyền, cấu hình, file không mount — không có điều khiển.
- **Drawer "Mục lục" mobile của /help (SH-276)** và **dải tab Cài đặt trên mobile (SH-182)**: không có artboard mobile tương ứng trong danh sách đăng ký; vẽ nút/ghi chú trên desktop.
- **GuidePanel / errorCatalog (SH-290…293):** thuộc màn Kế toán (KT-TQ, KT-HS) do mảng 03 vẽ; mảng 01 chỉ ghi nhận.

## Kết quả check (§6.3)

`node .claude/skills/claude-design/scripts/artifact.mjs check designs/fieldpulse-accounting-screens`: 0 issue nêu tên 7 file của mảng 01. Các issue còn lại đều là "does not exist" của artboard mảng khác (và liên kết tới chúng) — bỏ qua theo quy ước.
