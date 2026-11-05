# Giai đoạn 2: Chứng từ & dữ liệu (báo cáo)

**Nhánh:** `feat/salary-advance`, worktree `C:\Users\CUONG\w1ux`, nối tiếp 2 commit Giai đoạn 1.
- Giai đoạn 2 là 1 commit riêng.
- Chưa push, chưa deploy, chưa chạy migration production. Không đụng ACB/SePay, Google 5TB hay Cổng 3.

## 1. Đã làm được gì trên giao diện thật

Menu Kế toán có mục mới **Chứng từ & dữ liệu** (`/accounting/data`), nằm sau Lương. Trang này gồm:

| Phần | Làm gì |
|---|---|
| **Nhập thu chi, công nợ từ Excel** | Chọn tệp .xlsx hoặc .csv, hoặc bấm “Tải tệp mẫu” |
| **Bước 1 · Kiểm tra cột** | Hệ thống tự nhận cột theo tiêu đề tiếng Việt. Kế toán sửa được: hàng tiêu đề, trang tính, từng cột. Thiếu cột thì chọn giá trị chung: loại cho mọi dòng, đã thu/chi chưa, tiền mặt hay chuyển khoản |
| **Bước 2 · Xem trước** | Mỗi dòng ghi một trong bốn kết quả: Sẽ nhập · Có thể trùng (ô “Vẫn nhập”) · Đã nhập trước · Lỗi (kèm lý do). Có số đếm từng loại, nút “Tải danh sách lỗi”, nút “Nhập dữ liệu (N dòng)” |
| **Kết quả** | Số hồ sơ đã nhập, số dòng trùng, số dòng lỗi. Tải danh sách lỗi. Xem từng dòng |
| **Các lần nhập** | Nhật ký gồm thời gian, tệp, nguồn, người nhập, số đã nhập / trùng / lỗi. Từng dòng có nút “Mở hồ sơ” |
| **Chứng từ gốc** | Ghi rõ ảnh, PDF đính kèm trong từng hồ sơ. Google Docs/Drive **chưa kết nối** |

Tệp nhận được:
- Có cột Loại (Thu / Chi / Phải thu / Phải trả).
- Sổ quỹ kiểu “Thu | Chi” hai cột.
- Một cột số tiền có dấu (âm là chi). Chỉ dùng khi kế toán chọn cách đọc này.
- Ô ngày kiểu Excel, ô công thức (lấy giá trị đã tính), nhiều trang tính.
- Dòng trống và dòng “Tổng cộng” được bỏ qua.

Trong hồ sơ, tab Lịch sử có dòng “Nhập từ tệp Excel”, ghi tên tệp nguồn và số dòng trong tệp.

Ảnh chụp trong thư mục này:
- `01-tai-tep-va-anh-xa-cot.jpg`
- `02-xem-truoc-loi-va-trung.jpg`
- `03-ket-qua-nhap.jpg`
- `04-nhat-ky-tung-dong.jpg`
- `05-ho-so-ghi-nguon-tep.jpg`
- `06-nhap-lai-cung-tep-khong-trung.jpg`

## 2. Người dùng thao tác thế nào

1. Kế toán › Chứng từ & dữ liệu › chọn tệp Excel.
2. Xem cột đã nhận đúng chưa (thường không phải sửa).
3. Đọc bảng xem trước:
   - Dòng lỗi ghi lý do, ví dụ “32/10/2026” không phải ngày.
   - Dòng có thể trùng chỉ được nhập khi kế toán tích “Vẫn nhập”.
4. Bấm “Nhập dữ liệu (7 dòng)”.
5. Dòng lỗi: bấm “Tải danh sách lỗi”. Tệp tải về có đúng các ô gốc cộng cột lý do. Sửa trong Excel rồi nhập lại; dòng đã nhập tự bỏ qua.

**Google Sheets:** Tệp › Tải xuống › Microsoft Excel (.xlsx), rồi nhập tệp đó. Có thể đánh dấu “Tệp tải về từ Google Sheets” để nhật ký ghi đúng nguồn.

## 3. Tải lên, xem trước, nhập

| Yêu cầu | Cách đáp ứng |
|---|---|
| Không ghi ngay khi tải lên | Tệp chỉ được đọc trong trình duyệt. Xem trước gọi API chỉ đọc. Chỉ nút “Nhập dữ liệu” ghi |
| Kiểm tra lỗi | Kiểm hai lớp: trang web (đọc được hay không) và máy chủ (kiểm lại toàn bộ theo đúng quy tắc hồ sơ). Dòng trang không đọc được gửi kèm lý do và được ghi là lỗi, không bao giờ được nhập |
| Kiểm tra trùng | (a) Dòng đã nhập trước, từ bất kỳ tệp nào: bỏ qua. (b) Giống một hồ sơ đã có (cùng chiều tiền, số tiền, người, ±3 ngày): chờ “Vẫn nhập”. (c) Hai dòng giống hệt trong cùng tệp: dòng sau chờ “Vẫn nhập” |
| Không nhập trùng khi tải lại | Mỗi dòng có một mã nội dung (SHA-256: loại, ngày, số tiền, người, nội dung, số chứng từ). Database chặn tạo hồ sơ hai lần cho cùng mã |
| Bấm 2 lần, mất mạng rồi bấm lại | Mỗi lần xác nhận có một mã. Gửi lại trả về kết quả lần đầu, không ghi thêm |
| Kết quả, danh sách lỗi | Có số đếm và tệp Excel danh sách lỗi |
| Nhật ký nguồn, người thực hiện | Bảng nhập ghi tên tệp, SHA-256, nguồn (Excel / CSV / Google Sheets tải về), người nhập, giờ, cách ánh xạ cột, kết quả từng dòng. Ghi thêm vào AuditLog |
| Truy vết file nguồn | Hồ sơ → lịch sử “Nhập từ tệp Excel” (tệp, dòng). Nhật ký → “Mở hồ sơ” |

## 4. API và database xử lý thế nào

- **Migration `20261114090000_accounting_import`:**
  - Chỉ thêm hai bảng: `AccountingImport` (một lần nhập) và `AccountingImportRow` (kết quả từng dòng, gắn với hồ sơ).
  - Có chỉ mục duy nhất từng phần để chặn tạo trùng. RLS bật.
  - Không sửa hay xóa dòng nào; chạy lại không lỗi. Đã chạy trên 2 database thử nghiệm.
- **Không có database thứ hai:** mỗi dòng hợp lệ được ghi qua đúng luồng ghi tay:
  - Tạo hồ sơ.
  - “Ghi nhận” trực tiếp (như Giai đoạn 1).
  - Nếu dòng ghi đã thu/chi: ghi thêm dòng tiền.
  - Vì vậy hồ sơ nhập vào sổ tiền, đối soát sao kê, việc hôm nay, báo cáo như hồ sơ gõ tay.
- **Chứng từ:** khoản chi và phải trả nhập từ Excel được ghi lý do “Nhập từ tệp …, dòng …; chứng từ gốc bổ sung sau”, nên sẽ hiện ở việc “Bổ sung chứng từ”.
- **Chuyển khoản khi chưa có tài khoản ngân hàng công ty:** hồ sơ vẫn được ghi, phần tiền ghi sau, và màn hình nói rõ điều đó. Có đúng 1 tài khoản thì ghi luôn qua tài khoản đó. Có nhiều tài khoản thì kế toán chọn.
- **Lỗi một dòng không làm hỏng cả tệp:** mỗi dòng ghi trong một savepoint riêng.
- **Một tổ chức chỉ chạy một lần nhập tại một thời điểm** (khóa advisory). Hai người nhập cùng tệp cùng lúc vẫn chỉ ra một bộ hồ sơ.
- Mỗi lần nhập tối đa 500 dòng; tệp tối đa 5MB.
- **API:** `POST /accounting/imports/preview` (chỉ đọc), `POST /accounting/imports`, `GET /accounting/imports`, `GET /accounting/imports/:id`, `GET /accounting/entries/:id/source`.
- **Quyền:** chỉ Kế toán và SUPER_ADMIN. Nhân viên và IT nhận 403. Tổ chức khác không đọc được nhật ký hay nguồn hồ sơ.

## 5. Google Sheets, Google Docs

- **Google Sheets:** chưa kết nối thẳng, **không đồng bộ hai chiều**. Màn hình nói đúng như vậy và hướng dẫn tải về .xlsx rồi nhập. Nhập lại bản mới an toàn vì dòng cũ tự bỏ qua.
- **Google Docs / Drive:** chưa kết nối. Không tạo bản sao nào lên Google.
- Chứng từ gốc vẫn đính kèm bằng tính năng có sẵn trong từng hồ sơ (chỉ Kế toán và SUPER_ADMIN cùng công ty xem được).
- Muốn liên kết Google Docs vào hồ sơ cần quyết định riêng: quyền xem tài liệu khi đó do Google quản lý, hệ thống không kiểm soát được.

## 6. Test đã đạt

| Bộ test | Kết quả |
|---|---|
| **Nhập Excel, Postgres thật** (`entry-import-http`) | **13/13**. Bao gồm:<br>• xem trước không ghi gì<br>• dòng hợp lệ thành hồ sơ đã ghi nhận<br>• tiền mặt ghi tiền ngay<br>• chuyển khoản chưa có tài khoản: chỉ ghi hồ sơ<br>• có 1 tài khoản: ghi qua tài khoản đó<br>• bấm lại không ghi thêm<br>• cùng tệp lần 2: 0 hồ sơ mới<br>• dòng cũ trong tệp mới vẫn bị bỏ qua<br>• dòng giống hồ sơ ghi tay chờ “Vẫn nhập”<br>• hai lần nhập đồng thời chỉ tạo một lần<br>• dòng trang không đọc được ghi là lỗi<br>• truy vết tệp và dòng<br>• quyền; tách tổ chức |
| **Web: đọc tệp** (`entry-import`) | **11/11**: nhận tiêu đề tiếng Việt, từ ngữ loại / đã trả / hình thức, ngày (cả số ngày Excel), sổ quỹ 2 cột, dòng tổng, dấu số tiền, danh sách lỗi, ô công thức, cam kết “chỉ nút Nhập mới ghi” |
| Hồi quy API | salary-advance 16, m2 14, wave1 23, accountant-role 11, tasks 9, p0-bank 13, privacy 4, parties 21, accounts 15, bank-m1 18, financial-rbac 16, payroll-p0-realdb 17, payroll-adjustments 11, payroll-p0-hardening 26, jest payroll-run 8: **đều đạt** |
| Hồi quy web | Bộ `npm test` đạt hết, trừ `calm-payroll` (lỗi có sẵn, giống trên `b0311583`). Đạt thêm: my-work, visual-guides, m2-worklist, money-overview, funder, payment-account, calm-payroll-adjust, calm-dashboard, calm-employee, calm-sys |
| Build | Typecheck và build API (`tsc`): đạt. Typecheck web và production build Next 16: đạt, có trang `/accounting/data` |
| **Trình duyệt (1366×768), tệp Excel thật** | Tệp `so-thu-chi-thang-10.xlsx`: 9 dòng, có ô công thức, ô ngày Excel, một ngày gõ sai, hai dòng giống hệt. Kết quả:<br>• Xem trước: 7 sẽ nhập · 1 có thể trùng · 1 lỗi<br>• Nhập: 7 hồ sơ (database khớp, tiền mặt và chuyển khoản đã ghi tiền, công nợ chưa)<br>• “Mở hồ sơ” mở đúng hồ sơ, lịch sử ghi tệp nguồn và dòng 5<br>• Nhập lại cùng tệp: 0 dòng mới, báo “đã nhập ngày …”<br>• Nút tải danh sách lỗi và tải tệp mẫu tạo đúng tệp .xlsx |

**Lỗi tìm thấy và đã sửa khi thử bằng tệp thật:**
- Ngày gõ sai kiểu “32/10/2026” làm trang lỗi trắng.
- Lỗi nằm ở hàm đọc ngày dùng chung với **Nhập sao kê** đang có, nên màn đó cũng bị. Đã sửa cả hai và thêm test.

Ba test cũ còn kỳ vọng giao diện trước đợt UX / Giai đoạn 1. Đã cập nhật cho khớp giao diện hiện tại:
- `guide-foundation`: lời “bước tiếp theo”.
- `m2-worklist-cofounder`: liên kết Sao kê / Báo cáo nay nằm ở menu.
- `visual-guides`: danh sách mục menu.

## 7. Phần còn chưa làm

- **Google Sheets đồng bộ trực tiếp, Google Docs/Drive:** chưa có (mục 5). Cần OAuth và quyết định về quyền xem tài liệu. Thuộc Giai đoạn 4.
- **Chưa nhập được:** ứng tiền công việc, ứng lương và bảng lương từ Excel.
  - Ứng lương đã có màn một bước (Giai đoạn 1).
  - Bảng công có luồng nhập riêng ở Công & Lương.
- **Chưa thử trên trình duyệt:** tệp CSV và tệp nhiều trang tính. Logic đọc đã có test.
- **Hướng dẫn viết ở /accounting/guide:**
  - Đã thêm mục “Nhập thu chi, công nợ từ Excel”.
  - Mục “Ghi một khoản chi” vẫn tả form 5 bước cũ (còn sót từ Giai đoạn 1). Cần sửa riêng.
- **Test cũ còn fail, không do Giai đoạn 2:**
  - `calm-payroll`: fail giống hệt trên `b0311583`.
  - Các bộ PGlite `accounting*`: đã fail sẵn trên `b0311583`; lần này không chạy lại.
  - `dev-e2e-local.cjs` chưa tự chạy các migration mới (cashbook, salary_advance, accounting_import). Database e2e mới tạo cần chạy tay.

## 8. Commit

1 commit Giai đoạn 2 trên `feat/salary-advance`; xem `git log --oneline -4`.

## 9. Tự nghiệm thu

Được. Môi trường thử nghiệm đang chạy:
- Web: http://localhost:3011/accounting/data
- API: cổng 4011, database `tracking_ux_e2e`

Tài khoản thử nghiệm: `accountant` (kế toán), `superadmin`. Mật khẩu ở mục `password` trong `apps/api-server/scripts/e2e-local.seed.example.json`. Toàn bộ là dữ liệu thử nghiệm.

Trên database thử nghiệm đã có lần nhập `so-thu-chi-thang-10.xlsx` (7 hồ sơ tháng 10). Muốn tự thử từ đầu: bấm “Tải tệp mẫu”, sửa vài dòng, nhập.
