# 19 — Tiêu chí nghiệm thu (UAT)

Ngày 02/11/2026. Dùng định dạng **Cho/Khi/Thì**. Mỗi tiêu chí ghi **trạng thái hiện tại**: ✔ *đã đạt và có test* (tên test), ◐ *đạt một phần*, ○ *chưa có (thuộc pha nào ở `18`)*. Tiêu chí ○ là điều kiện nghiệm thu của pha đó, không phải khẳng định đã làm. Quyết định chờ PO ghi D-xx (`13` §9).

## 1. Cách nghiệm thu

| Loại | Công cụ | Quy tắc |
|---|---|---|
| Quy tắc nghiệp vụ/an toàn tiền | Test tự động trên PostgreSQL thật, ≥ 2 kết nối, và HTTP đầu–cuối với JWT/phiên thật | Không dùng mock thay cho kiểm tra khóa/transaction |
| Phân quyền | Gọi API **trực tiếp** bằng 4 vai trò, không chỉ ẩn nút | Mỗi hành động ở `14` §3 có ≥ 1 test |
| Giao diện | Trình duyệt thật theo từng vai trò + kiểm tra truy cập | Ghi lại ảnh chụp/ghi chú; không tuyên bố pass nếu chưa chạy |
| Trải nghiệm | Thử nghiệm có thời gian với người dùng thật (§3) | Cần mẫu và nền (baseline) |

## 2. Tiêu chí theo chủ đề

### 2.1 Phân quyền và tách nhiệm (AC-ROLE)

| ID | Cho | Khi | Thì | Trạng thái |
|---|---|---|---|---|
| AC-ROLE-01 | Người dùng IT | Gọi bất kỳ endpoint `/accounting/*` hoặc `/admin/payroll/*` | 403, không có thay đổi dữ liệu | ✔ `financial-rbac-p0`, bảng API thật, `payroll-adjustments-http` |
| AC-ROLE-02 | ACCOUNTANT | Gọi `POST …/adjustments/:id/approve` | 403 (`requirePayrollAdmin`) | ✔ `payroll-adjustments-http` |
| AC-ROLE-03 | SUPER_ADMIN là người lập | Tự duyệt yêu cầu của mình | 403 `PAYROLL_FORBIDDEN`/`SELF_APPROVAL`, không đổi trạng thái | ✔ (điều chỉnh lương, hồ sơ kế toán) |
| AC-ROLE-04 | Vai trò đổi trong DB | Dùng token cũ | API 403 (≤ 30 giây, hoặc ngay khi đổi qua màn quản lý) | ✔ `refresh.mjs`, `payroll-adjustments-http` |
| AC-ROLE-05 | EMPLOYEE | Đăng nhập web-admin | Bị từ chối, không lưu token | ✔ (UI thật) |
| AC-ROLE-06 | ACCOUNTANT | Đăng nhập web-admin | Vào được; menu: Bảng điều khiển, Công & Lương, Kế toán, Thư viện ảnh | ✔ (UI thật, đã sửa lỗi đăng nhập ở P0) |
| AC-ROLE-07 | IT | Mở `/accounting` hoặc `?tab=payroll` | Màn “Không có quyền”/tab Lương ẩn | ✔ (UI thật) |
| AC-ROLE-08 | IT | Đọc nhật ký | Không có hàng `PAYROLL_*`, `SALARY_*`, `ACCOUNTING_*` (kể cả hàng tự xem lương) | ✔ `payroll-adjustments-http`, `financial-rbac-p0` |
| AC-ROLE-09 | SUPER_ADMIN | Đọc nhật ký | Thấy `PAYROLL_*` kể cả actor IT, có before/after | ✔ |
| AC-ROLE-10 | Hồ sơ chi do kế toán lập | Người kiểm tra = người lập | 403 `SELF_CHECK` | ○ Pha 3 (D-03) |
| AC-ROLE-11 | Người chi = người duyệt (nếu D-01 cấm) | Ghi nhận chi | 403 | ○ D-01 |
| AC-ROLE-12 | EMPLOYEE | Mở hồ sơ của người khác (đổi ID) | 404/403, không lộ dữ liệu | ○ Pha 3 (D-04) |

### 2.2 Quy trình thu/chi/ứng/nợ (AC-FLOW)

| ID | Cho | Khi | Thì | Trạng thái |
|---|---|---|---|---|
| AC-FLOW-01 | Hồ sơ `APPROVED`, còn 6.000.000 ₫ | Ghi nhận 7.000.000 ₫ | Bị từ chối “vượt số còn lại”, không có Movement | ✔ `accounting-workflow` |
| AC-FLOW-02 | Hồ sơ chi 10.000.000 ₫ | Ghi nhận 4.000.000 ₫ | Thanh toán “một phần”, hồ sơ vẫn Đã duyệt, còn 6.000.000 ₫ | ✔ (thanh toán một phần) |
| AC-FLOW-03 | Cùng `id` thao tác gửi hai lần | Nội dung giống / khác | Giống: một Movement; khác: 409 | ✔ |
| AC-FLOW-04 | Hai người cùng duyệt một hồ sơ | Đồng thời | Một thắng, người kia 409 | ✔ (khóa dòng) |
| AC-FLOW-05 | Hồ sơ `SUBMITTED` | Duyệt thiếu `version` | 400 `VERSION_REQUIRED` | ○ Pha 2 (A-MỚI-1) |
| AC-FLOW-06 | Duyệt | — | Không có Movement nào được tạo | ✔ |
| AC-FLOW-07 | Hồ sơ chi thiếu chứng từ và lý do | Gửi duyệt | Bị chặn, thông điệp “Bổ sung chứng từ hoặc ghi lý do…” kèm nút xử lý | ◐ chặn ✔; nút xử lý ○ Pha 2 |
| AC-FLOW-08 | Tạm ứng: chi 3.000.000, quyết toán 2.000.000, hoàn 1.000.000 | — | Còn giải trình 0 | ✔ |
| AC-FLOW-09 | Công nợ quá hạn | Mở “Việc của tôi” | Xuất hiện ở nhóm “Nợ đến hạn/quá hạn” với nút Mở khoản nợ | ✔ `accounting-tasks-http` + trình duyệt thật |
| AC-FLOW-10 | Ghi nhận sai | Yêu cầu điều chỉnh + người khác duyệt | Tạo bản ghi đảo; bản gốc không đổi; một đảo duy nhất | ✔ |
| AC-FLOW-11 | Chi đã ghi nhưng giao dịch thất bại | Ghi nhận thất bại | Có mã lý do `FAILED_TRANSFER`, không dùng chữ “hoàn tiền” | ○ Pha 4 (D-11) |
| AC-FLOW-12 | Cùng đối tượng + số tiền ± 3 ngày | Lập hồ sơ | Cảnh báo (không chặn) trước khi gửi | ○ Pha 2 |
| AC-FLOW-13 | Quyết toán EXPENSE (D-12) | Gửi | Vào “Chờ duyệt quyết toán”; chỉ ghi nhận sau khi người khác duyệt | ○ Pha 3 |

### 2.3 Ngân hàng và đối soát (AC-BANK)

| ID | Cho | Khi | Thì | Trạng thái |
|---|---|---|---|---|
| AC-BANK-01 | Nhập sao kê, một dòng sai | Xác nhận | Không nhập dòng nào (rollback), báo lỗi | ✔ `accounting-bank` |
| AC-BANK-02 | Nhập lại cùng sao kê | — | Bỏ qua trùng, không nhân đôi | ✔ |
| AC-BANK-03 | Ghép dòng sao kê với Movement | — | Không tạo thêm tiền; 1–1 | ✔ |
| AC-BANK-04 | Dòng sao kê chưa ghép | “Ghi nhận từ sao kê” (D-15) | Một transaction tạo Movement + ghép; số/ngày/mã điền sẵn; hai yêu cầu đồng thời chỉ tạo một Movement | ○ Pha 4 |
| AC-BANK-05 | Trang tab Ngân hàng | Đọc nội dung | Có dòng “Sao kê do bạn nhập thủ công…”; không có chữ “đồng bộ/kết nối ngân hàng”, không số dư | ◐ (test nội dung ○ Pha 1) |
| AC-BANK-06 | Dòng đã ghép sai | Bỏ ghép có lý do (D-14) | Liên kết bị gỡ, lịch sử giữ lý do/người/giờ | ○ Pha 4 |
| AC-BANK-07 | Xem trước nhập | Có lỗi ngày/số tiền | Lỗi hiện theo dòng bằng tiếng Việt | ○ Pha 4 |

### 2.4 Payroll (AC-PAY)

| ID | Cho | Khi | Thì | Trạng thái |
|---|---|---|---|---|
| AC-PAY-01 | Phiếu đã phát hành | Sửa khoản/lưu/gán file/xóa/nhập công đè | 409 `PAYROLL_PUBLISHED_LOCKED`, không đổi dữ liệu, có audit lần thử | ✔ `payroll-p0-realdb`, `payroll-adjustments-http` |
| AC-PAY-02 | Hai kết nối ghi 6 khoản cùng phiếu | 25 vòng | Tổng luôn khớp khoản mục; không mất cập nhật | ✔ (mã cũ hỏng 25/25) |
| AC-PAY-03 | Client gửi `netSalary` lớn hơn tổng khoản mục | Lưu phiếu | Server dùng tổng khoản mục + cảnh báo | ✔ |
| AC-PAY-04 | Phiếu có tổng lệch khoản mục | Phát hành | Bị từ chối kèm hướng dẫn lưu lại | ✔ |
| AC-PAY-05 | Điều chỉnh đã duyệt | — | Phiếu gốc nguyên vẹn; không tạo hồ sơ/giao dịch thanh toán | ✔ |
| AC-PAY-06 | Nhân viên | Xem phiếu | Không thấy điều chỉnh chưa công bố | ✔ |
| AC-PAY-07 | Điều chỉnh đã công bố (D-06) | Nhân viên xem | Thấy bản tóm tắt chênh lệch, không thấy lý do nội bộ | ○ Pha 5 |
| AC-PAY-08 | Phiếu đã thanh toán, điều chỉnh dương (D-05) | Duyệt | Tạo đúng **một** hồ sơ chi bổ sung liên kết; không đổi hồ sơ đã chi | ○ Pha 5 |
| AC-PAY-09 | Một dòng trong danh sách lương | Xem | Bốn chip riêng: Công, Phiếu, Điều chỉnh, Thanh toán | ○ Pha 5 |
| AC-PAY-10 | Mọi đường ghi lương | Thực hiện | Đúng một dòng audit cùng transaction; audit lỗi ⇒ rollback | ✔ (`F06 real DB`) |
| AC-PAY-11 | Công thức lương | Chạy test hồi quy | Kết quả không đổi so với bản đã duyệt | ◐ giữ nguyên mã `calculateAutoSalaryItems`; cần test snapshot ở Pha 5 |

### 2.5 Giao diện và truy cập (AC-UI)

| ID | Tiêu chí | Trạng thái |
|---|---|---|
| AC-UI-01 | Mỗi màn có một hành động tiếp theo rõ ràng hoặc nêu ai đang chờ | ◐ **Đã có** ở hộp việc (nút + người phụ trách theo nhiệm vụ) và chi tiết hồ sơ (“Bước tiếp theo”, test `guide-foundation`); chưa có ở màn Ngân hàng/Công nợ/Lương |
| AC-UI-02 | Test nội dung: không có “đồng bộ ngân hàng”, “kết nối ACB”, “tự động chuyển”, “Lương đã về” gắn với phát hành | ○ Pha 1 |
| AC-UI-03 | Tương phản ≥ 4.5:1; vùng chạm ≥ 44px; điều hướng bàn phím; `aria-live` cho kết quả thao tác | ◐ **axe-core 0 vi phạm** (WCAG 2.0/2.1 A+AA + best-practice) trên tổng quan+hộp việc+hướng dẫn và chi tiết hồ sơ; chưa kiểm các màn khác, chưa kiểm bằng trình đọc màn hình thật |
| AC-UI-04 | Biểu mẫu: lỗi hiện cạnh trường khi rời trường, tiếng Việt, kèm cách khắc phục | ○ Pha 2 |
| AC-UI-05 | Lưu nháp tự động 30 giây; thoát khi chưa lưu ⇒ hỏi | ○ Pha 2 |
| AC-UI-06 | Mất mạng giữa chừng không mất dữ liệu đang nhập; “Kiểm tra trạng thái” dùng cùng mã thao tác | ○ Pha 2 |
| AC-UI-07 | Màn hẹp (375px): cột đơn, không cuộn ngang trang | ◐ |
| AC-UI-08 | Một hệ thống thành phần dùng chung — không tạo kiểu riêng từng màn | ◐ `FourStatusBar`, `TaskInbox`, `GuidePanel`, `errorCatalog` dùng chung; `MoneyInput`/`PartyPicker`/`Stepper` ○ Pha 2 |

### 2.6 Hướng dẫn (AC-HELP)

| ID | Cho | Khi | Thì |
|---|---|---|---|
| AC-HELP-01 | Người dùng mới | Đăng nhập lần đầu | Được hỏi “Xem hướng dẫn nhanh?” với Có / Để sau / Không hỏi lại; không chặn thao tác |
| AC-HELP-02 | Đã đóng chuyến tham quan | Đăng nhập lại | Không tự hiện; nút Trợ giúp vẫn mở lại được |
| AC-HELP-03 | Mọi màn tài chính | Bấm `?` hoặc nút Trợ giúp | Ngăn bên phải mở đúng bài theo màn và vai trò |
| AC-HELP-04 | Mọi mã lỗi trong `errorCatalog` | Xảy ra | Có “điều gì · vì sao · làm gì” và nút khắc phục |
| AC-HELP-05 | Tooltip thuật ngữ | Hover / focus / chạm | Hiện định nghĩa ≤ 2 câu; đóng bằng Esc |
| AC-HELP-06 | Chế độ thực hành (D-18) | Bật | Dải cảnh báo cố định; không gửi thông báo, không tải lên bucket thật; token thực hành không truy cập được tổ chức thật (test tự động) |
| AC-HELP-07 | Nội dung bài | CI | Schema hợp lệ; không từ cấm; `lastVerifiedAgainst` còn khớp |
| AC-HELP-08 | Người dùng bật “đừng tự hiện” | — | Không có gì tự hiện, mọi thứ vẫn mở được bằng tay |
Nền tảng **đã có** ở Pha 1 cho 3 màn: hướng dẫn tự mở một lần mỗi người dùng/chủ đề, mở lại bằng nút, lưu cục bộ theo thiết bị, không buộc xem lại (AC-HELP-02, -03 một phần, -08 một phần; test `guide-foundation` + trình duyệt thật). **Chưa có:** tour nhiều bước theo vai trò, tooltip thuật ngữ, trung tâm trợ giúp có tìm kiếm, chế độ thực hành, lưu tiến độ trên máy chủ (○ Pha 6). AC-HELP-04 (danh mục lỗi): ◐ có `errorCatalog` cho 11 thông điệp hiện có, chưa phủ đủ.

### 2.6b Kiểm soát nhật ký và truy vết (AC-AUDIT)

| ID | Tiêu chí | Trạng thái |
|---|---|---|
| AC-AUDIT-01 | Mọi bước ghi tiền/duyệt có người, giờ, lý do (nếu bắt buộc), trước → sau | ✔ Accounting (`AccountingHistory`), Payroll (`AuditLog`) |
| AC-AUDIT-02 | Audit lỗi ⇒ nghiệp vụ rollback | ✔ (FK thật) |
| AC-AUDIT-03 | Hồ sơ lương không ghi số tiền vào audit import; ghi trước/sau cho xóa để khôi phục | ✔ |
| AC-AUDIT-04 | Mỗi lỗi 5xx có `requestId` truy vết được | ○ Pha 6 |

## 3. Chứng minh “nhanh hơn / dễ hơn” — giao thức đo (bắt buộc trước khi tuyên bố)

**Lưu ý:** hiện **chưa** có số đo thực. Số bước dưới đây là *đếm tĩnh* từ mã (`13` §7); chỉ là giả thuyết cần được xác nhận bằng thử nghiệm.

### 3.1 Thiết kế thử nghiệm

| Yếu tố | Quy định |
|---|---|
| Người tham gia | ≥ 5 **kế toán có kinh nghiệm** và ≥ 5 **nhân viên mới** (chưa từng dùng module), mỗi nhóm thử cả hai giao diện (cũ/mới) theo thứ tự cân bằng |
| Môi trường | Chế độ thực hành/dữ liệu mẫu (D-18), không dùng dữ liệu thật |
| Tác vụ chuẩn | T1 ghi nhận một khoản chi đã có sao kê; T2 lập và gửi duyệt một hồ sơ chi có chứng từ; T3 quyết toán một khoản tạm ứng; T4 tìm việc cần làm hôm nay; T5 ghi nhận điều chỉnh lương; T6 giải thích trạng thái của một hồ sơ cho người khác (đúng/sai) |
| Số đo | Thời gian hoàn thành (s), số bước/nhấp, số trường nhập, **số lần nhập lại cùng một giá trị**, số lỗi/thất bại, tự đánh giá độ khó (SEQ 1–7), có cần hỏi người khác không |
| Ghi nhận | Tự động qua sự kiện ẩn danh (`16` §11) + ghi chú người quan sát |

### 3.2 Mục tiêu đề xuất (để PO chấp thuận, **không** phải kết quả)

| Tác vụ | Số đo | Nền (cần đo) | Mục tiêu đề xuất |
|---|---|---|---|
| T1 | Số lần nhập lại số/ngày/mã | 3 (đếm tĩnh) | 0 |
| T1 | Số màn/hộp thoại | ≈ 8 (đếm tĩnh) | ≤ 3 |
| T2 | Số trường văn bản tự do | 3 (đối tượng, nhóm, kho) | ≤ 1 |
| T4 | Thời gian biết “việc hôm nay” | đo | giảm ≥ 50 % so với nền |
| T6 | Tỷ lệ người mới giải thích đúng trạng thái | đo | ≥ 90 % |
| Tổng | Tỷ lệ hoàn thành không cần trợ giúp (người mới, T1–T3) | đo | ≥ 80 % |

Ngưỡng cụ thể do PO chốt sau khi có số nền; tài liệu không tự đặt cam kết hiệu quả.

### 3.3 Chống sai sót (đo được bằng test, không cần người)

| Chỉ số | Cách kiểm |
|---|---|
| Không còn ba nguồn lệch số/ngày/mã | Test: T1 mới tạo Movement từ sao kê với giá trị **đúng bằng** sao kê (AC-BANK-04) |
| Không ghi đè âm thầm | Test `version` bắt buộc (AC-FLOW-05) |
| Bắt trùng khác mã | Test duplicate-check (AC-FLOW-12) |
| Không tự chuyển tiền ngầm | Test không có Movement khi duyệt/điều chỉnh (AC-FLOW-06, AC-PAY-05) |

## 4. Điều kiện chấp nhận cho từng pha (liên kết `18`)

| Pha | Điều kiện qua cổng |
|---|---|
| Pha 1 | AC-FLOW-09, AC-UI-01/02/08, AC-BANK-05; nền đo xong |
| Pha 2 | AC-FLOW-05/07/12, AC-UI-04/05/06; không hồi quy `accounting*.test.cjs` |
| Pha 3 | AC-ROLE-10/11/12, AC-FLOW-13; ma trận `14` §3 đầy đủ bằng test HTTP |
| Pha 4 | AC-BANK-04/06/07, AC-FLOW-11; hai kết nối không tạo trùng |
| Pha 5 | AC-PAY-07/08/09/11 |
| Pha 6 | AC-HELP-01…08, AC-AUDIT-04 |
| Pha 7 | Sau D-09/10/17 (chưa định nghĩa) |
| Mọi pha | Test thật PostgreSQL + HTTP; `tsc`, build, test web-admin; staging (khi mở blocker) trước production |

## 5. Danh sách việc **chưa** được chứng minh (trung thực)

Chưa có số đo người dùng; chưa chạy staging Supabase (storage thật, pgbouncer); chưa kiểm toàn bộ truy cập (axe); giao diện mới (S01…S13) chưa tồn tại; các quyết định D-xx chưa chốt; `api-idor-regression` còn 4 điểm FAIL có sẵn (không thuộc phạm vi lương) cần chủ sở hữu điểm danh/vị trí xử lý.
