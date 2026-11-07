# Hoàn thiện Kế toán sau bản Biến động ACB: báo cáo (07/11/2026)

Chủ yêu cầu "hoàn thiện kế toán". Báo cáo trước ([BAO-CAO.md](BAO-CAO.md), câu 7) và ghi chú "chủ chỉ muốn so biến động số dư" còn để lại bốn chỗ dở. Đợt này làm xong cả bốn.

Nối SePay vẫn **để sau** theo lời chủ: khi nào có tài khoản ACB của kế toán và của Lê Thanh Duy thì làm. Đợt này không cấu hình ACB hay SePay.

Nhánh `feat/accounting-finish`, tách từ main `49ce22d8`, đã gộp main `58dc4048` (Công & Lương).

**Trạng thái phát hành:** xem mục [Phát hành](#phát-hành) ở cuối.

## Bốn việc

| # | Việc | Kết quả |
|---|---|---|
| 1 | Đối chiếu theo tuần đúng như chủ nói: "số dư đầu + tiền nhận − khoản kế toán đã ghi = số dư phải có, so với số dư ACB thật; lệch thì chỉ ra biến động chưa có hồ sơ" | Đã làm trên trang **Tiền công ty**. Khai số dư đầu giờ là một bước ngay trên ô tài khoản |
| 2 | Biến động về qua webhook chưa được quy tắc tự nhận (đường polling thì đã nhận) | Đã sửa: hai đường giống nhau |
| 3 | Thông báo nhắc biến động trên app mở trang chủ Kế toán, chưa mở thẳng màn Biến động | Trước đây **không có** lời nhắc biến động nào (lời nhắc sao kê đã bỏ từ 06/11). Đã thêm lời nhắc cho **người giữ tài khoản** và cho nó mở thẳng màn Biến động ACB |
| 4 | App chưa thử trên emulator | Đã thử trên emulator `fp_test` bằng APK thử chỉ dành cho emulator |

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

- **Web › Kế toán › Tiền công ty** (chỉ SUPER_ADMIN). Mỗi ô tài khoản có thêm khối **Đối chiếu tuần này**, viết đúng phép tính của chủ:
  - Số dư ACB đầu tuần
  - \+ Tiền vào đã ghi sổ
  - − Tiền ra đã ghi sổ
  - = Số dư phải có
  - Số dư ACB cuối tuần (ngân hàng báo)

  Kết luận có màu:
  - xanh **Khớp**;
  - đỏ **Lệch −3.511.000 đ**;
  - vàng **Khớp số tiền, còn việc**, khi số tiền khớp nhưng còn khoản phải ghép;
  - vàng **Chưa so được**, khi ngân hàng chưa báo số dư.

  Dưới kết luận là danh sách lý do lệch:
  - **Biến động chưa có hồ sơ** (ngày, số tiền, nội dung). Khoản máy đã nhận ra thì ghi "chờ bấm xác nhận". Kèm nút **Mở Biến động ACB để xác nhận**.
  - **Hồ sơ ghi chuyển khoản mà ACB chưa có biến động**.

  Các tuần trước hiện thành nhãn màu (tối đa 8 tuần).
- Ảnh:
  - [09 Đối chiếu tuần lệch](anh/09-doi-chieu-tuan-lech.jpg)
  - [11 Đối chiếu trên khổ điện thoại](anh/11-doi-chieu-tuan-dien-thoai.jpg)
- **Khai số dư đầu.** Chỉ hiện khi tiền công ty đang "Chưa tính được" vì thiếu số dư đầu. Bấm **Khai số dư đầu** sẽ mở ngay trong ô một form 3 ô:
  - ngày bắt đầu theo dõi, mặc định hôm nay;
  - số dư ACB đầu ngày đó;
  - trong đó tiền công ty, tự điền bằng số dư.

  Bấm **Lưu số dư đầu** là xong. Bỏ trống thì báo ngay tại ô. Ảnh: [10 Khai số dư đầu](anh/10-khai-so-du-dau.jpg).
- **App (kế toán giữ tài khoản):**
  - Màn Kế toán có thẻ màu "Biến động ACB · 2 chờ xác nhận". Ảnh: [12](anh/12-app-ke-toan-the-mau.png).
  - Màn Biến động ACB. Ảnh: [13](anh/13-app-bien-dong-acb.png).
  - Xác nhận xong khoản hiện "Đã ghi sổ: Chi phí". Ảnh: [14](anh/14-app-da-xac-nhan.png).
  - Trong hộp thông báo có **Nhắc biến động ACB**. Ảnh: [15](anh/15-app-chuong-nhac-bien-dong.png).
  - Bấm vào lời nhắc thì mở thẳng màn Biến động ACB. Ảnh: [16](anh/16-app-nhac-mo-thang-bien-dong.png).
- **Web, chuông thông báo:** lời nhắc biến động mở `/accounting/feed`. Các lời nhắc khác vẫn mở Hôm nay.

**2. Người dùng thao tác thế nào**

- **Chủ, mỗi tuần:** mở Kế toán › Tiền công ty, nhìn khối Đối chiếu tuần.
  - Xanh "Khớp" là xong.
  - Đỏ "Lệch" thì đọc danh sách ngay dưới để biết khoản nào chưa có hồ sơ, rồi nhắc kế toán, hoặc tự bấm "Mở Biến động ACB".
- **Chủ, một lần:** bấm "Khai số dư đầu", nhập số dư ACB đầu ngày (xem trên app ACB), bấm Lưu.
- **Kế toán:** khi có biến động chờ, mỗi ngày nhận nhiều nhất một lời nhắc "Có N biến động ACB chờ bạn xác nhận". Bấm vào là tới đúng màn. Chọn khoản đó là gì rồi bấm **Xác nhận** một lần.

**3. Giảm được bao nhiêu bước**

- **Đối chiếu tuần:**
  - Trước đây chủ phải mở "Tiền & đối soát" và tự so số dư từng ngày với sổ.
  - Nay chỉ cần 1 màn và đọc 1 dòng kết luận.
- **Khai số dư đầu:**
  - Trước đây phải vào Thiết lập › Tài khoản, tìm đúng tài khoản, mở form sửa, tìm 3 ô số dư (khoảng 5 bước).
  - Nay chỉ còn 1 nút và 3 ô trên chính ô báo "Chưa tính được".
- **Nhắc biến động:**
  - Trước đây không có lời nhắc nào; kế toán phải tự nhớ vào xem.
  - Nay bấm vào lời nhắc là tới đúng màn: 1 chạm.

**4. API và database xử lý ra sao**

- **Không có migration. Không đổi schema.**
- `GET /bank-integration/metrics` (chỉ SUPER_ADMIN như cũ) thêm `accounts[].weeks`: 8 tuần gần nhất, thứ Hai đến Chủ nhật theo giờ Việt Nam.
  - **Số dư đầu tuần:** lấy số dư ngân hàng báo ở dòng cuối trước tuần đó. Không có thì lấy số dư đầu ngày D đã khai. Không có nữa thì tính ngược từ số dư đầu tiên trong tuần.
  - **"Đã ghi sổ":** dùng đúng quy tắc của màn Biến động ACB. Khoản đã có hồ sơ, hoặc đã gắn là tiền cấp hay chuyển nội bộ, tính là đã ghi. Khoản "máy đã nhận" nhưng chưa bấm thì vẫn là **chưa có hồ sơ**.
  - **Hồ sơ ghi chuyển khoản mà ngân hàng chưa có dòng nào:** được cộng vào "đã ghi" và liệt kê riêng.
  - **Không đoán số:**
    - không biết số dư thì ghi "Chưa so được" kèm lý do;
    - tài khoản có dòng đang giữ kín hoặc chỉ chia sẻ một phần thì không đối chiếu tuần, có ghi lý do.
- **Khai số dư đầu:**
  - Dùng lại `PUT /accounting/accounts/:id`, kèm số phiên bản.
  - Chỉ SUPER_ADMIN được gửi (kế toán bị 403).
  - Gửi lại y hệt thì nhận 409 và **không ghi thêm**.
  - Mỗi lần lưu có một dòng `AuditLog` `ACCOUNTING_ACCOUNT_UPDATE`.
- **Webhook:** `verifyPending` đánh dấu dòng đã xác minh rồi chạy quy tắc của tài khoản, cả hai trong **một transaction**.
  - Chỉ chạy khi kết nối chia sẻ toàn bộ (shareScope ALL).
  - Quy tắc chỉ gắn nhãn: không tạo hồ sơ, không ghi tiền.
  - Chạy xác minh lại thì không gắn nhãn lần hai.
- **Nhắc biến động:**
  - Thêm loại `BANK_FEED` vào job nhắc việc hằng giờ, 08:05–17:05.
  - **Chỉ gửi cho kế toán đang giữ tài khoản**; kế toán khác và SUPER_ADMIN không nhận.
  - Đếm các khoản "chờ xác nhận" và "máy đã nhận" trên tài khoản người đó giữ.
  - **Mỗi ngày nhiều nhất một lần:** id thông báo cố định theo người, loại và ngày.
  - **Chỉ có con số:** không số tiền, không tên đối tác, không nội dung giao dịch.
  - Sau khi "Thôi giao", người cũ không nhận nữa.

**5. Web và mobile đã liên thông chưa**

- Có. App dùng cùng `/accounting/bank/feed` và `/confirm` như web.
- Lời nhắc là cùng một bản ghi `Notification`, nên chuông web và hộp thông báo app thấy như nhau.
- App không thêm module native, nên lên bằng OTA cho máy đang chạy 1.0.6.

**6. Test nào đạt**

- **API.** Postgres cục bộ, database `p0test_*` dựng bằng `migrate deploy`, đủ mọi migration:
  - `weekly-check-http` 6/6, file mới:
    - tuần khớp;
    - tuần lệch đúng bằng số tiền biến động chưa có hồ sơ;
    - bấm xác nhận thì tuần khớp lại;
    - bấm hai lần không ghi thêm;
    - hồ sơ mà ACB chưa thấy;
    - khai số dư (kế toán 403, gửi lại 409, 1 dòng audit);
    - kế toán 403, tổ chức khác 404.
  - `bank-provider-http` 37/37. Ca mới "quy tắc trên đường webhook" **fail trên code cũ (36/37)** và đạt sau khi sửa.
  - `accountant-bank-feed-http` 14/14, có ca mới "nhắc biến động: chỉ người giữ, một lần một ngày, chỉ có số; Thôi giao thì thôi nhắc".
  - Chạy lại **30 file test tiền, kế toán và ngân hàng** trên một database mới: 29 file đạt hết. File còn lại là `accounting-m2-http`, đạt 13/14; ca hỏng là "Payroll is untouched", lỗi cũ (xem câu 7).
  - `tsc --noEmit` đạt.
- **Web:**
  - `tsc` đạt.
  - `npm run test:all` sau khi gộp main: **85/85 file đạt**.
  - Build sạch giống Vercel (git archive → `npm ci` → `next build`) đạt, có `/accounting/money` và `/accounting/feed`.
- **Thử trên trình duyệt** (localhost:3041, database e2e dựng từ migration, dữ liệu mẫu đúng mô hình của chủ):
  - tuần trước "Khớp";
  - tuần này "Lệch −3.511.000 đ" = −5.000.000 (ứng tài xế chưa có hồ sơ) − 11.000 (phí SMS, máy đã nhận nhưng chưa bấm) + 1.500.000 (hồ sơ "Mua dầu xe" ghi chuyển khoản mà ACB chưa có);
  - form khai số dư báo lỗi khi bỏ trống;
  - lưu xong thì database có số dư 10.000.000 đ ngày 26/10, phiên bản tăng lên, 1 dòng audit;
  - khổ điện thoại 375 px không tràn ngang.
- **App:**
  - `tsc` đạt.
  - 32/33 file `tests/*.cjs` đạt. File còn lại là `mobile-assign-inbox`, lỗi cũ (xem câu 7).
  - `accounting-reminder-routes` có thêm ca mở BankFeed.
- **Emulator** `fp_test`, APK thử `990d34ec` (versionCode 1, chỉ dùng cho emulator, trỏ API thử ở máy này):
  - đăng nhập kế toán;
  - thẻ màu ở màn Kế toán;
  - màn Biến động ACB;
  - chọn "Chi phí" rồi **bấm Xác nhận hai lần liên tiếp**: database chỉ có **1 hồ sơ** cho dòng đó;
  - hộp thông báo có "Nhắc biến động ACB", bấm vào mở thẳng màn Biến động ACB.
- **ESLint:**
  - Trong worktree này ESLint không chạy được: thiếu gói `eslint-visitor-keys`, lỗi này có sẵn trong lockfile.
  - Chạy được trong bản build sạch, sau khi cài tạm gói đó (không đổi repo):
    - `CompanyMoney.tsx`, `companyMoneyLogic.ts`, `moneyLogic.ts`: sạch;
    - `NotificationCenter.tsx` có 1 lỗi và 2 cảnh báo, **y hệt trên bản gốc 49ce22d8**, không ở dòng đã sửa.
  - API không cài ESLint.

**7. Phần nào chưa chạy, lỗi cũ**

- **SePay thật vẫn chưa nối** (chủ để sau). Vì vậy trên production:
  - Đối chiếu tuần chỉ hiện khi đã có biến động ngân hàng (từ SePay, hoặc sao kê SUPER_ADMIN nhập). Trước đó ô ghi "Chưa có biến động ACB nào để đối chiếu".
  - Lời nhắc biến động chỉ gửi khi đã giao người giữ tài khoản và có biến động chờ.
- **Push thật chưa thử:** chưa thử thông báo đẩy thật tới điện thoại rồi bấm vào. Trên emulator chỉ thử được lời nhắc trong hộp thông báo của app. Đường mở màn khi bấm push dùng cùng quy tắc và có test riêng.
- **Chưa thử trên điện thoại thật.**
- **Chưa biết ACB qua SePay có báo số dư sau mỗi giao dịch không.** Nếu không báo, số dư cuối tuần ghi "(tính từ biến động)", còn số dư đầu tuần cần số khai đầu ngày D.
- **Lỗi cũ,** có bằng chứng trên commit gốc:
  - API `accounting-m2-http`, ca "Payroll is untouched" (CHECK `AccountingEntry_check2`);
  - app `mobile-assign-inbox` (test ghim ngày 04/11);
  - ESLint thiếu `eslint-visitor-keys`, và 3 lỗi lint cũ ở `NotificationCenter.tsx`.

**8. Commit nào**

- `7e3b110c` API: Đối chiếu tuần trong `/bank-integration/metrics`.
- `a2588199` API: webhook cũng tự gắn nhãn theo quy tắc.
- `d9603d41` Web: Tiền công ty có Đối chiếu tuần và Khai số dư đầu.
- `ac7e885d` API: nhắc biến động cho người giữ tài khoản.
- `6aab626c` App và web: lời nhắc mở thẳng Biến động ACB.
- `ec3806a4` Sửa chữ: ghi đúng tên ngân hàng của từng tài khoản. Lỗi này thấy khi thử trên trình duyệt: ô Vietcombank từng ghi "Số dư ACB".
- `3030870b` Gộp main `58dc4048`.
- Phát hành: xem mục dưới.

**9. Đã tự nghiệm thu được chưa**

- Đạt ở mức test HTTP, trình duyệt và emulator, như câu 6.
- Chưa đạt ở mức dữ liệu thật: phải chờ chủ nối SePay và khai số dư đầu.

## Rủi ro còn lại

- Một tuần có hơn 20 khoản chưa có hồ sơ thì chỉ liệt kê 20 khoản đầu, kèm dòng "và N biến động khác". Tổng tiền lệch vẫn đúng.
- Hồ sơ ghi chuyển khoản mà **không chọn tài khoản** không gắn được vào tài khoản nào, nên không hiện trong đối chiếu tuần. Nó vẫn hiện ở mục S10 "đã ghi nhưng chưa thấy trên sao kê".
- Render bản miễn phí ngủ khi vắng truy cập. Lúc đó job nhắc hằng giờ có thể trễ.

## Chạy lại ở máy

```bash
# API (database cục bộ tên chứa p0test, dựng bằng migrate deploy)
P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x RATE_LIMIT_LOGIN=100000 npx tsx tests/weekly-check-http.test.ts

# Web
cd apps/web-admin && npx tsx tests/company-money.test.ts && npx tsx tests/accounting-reminders.test.ts

# App
cd apps/mobile && node tests/accounting-reminder-routes.test.cjs
```

Tài khoản thử: các tài khoản `superadmin` và `accountant` trong `apps/api-server/scripts/e2e-local.seed.example.json`. Mật khẩu xem trong file đó.

## Phát hành

**Đã phát hành ngày 07/11/2026.** Thứ tự: API trước, rồi web và app.

1. **API:** push `5b64abbd` lên `main`. Commit này chỉ có phần `apps/api-server`, cây file giống hệt nhánh đã test.
   - Render deploy `dep-dbnfg3jm8hqs73c2prng`, bấm Manual Deploy lúc 17:06.
   - Build log ghi "No pending migrations to apply" (không có migration) và "Your service is live".
   - Trạng thái: **Deploy succeeded · Live**. `/health` trả 200.
2. **Web:** push commit gộp `774b4763` (cây file giống hệt nhánh đã test `3030870b`).
   - Vercel production `tracking-dmzl24xru` Ready.
   - JavaScript trên `fieldpulse-baolong.vercel.app/accounting/money` có đủ các câu chỉ bản mới mới có: "Lưu số dư đầu", "Khớp số tiền, còn việc", "Mở Biến động ACB để xác nhận".
3. **App:** OTA nhóm `83261bff-9b53-4c38-a3d3-249ecb4c85a8`, kênh `production`, runtime 1.0.6.
   - Gói xuất từ bản sao sạch của nhánh; mã app giống hệt `774b4763`.
   - Gói trỏ `tracking-ih70.onrender.com`, không có địa chỉ thử của emulator, và có `BANK_FEED`.
   - Máy chạy APK 1.0.6 nhận bản mới ở lần mở app tiếp theo. **Không cần cài APK mới.**

**Quay lại khi cần:**
- API: deploy lại `daf05bf` trên Render.
- Web: `npx vercel@latest promote https://tracking-4s0ksbckx-cuongvongocfes-projects.vercel.app --yes` (bản production ngay trước).
- App: `eas update:republish` nhóm OTA trước đó.
- Không có migration, nên quay lại không đụng dữ liệu.
