# Giai đoạn 1: kế toán thao tác đơn giản (báo cáo)

**Nhánh:** `feat/salary-advance`, worktree `C:\Users\CUONG\w1ux`, tách từ `1e4e58c5` (nhánh UX đã báo cáo).
- Có 2 commit: (1) API + mobile ứng lương, (2) giao diện web Giai đoạn 1.
- Chưa push, chưa deploy, chưa chạy migration production. Không đụng ACB/SePay hay Cổng 3.

## 1. Đã làm được gì trên giao diện thật

| Màn | Trước | Bây giờ |
|---|---|---|
| **Ứng lương** (mới) | Không có. Phải lập hồ sơ “Tạm ứng” chung cho từng người, qua form 5 bước | **Một màn hình:** danh sách nhân viên, ô tích, ô tiền từng người, tổng tiền, nút “Xác nhận ứng lương X đ”. Bên dưới là danh sách ứng lương với trạng thái và nút “Đã chuyển khoản” |
| **Thu & Chi** | Form 5 bước, rồi “Ghi nhận”, rồi “Ghi đã chi” | **Một màn hình:** Chi/Thu · người nhận/trả · số tiền · nội dung · đã trả chưa (tiền mặt/chuyển khoản) · chứng từ nếu có. Ngày, nhóm, kho, ghi chú, mã phiếu nằm trong “Thêm chi tiết” |
| **Ứng tiền công việc** | Form 5 bước, đối tượng là “đối tác” | **Một màn hình:** chọn nhân viên trong danh sách công ty · số tiền · mục đích · đã đưa chưa. Quyết toán từng phần như cũ |
| **Công nợ** | Form 5 bước | **Một màn hình:** Phải trả / Phải thu · người · số tiền · nội dung · hạn. Danh sách mặc định hiện khoản còn mở; nút “Ghi đã trả/đã thu” trên từng dòng |
| **Menu** | 10 mục, “Sổ quỹ (cũ)” nằm giữa các việc hằng ngày | Hôm nay · Thu & Chi · **Ứng tiền** (Ứng lương / Ứng tiền công việc) · Công nợ · Lương · Sao kê & đối soát · Tiền công ty · Báo cáo · Thiết lập. Sổ quỹ cũ và Hướng dẫn chuyển vào Thiết lập |
| **Trạng thái** | “Đối chiếu hồ sơ” được nhắc như việc bắt buộc sau mọi lần thu/chi | Tách rõ: Đã lưu hồ sơ (Bản nháp / Đã ghi nhận) · Tiền (Chưa chi / Đã chi) · **Ngân hàng: Đã đối soát** (mới, khi dòng tiền đã khớp sao kê). Đối chiếu hồ sơ không còn bắt buộc |

Không còn nút nào trong các việc hằng ngày mở form 5 bước. Form 5 bước chỉ còn cho lương (vẫn cần chủ duyệt), chuyển tiền nội bộ và sửa bản nháp.

## 2. Người dùng thao tác thế nào

- **Ứng lương:**
  1. Vào Ứng tiền › Ứng lương.
  2. Gõ số tiền cạnh tên từng người (ô tự được tích).
  3. Bấm “Xác nhận ứng lương 3.500.000 đ” một lần.
  4. Chuyển khoản xong, bấm “Đã chuyển khoản” trên dòng của người đó, rồi “Xác nhận đã chuyển”. Mã giao dịch không bắt buộc.
- **Ghi khoản chi:** Hôm nay › Ghi khoản chi → chọn người nhận → số tiền → nội dung → “Đã chi” → bấm “Ghi khoản chi 350.000 đ”.
- **Ứng tiền công việc:** Ứng tiền › Ứng tiền công việc → chọn nhân viên → số tiền → mục đích → “Đã đưa” → Ghi. Khi nhân viên nộp biên nhận: mở khoản ứng, bấm “Quyết toán / hoàn ứng”.

## 3. Số bước và số ô nhập đã giảm

| Việc | Trước | Sau |
|---|---|---|
| Ghi một khoản chi đã trả | 5 bước form + 2 lần xác nhận, khoảng 9 ô bắt buộc, 4 ô tick | 1 màn hình, 4 lựa chọn bắt buộc (người, số tiền, nội dung, đã chi), 1 nút |
| Ứng lương cho 2 người | 2 hồ sơ, mỗi hồ sơ khoảng 10 lần bấm | 2 ô tiền + 1 nút |
| Ghi đã chuyển khoản | Form với mã giao dịch bắt buộc + 2 ô tick | 1 nút + 1 nút xác nhận; mã tự sinh nếu để trống |
| Khoản chi chưa có chứng từ | Phải gõ lý do mới ghi được | Lưu được ngay ở trạng thái “thiếu chứng từ”, bổ sung sau |

## 4. API và database xử lý thế nào

- **Bảng mới `SalaryAdvance`** (migration `20261113090000_salary_advance`). Migration chỉ thêm, không sửa hay xóa dòng nào, chạy lại không lỗi. Đã chạy trên database thử nghiệm.
  - Mỗi khoản ứng lương là một khoản chi bình thường trong sổ (nhóm “Ứng lương”), nên vào sổ tiền, đối soát sao kê và số liệu tiền như mọi khoản chi khác.
  - Bảng này chỉ nối khoản đó với nhân viên, lần xác nhận, lần chuyển khoản và phiếu lương đã trừ.
- **Chống ghi trùng:**
  - Mỗi lần xác nhận có một mã riêng. Bấm lại, mất mạng rồi gửi lại, hay bấm 2 lần cùng lúc đều không tạo khoản thứ hai.
  - “Đã chuyển khoản” bấm 2 lần không ghi tiền 2 lần.
- **Không trừ lương hai lần:**
  - Khi nhập bảng công, khoản ứng đã chuyển khoản thành một dòng “Ứng lương” trên phiếu lương nháp và được gắn vào đúng phiếu đó.
  - Tháng sau không trừ lại. Khoản chưa chuyển khoản thì không trừ.
  - Ứng sau khi đã nhập bảng công: dùng API “Trừ ứng lương vào phiếu nháp”.
  - Phiếu đã phát hành không bao giờ bị sửa. Chủ vẫn là người duyệt và phát hành phiếu lương.
- **Thông báo:**
  - Dùng bảng `Notification` và cơ chế push có sẵn. Thêm 2 cột để thông báo trỏ tới đúng khoản ứng.
  - Thông báo trong app được lưu cùng giao dịch, nên đã lưu khoản ứng thì chắc chắn có thông báo. Push gửi sau, mỗi sự kiện một lần.
  - Nội dung đúng câu của chủ, không bao giờ ghi “đã nhận tiền”.
- **Chưa có ACB vẫn dùng được:** vẫn ghi được “đã chuyển khoản”. Khoản đó vào sổ tiền khi chủ thiết lập tài khoản.
- **Quyền:**
  - Chỉ kế toán và SUPER_ADMIN dùng màn ứng lương. Nhân viên và IT nhận 403.
  - Danh sách chỉ gồm tài khoản đang hoạt động của công ty. Nhân viên chỉ đọc được ứng lương của chính mình.
- **Hồ sơ thu chi:** thêm cờ “đã đối soát ngân hàng” vào danh sách hồ sơ. Ứng lương được loại khỏi lời nhắc “Bổ sung chứng từ”.

## 5. Web và mobile đã liên thông thật chưa

- **Đã liên thông qua API thật:**
  - Kế toán xác nhận ứng lương trên web → mỗi nhân viên được chọn có đúng 1 thông báo trong hộp thư app (`/notifications/my`), trỏ tới khoản ứng của mình.
  - Ghi “đã chuyển khoản” → thêm đúng 1 thông báo.
  - Đã kiểm tra trên database thử nghiệm với 3 nhân viên.
- **App mobile:**
  - Màn Lương có thẻ mới “Ứng lương” (chỉ khoản của mình, trạng thái dễ hiểu).
  - Bấm thông báo trong hộp thư hoặc bấm push đều mở đúng khoản ứng.
  - Đã kiểm chứng bằng test render, test định tuyến và typecheck.
- **Chưa kiểm chứng trên điện thoại hoặc emulator thật:**
  - Máy này không có emulator.
  - App bản web không chạy được vì lỗi có sẵn: SQLite của app không hỗ trợ trình duyệt.
  - Push thật cần thiết bị.
  - Điện thoại đang cài APK 1.0.6 cần bản cập nhật OTA mới có thẻ “Ứng lương”, vì JS mới chỉ nằm trên nhánh này, chưa phát hành. Không cần APK mới: không thêm thư viện native.

## 6. Test đã đạt

| Bộ test | Kết quả |
|---|---|
| Ứng lương, Postgres thật (`salary-advance-http`) | **16/16**: đúng kịch bản nghiệm thu 3 nhân viên chọn 2; đúng 2 khoản; thông báo đúng người, đúng 1 lần; bấm lại hoặc bấm đồng thời không trùng; chuyển 1 người, người kia vẫn chờ; không ACB vẫn ghi được; trừ lương 1 lần, tháng sau không trừ lại; phiếu đã phát hành không bị sửa; quyền; khác tổ chức; số tiền 0, âm, chữ, thập phân bị chặn |
| Hồi quy tiền và quyền API | m2 14, wave1 23, accountant-role 11, tasks 9, p0-bank 13, privacy 4, parties 21, accounts 15, financial-rbac 16, payroll-p0 26, payroll-adjustments 11, payroll-run 20: **đều đạt** |
| Web | accounting-ux **19/19**, entry-wizard 16, my-work 6, money-overview 7, funder 5, visual-guides, nav-items, role-gating: **đều đạt** |
| Mobile | salary-advance-mobile **6/6**; push-notifications, mobile-pay, mobile-foundation: đạt. `mobile-assign-inbox` và `home-today` fail giống hệt trên `b0311583` (lỗi có sẵn) |
| Build | Typecheck web, API, mobile: đạt. Production build web (Next 16): đạt. Build API (`tsc`): đạt |
| Trình duyệt (1366×768) | Ứng lương: chọn 2 người, xác nhận, chuyển 1 người, người kia vẫn chờ. Ghi khoản chi tiền mặt không chứng từ. Ứng tiền công việc 2.000.000 đ. Cả 3 đều ghi thành công, trạng thái đúng |

## 7. Phần còn chưa hoạt động hoặc chưa làm

- **Mobile:** chưa kiểm chứng trên thiết bị (mục 5). Màn hình riêng cho kế toán trên mobile, chụp chứng từ, trang chủ theo vai trò: **Giai đoạn 3**.
- **Chứng từ & dữ liệu** (nhập Excel, Google Sheets/Docs): **Giai đoạn 2**. Chưa có menu này, để không tạo mục dẫn tới trang trống.
- **Trên web:**
  - Nút “Trừ ứng lương vào phiếu nháp” mới có API, chưa có nút ở màn Lương.
  - Màn Công nợ chưa được thử trên trình duyệt (form dùng chung với Thu & Chi, logic đã có test).
- **Cảnh báo khoản lớn:** hiện chỉ cảnh báo “có thể đã nhập rồi”. Chưa có ngưỡng số tiền, vì chủ chưa chọn ngưỡng (trước đây chủ quyết định không đặt ngưỡng mặc định).
- **Một rủi ro cần biết:** nếu kế toán tự xóa dòng “Ứng lương” trên phiếu nháp, khoản ứng vẫn gắn với phiếu đó và không bị trừ ở kỳ khác.

## 8. Commit

Hai commit trên `feat/salary-advance`; xem `git log --oneline -3`.

## 9. Tự nghiệm thu

Được. Môi trường thử nghiệm đang chạy:
- Web: http://localhost:3011
- API: cổng 4011, database `tracking_ux_e2e`

Tài khoản thử nghiệm: `accountant` (kế toán), `superadmin`, nhân viên `nv01`…`nv05`. Mật khẩu ở mục `password` trong `apps/api-server/scripts/e2e-local.seed.example.json`. Toàn bộ là dữ liệu thử nghiệm.

Trên database thử nghiệm đã có sẵn từ lần thử: Nguyễn Văn An đã chuyển 1.500.000 đ, Trần Thị Bình đang chờ 2.000.000 đ.
