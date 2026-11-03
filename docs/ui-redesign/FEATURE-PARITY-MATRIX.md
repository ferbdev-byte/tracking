# Feature Parity Matrix — FieldPulse web-admin (Calm Enterprise redesign)

Ngày: 2026-11-03. Trạng thái: **kiểm kê và ma trận hoàn tất, chờ chủ sản phẩm duyệt trước khi thiết kế/triển khai**. Không sửa source, không chạy build/server, không chạm DB, không commit/push/deploy; chỉ thêm tài liệu dưới `docs/ui-redesign/` và `docs/financial-audit/30`.

## 1. Phạm vi và phương pháp
- Đối tượng: toàn bộ `apps/web-admin` **ở working tree** (bao gồm module Kế toán M2 chưa commit), đối chiếu chéo với mọi route/guard của `apps/api-server` và các lời gọi từ `apps/mobile`.
- Đọc source, không suy từ nhãn giao diện: mỗi dòng có `path:line`, vai trò FE và guard BE, API, trạng thái loading/rỗng/lỗi/không quyền, tính năng ẩn theo quyền/cờ/env/devOnly.
- 8 mảng, mỗi mảng một file kiểm kê (`inventory/0N`) và một file ma trận (`parity/0N`), cùng khuôn (`inventory/_FORMAT.md`, `TARGET-IA.md §4`). Số liệu dưới đây được **đếm lại độc lập** bằng grep trên cột trạng thái, khớp với báo cáo của từng phần.
- Nguyên tắc số 1 được áp dụng máy móc: từ vựng trạng thái **không có giá trị "BỎ"**; tính năng ít dùng hay rối mắt vẫn phải có vị trí; chưa rõ nghiệp vụ → `CẦN LÀM RÕ`.

## 2. Cách đọc
Cột: `ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test`.
- **ID** trỏ về dòng kiểm kê gốc (SH/DB/LR/OA/SY/PY/AC/RB); hậu tố `-H` (ẩn/legacy), `-R`/`-L`/`-B` (quy tắc nghiệp vụ), `-C`/`-Q` (câu hỏi), `-EP`/`-EV` (endpoint/sự kiện audit).
- **Vị trí** = mã màn hình trong `TARGET-IA.md` + vùng/điều khiển cụ thể. **Mọi URL hiện có giữ nguyên.**
- **Trạng thái**: `GIỮ NGUYÊN` · `ĐỔI CHỖ` · `GỘP` · `ẨN THEO QUYỀN` · `ĐANG HỎNG` (đang 404/chết/không tác dụng hôm nay — giữ ý định, cần quyết định sửa) · `CHƯA CÓ UI` (backend có, UI chưa — đã đề xuất chỗ) · `CẦN LÀM RÕ`.
- **Test** = file test hiện có bao phủ, hoặc `CHƯA CÓ → loại test đề xuất`.

## 3. Tổng hợp
| Mảng | File ma trận | Dòng | GIỮ NGUYÊN | ĐỔI CHỖ | GỘP | ẨN THEO QUYỀN | ĐANG HỎNG | CHƯA CÓ UI | CẦN LÀM RÕ |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Khung chung, đăng nhập, thông báo, cài đặt, trợ giúp, thư viện ảnh | `parity/01-shell-login-help.md` | 192 | 128 | 2 | 5 | 16 | 10 | 1 | 30 |
| Bảng điều khiển, bản đồ, GPS, geofence, nhân viên | `parity/02-dashboard-tracking-employees.md` | 242 | 162 | 7 | 18 | 2 | 21 | 4 | 28 |
| Nghỉ phép, báo cáo | `parity/03-leaves-reports.md` | 204 | 144 | 3 | 6 | 10 | 15 | 5 | 21 |
| Phòng ban & đội nhóm, tài khoản, phân quyền, lịch | `parity/04-organization-accounts.md` | 241 | 163 | 8 | 4 | 11 | 9 | 4 | 42 |
| Nhật ký, phiên đăng nhập, sức khỏe hệ thống, dev | `parity/05-audit-sessions-health-dev.md` | 214 | 154 | 1 | 1 | 16 | 5 | 6 | 31 |
| Công & Lương: chấm công, kỳ lương, import/export | `parity/06-payroll-timesheets.md` | 332 | 252 | 2 | 1 | 15 | 18 | 12 | 32 |
| Kế toán: hồ sơ, ngân hàng/SePay, dòng tiền, đối soát, co-founder | `parity/07-accounting.md` | 415 | 125 | 180 | 39 | 11 | 10 | 7 | 43 |
| Backend: endpoint ẩn, lệch quyền, lệch hợp đồng, socket, cron | `parity/08-backend-hidden-and-mismatches.md` | 145 | 52 | 0 | 2 | 41 | 9 | 15 | 26 |
| **Tổng** | | **1.985** | **1.180** | **203** | **76** | **122** | **97** | **54** | **253** |

Đọc số: 1.180 + 122 dòng (66%) giữ nguyên chỗ và hành vi; 203 + 76 (14%) đổi chỗ hoặc gộp — tập trung gần như toàn bộ ở Kế toán, đúng nơi được yêu cầu tổ chức lại; 97 dòng **đang hỏng từ trước** (không phải do redesign); 54 năng lực backend chưa có UI; 253 câu hỏi (nhiều câu trùng nhau giữa các mảng; danh sách rút gọn ở mục 5).

Tài liệu đi kèm: `parity/00-RBAC-CROSS-CHECK.md` (đối chiếu phân quyền 6 vai trò + cờ developer, 14 lệch FE/BE), `TARGET-IA.md` (bản đồ thiết kế mới), `inventory/0*.md` (kiểm kê gốc, ~5.000 dòng), `docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md`.

## 4. Những điểm nặng nhất (ĐANG HỎNG / CHƯA CÓ UI), xếp theo tác động
| # | Mã | Vấn đề | Ảnh hưởng | Nơi trong thiết kế mới |
|---|---|---|---|---|
| 1 | AC-154/288/289, tài liệu 30 | Ghi nhận trực tiếp M2 bị `AccountingEntry_check` (`approvedBy<>createdBy`) chặn trên schema dựng từ migration; đã chứng minh bằng PGlite | Production sẽ lỗi 500 khi "Ghi nhận"; test 14/14 trước đây chạy trên DB `db push` nên không thấy | `KT-DT`, `KT-HS` — cần migration nới ràng buộc (chờ duyệt) |
| 2 | RB-299, OA-171 | `/auth/terms*` được mobile gọi nhưng controller chưa mount | Mobile `TermsGate` đóng workspace với mọi người chưa có biên nhận cache | ngoài web; phải mount trước khi phát hành mobile |
| 3 | RB-253…256, PY-262…265, AC-048 | Toàn bộ luồng điều chỉnh lương (yêu cầu/duyệt/từ chối/hủy; SUPER_ADMIN duyệt) không có UI; task trong hộp việc không bấm được | Phiếu lương đã phát hành không thể sửa qua web | `PY-ADJ` (màn mới) + `KT-CXL` |
| 4 | RB-296/297, PY-219/220/130/131 | Luồng tệp phiếu lương chết: gọi `/salary-files/assign` (không tồn tại), đọc sai tên trường (`matched/tempPath/signedUrl`); `/prepare-salary` chưa mount | Đính kèm/xem phiếu lương từ web không hoạt động | `PY-DET` |
| 5 | DB-204/180/073 | `GET /admin/dashboard` không trả `recentCheckins` | Marker check-in bị xóa mỗi 15 s; cảnh báo ngoài geofence gần như không bao giờ hiện | `DB-MAP`, `DB-ALERT` |
| 6 | LR-103/081/098/099 | Web đọc `key/label/code`, API trả `id/name/employeeCode` | Bảng báo cáo, sắp xếp, tìm kiếm, xuất Excel có thể hỏng với dữ liệu thật | `HR-RP` |
| 7 | SY-152/EP-14, RB-301 | `DELETE /admin/data/retention` sống, không audit, chỉ cần `users.manage`; UI khóa | Xóa vĩnh viễn lịch sử GPS bằng API | `ORG-ACC` (giữ khóa) — quyết định riêng |
| 8 | SY-EP-03, RB-289 | Thu hồi phiên chỉ cần vai trò IT, không cần developer, không bị `DEV_TOOLS_ENABLED` chặn | Bất kỳ IT nào ép đăng xuất người khác qua API | `SYS-SES` |
| 9 | OA-135/140 | Tab Lịch ca luôn trỏ `accounts[0]`; lưu lưới tuần xóa mọi slot ngoài lưới | Mất dữ liệu giờ rảnh khi lưu lần đầu | `ORG-ACC › Lịch ca` |
| 10 | SH-118, SH-171, SH-152 | Bảng lệnh gọi `/api/v1/employees` (không có); Cài đặt báo lưu thành công dù 403/500; deep link `/?employee=` bị bỏ qua | Lệnh câm, lưu giả, link thông báo không tới | `SH-CMD`, `SH-SET`, `SH-NOTI` |
| 11 | DB-360, DB-341 | Bảng tọa độ đọc sai khóa phân trang (chỉ 50 dòng); upload avatar đọc token không tồn tại | Không tải thêm GPS; upload avatar 401 | `EMP`, `DB-DRW` |
| 12 | OA-168, AC-324…326, RB-261/263/265 | Sửa/xóa geofence, sửa đối tác, hoàn tất/gỡ ghép tiền cấp chỉ có ở API | Người dùng không thể sửa sai sót | `ORG-ST › drawer geofence`, `KT-HS › drawer đối tác`, `KT-DT › drawer giao dịch` |
| 13 | RB-293, RB-300 | Web bỏ qua socket `force_logout`; `settings:updated` gửi vào phòng không ai tham gia | Tài khoản bị khóa vẫn thấy dashboard tới lần 401 kế tiếp; cài đặt không tự cập nhật | nền |
| 14 | PY-097/124/179 | Ngày công chuẩn 28 (từ danh sách kỳ) khác `ngày trong tháng − 2` (từ trang kỳ) | Cùng một modal import cho hai kết quả | `PY-IMP` — cần chốt quy tắc |

## 5. Câu hỏi chặn thiết kế (rút gọn từ 253 dòng CẦN LÀM RÕ; toàn văn ở cuối mỗi file `parity/0N`)
1. **MANAGER có dùng web-admin không?** Hôm nay web chặn ở màn đăng nhập dù backend/mobile hỗ trợ (RB-366). Quyết định này đổi danh sách nav và mọi màn có phạm vi quản lý.
2. **ACCOUNTANT được thấy gì ở Bảng điều khiển, Chấm công, Thư viện ảnh?** Backend từ chối mặc định (RB-364). Thiết kế mới có thể ẩn các mục này cho ACCOUNTANT hoặc hiện trạng thái "không có quyền" — cần chọn.
3. **IT có được giữ quyền vượt mọi `requirePermission`** (duyệt nghỉ phép, sửa tổ chức, xóa GPS) dù nav ẩn? (RB-367)
4. **Điều chỉnh lương** đặt ở `PY-ADJ` (Công & Lương) hay trong Kế toán `KT-CXL`? SUPER_ADMIN duyệt — giữ nguyên quy tắc (RB-371).
5. **Hai màn ghép giao dịch ngân hàng** (`/accounting/bank` và `/accounting/worklist`) gộp thành `KT-DS` + `KT-CXL` như đề xuất? Cần thêm thao tác "gỡ ghép" (hiện không có).
6. **Ràng buộc tự duyệt** (tài liệu 30): đồng ý nới cho `postedDirectly` không phải lương bằng một migration mới?
7. **Quy tắc duyệt kế toán** `canApproveNow=true`, `selfApproval:false` (D-01…D-04 còn treo): giữ hiện trạng cho thiết kế hay chốt luôn? (RB-386)
8. **Ngày công chuẩn** 28 hay `ngày trong tháng − 2`? (PY-097)
9. **Các năng lực backend không có UI** (xóa dữ liệu GPS, thu hồi phiên, overtime start, read-all, salary-slips batch, inbox process): làm UI, giữ API-only, hay tắt? (RB-374…377)
10. **Tài liệu cũ**: `components/Sidebar.tsx`, `AuthGuard`, `WebPerformance`, `LucianNotificationBell`, `PayrollPreparation/Workflow`, `payrollRunApi`, `terms.ts` chưa mount — giữ file hay quyết định riêng? (không bỏ trong redesign)

## 6. Quy tắc kế thừa cho giai đoạn thiết kế (từ ma trận)
- Giữ nguyên URL, `NAV_ITEMS` và mảng vai trò cho tới khi câu 1–3 được trả lời.
- Mọi vai trò bị backend từ chối phải thấy trạng thái "Không có quyền" rõ ràng (hiện 3 component trả trang trắng).
- Payroll: duyệt độc lập, người lập ≠ người duyệt, SUPER_ADMIN duy nhất duyệt điều chỉnh — **không đổi** (PY-R14, PY-279, AC §11).
- M2: một giao dịch ngân hàng → tối đa một hồ sơ; FUNDING/INTERNAL_TRANSFER không tạo hồ sơ; dòng HELD vô hình; chỉ dòng SHARED trên tài khoản COMPANY — **không đổi**.
- Không hiển thị số dư ngân hàng khi ngân hàng không cấp; "Còn lại" ≠ "Chưa quyết toán".
- Test hiện có phần lớn là grep text nguồn (sẽ vỡ khi đổi markup): kế hoạch triển khai phải thay bằng test hành vi trước khi đổi giao diện từng màn.

## 7. Bước tiếp theo (chưa làm, chờ duyệt)
1. Chủ sản phẩm trả lời mục 5 (ít nhất câu 1–6).
2. Duyệt `TARGET-IA.md`; sau đó mở rộng design system + prototype (đã có 3 màn Kế toán) sang khung điều hướng và các màn còn lại, theo thứ tự: Kế toán → khung chung/nav → Công & Lương → phần còn lại.
3. Chỉ khi prototype được duyệt: triển khai từng màn vào Next.js với API thật, đối chiếu từng dòng ma trận, kiểm quyền 4 vai trò, responsive/keyboard/a11y, regression; nghiệm thu theo điều kiện "100% dòng có đường truy cập hợp lệ".
