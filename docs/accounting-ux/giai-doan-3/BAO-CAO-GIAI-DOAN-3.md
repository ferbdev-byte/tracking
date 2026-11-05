# Giai đoạn 3: Mobile App V1 cho kế toán (báo cáo)

**Nhánh:** `feat/salary-advance`, worktree `C:\Users\CUONG\w1ux`, nối tiếp Giai đoạn 1 (`652c5dfe`, `81d89919`) và Giai đoạn 2 (`880bd88f`).
- Giai đoạn 3 là 1 commit riêng.
- Chưa push, chưa deploy, chưa phát hành OTA. Không có migration mới.
- Không đụng GPS, chấm công, BackgroundTasks, CheckinQueue, AttendanceQueue, socket, TokenStorage hay JWT.

## 1. Đã làm được gì trên giao diện

| Màn | Có gì |
|---|---|
| **Tab “Kế toán”** (mới, chỉ vai trò Kế toán) | Thanh dưới của kế toán thành: Hôm nay · **Kế toán** · Ca làm · Công việc · Tôi. Phiếu lương của kế toán chuyển vào “Tôi”, như các vai trò quản lý |
| **Màn Kế toán** (trước là “Kế toán nhanh”, chỉ xem) | 5 nút: Ghi khoản chi · Ghi khoản thu · Ứng lương · Ứng tiền công việc · Chụp chứng từ. Danh sách “Chứng từ còn thiếu”. Giữ nguyên số liệu tháng, việc kế toán và duyệt điều chỉnh lương (chỉ SUPER_ADMIN duyệt) |
| **Hôm nay** | Thẻ mới “Kế toán hôm nay” cho Kế toán và SUPER_ADMIN: số việc cần xử lý, số hồ sơ thiếu chứng từ. SUPER_ADMIN thấy thêm số điều chỉnh lương chờ duyệt. Nhân viên không thấy thẻ này |
| **Ghi khoản chi / Ghi khoản thu** (mới) | Một màn hình: số tiền (tự thêm dấu chấm) · nội dung · người nhận/trả (không bắt buộc) · đã chi chưa · tiền mặt hay chuyển khoản · ngày (mặc định hôm nay) · ảnh chứng từ (chụp hoặc chọn, không bắt buộc) · một nút “Ghi khoản chi 350.000 đ” |
| **Ứng tiền công việc** (mới) | Cùng màn trên, chọn nhân viên trong danh sách công ty, ghi mục đích |
| **Ứng lương** (mới) | Danh sách nhân viên, gõ tiền cạnh tên → “Xác nhận ứng lương 3.500.000 đ (2 người)”. Bên dưới là danh sách “Chờ chuyển khoản”, mỗi dòng có nút “Đã chuyển khoản” và hỏi xác nhận một lần |
| **Chụp chứng từ** (mới) | Đúng thứ tự chủ yêu cầu: 1) chụp hoặc chọn ảnh, 2) chọn hồ sơ đang thiếu chứng từ, 3) “Gửi chứng từ” |
| **Hồ sơ** (mới) | Số tiền, người, ngày, trạng thái (Đã ghi nhận · Đã chi đủ · Thiếu chứng từ). Danh sách chứng từ, ảnh “Xem” được ngay. Nút “Chụp chứng từ” / “Chọn ảnh” để thêm |

Ảnh trong thư mục này:
- `01-tab-ke-toan.jpg`
- `02-ghi-khoan-chi.jpg`
- `03-ghi-khoan-chi-nut-ghi.jpg`
- `04-ung-luong.jpg`
- `05-chup-chung-tu.jpg`
- `06-ho-so-va-chung-tu.jpg`
- `07-ung-tien-cong-viec.jpg`

**Lưu ý về ảnh:** đây là ảnh dựng chính các màn hình của app bằng react-native-web trên trình duyệt, với **dữ liệu mẫu**. Không phải ảnh chụp từ điện thoại. App không chạy được trên Expo web (lỗi SQLite có sẵn) và máy này không có emulator.

## 2. Người dùng thao tác thế nào

- **Ghi một khoản chi trên điện thoại:**
  1. Kế toán › Ghi khoản chi.
  2. Gõ số tiền, nội dung.
  3. (Tùy chọn) chụp hóa đơn.
  4. Bấm “Ghi khoản chi 350.000 đ”.

  Màn hình hiện từng bước máy chủ đã xác nhận, rồi báo “Đã ghi nhận khoản chi 350.000 đ”, kèm nút “Mở hồ sơ”.
- **Biên nhận của khoản đã ghi trên web:** Kế toán › Chụp chứng từ › Chụp ảnh › chọn hồ sơ › Gửi chứng từ. Không cần gửi ảnh qua Zalo, không ghi lại giao dịch.
- **Ứng lương:** Kế toán › Ứng lương › gõ tiền cạnh tên từng người › Xác nhận. Chuyển khoản xong: “Đã chuyển khoản” › “Xác nhận đã chuyển”.
- **Mất mạng giữa chừng:** bấm lại cùng nút. Phần đã lưu không bị ghi lần hai, phần còn thiếu được làm tiếp.

## 3. Số bước giảm

| Việc | Trước | Sau |
|---|---|---|
| Kế toán ghi một khoản chi khi đang ở ngoài | Không làm được trên điện thoại (“Kế toán nhanh” chỉ xem). Phải mở web trên máy tính | 1 màn hình, 2 ô bắt buộc (số tiền, nội dung), 1 nút |
| Gắn biên nhận cho khoản đã ghi trên web | Chụp ảnh, gửi Zalo, người ở máy tính tải về rồi tải lên web | Chụp › chọn hồ sơ › Gửi (3 thao tác trên cùng một màn) |
| Ứng lương khi không ngồi máy tính | Không làm được | Gõ tiền cạnh tên + 1 nút; “Đã chuyển khoản” 2 lần bấm |
| Kế toán biết hôm nay có việc gì | Vào Tôi › Kế toán nhanh | Thẻ “Kế toán hôm nay” ngay trên Hôm nay, và tab Kế toán |

## 4. API và database xử lý thế nào

- **Không có migration, không có bảng mới.**
- **Một API đọc mới:** `GET /accounting/documents/missing`.
  - Trả các khoản chi, phải trả, chuyển tiền đi còn hiệu lực mà chưa có chứng từ, mới nhất trước, tối đa 50.
  - Ứng lương không bao giờ bị đòi hóa đơn.
  - Chỉ Kế toán và SUPER_ADMIN gọi được. Luôn lọc theo công ty.
- **Mọi thao tác ghi dùng lại đúng các API web đang dùng:**
  - tạo hồ sơ;
  - tải chứng từ (kèm số phiên bản);
  - ghi nhận;
  - ghi tiền;
  - ứng lương (theo lô);
  - đánh dấu đã chuyển khoản.

  Vì vậy không có luật nghiệp vụ thứ hai trên điện thoại.
- **Chống ghi trùng:**
  - Mã hồ sơ và mã thanh toán được tạo một lần trên điện thoại cho mỗi lần ghi.
  - Trước khi gửi, app đọc hồ sơ trên máy chủ và bỏ qua bước đã xong (đã lưu, đã có ảnh, đã ghi nhận, đã ghi tiền).
  - Máy chủ vẫn giữ các chốt chống trùng đã có.
- **Chứng từ:**
  - Ảnh chụp được thu nhỏ (cạnh dài 1280px) rồi gửi.
  - Máy chủ chỉ nhận nội dung JPG/PNG/PDF thật, tối đa 2 MB, tối đa 5 chứng từ mỗi hồ sơ.
  - Ảnh lưu trong database của công ty (bảng `AccountingDocument`), riêng tư theo công ty.
  - Khi xem, app tải ảnh bằng chính phiên đăng nhập vào bộ nhớ tạm của app, không có đường link công khai.
  - Chưa lưu lên Google Drive, và màn hình nói rõ điều đó.
- **Chuyển khoản khi công ty chưa có tài khoản ngân hàng trong sổ** (đúng tình trạng production hiện nay): hồ sơ vẫn được ghi, phần tiền ghi sau, và màn hình nói rõ.

## 5. Web và mobile đã liên thông thật chưa

- **Đã chứng minh bằng test trên Postgres thật** (`mobile-accounting-http`): gửi đúng chuỗi yêu cầu của điện thoại (tạo → tải ảnh → ghi nhận → ghi tiền mặt). Sau đó web mở hồ sơ thấy:
  - trạng thái “đã ghi nhận”;
  - đã chi đủ;
  - 1 chứng từ.

  Tải chứng từ trên web ra **đúng từng byte** của ảnh điện thoại đã gửi.
- **Phía app đã kiểm bằng test** (`accounting-mobile`):
  - app gửi đúng thứ tự đó, đúng số phiên bản, kèm phiên đăng nhập;
  - bấm lại thì không gửi thêm gì.
- **Chưa xác minh trên thiết bị:**
  - camera và thư viện ảnh;
  - tải ảnh lên qua mạng điện thoại;
  - xem ảnh;
  - thông báo push;
  - giao diện trên máy thật.

  Máy này không có emulator, và app không chạy trên Expo web.
- **Điện thoại đang dùng chưa có tính năng này:**
  - Cần (1) deploy API (gồm migration Giai đoạn 1 và 2), rồi (2) phát hành OTA.
  - Không cần APK mới: camera, chọn ảnh, nén ảnh và tải file đều đã có trong APK 1.0.6.

## 6. Test đã đạt

| Bộ test | Kết quả |
|---|---|
| **Mobile kế toán** (`accounting-mobile`, mới) | **14/14**. Gồm:<br>• mã phiếu PC/PT và CK-UL giống web<br>• chọn tài khoản ngân hàng<br>• các lỗi nhập<br>• thứ tự gửi và số phiên bản<br>• thử lại không ghi trùng<br>• thiếu chứng từ → “bổ sung sau”<br>• không có tài khoản công ty → chưa ghi tiền<br>• ứng lương theo lô<br>• dựng các màn hình<br>• thẻ Hôm nay (nhân viên không thấy; chỉ SUPER_ADMIN thấy điều chỉnh lương) |
| **API điện thoại, Postgres thật** (`mobile-accounting-http`, mới) | **5/5**:<br>• quyền (nhân viên, IT nhận 403)<br>• chuỗi ghi của điện thoại, web mở đúng tệp<br>• thử lại không ghi trùng<br>• luật danh sách thiếu chứng từ<br>• khác công ty: không xem, không tải, không gắn được |
| Mobile cũ liên quan | mobile-foundation (thêm luật tab của kế toán), shell-profile (Tôi của kế toán có Lương), salary-advance-mobile 6/6, push-notifications, mobile-pay: **đạt** |
| Typecheck | Mobile `tsc --noEmit`, API `tsc --noEmit`: **đạt** |
| Hồi quy API (Postgres thật) | entry-import 13, salary-advance 16, m2 14, wave1 23, accountant-role 11, tasks 9, p0-bank 13, privacy 4, parties 21, accounts 15, bank-m1 18, financial-rbac 16, payroll-p0-realdb 17, payroll-adjustments 11, payroll-p0-hardening 26, jest payroll-run 8: **đều đạt** |

**Lỗi cũ, không do Giai đoạn 3** (không bộ nào import file Giai đoạn 3 sửa):
- `mobile-assign-inbox`: hỏng ở phần danh sách việc, do ngày trong dữ liệu mẫu cố định (“Xong 09:40 04/11”). Bộ này cũng hỏng trên `b0311583`.
- 6 bộ jest của mobile không chạy được trên máy này, vì jest không nạp được module ESM: `developer-tools`, `gap001`, `gap002b`, `gap004`, `syncLocationsOnly`, `watchdog`.

Web không đổi trong giai đoạn này nên không chạy lại test web.

**Sửa nhỏ khi xem bản dựng:**
- Ô số tiền đẩy chữ “đ” ra khỏi khung: đã sửa.
- Màn Kế toán chỉ tới “Kế toán › Sổ quỹ” trên web, mục đã chuyển vào Thiết lập ở Giai đoạn 1: đã sửa thành “Thiết lập › Sổ quỹ ACB (cũ)”.

## 7. Phần còn chưa làm

- **Chưa thử trên điện thoại thật:** camera, tải ảnh, push, giao diện (mục 5).
- **Chưa làm, thuộc Giai đoạn 4:**
  - “Chụp trước, phân loại sau”: hộp chứng từ chờ gắn hồ sơ. Hiện ảnh phải gắn ngay vào một hồ sơ.
  - Nhân viên gửi biên nhận cho khoản ứng tiền công việc của mình.
  - Nhận Excel, Word làm chứng từ (hiện chỉ JPG/PNG/PDF).
  - Một chứng từ gắn nhiều hồ sơ.
  - Google Drive và Google Docs.
- **Mất mạng:** ghi tiền và gửi ảnh trên điện thoại cần mạng. Mất mạng thì app báo rõ và cho bấm lại an toàn, không có hàng đợi ngoại tuyến cho kế toán.
- **Vẫn làm trên web:** sửa nội dung, ghi thêm tiền, quyết toán, điều chỉnh, đối soát sao kê, nhập Excel, báo cáo. Màn Hồ sơ trên điện thoại ghi rõ điều này.
- **Xem PDF:** app chỉ hiện tên tệp PDF; mở trên web.

## 8. Commit

1 commit Giai đoạn 3 trên `feat/salary-advance`; xem `git log --oneline -5`.

## 9. Tự nghiệm thu

- **Trên điện thoại: chưa được.** Cần deploy API (kèm migration Giai đoạn 1 và 2) rồi phát hành OTA, vì điện thoại gọi API production.
- **Hiện tại tự xem được:**
  - các ảnh trong thư mục này;
  - kết quả test ở mục 6.
- **Web:** Giai đoạn 3 không đổi gì trên web. Môi trường web thử nghiệm (http://localhost:3011, database `e2e`) đang tắt; bật lại như hướng dẫn Giai đoạn 1 nếu cần. Dữ liệu do test Giai đoạn 3 tạo nằm ở database thử nghiệm riêng `p0test_ux`, không hiện trên web thử nghiệm.

Tài khoản thử nghiệm: `accountant` (kế toán), `superadmin`. Mật khẩu ở mục `password` trong `apps/api-server/scripts/e2e-local.seed.example.json`.
