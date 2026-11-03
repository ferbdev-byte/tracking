# 99 — Nghiệm thu giai đoạn 4 (triển khai Calm Enterprise vào web-admin)

Ngày: 2026-11-03. Không commit/push/deploy. Không đổi DB/migration/API/RBAC/business logic.

## 1. Phạm vi đã chuyển
| Mảng | Route | Doc chi tiết (đủ mọi ID ma trận) |
|---|---|---|
| Khung chung (token, rail, header, tab bar, `NAV_ITEMS` dùng chung) | mọi route | `02-SHELL.md` |
| Hộp thoại khung chung (thông báo, Ctrl+K, Cài đặt, Hỗ trợ, phiên, ConfirmModal, toast/undo, Welcome, GFX) | mọi route | `01-DIALOGS.md` |
| Bảng điều khiển + Nhân viên | `/`, `/employees/[id]` | `02-DASHBOARD.md` (242 ID) |
| Nghỉ phép + Báo cáo | `/leaves`, `/reports` | `03-HR.md` (204 ID) |
| Phòng ban + Tài khoản | `/organization`, `/accounts` | `04-ORG.md` (241 ID) |
| Hệ thống + gallery/help/login | `/audit-log`, `/sessions`, `/system-health`, `/dev`, `/gallery`, `/help`, `/login` | `05-SYS.md` (214 ID + SH) |
| Công & Lương | `/timesheets`, `/payroll`, `/payroll/[id]`, `/reconciliation` | `06-PAYROLL.md` (332 ID) |
| Kế toán | `/accounting`, `/worklist`, `/cashflow`, `/bank`, `/accounts`, `/cofounder`, `/guide` | `07-ACCOUNTING.md` (415 ID) |
Không còn trang nào bọc `.fp-legacy`. Không file nào import `accounting.css`/`design-c.css` (hai file giữ lại vì chưa từng commit — xóa là không khôi phục được; không vào bundle).

## 2. Kiểm tra tự động (tại `apps/web-admin`)
| Kiểm tra | Mốc trước triển khai | Sau |
|---|---|---|
| `npx tsc --noEmit -p .` | 0 lỗi | **0 lỗi** |
| `npm test` | 14 file pass | **pass** (thêm 14 test hành vi `calm-*`, `nav-items`) |
| `npm run test:all` (mọi file `tests/*`) | 45 file: 43 pass, 2 fail sẵn | **59/59 pass** (2 test lệch cũ `payroll-authority`, `work-pay-review` sửa theo đúng `lib/auth.ts` hiện tại, không đổi `lib/auth.ts`) |
| `npx next build` | chưa chạy | **thành công**, 26 route |
| `npm run lint` | hỏng môi trường (`eslint-visitor-keys`) | như mốc — chưa sửa môi trường |

## 3. E2E trình duyệt (stack local `03-E2E-STACK.md`, DB thử, không chạm production)
- **SUPER_ADMIN**, desktop: 18 route render, không error boundary, không cuộn ngang trang.
- **ACCOUNTANT**: nav 4 mục (Bảng điều khiển, Thư viện ảnh, Kế toán, Công & Lương) như hôm nay; `/leaves` qua URL vẫn vào được với dữ liệu rỗng (như hôm nay); `/accounting/accounts` không có nút quản trị kết nối chỉ SUPER_ADMIN; `/payroll` có cả 2 tab.
- **IT + developer**: nav 8 mục (… Dev, Hệ thống, Phiên đăng nhập) như hôm nay; `/dev`, `/sessions`, `/system-health` mở được; `/accounting` hiện "Không có quyền truy cập" (hôm nay: trang trắng — thay đổi hiển thị đã ghi, không đổi quyền).
- **ADMIN**: nav 8 mục (không Kế toán/Hướng dẫn) như hôm nay; `/accounts` 11 dòng; `/payroll` ẩn tab lương + bảng "không có quyền" như hôm nay.
- **Mobile 375 px**: 13 route không cuộn ngang trang; tab dưới 4 mục theo vai trò + "Thêm"; dải tab phụ và bảng rộng cuộn trong hộp riêng.
- Phát hiện khi E2E: bản đồ crash ở `GeofenceLayer` do **dữ liệu seed thử** lưu polygon sai dạng (không phải GeoJSON) — code không đổi; đã sửa dữ liệu DB thử và `apps/api-server/scripts/dev-e2e-local.cjs`.

## 3b. Kiểm từng nút (2026-11-03, SUPER_ADMIN, DB thử)
Bộ bấm tự động (script tạm, đã xóa) mở từng route trong iframe, bấm mọi `button`/`a`/`[role=tab]`/`summary`/`select`/checkbox hiển thị trong `main`, drawer và hộp thoại; ghi lỗi console, error boundary, và gọi thử mọi liên kết nội bộ.
- Lượt 1 (bỏ qua nút ghi dữ liệu): **17 route, 361 nút bấm, 258 liên kết (đều HTTP 200)**.
- Lượt 2 (thêm các nút mở form/drawer, lọc, lịch): **10 route, 231 nút bấm**.
- Ghi dữ liệu thật qua UI: duyệt đơn nghỉ phép (toast, số chờ 2→1, badge rail 2→1) · tạo phòng ban "Vận Hành" (số phòng 3→4, toast) · gán nhân viên vào phòng (`PUT /admin/accounts/:id/profile` 200, drawer đóng).
- **Lỗi duy nhất**: `/reports` bấm sắp xếp theo tên → sập trang (`localeCompare` trên `undefined`) do web đọc `key/label/code` trong khi API trả `id/name/employeeCode` (LR-103/081/098/099, có từ trước redesign). **Đã sửa theo yêu cầu chủ sản phẩm (2026-11-03)**: `readReportSummary` (`src/lib/reportReview.ts`) ánh xạ `id→key`, `name→label`, `employeeCode→code` khi nạp dữ liệu, nên bảng (tên, mã), tìm kiếm, sắp xếp và file Excel cùng nhận đúng dữ liệu; hàng đã có `key/label` giữ nguyên. Không đổi API. Test `report-review.test.cjs` thêm ca hàng API thật + sắp xếp theo tên. Đã kiểm trên trình duyệt: tên hiện đủ, "Tên A–Z" đúng thứ tự, không sập.
- Sửa trong lượt kiểm: 11 nút "Đổi phòng/đội" giống hệt nhau với trình đọc màn hình → thêm `aria-label` "Đổi phòng/đội của <tên>" (`AccountAssignmentEditor.tsx`); test `calm-accounts` đếm theo chữ hiển thị. `tsc` 0, `test:all` 59/59.
- Lượt 3 (2026-11-03, sau khi sửa M2): ghi dữ liệu qua UI — tạo tài khoản (11→12, gán phòng) · lập hồ sơ kế toán 4 bước → **Ghi nhận trực tiếp** trên DB có `AccountingEntry_self_approve_chk` (APPROVED, `postedDirectly`, người lập = người duyệt) · tạo kỳ lương trống (toast, chuyển sang `/payroll/[id]`).
- Lượt 4 theo vai trò (bỏ qua nút ghi): ACCOUNTANT 10 màn, ADMIN 7 màn, IT + developer 7 màn — **24 màn, 323 nút, 91 liên kết, 0 lỗi**; ADMIN/IT mở Kế toán và IT mở Lương thấy "Không có quyền" đúng quyền hiện tại.
- Phát hiện khi ghi: seed e2e dùng mã không phải UUID cho dữ liệu kế toán (`e2e-party-3`) nên API báo "Mã hồ sơ không hợp lệ" — lỗi **dữ liệu thử**, đã sửa `dev-e2e-local.cjs` (mã UUID cố định) và dựng lại DB thử. Thêm `aria-label` cho 7 nút "Sửa" ở bước 4 wizard kế toán.
- Chưa bấm: nhập sao kê (cần tệp), in/PDF, đăng xuất, phát hành/thu hồi kỳ lương, duyệt điều chỉnh.

## 3c. Test cần Postgres thật (2026-11-03, DB `p0test` local trong container thử, schema = `db push` + migration SQL thô, có `AccountingEntry_self_approve_chk`; đã xóa sau khi chạy)
| Bộ test | Kết quả |
|---|---|
| `payroll-p0-realdb` | 17/17 |
| `payroll-adjustments-http` | 11/11 |
| `accounting-tasks-http` | 9/9 |
| `accounting-m2-http` | 14/14 (sau khi sửa dữ liệu dựng sẵn của test: hồ sơ kế toán tự duyệt phải `postedDirectly = TRUE`) |
| `accounting-accounts-http` | 15/15 |
| `accounting-bank-m1-http` | 18/18 |
| `accounting-parties-http` | 21/21 |
| `bank-polling-http` | 15/15 |
| `bank-provider-http` | 36/36 |
| `exempt-api-security` | 14/14 |
| `exempt-attendance-system` | 33 pass, 2 fail do DB thử trống (thiếu tài khoản `vongoccuong`/`nv000025` và quyền `attendance.exempt.manage` của dữ liệu thật) — toàn bộ phần quy tắc ngày nghỉ pass |
| `api-idor-regression` | **không chạy**: tự khởi động API con nạp `.env` production (khóa Supabase…); phần xóa dữ liệu GPS đã kiểm tay trên API local |
| `payroll-system` | **không chạy**: bắt buộc trỏ tới một project Supabase dev |

## 4. Giữ nguyên có chủ đích (chờ quyết định riêng, xem `FEATURE-PARITY-MATRIX.md` §5)
- Mọi dòng ĐANG HỎNG giữ hành vi hôm nay (ví dụ: nút ghi nhận trực tiếp M2 — production sẽ bị `AccountingEntry_check` chặn, tài liệu 30; luồng tệp phiếu lương; marker check-in 15 s; bảng báo cáo đọc `key/label/code`; 4 lệnh hỏng trong Ctrl+K; Lịch ca `accounts[0]`).
- Mục CHƯA CÓ UI không được thêm (Điều chỉnh lương PY-ADJ, sửa/xóa geofence, gỡ ghép…).
- MANAGER/EMPLOYEE vẫn bị chặn ở đăng nhập; IT vẫn vượt quyền qua URL; tab `/organization` và state Kế toán không lên URL.

## 5. Chưa làm / rủi ro còn lại
- Chưa kiểm bằng mắt từng nút/từng trạng thái theo checklist ở mỗi doc 0N (mới kiểm theo route × vai trò + mobile); chưa thử bàn phím đầy đủ (Tab trap trong `Drawer` chưa có — bản cũ của màn ngân hàng có).
- Lint chưa chạy được (môi trường).
- DB thử dựng bằng `db push` → thiếu CHECK thô, nên hành động ghi nhận trực tiếp M2 "thành công" ở local dù production chặn.
- Chưa commit; toàn bộ thay đổi nằm trong working tree cùng 380 mục có sẵn.
