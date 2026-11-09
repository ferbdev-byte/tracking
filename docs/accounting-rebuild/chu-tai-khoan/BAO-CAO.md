# Tài khoản đứng tên cá nhân ≠ giao dịch riêng

Ngày 06/11/2026.

- **Nhánh:** `fix/account-holder-not-personal` (worktree `C:\Users\CUONG\w1acct`), cắt từ `main` `ca6632b2`.
- **Commit sửa:** `3b686838`.
- **Phát hành:** chủ cho phát hành tối 06/11 ("Phát hành").
  - `main` = `bf3d5223`, đẩy thẳng (fast-forward) từ `ca6632b2`.
  - **Web:** Vercel Production "Active". Đã kiểm JS đang chạy trên `fieldpulse-baolong.vercel.app`: có câu gợi ý mới và câu báo quy tắc chỉ là tên chủ; câu gợi ý cũ không còn.
  - **API:** Render deploy `dep-dbmva9uc6qcc73clfua0` từ `bf3d522`, bấm lúc 22:41, "Deploy live" lúc 22:45. Sau đó `/health` trả 200. Bước build ghi "No pending migrations to apply".
  - **Mobile:** không đổi code, không gửi OTA.
  - **Quay lại khi cần:** web dùng `npx vercel@latest promote <bản trước> --yes`; API deploy lại commit `61a69ee` trên Render. Không có migration nên không có gì phải gỡ.
- **Dữ liệu production:** không đụng tới; không phân loại giao dịch thật nào.

## Kết luận

Hệ thống đã tách ba khái niệm từ đợt 1, và code hiện tại làm đúng:

| Mục | Ý nghĩa | Ai quyết định |
|---|---|---|
| **Chủ tài khoản** (Chưa xác định / Công ty / Cá nhân, theo khai báo) | Ai đứng tên tài khoản | SUPER_ADMIN, ở Thiết lập › Tài khoản |
| **Cách tính vào sổ công ty** (Dùng thu/chi hộ công ty / Nguồn cấp tiền / Ngoài sổ công ty / Chưa quyết định) | Tiền của tài khoản có vào sổ công ty không | SUPER_ADMIN |
| **Phân loại giao dịch** (từng dòng) | Dòng đó là tiền công ty hay khoản riêng | SUPER_ADMIN, từng dòng |

Đã kiểm code (không suy đoán) để chắc chắn ba điều sau:
- **Không có đường nào tự biến giao dịch thành khoản riêng (PERSONAL) theo chủ tài khoản.**
  - Dòng nhập vào luôn ở trạng thái "Chưa phân loại".
  - Quy tắc tự phân loại không bao giờ cho ra "Khoản riêng".
  - Xác nhận tiền cấp chỉ gắn nhãn "Tiền cấp".
  - "Khoản riêng" chỉ có khi SUPER_ADMIN tự bấm phân loại, có xác nhận và ghi lịch sử. Nếu có khoản chi công ty cùng số tiền chưa ghép, phải ghi thêm lý do.
- **Sổ công ty chọn tài khoản theo "Cách tính vào sổ công ty", không theo chủ tài khoản.**
  - Tiền công ty và tiền riêng được tính theo nhãn của từng dòng.
  - Dòng chưa phân loại làm số liệu báo "chưa giải thích được". Nó không bị coi là tiền riêng.
- **Tiền cấp được ghép như trước, không phụ thuộc chủ tài khoản.**
  - Hai chân của một khoản tiền cấp được ghép theo bằng chứng (cùng số tiền, cùng ngày hoặc cùng mã ngân hàng).
  - Việc ghép không phụ thuộc hai tài khoản đứng tên ai.

Tìm thấy **2 chỗ chưa đúng** và đã sửa: quy tắc tự phân loại, và chữ gợi ý ở màn thiết lập.

## 1. Nguyên nhân gốc

**a) Quy tắc tự phân loại có thể chỉ gồm tên chủ tài khoản.**
- Đợt 5 chỉ kiểm cụm chữ dài 4–120 ký tự và có trong nội dung dòng.
- Sao kê ACB thường ghi tên người chuyển ở đầu nội dung. Với tài khoản đứng tên cá nhân, đó chính là tên chủ tài khoản.
- Web lại gợi ý 3 chữ đầu, nên gợi ý đúng tên chủ.
- Một quy tắc như vậy gắn cùng một loại cho mọi giao dịch có tên chủ, kể cả khoản riêng.

**Bằng chứng:** chạy test mới trên code cũ.
- Quy tắc "tran thi ngoc" được nhận.
- Quy tắc đó tự gắn "Chi phí" cho dòng 300.000 đ, trong khi dòng này thật ra là khoản riêng.
- Kết quả: 2/6 trên code cũ, 6/6 sau khi sửa.

**b) Gợi ý dưới ô "Chủ tài khoản" ghi sai.**
- Gợi ý cũ: "Chỉ để mô tả. Hệ thống không dùng mục này để cấp hay chặn quyền."
- Thực tế, với tài khoản "Cá nhân", nội dung các dòng chưa phân loại chỉ SUPER_ADMIN xem.

## 2. Thay đổi và migration

| Chỗ | Thay đổi |
|---|---|
| API `services/accounting/bankRules.ts` | Từ chối quy tắc nếu mọi chữ của nó đều thuộc tên tài khoản, tên ngân hàng, 4 số cuối, mã trên sao kê hoặc ghi chú chủ tài khoản: 400 `RULE_ACCOUNT_NAME_ONLY`. Quy tắc vẫn chỉ phân loại, không bao giờ cho ra PERSONAL, không tạo hồ sơ, không ghi tiền, không ghép. |
| Web `bankRuleLogic.ts`, `BankWorklist.tsx` | Gợi ý cụm chữ bỏ các chữ thuộc tên tài khoản. Ô cụm chữ báo "Cụm chữ này chỉ là tên tài khoản hoặc tên chủ tài khoản. Thêm chữ nói nội dung giao dịch." và khóa nút "Phân loại". |
| Web `AccountCatalog.tsx` | Gợi ý mới: "Người đứng tên tài khoản. Mục này không làm giao dịch thành khoản riêng: giao dịch chỉ là khoản riêng khi SUPER_ADMIN phân loại như vậy. Với tài khoản cá nhân, nội dung dòng chưa phân loại chỉ SUPER_ADMIN xem." |
| Test | API: `tests/account-holder-not-personal-http.test.ts` (mới, 6 trường hợp). Web: thêm 1 trường hợp ở `tests/bank-rules.test.ts` và 1 ở `tests/account-catalog.test.ts`. |
| Migration | **Không có.** Không đổi schema, không sửa dữ liệu. |

## 3. Người dùng thao tác thế nào

SUPER_ADMIN làm như cũ. Ở Ngân hàng › Cần xử lý: chọn loại cho dòng, tích "Lưu thành quy tắc", rồi bấm "Phân loại".
- **Trước:** dòng "TRAN THI NGOC CHUYEN TIEN MUA VAT TU…" gợi ý sẵn "tran thi ngoc". Bấm luôn thì mọi giao dịch có tên chủ bị gắn cùng một loại.
- **Bây giờ:** gợi ý là "chuyen tien mua", tức nội dung giao dịch. Gõ lại chỉ tên chủ thì màn báo ngay và không cho lưu.

Số bước không đổi. Bỏ được một lỗi dễ mắc mà trước đây phải tự nhận ra.

## 4. Kết quả kiểm tra

Chạy trên database cục bộ `p0test_rules`, dựng bằng `migrate deploy` đủ 40 migration. Không dùng database production.

**Test mới `account-holder-not-personal-http`: 6/6, chạy 3 lần.** Sáu trường hợp:
1. **Hai tài khoản đứng tên cá nhân:** một của kế toán, dùng thu/chi hộ công ty; một của người cấp tiền, là nguồn cấp tiền.
   - Mọi dòng nhập vào đều "Chưa phân loại", không dòng nào là khoản riêng.
   - Các dòng nằm ở danh sách chờ của SUPER_ADMIN, đọc được đầy đủ.
   - Số liệu không tính dòng nào là tiền riêng, mà báo "chưa giải thích được".
2. **Tiền cấp từ tài khoản người cấp tiền sang tài khoản kế toán:**
   - Hệ thống gợi ý cặp này ở mức "chắc chắn".
   - Kế toán bấm xác nhận bị từ chối (403).
   - SUPER_ADMIN bấm 2 lần cùng lúc: một lần được (201), một lần báo trùng (409), chỉ có 1 khoản tiền cấp.
   - Tiền cấp 50.000.000 đ được tính một lần.
3. **Quy tắc:**
   - Các quy tắc "tran thi ngoc", "acb ke toan ngoc", "Trần Thị Ngọc 7002" và "le thanh duy" (trên tài khoản người cấp tiền) bị từ chối với mã `RULE_ACCOUNT_NAME_ONLY`.
   - Quy tắc PERSONAL bị từ chối. Kế toán tạo quy tắc bị chặn (403).
   - Quy tắc "phi sms banking" bấm 3 lần cùng lúc chỉ lưu 1 quy tắc và chỉ gắn nhãn dòng SMS.
   - Không có hồ sơ hay tiền nào được ghi. Có `AuditLog` ghi người tạo.
4. **Khoản riêng:**
   - Kế toán bị chặn (403). SUPER_ADMIN không bấm xác nhận thì bị từ chối (`CONFIRM_PERSONAL`).
   - Có xác nhận thì dòng thành khoản riêng, lịch sử ghi người làm, trạng thái trước và sau.
   - Số liệu: tiền công ty = 1.000.000 + 50.000.000 − 11.000 − 2.500.000 = 48.489.000 đ. Dòng 300.000 đ là tiền riêng, không trừ vào tiền công ty.
5. **Quyền giữ nguyên:**
   - Kế toán chỉ thấy 4 dòng đã phân loại là của công ty: không có dòng riêng, tổng khoản riêng = 0, không có cột số dư.
   - Các thao tác sao kê khác và số liệu tiền với kế toán: 403.
   - IT và nhân viên: 403.
   - Tổ chức khác: không thấy dòng nào; phân loại hay lập quy tắc trên dữ liệu không phải của mình: 404.
6. **Nhập lại cùng sao kê:** không thêm dòng (4 dòng trùng), nhãn và số liệu không đổi.

**Chạy test mới trên code cũ:** 2/6. Quy tắc chỉ gồm tên chủ được nhận và gắn sai nhãn cho dòng khoản riêng.

**Các bộ test HTTP kế toán và ngân hàng có sẵn: 19/20 bộ đạt hết.**
- Đạt: accounts 16, bank-m1 19, files 10, gate2 8, metrics 10, p0-bank-account 13, parties 21, privacy-compat 4, release-fixes 6, reminders 7, tasks 9, wave1 23, bank-polling 15, bank-provider 36, bank-rules 14, sure-match 7, mobile-accounting 5, payroll-adjustments 11, salary-advance 16.
- `accounting-m2` 13/14. Trường hợp hỏng là "Payroll is untouched…" (ràng buộc `AccountingEntry_check2`). Đây là lỗi cũ: đợt 5 đã chạy trên commit gốc `896d5660` và hỏng đúng trường hợp này.

**Web:**
- `tsc` 0.
- 78 file test chạy từng file: 77 đạt. `calm-payroll` hỏng vì class màu tối ở trang lương; đây là lỗi cũ, không liên quan.
- `npm run build`: đạt (biên dịch không lỗi, 27/27 trang).

**API:** `tsc` 0.

**Trình duyệt:** `http://localhost:3013`, database thử `e2e_rebuild`. Tài khoản thử `superadmin` và `accountant` lấy ở `apps/api-server/scripts/e2e-local.seed.example.json`.

| Ảnh | Nội dung |
|---|---|
| ![](01-thiet-lap-chu-tai-khoan.jpg) | Sửa tài khoản "ACB Trần Thị Ngọc": chủ "Cá nhân (theo khai báo)", cách tính "Dùng thu/chi hộ công ty", gợi ý mới dưới ô chủ tài khoản. |
| ![](02-goi-y-quy-tac-bo-ten-chu.jpg) | Dòng "TRAN THI NGOC CHUYEN TIEN MUA VAT TU CONG TRINH": gợi ý quy tắc là "chuyen tien mua", không lấy tên chủ. |
| ![](03-tu-choi-quy-tac-chi-ten-chu.jpg) | Gõ "tran thi ngoc": màn báo đỏ, nút "Phân loại" bị khóa. |
| ![](04-ke-toan-khong-vao-thiet-lap.jpg) | Kế toán mở Thiết lập › Tài khoản: "Mục này chỉ SUPER_ADMIN xem" (không đổi). |

**Mobile:** không đổi code nên không chạy test mobile.

## 5. Ảnh hưởng tới dữ liệu hiện có

- Không migration, không sửa dữ liệu. Giao dịch, nhãn, tiền cấp và số liệu đã có giữ nguyên.
- Quy tắc đã lưu trên production (nếu có) vẫn chạy như cũ, vì kiểm tra mới chỉ áp cho quy tắc tạo mới. Tôi không xem được dữ liệu production nên không biết đã có quy tắc chỉ gồm tên chủ hay chưa.
- SUPER_ADMIN nên xem ở Ngân hàng › Cần xử lý › "Quy tắc tự phân loại". Quy tắc nào chỉ là tên người hay tên tài khoản thì bấm "Tắt".

## 6. Có cần cập nhật cấu hình tài khoản không

Có thể cần. SUPER_ADMIN tự kiểm ở Kế toán › ⚙ Thiết lập › Tài khoản.

- **Tài khoản ACB của kế toán** (đứng tên cá nhân, dùng cho công ty):
  - Chủ tài khoản: "Cá nhân (theo khai báo)".
  - Cách tính: "Dùng thu/chi hộ công ty".
  - Nhập "Trong đó tiền công ty tại đầu ngày D". Nếu toàn bộ số dư là tiền công ty thì nhập bằng số dư đầu ngày D.
  - Nếu thiếu số này, số tiền công ty bị chặn với lý do "Chưa nhập phần tiền công ty trong số dư đầu ngày D".
- **Tài khoản của người cấp tiền:**
  - Chủ tài khoản: "Cá nhân (theo khai báo)".
  - Cách tính: cần chủ quyết định.
    - **"Nguồn cấp tiền"**: tiền chuyển sang tài khoản kế toán được ghi là tiền cấp (luồng mà test trên đã kiểm). Các giao dịch khác của tài khoản này không vào sổ công ty.
    - **"Dùng thu/chi hộ công ty"**: chọn khi tài khoản này cũng trả thẳng các khoản của công ty. Khi đó tiền chuyển cho kế toán là "Chuyển nội bộ", không phải tiền cấp.
- **Tài khoản còn để "Chưa quyết định":** có thể nhập sao kê nhưng chưa tính vào báo cáo thu chi nào.

## 7. Quyền: không đổi, có một điểm cần chủ xác nhận

- **Bản yêu cầu ghi:** "ACCOUNTANT không xem sao kê, số dư, đối soát và báo cáo tiền".
- **Bản đang chạy (vòng 2):** chủ đã chọn "Cho xem chỉ đọc" hai lần tối 06/11.
  - Kế toán xem được các dòng đã phân loại là của công ty, chỉ đọc.
  - Dòng riêng, dòng chưa phân loại trên tài khoản cá nhân, số dư và tổng khoản riêng không gửi về cho kế toán.
  - Đối soát, số dư, báo cáo tiền và thiết lập tài khoản vẫn chỉ SUPER_ADMIN làm.
- **Việc tôi làm:** không đổi quyền, vì yêu cầu ghi "giữ nguyên quyền" và "không tự mở rộng quyền kế toán". Nếu chủ muốn bỏ cả quyền xem chỉ đọc, đó là một thay đổi riêng.

## 8. Giả định

1. **"Tên/chủ tài khoản"** là những gì danh mục ghi về chính tài khoản: tên, ngân hàng, 4 số cuối, mã trên sao kê, ghi chú chủ tài khoản. Hệ thống không đoán thêm, ví dụ không dò tên nhân viên hay hồ sơ người cấp tiền, theo nguyên tắc "không tự đoán ai sở hữu tài khoản".
2. **Tên người chuyển trên một tài khoản khác** vẫn dùng làm quy tắc được. Ví dụ tên người cấp tiền xuất hiện trên tài khoản kế toán, vì đó là nội dung của dòng.
3. **Quyền hiện hành** là bản vòng 2 đang chạy.

## 9. Phát hiện ngoài phạm vi (chưa sửa)

**Cách tìm người dùng lúc đăng nhập** (`apps/api-server/src/controllers/auth.ts`):
- Hệ thống tìm theo tên đăng nhập **hoặc** mã nhân viên, không phân biệt hoa thường. Prisma dịch phép so sánh này thành `ILIKE`, nên `_` và `%` trong ô tên đăng nhập là ký tự đại diện.
- Ví dụ: tên `sa_b9573ccf` khớp cả mã nhân viên `SABB9573CCF` của người ở tổ chức khác. `findFirst` lấy người đầu tiên tìm được.
- Vẫn cần đúng mật khẩu của người bị khớp. Nhưng người có `_` trong tên đăng nhập có thể bị khớp nhầm, và có thể dò tên bằng `%`.
- Các test HTTP cũ đặt tên `sa_<tag>` và `sab_<tag>` nên có thể lúc đạt lúc hỏng. Test mới đã tránh `_`.
- Đề nghị sửa trong một việc riêng.

## Dữ liệu thử đã thêm

Database cục bộ `e2e_rebuild`: tài khoản "ACB Trần Thị Ngọc" và dòng `VT-DEMO-1`, chưa phân loại.

## Tự nghiệm thu

- **Đạt:** phần server, test HTTP trên database dựng từ migration, web và trình duyệt cục bộ.
- **Trên production:** chỉ kiểm bằng trạng thái deploy và JS đang chạy. Không tạo quy tắc, không phân loại giao dịch thật nào để thử, theo yêu cầu.
- **Chủ cần làm:** kiểm cấu hình tài khoản (mục 6) và các quy tắc đã lưu (mục 5).
