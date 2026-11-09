# Biến động ACB tự về và làm lại Kế toán: báo cáo (07/11/2026)

**Trạng thái: ĐÃ PHÁT HÀNH ngày 07/11/2026, sau khi chủ bấm "Phát hành". Làm theo thứ tự API trước, web sau:**

1. **API:** push `ee8941f5` (chỉ phần API) lên `main`.
   - Render deploy `dep-dbn3bipsrm7s73d8lrbg`, bấm Manual Deploy lúc 03:17.
   - Log build ghi `Applying migration 20261120090000_accounting_account_keeper` rồi "All migrations have been successfully applied", sau đó "Your service is live 🎉", trạng thái Deploy succeeded · Live.
2. **Web và app:** push commit gộp `dae360f7` lên `main` (cây file giống hệt nhánh đã test).
   - Vercel production `tracking-g34ewcolq…` Ready.
   - Đã kiểm trên `fieldpulse-baolong.vercel.app`: JavaScript của trang `/accounting/feed` có đủ các câu chỉ có ở bản mới ("Tiền ra vào tài khoản, tự về", "Xác nhận tất cả", "Lần sau tự nhận khoản giống thế này", "Tiền công ty đang ở tài khoản nào").
3. **App:** OTA nhóm `d6be597b-41b5-44dc-bd32-2838ad4fb7e0`, kênh `production`, runtime 1.0.6, từ commit `dae360f7`. Gói JavaScript trỏ `tracking-ih70.onrender.com`.
   - Máy đang chạy APK 1.0.6 nhận OTA ở lần mở app tiếp theo.
   - Chưa thử trên điện thoại.

**Quay lại khi cần:**
- API: deploy lại `df38f0b` trên Render.
- Web: `npx vercel@latest promote https://tracking-843eyorhn-cuongvongocfes-projects.vercel.app --yes`.
- App: `eas update:republish` nhóm OTA trước đó.
- Migration chỉ thêm cột, nên code cũ vẫn chạy được.

- Nhánh `feat/accountant-bank-feed`, đã gộp `main` mới nhất (5c9c6dcb).
- Thiết kế và hợp đồng API: [THIET-KE.md](THIET-KE.md).

## Chủ yêu cầu gì (07/11)

1. Kế toán chỉ chuyển tiền trên app ACB. Biến động số dư phải tự hiện; không nhập sao kê, không chụp màn giao dịch, không gõ lại.
2. Tài khoản Lê Thanh Duy chỉ bơm tiền. Tài khoản kế toán là tài khoản cần theo dõi từng giao dịch.
3. Tài khoản kế toán là tài khoản **cá nhân** của kế toán. Khi kế toán nghỉ, công ty không được mất gì ("làm chắc phần này").
4. Thêm tài khoản bằng một nút.
5. Làm lại **toàn bộ** Kế toán: có màu, có chuyển động, nhìn là biết tab nào làm gì.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**
- **Web:** 7 tab màu, mỗi tab có biểu tượng, tên và một dòng nói rõ để làm gì.
  - Kế toán thấy 5 tab: Hôm nay · Biến động ACB · Thu chi · Ứng và công nợ · Giấy tờ.
  - Chủ thấy thêm 2 tab: Tiền công ty · Thiết lập.
  - Trang mới:
    - `/accounting/feed`: biến động ACB.
    - `/accounting/money`: "Tiền công ty đang ở tài khoản của …".
  - Trong Thiết lập có thêm:
    - **Người giữ tài khoản:** "Giao cho…" và "Thôi giao".
    - Form ngắn **"Nối tự động (SePay)"**.
  - Không trang cũ nào bị xóa, không đổi URL nào. Trang "Minh bạch thu chi" của bước 4 nay nằm trong tab Tiền công ty.
- **App:** tab Kế toán gồm 4 thẻ màu (Biến động ACB · Thu chi · Ứng và công nợ · Giấy tờ) và màn mới **Biến động ACB**, có nút "Chụp hóa đơn".
- Ảnh chụp trên máy, dữ liệu mẫu e2e:
  - [01 Biến động · chờ xác nhận](anh/01-bien-dong-cho-xac-nhan.jpg)
  - [02 Chọn "Mua hàng", đối tác tự điền](anh/02-chon-mua-hang-doi-tac-tu-dien.png)
  - [03 Máy đã nhận + "Xác nhận tất cả"](anh/03-may-da-nhan.jpg)
  - [04 Đã ghi, thiếu hóa đơn](anh/04-da-ghi-thieu-hoa-don.jpg)
  - [05 Hôm nay của kế toán](anh/05-hom-nay-ke-toan.jpg)
  - [06 Tiền công ty (chưa khai số dư đầu ngày)](anh/06-tien-cong-ty-chua-khai-so-du.jpg)
  - [07 Thiết lập · Thôi giao](anh/07-thiet-lap-thoi-giao.jpg)
  - [08 Màn hình điện thoại](anh/08-dien-thoai-bien-dong.jpg)

**2. Người dùng thao tác thế nào**
- **Kế toán, hằng ngày:**
  1. Chuyển tiền trên app ACB như thường. Ghi nội dung chuyển khoản như bình thường, ví dụ `mua hang ben A`.
  2. Mở **Biến động ACB**.
  3. Khoản máy đã nhận: bấm **"Xác nhận tất cả"**.
  4. Khoản lạ: chọn mục đích (một chạm). Đối tác đã tự điền. Bấm **Xác nhận**.
  5. Có hóa đơn thì chụp. Không có thì để sau; hệ thống tự nhắc.
- **Chủ, chỉ làm một lần:**
  - giao tài khoản ACB kế toán cho kế toán;
  - nối SePay;
  - khai số dư đầu ngày.
- **Khi kế toán nghỉ:** chủ bấm **Thôi giao** và ghi lý do. Màn hình báo trước số tiền công ty còn trong tài khoản để chủ đòi lại.

**3. Giảm được bao nhiêu bước**

| Việc | Trước | Nay |
|---|---|---|
| Khoản lặp lại (tiền anh Duy cấp, phí lò đốt, đối tác quen) | Gõ tay hoặc nhập sao kê, rồi phân loại, rồi tạo hồ sơ | Một nút "Xác nhận tất cả" cho cả tuần |
| Khoản mới | Mở form, điền khoảng 6 ô | 2 chạm: chọn mục đích, rồi Xác nhận (người nhận đã tự điền) |
| Chụp màn hình hay gõ lại số tiền, ngày, nội dung | Có | Không |

**4. API và database xử lý ra sao**
- **Migration `20261120090000_accounting_account_keeper`**: chỉ thêm, chạy lại không lỗi.
  - `AccountingAccount.keeperUserId`, có khóa ngoại và CHECK: chỉ tài khoản ngân hàng tính vào sổ công ty mới có người giữ.
  - `AccountingBankRule` thêm `category` và `partyId`.
  - Đã đổi từ mốc `20261119090000` để không trùng migration hạn giấy tờ đã chạy trên production.
- **Biến động về qua SePay (polling):** quy tắc của tài khoản tự gắn nhãn ngay. Chỉ gắn nhãn, không tự ghi hồ sơ.
- **`POST /bank/:id/confirm`:** gắn nhãn, lưu "lần sau tự nhận" và tạo hồ sơ từ dòng, tất cả trong **một transaction**.
  - Mã hồ sơ do máy người dùng tạo một lần.
  - Bấm hai lần hoặc gửi lại: nhận lại đúng hồ sơ cũ.
  - Hai máy bấm cùng lúc: chỉ một hồ sơ, máy kia nhận 409.
- **Quyền:**
  - Người giữ chỉ làm việc trên đúng tài khoản mình giữ. Không ghi được khoản riêng; không nhập sao kê, không ghép, không xem số dư, không đụng thiết lập.
  - Kế toán không giữ tài khoản nào bị chặn đúng như trước (`OWNER_ONLY`).
  - Tài khoản anh Duy vẫn chỉ chủ xem.
- **Lịch sử:** mỗi lần giao, thôi giao, xác nhận và quy tắc đều ghi `AuditLog`, `AccountingHistory`, `AccountingBankHistory`.

**5. Web và mobile đã liên thông chưa**
- Có: hai bên dùng cùng `/accounting/bank/feed` và `/confirm`.
- App không thêm module native, nên lên được bằng OTA cho máy đang chạy 1.0.6.

**6. Test nào đạt**
- API:
  - `accountant-bank-feed-http` 13/13: chạy trên Postgres dựng bằng `migrate deploy`, và lần nữa trên database **mới tinh** sau khi gộp main, đủ mọi migration.
  - `accounting-expiry-http` 4/4 (của phía main).
  - 17 file test ngân hàng và kế toán cũ đều đạt, trừ 1 lỗi cũ ghi ở câu 7.
  - `tsc` đạt.
- Web:
  - `tsc` đạt.
  - `npm run test:all`: 83/84 file đạt. File còn lại là `calm-payroll`, lỗi cũ.
  - `npm run build` đạt.
  - Thử trên trình duyệt (localhost, e2e) bằng tài khoản kế toán và SUPER_ADMIN. Kiểm trong database: hồ sơ "Mua hàng · Cơ sở Bên A · 20.000.000" do kế toán tạo, đã ghi tiền; quy tắc "co so ben a" nhớ nhóm "Mua hàng".
- App:
  - `npx tsc --noEmit` đạt.
  - `bank-feed-mobile`, `accounting-mobile`, `quick-line-mobile`, `accounting-reminder-routes` đều đạt.

**7. Phần nào chưa chạy, lỗi cũ**
- **SePay thật chưa nối.** Cần chủ và kế toán làm các bước ở mục "Việc cần chủ làm".
  - Trên e2e, dòng ngân hàng là dòng nhập tay mô phỏng.
  - Chưa thử biến động thật về trong vòng 1 phút.
- **App chưa thử trên điện thoại hay emulator.**
- **Tiền công ty ghi "Chưa tính được"** cho tới khi chủ khai **số dư đầu ngày** của tài khoản kế toán. Màn hình nói rõ lý do, không bịa số.
- Đường webhook (đang tắt) chưa tự gắn nhãn; đường polling đang dùng thì đã tự gắn.
- Thông báo push nhắc biến động vẫn mở trang chủ Kế toán trên app, chưa mở thẳng màn Biến động.
- Ảnh trong hướng dẫn bằng hình vẫn là menu cũ.
- ESLint chưa chạy được trong worktree này.
- **Lỗi cũ,** có bằng chứng trên commit gốc:
  - web `calm-payroll.test.ts`;
  - API `accounting-m2-http`, ca "Payroll is untouched" (lỗi CHECK `AccountingEntry_check2`, fail y hệt trên bbf22345);
  - app `mobile-assign-inbox` (test ghim ngày 04/11).

**8. Commit**
- `a0597982`: API (người giữ, tự nhận, feed, xác nhận một chạm, thôi giao).
- `67bb5b6b`: mã người dùng không bắt buộc dạng UUID.
- `4bf525ee`: app.
- `3b01b604`: web.
- Commit gộp `main`: đổi tên migration, đưa "Minh bạch thu chi" vào tab Tiền công ty, gộp danh sách `npm test`.
- Báo cáo này.

**9. Đã tự nghiệm thu được chưa**
- API và web: đạt bằng test và thử trên trình duyệt với dữ liệu e2e.
- App: đạt ở mức test và typecheck.
- Phần "tự về" thật chỉ nghiệm thu được sau khi nối SePay thật.

## Việc cần chủ làm để chạy thật

1. ~~Đồng ý phát hành~~: đã xong (xem đầu báo cáo).
2. **Trên Render:** vào Environment, thêm `BANK_LIVE_ENABLED` = `true` và `BANK_SECRETS_KEY` (bấm Generate), lưu và deploy. Mình không tự thêm được vì đó là thiết lập bí mật trên dashboard của chủ.
3. **Kế toán:** tạo tài khoản SePay bằng chính tên mình, tự liên kết ACB của mình (có OTP), tạo mã API (Live). Bước này không ai làm thay được, vì là quyền của chủ tài khoản.
4. **Chủ, trên web:** vào Kế toán › Thiết lập.
   1. Thêm "ACB kế toán": 4 số cuối; Chủ tài khoản: Cá nhân, tên kế toán; Cách tính: tài khoản kế toán; **số dư đầu ngày**.
   2. Bấm **Giao cho…** và chọn kế toán.
   3. Bấm **Nối tự động (SePay)**, dán mã, bấm Kết nối.
5. **Thử:** chuyển 1.000 đ, rồi xem trong Biến động ACB.

## Rủi ro và lưu ý

- **Render bản miễn phí ngủ khi không có truy cập.** Lúc đó máy không hỏi SePay, nên biến động về chậm hơn. Muốn luôn gần như tức thời thì cần gói Render trả phí. SePay cũng có thể thu phí; chưa kiểm giá.
- **"Máy đã nhận" vẫn cần một lần bấm** ("Xác nhận tất cả"). Máy không tự ghi sổ khi không có người bấm, để luôn có người chịu trách nhiệm nếu quy tắc nhận sai.
- **Màu cần chủ duyệt:**
  - "Ứng và công nợ" đang là đỏ san hô, hơi gần cam. Trước đây app đã bỏ màu cam; nếu chủ không thích thì đổi sang hồng.
  - Mỗi thẻ có nút mang màu của thẻ.
- **Phiên khác vẫn đang thêm tính năng Kế toán vào `main`.** Từ nay các màn mới nên đặt vào đúng tab (`accountingTabs.ts`).
- **Quay lại khi lỗi:**
  - web: promote bản trước trên Vercel;
  - API: deploy lại commit `5c9c6dcb` trên Render;
  - migration chỉ thêm cột, nên code cũ vẫn chạy được.
