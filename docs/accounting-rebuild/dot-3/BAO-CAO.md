# Làm lại Kế toán, đợt 3: "Ghép chắc chắn" sao kê và nhắc ở Hôm nay

Ngày 02/11/2026. Nhánh `feat/accounting-rebuild`. Chưa push, chưa deploy, chưa chạy migration (đợt này không có migration).

## 1. Đã làm gì trên giao diện thật

**Ngân hàng › Cần xử lý có thêm thẻ "Ghép chắc chắn".**
- Thẻ liệt kê từng cặp: dòng sao kê (số tiền, ngày, mã, nội dung) → khoản đã ghi (tên, người, ngày, "cùng mã tham chiếu", "cách N ngày").
- Bấm **một nút "Ghép N dòng"** là ghép các cặp đang hiện.
- Kết quả hiện ngay, ví dụ "Đã ghép 1 dòng". Nếu có dòng không ghép vì đã ghép trước đó hoặc không còn khớp chắc chắn, thẻ cũng nói rõ.
- Không còn cặp nào thì thẻ tự ẩn.

**Hôm nay có một dòng nhắc** "Có N dòng sao kê khớp chắc chắn với khoản đã ghi · Xem và ghép một lần". Dòng này chỉ đọc; bấm vào sẽ sang Ngân hàng.

**Một cặp chỉ được gọi là "chắc chắn" khi:**
- cùng chiều tiền, cùng số tiền, cùng tài khoản công ty;
- ngày cách nhau tối đa **1 ngày**, hoặc tối đa **3 ngày** nếu cùng mã tham chiếu ngân hàng;
- trong cửa sổ ±10 ngày (giống phần "Gợi ý" hiện có), dòng sao kê chỉ có **đúng một** khoản phù hợp, và khoản đó cũng chỉ có **đúng một** dòng phù hợp. Có hai khoản cùng số tiền thì không đưa vào danh sách; người dùng chọn tay như trước.
- dòng "khoản riêng" không bao giờ được đưa vào; dòng hoàn ứng chỉ ghép với khoản hoàn ứng (luật cũ).

| Nhắc ở Hôm nay | Thẻ "Ghép chắc chắn" | Sau khi bấm |
|---|---|---|
| ![](01-hom-nay-nhac-ghep.jpg) | ![](02-ngan-hang-ghep-chac-chan.jpg) | ![](03-da-ghep.jpg) |

## 2. Người dùng thao tác thế nào

Mở Ngân hàng (hoặc bấm dòng nhắc ở Hôm nay), xem các cặp, rồi bấm "Ghép N dòng". Các dòng còn lại vẫn xử lý từng dòng như cũ.

## 3. Giảm được bao nhiêu bước

- **Trước:** mỗi dòng phải mở "Gợi ý", chọn khoản, tích xác nhận, gõ căn cứ, bấm Ghép, khoảng 4–5 thao tác và 1 ô gõ.
- **Sau:** **một lần bấm cho tất cả** các dòng chắc chắn. Căn cứ được viết sẵn từ lý do khớp, ví dụ "Ghép chắc chắn: cùng chiều, cùng số tiền, cùng tài khoản, ngày cách 0 ngày; …".

## 4. API và database

Không có migration, không thêm bảng.

**Thêm hai đường:**
- `GET /accounting/bank/sure-matches`: chỉ đọc. Chỉ xét dòng thật, được chia sẻ (`visibility SHARED`, không sandbox, đã xác minh hoặc nhập tay) và chưa ghép. Mọi điều kiện đều lọc theo `organizationId`.
- `POST /accounting/bank/sure-matches` với `{ confirm: true, pairs }`:
  - chỉ chạy khi có `confirm: true` (thiếu thì trả 400);
  - lấy khoá `pg_advisory_xact_lock` theo tổ chức, rồi **tính lại các cặp chắc chắn ngay trong transaction**;
  - cặp còn chắc chắn thì đi qua **đúng hàm ghép có sẵn `matchMovement`**: khoá hàng `FOR UPDATE`, luật nhãn và loại khoản, quyền với khoản riêng, `AccountingBankHistory` MATCH, `AccountingHistory` BANK_MATCH;
  - cặp đã ghép thì trả `ALREADY_MATCHED`; cặp không còn chắc chắn, hoặc của tổ chức khác, thì trả `NOT_SURE_ANY_MORE`. Không ghép hai lần.

Quyền giữ nguyên router Kế toán: ACCOUNTANT và SUPER_ADMIN; IT và EMPLOYEE bị chặn 403.

Mã nguồn:
- `apps/api-server/src/services/accounting/bankSureMatch.ts`;
- route trong `apps/api-server/src/routes/accounting.ts`;
- web: `SureMatchCard.tsx`, `BankWorklist.tsx`, `MyWork.tsx`.

## 5. Web và mobile đã liên thông chưa

Đây là việc của Ngân hàng trên web. App điện thoại không có màn ngân hàng, nên không đổi.

## 6. Test

- **Test HTTP mới** `apps/api-server/tests/bank-sure-match-http.test.ts`, chạy trên Postgres thật, đạt **7/7** trên **cả hai** cơ sở dữ liệu thử:
  - `p0test_rebuild` (bản sao `p0test_ux`);
  - `p0test_rebuild_migr` (**dựng từ migration**, đủ đến `20261115090000`, như trong repo).

  Các trường hợp:
  1. Chưa đăng nhập 401; IT và EMPLOYEE 403 ở cả GET lẫn POST; không có gì bị ghép.
  2. Chỉ đưa ra cặp một-một:
     - cách 1 ngày: có;
     - cách 3 ngày cùng mã tham chiếu: có;
     - cách 2 ngày không cùng mã: không;
     - hai khoản cùng số tiền: không;
     - dòng "khoản riêng": không.

     Xem danh sách không ghép gì.
  3. Thiếu `confirm` thì trả 400 và không ghép gì.
  4. Tổ chức khác không thấy cặp nào; gửi id của tổ chức khác thì `matched 0`, `NOT_SURE_ANY_MORE`.
  5. **Bấm hai lần cùng lúc:** tổng số cặp được ghép đúng bằng số cặp, không khoản nào bị ghép với hai dòng.
  6. **Bấm lại sau đó:** `matched 0`, `ALREADY_MATCHED`.
  7. Lịch sử giống hệt khi ghép tay: `AccountingBankHistory` MATCH kèm căn cứ "Ghép chắc chắn: … cùng mã tham chiếu, ngày cách 3 ngày", và `AccountingHistory` BANK_MATCH.
- **Test HTTP cũ không hỏng:**
  - `accounting-bank-m1-http` **18/18**;
  - `accounting-p0-bank-account-http` **13/13**.
- **Test web mới:** `tests/sure-match.test.ts` **2/2**:
  - thẻ chỉ ghi khi bấm, gửi `confirm: true` và đúng các cặp đang hiện;
  - Hôm nay chỉ đọc.

  Đã thêm vào chuỗi `npm test`.
- **Cả bộ test web:** 71/73 tệp đạt, cộng `sure-match` chạy riêng. Hai lỗi cũ y như nhánh gốc.
- **Kiểm kiểu và build:** API `tsc` **đạt**; web `tsc` **đạt**; web build **đạt**.
- **Trình duyệt** (API 4012 và cơ sở dữ liệu `e2e_rebuild`):
  1. Nhập 1 dòng sao kê −1.200.000 đ ngày 01/11.
  2. Hôm nay hiện "Có 1 dòng… Xem và ghép một lần".
  3. Ngân hàng hiện cặp "→ Sửa xe · Nhà xe Thành Công · cách 0 ngày".
  4. Bấm "Ghép 1 dòng" thì hiện "Đã ghép 1 dòng".
  5. Trong cơ sở dữ liệu: dòng có `movementId` của khoản Sửa xe, lịch sử ghi IMPORT → MATCH với căn cứ tự viết. Số liệu: `unclassified` 2 → 1, `toMatch` 0.

## 7. Phần chưa chạy hoặc chưa xác minh

- **Không tự ghép ngầm.** Luôn cần một lần bấm của người, đúng nguyên tắc "chỉ báo thành công khi backend xác nhận" và không ghi tiền thay người. Muốn ghép tự động hoàn toàn thì cần chủ duyệt riêng.
- **Dòng đã ghép lấy ý nghĩa của khoản đã ghi** (luật cũ), nên ra khỏi nhóm "Chưa phân loại". Đã kiểm trên số liệu: sau khi ghép, `unclassified` từ 2 xuống 1 và `toMatch` = 0. Các dòng **không** có khoản ghi tương ứng (ví dụ phí SMS) vẫn phải gắn nhãn tay; tự tạo khoản cho dòng lặp lại để ở đợt 4.
- Chưa thử với dữ liệu sao kê thật của ACB (định dạng thật chưa được xác minh, như ghi chú cũ).
- Chưa đo tốc độ trên production (mỗi lần gọi database ~1 giây). Danh sách chắc chắn là **một câu SQL**, không gọi lặp từng dòng.

## 8. Commit

Một commit trên `feat/accounting-rebuild`, sau đợt 2 (`ea6b40a8`).

## 9. Đã tự nghiệm thu được chưa

**Đạt** với những gì ghi ở mục 6: tiền và quyền đã kiểm trên Postgres thật, gồm cả schema dựng từ migration. **Chưa đạt** các phần ở mục 7.
