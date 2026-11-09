# Biến động tài khoản kế toán tự về: thiết kế (07/11/2026)

Nhánh `feat/accountant-bank-feed`, tách từ `origin/main` bbf22345.

## Chủ yêu cầu (07/11/2026)

- Kế toán không hiểu giao diện. Chủ chỉ muốn thấy **biến động số dư**, không cần nhập sao kê.
- Có hai tài khoản ACB:
  - **Lê Thanh Duy**: tài khoản bơm tiền, khoảng 100 tr mỗi tuần.
  - **Tài khoản kế toán**: tài khoản cần theo dõi từng giao dịch.
- Kế toán chuyển tiền trên app ACB như bình thường. Không phải chụp màn hình giao dịch, không phải gõ lại.
- Tài khoản kế toán là **tài khoản cá nhân của kế toán**. Khi kế toán nghỉ việc, công ty phải không mất gì. Chủ dặn: "làm chắc phần này".
  - Sửa ngày 09/11: bản trước ghi thêm "vì công ty không mở được tài khoản doanh nghiệp". Chủ chưa từng nói câu đó. Ngày 04/11 chủ xác nhận công ty **có** ACB doanh nghiệp riêng, dùng cho VAT, bảo hiểm, đấu giá và giao dịch với Nhà nước (`docs/financial-audit/22-CORRECTED-OPERATING-MODEL-RECONCILIATION-FIRST.md`, mục 1.0). Chi hằng ngày từ tài khoản đó hay từ ACB của kế toán là việc chủ quyết; đổi sang tài khoản doanh nghiệp không cần sửa code.
- Thêm tài khoản bằng một nút, không phải làm nhiều bước.

## Cách làm (dùng lại cái đã có, không dựng hệ thống thứ hai)

1. **Biến động về bằng SePay** (polling, code đã có).
   - Chỉ cần nối **tài khoản kế toán**. Tài khoản của anh Duy không cần nối: khoản +100 tr anh Duy chuyển hiện ngay bên tài khoản kế toán.
2. **Người giữ tài khoản.** Thêm cột mới `AccountingAccount.keeperUserId`.
   - Chỉ SUPER_ADMIN gán, và chỉ gán được cho tài khoản ngân hàng có "Cách tính vào sổ" = Công ty.
   - Người giữ (vai trò ACCOUNTANT) được làm việc trên **đúng tài khoản mình giữ**:
     - xem mọi dòng (trừ dòng chủ đã ghi là khoản riêng), kể cả nội dung của dòng chưa phân loại. Đây là tài khoản của chính người đó, nên không có gì phải giấu với họ;
     - xác nhận dòng thành chi phí, mua hàng, tạm ứng, doanh thu, tiền cấp hoặc chuyển nội bộ;
     - lưu quy tắc "lần sau tự nhận như vậy".
   - Người giữ **không** được:
     - ghi một dòng là khoản riêng (vẫn chỉ SUPER_ADMIN);
     - nhập sao kê, ghép hoặc bỏ ghép, xem số dư hay báo cáo, thiết lập tài khoản;
     - đụng tới tài khoản của anh Duy hay của người khác.
   - Quyết định ngày 06/11 vẫn giữ nguyên cho mọi tài khoản khác.
3. **Tự nhận khi biến động về.** Quy tắc của tài khoản chạy ngay khi dòng SePay đã xác minh được lưu. Trước đây quy tắc chỉ chạy lúc nhập sao kê.
   - Quy tắc nay nhớ thêm **nhóm chi** và **đối tác**, ví dụ "mua hang ben a" → Mua hàng · Bên A.
4. **Một màn "Biến động ACB" cho kế toán, có trên web và trên app:**
   - **Chờ xác nhận:** máy chưa hiểu nội dung. Kế toán chọn mục đích (một chạm), máy gợi ý đối tác theo tên có trong nội dung.
   - **Máy đã nhận:** khớp quy tắc. Có nút **"Xác nhận tất cả"**. Máy không tự ghi sổ khi không có người bấm, để luôn có người chịu trách nhiệm nếu quy tắc sai. Tiền cấp và chuyển nội bộ thì không cần tạo hồ sơ.
   - **Đã ghi:** dòng đã có hồ sơ hoặc đã xác nhận.
   - Mỗi lần xác nhận chạy trong **một transaction**: phân loại, rồi lưu quy tắc (nếu chọn), rồi tạo hồ sơ từ dòng. Mã hồ sơ do máy kế toán tạo, nên bấm hai lần hay mất mạng rồi gửi lại cũng không sinh hồ sơ thứ hai.
   - Hóa đơn không bắt buộc. Hồ sơ tự ghi "thiếu chứng từ" và lời nhắc hằng ngày đã có sẵn.
5. **Chủ thấy tiền công ty đang nằm ở tài khoản của ai.**
   - Dùng số liệu sẵn có trong `metrics`: S4 là tiền công ty theo sổ, S5 là số dư ACB, S7 là phần lệch.
   - Hiện thêm tên người giữ: "Tiền công ty đang ở tài khoản của …".
6. **Khi kế toán nghỉ: "Thôi giao tài khoản"** (chủ bấm, phải ghi lý do).
   - Trước khi xác nhận, màn hình báo số tiền công ty còn trong tài khoản, để chủ đòi lại.
   - Sau khi thôi giao, người cũ mất quyền ngay.
   - Kết nối SePay tạm dừng hoặc ngắt bằng nút sẵn có. Tài khoản có thể chuyển "Ngừng dùng".
   - **Không xóa gì:** hồ sơ, hóa đơn, lịch sử và dòng ngân hàng cũ vẫn ở lại công ty.
   - Kế toán mới: thêm tài khoản của người mới, gán người giữ, nối SePay.
7. **Thêm kết nối gọn hơn:** một form, mặc định chia sẻ ALL (HELD làm dòng biến mất khỏi mọi màn), ẩn các lựa chọn kỹ thuật.

## Chốt chặn

- Mọi câu SQL đều lọc `organizationId`.
- Quyền người giữ kiểm ở **server** cho từng dòng: tài khoản của dòng phải có `keeperUserId` = người gọi, `bookTreatment` = COMPANY, `type` = BANK và `isActive`.
- Migration chỉ thêm cột, có `IF NOT EXISTS`, kèm CHECK: chỉ tài khoản BANK + COMPANY mới có người giữ.
- Mỗi thao tác ghi `AccountingBankHistory` / `AccountingHistory` / `AuditLog`.

## Kiểm chứng

1. API: test HTTP trên Postgres dựng bằng `migrate deploy`, đủ các trường hợp:
   - người giữ làm được;
   - kế toán khác bị 403;
   - tài khoản anh Duy bị 403;
   - khác tổ chức bị 404;
   - bấm hai lần hoặc hai yêu cầu cùng lúc vẫn chỉ có một hồ sơ;
   - quy tắc tự nhận khi poll;
   - thôi giao thì mất quyền.
2. Web: test logic, `npm test`, typecheck, build, thử trên trình duyệt với dữ liệu e2e, có ảnh chụp.
3. App: `tests/*.cjs` và `tsc`.

## Việc chủ phải tự làm (không ai làm thay được)

- Trên Render: thêm `BANK_LIVE_ENABLED=true` và `BANK_SECRETS_KEY` (bấm Generate).
- Kế toán: tạo tài khoản SePay, tự liên kết ACB của mình (có OTP), tạo mã API.
- Chủ: trên web, thêm kết nối và dán mã.

## API (đã làm, test `apps/api-server/tests/accountant-bank-feed-http.test.ts` 13/13)

Tất cả nằm dưới `/api/v1/accounting`, gọi bằng `authFetch` (web) hoặc axios kèm Bearer (app).

- `GET /bank/feed[?accountId=]`
  - Ai gọi được: ACCOUNTANT đang giữ tài khoản, hoặc SUPER_ADMIN (thấy mọi tài khoản COMPANY).
  - Trả về: `{ accounts, lines, counts }`.
    - `accounts[]`: `{ id, name, bankName, accountLast4, keeperUserId, keeperName, connectionStatus (ACTIVE|PAUSED|...|null), lastSyncAt, lastSyncStatus, connectionError }`.
    - `lines[]`: `{ id, accountId, date, occurredAt, direction (IN|OUT), amount (chuỗi), description, reference, classification, classifiedByRuleId, movementId, entryId, entryTitle, entryCategory, entryParty, entryKind, missingPaper, state, suggestion }`.
      - `state`: `WAITING`, `MACHINE` hoặc `DONE`.
      - `suggestion` (null khi DONE): `{ classification|null, category|null, party: {id,name}|null, pattern|null }`.
    - `counts`: `{ waiting, machine, done, missingPaper }`.
  - Kế toán khác nhận rỗng. Gọi kèm `accountId` không phải tài khoản mình giữ thì 403 `KEEPER_ONLY`.
- `POST /bank/:lineId/confirm`
  - Body:
    - `id`: UUID của hồ sơ, máy tạo **một lần** cho mỗi dòng và giữ lại để gửi lại khi cần;
    - `classification?`: EXPENSE, PURCHASE, ADVANCE, REVENUE, FUNDING, INTERNAL_TRANSFER hoặc ADVANCE_RETURN;
    - `category?`, `partyId?`, `noParty?`, `title?`;
    - `remember?`: `{ id: UUID, pattern }`.
  - Trả về: `{ lineId, classification, entryId|null, ruleId|null, replay }`.
  - Dòng MACHINE gửi chỉ `{ id }` là đủ, vì máy dùng nhóm và đối tác của quy tắc.
  - ADVANCE bắt buộc có `partyId` (lỗi `PARTY_REQUIRED`).
  - Gửi lại cùng `id` thì nhận `replay: true`. Gửi `id` khác thì 409 `ALREADY_RECONCILED`.
  - Ghi khoản riêng (PERSONAL) thì 403 `PERSONAL_OWNER_ONLY`.
- `POST /accounts/:id/keeper`
  - Chỉ SUPER_ADMIN gọi được.
  - Body: `{ userId|null, version, reason? }`. Thôi giao hoặc đổi người giữ thì bắt buộc có `reason`, ít nhất 5 ký tự.
  - `GET /accounts` nay trả thêm `keeperUserId` và `keeperName`.
- `POST /bank/rules` nay nhận thêm `category?` và `partyId?`. Người giữ lưu được quy tắc cho tài khoản mình giữ.
- Tên các nhãn trên giao diện:

  | Nhãn | Chữ hiển thị |
  |---|---|
  | PURCHASE | Mua hàng |
  | EXPENSE | Chi phí |
  | ADVANCE | Ứng tiền |
  | REVENUE | Tiền thu |
  | FUNDING | Tiền cấp (Người cấp tiền) |
  | INTERNAL_TRANSFER | Chuyển giữa tài khoản |
  | ADVANCE_RETURN | Hoàn ứng |
