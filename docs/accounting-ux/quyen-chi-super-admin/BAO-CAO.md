# Quyền khu Kế toán: sao kê, số dư, báo cáo chỉ SUPER_ADMIN xem (06/11/2026)

> **Cập nhật tối 06/11 — kế toán xem sao kê công ty, chỉ đọc.** Chủ hỏi lại và trả lời hai lần là "Cho xem chỉ đọc", kể cả sau khi được báo rằng yêu cầu gửi cho phiên Kế toán ghi ngược lại. Phần dưới đây thay cho các dòng "Kế toán không thấy sao kê" ở những mục sau. Xem mục [Vòng 2](#vong-2-ke-toan-xem-sao-ke-chi-doc) ở cuối báo cáo.

## Quyết định của chủ (nguyên văn, 06/11/2026)

1. Kế toán làm gì: *"Kế toán được tạo và xử lý hồ sơ thu chi, ứng tiền, công nợ và chứng từ của công ty; được xem các giao dịch cần thiết để đối soát nghiệp vụ công ty. SUPER_ADMIN xem toàn bộ hồ sơ, báo cáo, số dư và nhật ký. Giao dịch cá nhân trên tài khoản ACB không hiển thị chi tiết cho kế toán; hệ thống vẫn tính chúng vào phép đối chiếu số dư và chỉ hiện phần tổng cần thiết."*
2. Sao kê ACB (gồm cả tài khoản cá nhân): **chỉ SUPER_ADMIN** tải sao kê, xem từng dòng và ghép.
3. Công & Lương: **giữ như hiện tại**.

## Quyền sau thay đổi

| Việc | Kế toán | SUPER_ADMIN |
|---|---|---|
| Ghi, sửa, ghi tiền, quyết toán hồ sơ thu chi, ứng tiền, công nợ | Có | Có |
| Chứng từ: tải lên, gắn, xem; nhập Excel thu chi, công nợ | Có | Có |
| "Số theo sổ" trên Hôm nay (tạm ứng chưa quyết toán, cảnh báo) | Có | Có |
| Trạng thái "Đã đối soát ngân hàng" trên từng hồ sơ | Có | Có |
| Lương (chuẩn bị; duyệt và phát hành vẫn của SUPER_ADMIN) | Như cũ | Như cũ |
| Nhập sao kê, xem dòng sao kê, phân loại, ghép, luật tự phân loại, ghép chắc chắn | **Không (403)** | Có |
| Ghi hồ sơ từ một dòng sao kê, xác nhận tiền cấp | **Không (403)** | Có |
| Số dư ngân hàng, tiền công ty, báo cáo (Tổng quan, Tiền công ty), sổ quỹ ACB cũ | **Không (403)** | Có |
| Thiết lập tài khoản và quỹ (thêm, sửa, số dư đầu kỳ) | **Không (403)**; vẫn chọn tài khoản trong form, không thấy số dư | Có |
| Chi tiết giao dịch cá nhân trên tài khoản ACB | **Không bao giờ** | Có, đầy đủ |
| Nhắc việc hằng ngày | Công nợ đến hạn, thiếu chứng từ (bỏ "Nhắc sao kê") | Không đổi (thấy việc sao kê trên Hôm nay) |

## Giả định đã chọn (cách an toàn nhất cho tiền và quyền)

1. "Giao dịch cần thiết để đối soát nghiệp vụ công ty" là các hồ sơ của công ty, các lần ghi tiền và trạng thái "Đã đối soát ngân hàng" của từng hồ sơ. Kế toán không xem danh sách dòng sao kê. Điều này khớp câu trả lời thứ 2 ("chỉ SUPER_ADMIN… kế toán không thấy sao kê").
2. "Chỉ hiện phần tổng cần thiết": kế toán chỉ thấy số lấy từ hồ sơ ("Số theo sổ"), không thấy số dư ngân hàng. Giao dịch cá nhân không xuất hiện ở bất kỳ màn nào của kế toán; SUPER_ADMIN vẫn thấy tổng tiền riêng trong phép đối chiếu số dư.
3. Thiết lập tài khoản và quỹ chuyển hẳn về SUPER_ADMIN, vì tài khoản quyết định thế nào là tiền công ty và mang số dư đầu kỳ.
4. Đảo quy tắc riêng tư của Đợt 1. Trước đây chỉ kế toán đọc chi tiết giao dịch riêng, còn SUPER_ADMIN bị che. Nay SUPER_ADMIN đọc đầy đủ, kế toán không đọc gì.
5. Không thêm nhắc sao kê cho SUPER_ADMIN, vì chưa có yêu cầu. Nếu chủ muốn được nhắc, chỉ cần sửa vài dòng.

Nếu chủ muốn kế toán **xem** (chỉ đọc) các dòng sao kê của công ty, còn giao dịch cá nhân vẫn chỉ hiện tổng, thì làm thêm được và việc đó không đụng tiền. Hiện chưa làm, vì câu trả lời số 2 nói kế toán không thấy sao kê.

## 9 câu nghiệm thu

1. **Đã làm gì trên giao diện thật**
   - Menu Kế toán của kế toán còn: Hôm nay · Sổ thu chi · Lương · bánh răng (Hướng dẫn). Ngân hàng và Báo cáo chỉ hiện cho SUPER_ADMIN.
   - Mở thẳng địa chỉ các trang sao kê, báo cáo, số dư, thiết lập thì kế toán thấy "Mục này chỉ SUPER_ADMIN xem" kèm nút "Về Hôm nay". Trang gốc không được tải.
   - Hôm nay của kế toán:
     - không còn việc sao kê, nút "Nhập sao kê", link tiền cấp, gợi ý ghép chắc chắn, link báo cáo tháng;
     - cột phải đổi thành "Số theo sổ";
     - kiểm tra cuối ngày và cuối tháng chỉ dựa vào sổ, không còn ghi "Sao kê đã nhập hôm nay".
   - App điện thoại: thẻ "Số dư Sổ quỹ ACB" chỉ còn cho SUPER_ADMIN.
2. **Người dùng thao tác thế nào**
   - Kế toán làm như cũ ở Hôm nay và Sổ thu chi.
   - SUPER_ADMIN nhập sao kê và ghép ở Ngân hàng, xem số ở Báo cáo. Hôm nay của SUPER_ADMIN liệt kê các việc sao kê (Phân loại, Ghi sổ, Khoản đã ghi chưa thấy trên sao kê).
3. **Giảm bao nhiêu bước:** không giảm bước. Đây là thay đổi quyền. Màn của kế toán gọn hơn: bớt 2 mục menu, bớt 5 nhóm việc và các ô số ngân hàng.
4. **API và database**
   - API chặn bằng 403 (mã `OWNER_ONLY`), không chỉ ẩn trên màn hình:
     - `/accounting/bank*`, `/accounting/cashbook*`, toàn bộ `/bank-integration/*`;
     - thêm và sửa tài khoản.
   - `/accounting/accounts`: kế toán vẫn xem được danh sách nhưng không có số dư.
   - `/accounting/tasks`: chỉ SUPER_ADMIN nhận nhóm việc sao kê.
   - `privacy.ts` đã đảo: chỉ SUPER_ADMIN đọc chi tiết. Đây là lớp khóa thứ hai sau lớp chặn đường dẫn.
   - Nhắc việc bỏ `BANK_WAITING`. Không có migration, không sửa dữ liệu.
5. **Web và mobile:** đều dùng cùng quy tắc của API. App chỉ đổi JavaScript, nên gửi bằng OTA trên runtime 1.0.6, không cần APK mới.
6. **Test đạt** (xem mục Kiểm chứng).
7. **Phần chưa chạy** (xem mục Chưa làm và rủi ro).
8. **Commit** (xem mục Phát hành).
9. **Đã tự nghiệm thu được chưa:** rồi, trên máy và trên production, theo các mục dưới. Riêng app trên điện thoại thật thì chưa thử.

## Kiểm chứng

### Test API

Chạy trên database thử dựng từ toàn bộ migration (`p0test_scope`, `migrate deploy`). Mỗi lỗi được đối chứng trên main chưa sửa (`2c16719e`, database `p0test_scope_base`).

Đạt:

| File | Kết quả | File | Kết quả |
|---|---|---|---|
| accountant-role | 11/11 | accounting-accounts | 16/16 |
| bank-m1 | 19/19 | gate2 | 8/8 |
| metrics | 10/10 | privacy-compat | 4/4 |
| release-fixes | 6/6 | reminders | 7/7 |
| tasks | 9/9 | wave1 | 23/23 |
| bank-polling | 15/15 | bank-provider | 36/36 |
| bank-sure-match | 7/7 | files | 10/10 |
| p0-bank-account | 13/13 | parties | 21/21 |
| entry-import | 13/13 | salary-advance | 16/16 |
| quick-context | 3/3 | mobile-accounting | 5/5 |
| money-error-log | 4/4 | request-log | 4/4 |
| financial-rbac-p0 | 16/16 | payroll-p0-realdb | 17/17 |
| payroll-adjustments | 11/11 | payroll-p0-hardening | 26/26 |
| bank-security | 8/8 | | |

Typecheck API: đạt.

Các test đã đủ các trường hợp:
- đúng người: SUPER_ADMIN được;
- sai người: kế toán 403 ở từng đường sao kê, số dư, báo cáo, tài khoản; IT và nhân viên 403;
- khác tổ chức: SUPER_ADMIN tổ chức B nhận 404;
- bấm hai lần, gửi đồng thời: tạo hồ sơ từ dòng sao kê, ghép chắc chắn, nhập sao kê, tạo tài khoản — mỗi việc chỉ ra một bản ghi.

### Test web

- 77/78 file test đạt, tính cả file mới `accounting-owner-scope` (9/9) đã thêm vào `npm test`.
- Typecheck đạt. `npm run build` đạt.

### Test app

- 31/32 file test đạt, tính cả ca mới: kế toán không gọi số dư, SUPER_ADMIN vẫn gọi.
- `npx tsc --noEmit` đạt (0 lỗi).

### Trình duyệt

Chạy nhánh này trên máy: API `:4016`, web `:3016`, dữ liệu là bản sao `e2e_scope`. Đăng nhập bằng hai tài khoản thử `accountant` và `superadmin`; mật khẩu nằm trong `apps/api-server/scripts/e2e-local.seed.example.json`. Đã chụp 14 màn và ghi lại mọi phản hồi API lỗi (`anh/report.json`): **không có lỗi 403 hay 5xx nào** trên các trang của cả hai vai trò. Menu kế toán có 4 mục, menu SUPER_ADMIN có 6 mục.

### Lỗi cũ (cũng xảy ra trên main chưa sửa, không do thay đổi này)

- `accounting-m2-http`: 1 ca "Payroll is untouched…" (CHECK constraint của AccountingEntry).
- `bank-rules-http`: 1 ca chập chờn. Hai dòng lịch sử IMPORT và CLASSIFY có cùng thời điểm, nên thứ tự dựa vào id ngẫu nhiên. Trên main chạy 5 lần thì lỗi 1 lần.
- Test PGlite `accounting-bank`, `accounting-workflow`, `accounting.test.cjs`: lỗi ngay khi dựng dữ liệu (NO_COMPANY_ACCOUNT, thiếu bảng).
- Web: `calm-payroll.test.ts` (đã ghi trong báo cáo giao diện).
- App: `mobile-assign-inbox.test.cjs`.
- Các test kiểu Jest của API (`jest is not defined`, cần `TEST_DATABASE_URL`) không chạy được bằng tsx. Các test này không liên quan đến kế toán.

## Phát hành (06/11/2026, theo thứ tự API → web → OTA)

Nhánh `feat/accounting-view-scope` gồm:
- `eb180c49`: API cùng các test;
- `9902a6d3`: web;
- `27a09057`: app.

Các bước:

1. **API:**
   - `475ae59c` là commit chỉ có API, đặt trên `f6d74418`; cây `apps/api-server` y hệt `eb180c49` đã test.
   - Push lên `main`, rồi trên Render bấm Manual Deploy → "Deploy latest commit".
   - Lúc 18:28 build xong, rồi Render báo **"Deploy succeeded · Live"** ("Your service is live").
   - Log production có dòng `[CRON] Accounting reminders hourly 08:05–17:05`.
   - Không có migration mới.
2. **Web:**
   - Commit gộp `f30cdf8b` có hai cha `475ae59c` và `27a09057`; cây y hệt nhánh đã test.
   - Push lên `main`, Vercel tự build (`tracking-2uk7eov3n…`, Ready).
   - Đã kiểm JS đang chạy trên `https://fieldpulse-baolong.vercel.app`: có "Mục này chỉ SUPER_ADMIN xem", "Số theo sổ" và `OWNER_ONLY`.
3. **OTA** (không đổi code native, runtime 1.0.6):
   - nhóm **`4d9dccb0-9ec7-465f-be07-ed9f364b8e62`**, mã Android `01a1b0ad-f2c9-7cde-bb71-9a3848b2e717`, nhánh `production`, commit `f30cdf8b`.
   - Gói được đóng trước, kiểm, rồi mới gửi đúng gói đó: trỏ `https://tracking-ih70.onrender.com`, không có địa chỉ thử.
   - Điện thoại nhận bản mới sau khi mở app hai lần.

Lần nhắc việc production đầu tiên là 08:05 ngày 07/11. Bản API mới đã chạy trước giờ đó, nên kế toán sẽ không nhận "Nhắc sao kê".

**Quay lại nếu cần:**
- web: `npx vercel@latest promote https://tracking-c4cinl6cp-cuongvongocfes-projects.vercel.app --yes` (bản production trước);
- API: trên Render, deploy lại `d67e34c` (bản đợt 5). Không có migration nên không cần đụng dữ liệu;
- OTA: gửi lại nhóm trước:

```bash
npx eas-cli update:republish --group f175abaf-4b54-4b87-b1a3-ace56b57463d --branch production
```

## Chưa làm và rủi ro còn lại

- **Chưa thử app trên điện thoại hay emulator.** Phần app chỉ ẩn thẻ số dư; đã kiểm bằng test (31/32) và typecheck.
- Ngay sau khi API mới chạy và trước khi web mới lên, nếu kế toán đang mở trang Ngân hàng hay Báo cáo cũ thì sẽ thấy lỗi tải. Khoảng này chỉ vài phút; tải lại trang là hết.
- Điện thoại chưa nhận OTA vẫn hiện ô "Số dư Sổ quỹ ACB". Với kế toán, ô này báo "Chưa tải được số dư", vì API đã chặn; không lộ số nào.
- Hồ sơ tạo từ dòng sao kê từ nay đứng tên SUPER_ADMIN (người lập và người duyệt). Kế toán vẫn thấy và xử lý tiếp các hồ sơ này trong Sổ thu chi.
- Nếu chủ muốn kế toán xem (chỉ đọc) dòng sao kê công ty, hoặc muốn SUPER_ADMIN được nhắc sao kê mỗi ngày, cả hai đều là thay đổi nhỏ (xem mục Giả định).

## Cách tự thử

Trên production:
- đăng nhập web bằng tài khoản kế toán: menu chỉ còn Hôm nay · Sổ thu chi · Lương; mở `/accounting/worklist` thấy "Mục này chỉ SUPER_ADMIN xem";
- đăng nhập bằng SUPER_ADMIN: thấy thêm Ngân hàng và Báo cáo, dòng sao kê hiện đầy đủ nội dung.

Trên máy (dữ liệu thử): xem mục Trình duyệt ở trên. Tài khoản `accountant` và `superadmin`; mật khẩu trong file seed.

## Ảnh (thư mục `anh/`)

| Kế toán | SUPER_ADMIN |
|---|---|
| `01-ke-toan-hom-nay.jpg`: menu 3 khu, không có việc sao kê | `11-chu-hom-nay.jpg`: menu 5 khu, có việc sao kê |
| `02b-ke-toan-so-theo-so.jpg`: cột phải chỉ "Số theo sổ" | `11b-chu-tien-cong-ty.jpg`: "Tiền công ty" theo ngân hàng |
| `03-ke-toan-mo-ngan-hang.jpg`: "Mục này chỉ SUPER_ADMIN xem" | `12-chu-ngan-hang-can-xu-ly.jpg`: dòng sao kê đầy đủ |
| `04-ke-toan-mo-bao-cao.jpg`, `05-ke-toan-mo-thiet-lap.jpg` | `13-…`, `14-chu-bao-cao.jpg`, `15-chu-thiet-lap.jpg` |
| `06-ke-toan-huong-dan.jpg`: hướng dẫn không còn chương sao kê | |

Ảnh 01 và 03 chụp trước vòng 2. Sau vòng 2, menu của kế toán có thêm "Ngân hàng"; xem ảnh 21–24.

## Vòng 2: kế toán xem sao kê chỉ đọc

**Quyết định:** chủ trả lời "Cho xem chỉ đọc", rồi xác nhận lại lần nữa sau khi được báo yêu cầu ngược lại gửi cho phiên Kế toán.

**Kế toán thấy:**
- Mục "Ngân hàng" mở trang **"Sao kê (chỉ xem)"** (`/accounting/bank`): các dòng sao kê của công ty, lọc theo kỳ, tài khoản, trạng thái; xuất được Excel.
- Không có:
  - nút nhập sao kê;
  - đổi loại, chọn nhiều dòng;
  - ghép, gỡ ghép;
  - cột số dư sau giao dịch;
  - link tới "Cần xử lý" hay Báo cáo.

**Không bao giờ đến tay kế toán:**
- dòng đã gắn "khoản riêng" (PERSONAL);
- dòng còn chưa phân loại nằm trên tài khoản cá nhân.

Những dòng này bị loại ngay trong câu truy vấn của API, nên không có trong danh sách, không có trong kết quả tìm theo chữ hay theo số tiền, không có trong số đếm, số tổng hay bản xuất Excel. Cột `balanceAfter` (số dư) trả về rỗng.

**Tổng tiền khoản riêng:** câu trả lời đầu của chủ có ý "chỉ hiện phần tổng cần thiết", nên đã hỏi lại. Chủ chọn **"Giữ ẩn hoàn toàn"** (tối 06/11): kế toán không thấy cả tổng vào/ra của khoản riêng; không có dòng "Khoản riêng: vào/ra". Bản đang chạy đã làm đúng như vậy, nên không đổi code.

**Vẫn chỉ SUPER_ADMIN:**
- "Cần xử lý", nhập, xem trước, phân loại, ghép, ghép chắc chắn, quy tắc, nhật ký nhập;
- kết nối ngân hàng, số liệu tiền, tiền cấp, báo cáo, sổ quỹ, thiết lập tài khoản.

**Kèm theo:** sửa của phiên Kế toán `145cee85`. Trước đây, khi kế toán mở "Ghi tiền" trong hồ sơ, trang vẫn gọi số dư sổ quỹ (bị 403). Nay trang không gọi nữa và chỉ hiện câu "Không bắt buộc. SUPER_ADMIN dùng số này để đối chiếu với sổ quỹ."

**Kiểm chứng vòng 2:**
- **API:** chạy trên `p0test_scope`.
  - Đạt: privacy-compat 4/4, accountant-role 11/11, wave1 23/23, bank-m1 19/19, bank-provider 36/36, bank-rules 14/14, các file kế toán khác như vòng 1. Typecheck đạt.
  - `bank-polling`: có 1 lần lỗi ca khóa lease, lúc máy đang chạy song song test web và 2 server; chạy lại riêng 3 lần đều 15/15. Ca này không liên quan thay đổi.
- **Web:** 77/78 file test đạt (`accounting-owner-scope` 11/11; lỗi duy nhất là lỗi cũ `calm-payroll`). Typecheck đạt, build đạt.
- **Trình duyệt:** dữ liệu thử có thêm một tài khoản cá nhân với 1 dòng chi công ty 420.000 đ và 1 dòng riêng 990.000 đ. Kết quả ghi ở `anh/report-chi-xem.json`:
  - kế toán thấy dòng công ty; không thấy dòng riêng, số dư, nút nhập hay nút ghép; không có lỗi API;
  - SUPER_ADMIN thấy cả hai dòng, số dư và các nút.

| Kế toán | SUPER_ADMIN |
|---|---|
| `21-ke-toan-menu-co-ngan-hang.jpg` | |
| `22-ke-toan-sao-ke-chi-xem.jpg` | `31-chu-sao-ke-doi-soat.jpg` |
| `23-ke-toan-sao-ke-tk-ca-nhan.jpg`: 1 dòng công ty, tổng 420.000 đ | `32-chu-sao-ke-tk-ca-nhan.jpg`: 2 dòng, có khoản riêng 990.000 đ và cột số dư |
| `24-ke-toan-mo-can-xu-ly.jpg`: "Mục này chỉ SUPER_ADMIN xem" | |

**Phát hành vòng 2** (API trước, web sau):
1. **API:** `61a69ee9` là commit chỉ có API, đặt trên `01861043`; cây `apps/api-server/src` y hệt `f10d8404` đã test. Render Manual Deploy bắt đầu 19:53 và báo **"Deploy succeeded · Live"** sau khoảng 4 phút.
2. **Web:** commit gộp `dca447e3` có hai cha `61a69ee9` và `d2ee0bc0`; cây y hệt nhánh đã test.
   - Vercel production `tracking-2rf3jrj8j…`: Ready.
   - JS đang chạy có "Sao kê (chỉ xem)" (trang `/accounting/bank`) và "Không bắt buộc. SUPER_ADMIN dùng số này để đối chiếu với sổ quỹ." (trang `/accounting`).
3. **App:** vòng này không đổi app, nên không gửi OTA. Điện thoại vẫn dùng nhóm `4d9dccb0`.

**Quay lại vòng 2:**
- API: trên Render, deploy lại `475ae59` (bản vòng 1);
- web: `npx vercel@latest promote https://tracking-2uk7eov3n-cuongvongocfes-projects.vercel.app --yes` (bản vòng 1).
- Không có migration.
