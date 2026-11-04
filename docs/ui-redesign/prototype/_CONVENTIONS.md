# Quy ước prototype Calm Enterprise (giai đoạn 3) — bắt buộc cho mọi artboard

Ngày: 2026-11-03. Canvas: `designs/fieldpulse-accounting-screens/project/` (mở tại http://127.0.0.1:4720/design/qx4VSvh6l17lOxdbJaoQOlQHbNVmCe_A/). Design system: `designs/fieldpulse-accounting/project/tokens.json` + `README.md`.

## 0. Giới hạn tuyệt đối
- **Chỉ ghi file** dưới `designs/fieldpulse-accounting-screens/project/*.dc.html` (đúng tên đã đăng ký trong `canvas.json`) và `docs/ui-redesign/prototype/coverage-*.md`. **Không sửa `canvas.json`**, không chạm `apps/**`, không chạy server, không commit.
- Nguyên tắc số 1: **giữ 100% chức năng**. Không có "bỏ". Mọi dòng trong file ma trận `docs/ui-redesign/parity/0N-*.md` thuộc màn hình của bạn phải có chỗ trong artboard (hoặc được ghi rõ là hạ tầng không vẽ).
- Dữ liệu trong artboard là **DỮ LIỆU MẪU**: tên người `Nguyễn Văn A (mẫu)`, số tiền tròn, ngày `dd/mm`. Không dùng tên/số thật.

## 1. Định dạng `.dc.html` (tóm tắt từ `.claude/skills/claude-design/SKILL.md` + `artifact-type/reference/format.md`)
- Khung: `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>…</title><script src="./support.js"></script></head><body><x-dc><helmet>…</helmet> …markup… </x-dc><script type="text/x-dc" data-dc-script data-props='{…,"$preview":{"width":W,"height":H}}'>class Component extends DCLogic { … renderVals() { return {…} } }</script></body></html>`.
- Dòng `<script src="./support.js"></script>` giữ **nguyên văn**; không tự tạo `support.js`.
- Đóng mọi thẻ, mọi thuộc tính có dấu nháy. `{{hole}}` chỉ là tra cứu theo dấu chấm (`{{row.name}}`), **không phải biểu thức**; tính trong `renderVals()`.
- Sự kiện: `onClick="{{fn}}"`, `onChange="{{fn}}"` (camelCase), `fn` là hàm trả từ `renderVals()`. Trạng thái: `this.state` + `this.setState`. Lặp: `<sc-for list="{{items}}" as="it" hint-placeholder-count="3">…{{it.x}}…</sc-for>`. Rẽ nhánh: `<sc-if value="{{cond}}" hint-placeholder-val="{{ true }}">…</sc-if>`. Luôn có `hint-*`.
- Liên kết sang artboard khác: `<a href="Entries.dc.html">` (chỉ tới tên file **đã đăng ký** ở mục 5). Không `<iframe>`, không fetch mạng, không emoji, icon = SVG stroke inline (`aria-hidden="true"` nếu trang trí). Font: chỉ `<link>` Google Fonts trong `<helmet>` (đã có trong khối helmet mẫu).
- A11y: `<button>`, `<a href>`, `<input>` + `<label>` thật; không `onClick`/`role` trên `div`/`span`; nút chỉ icon có `aria-label`; focus ring đã có trong CSS mẫu; chạm ≥ 36 px desktop, ≥ 44 px mobile.
- `data-props`: chỉ cho "cần gạt" (ví dụ `collapsed`), không cho chữ. Chữ viết thẳng trong markup để người xem sửa tại chỗ.
- **Desktop (PAGE)**: gốc fluid (không đặt width px), `min-height:960px`, `$preview` 1360×960; rail + nội dung là hàng `flex-wrap:wrap`, nội dung `flex:999 1 560px;min-width:0`; bảng rộng nằm trong hộp `overflow-x:auto`. Nội dung được phép cao hơn 960 (cuộn), không được cắt.
- **Mobile**: gốc fluid `width:100%;min-height:844px`, `$preview` 390×844, **không** đặt chiều cao cố định; thanh tab dưới (xem `OverviewMobile.dc.html` hiện có), sheet đáy thay cho drawer.

## 2. Hệ hình ảnh — sao chép nguyên văn từ `Shell.dc.html`
1. Khối `<helmet>` (link font + toàn bộ `<style>`): **copy nguyên văn** từ `Shell.dc.html`. Được phép **thêm** rule riêng cho màn của bạn ở cuối `<style>`, không sửa rule có sẵn.
2. Khung trang desktop: copy `<nav class="rail …">` và `<header class="top">` cùng phần `items/groups` trong `renderVals()` của `Shell.dc.html`; đặt `cur:'page'` cho mục hiện tại; đổi `<h1>` trong header thành tiêu đề route (bảng tiêu đề ở `inventory/01` §3.6). Role switcher 5 vai trò (SUPER_ADMIN / ADMIN / ACCOUNTANT / IT / IT + developer) đặt trong hàng banner mẫu khi màn có điều khiển phụ thuộc vai trò; nếu không, giữ `role` cố định và ghi ở coverage.
3. Màn Kế toán (`Main`, `Worklist`, `Cashflow`, `Entries`, `Reconcile`, `AccountingReports`, `AccountingSettings`, `EntryWizard`): dưới header thêm thanh `.tabs` phụ: **Tổng quan · Cần xử lý (n) · Dòng tiền · Hồ sơ · Đối soát · Báo cáo · Thiết lập** = `<a>` tới `Main / Worklist / Cashflow / Entries / Reconcile / AccountingReports / AccountingSettings .dc.html` (dùng `<a class="tab" aria-current="page">` — thêm CSS `.tabs a{…}` tương đương `.tabs button`). Màn Công & Lương: thanh tab phụ theo đúng tab hiện có của `/timesheets` (`?tab=`), đường vào `/payroll`, `/reconciliation` giữ nguyên.
4. Mỗi màn: hàng đầu `main` = `<span class="sample">DỮ LIỆU MẪU - bản thiết kế, không phải số liệu thật</span>` (+ role switcher + seg "Trạng thái" nếu có); kế đến `<h1>` 24 px + dòng phụ `color:var(--ink2)`; **một mục tiêu chính** trên màn; chi tiết trong `aside.drawer` bên phải (desktop) hoặc sheet đáy (mobile); bộ lọc nâng cao sau nút "Bộ lọc"; hành động phụ gom trong nút "Thêm" (menu `.menu`) **nhưng vẫn phải có mặt**.
5. Chip trạng thái dữ liệu: `.chip.ok / .warn / .dng / .info / .mute`. Số tiền: `.amt`, dạng `1.250.000 ₫`, tiền ra có dấu `−`.

## 3. Ký hiệu bảo toàn (bắt buộc, lấy từ cột "Trạng thái bảo toàn" của ma trận)
| Trạng thái dòng ma trận | Trong artboard |
|---|---|
| GIỮ NGUYÊN / ĐỔI CHỖ / GỘP | điều khiển/vùng hiện diện, nhãn như hôm nay (hoặc nhãn mới ghi ở coverage) |
| ẨN THEO QUYỀN | hiện khi role switcher đúng vai trò; nếu màn không có switcher: thêm `<span class="mk role">THEO QUYỀN · SUPER_ADMIN</span>` cạnh điều khiển |
| ĐANG HỎNG | điều khiển vẫn vẽ + `<span class="mk broken">ĐANG HỎNG</span>` ngay cạnh |
| CHƯA CÓ UI | vẽ chỗ đề xuất + `<span class="mk new">ĐỀ XUẤT</span>` |
| CẦN LÀM RÕ | vẽ theo hành vi hiện tại + `<span class="mk ask">?</span>` |
Dòng hạ tầng (provider, socket, cache, timer, helper, test) → không vẽ, ghi "hạ tầng — không vẽ" ở coverage.

## 4. Trạng thái bắt buộc trên mỗi màn
Seg `role="group" aria-label="Trạng thái (bản mẫu)"`: **Bình thường · Trống · Lỗi · Không có quyền** (thêm **Đang tải** nếu màn có bảng/danh sách). Mỗi trạng thái là một `<sc-if>`; mẫu hình ở `Shell.dc.html` mục "Từ vựng trạng thái". "Không có quyền" phải nêu vai trò bị từ chối theo ma trận.

## 5. Tên file đã đăng ký (dùng đúng, không tạo tên khác)
Shell, ShellDialogs, ShellMobile, Login, LoginMobile, Help, Gallery · Dashboard, Employee, DashboardMobile · Main, Worklist, OverviewMobile, WorklistMobile, Cashflow, Entries, CashflowMobile, EntriesMobile, Reconcile, EntryWizard, ReconcileMobile, AccountingReports, AccountingSettings · Timesheets, PayrollPeriods, TimesheetsMobile, PayrollDetail, PayrollImport, PayrollAdjust, DailyReconciliation · Leaves, Reports, LeavesMobile, Organization, Accounts · AuditLog, Sessions, SystemHealth, Dev (tất cả `.dc.html`).

## 6. Quy trình của mỗi agent
1. Đọc: file này, `Shell.dc.html`, `Cashflow.dc.html` (mẫu bảng + drawer), `OverviewMobile.dc.html` (mẫu mobile), `docs/ui-redesign/TARGET-IA.md`, file ma trận và file kiểm kê của mảng mình.
2. Viết **một artboard mỗi lượt** bằng Write (không ghi hai artboard trong một lượt), theo thứ tự được giao.
3. Chạy `node .claude/skills/claude-design/scripts/artifact.mjs check designs/fieldpulse-accounting-screens` từ thư mục gốc repo; sửa mọi issue **nêu tên file của bạn**; bỏ qua "does not exist" của file người khác và liên kết tới các file đó.
4. Ghi `docs/ui-redesign/prototype/coverage-NN-<mảng>.md`: bảng `ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú` **đủ mọi ID** của file ma trận (dòng hạ tầng gom thành một hàng "hạ tầng — không vẽ" có liệt kê ID); cuối file: quyết định thiết kế/giả định, và những gì không thể hiện được + lý do.
5. Không screenshot, không mở trình duyệt, không đọc lại file để "kiểm tra" ngoài `check`.
