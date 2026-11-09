# 31 — Đăng nhập và mã nhân viên: khớp chính xác, "_" và "%" không còn là ký tự đại diện

Ngày 06/11/2026. Nhánh `fix/login-exact-match`.

**Commit trên `main`:**
- `055bd865`: sửa và test;
- `61f93e2b`: báo cáo;
- `a816b265`: chỉnh phép thử `\`.

Các commit được rebase lên `6d6542dc` (commit chỉ có tài liệu). Trước rebase, commit sửa là `b89fb53c`. Cây `apps/` và `packages/` giống hệt commit đã test.

**ĐÃ PHÁT HÀNH 06/11/2026** sau khi chủ đồng ý ("Cho deploy"):
- đã đẩy `main` = `a816b265`;
- Render deploy `dep-dbn076nf3r2c73bq2350` có "Deploy live for a816b26" lúc 23:46, "No pending migrations to apply";
- xem mục "Triển khai".

## Nguyên nhân

Prisma 5.22 dịch `equals` + `mode: 'insensitive'` thành `ILIKE`. Trong `ILIKE`:
- `_` khớp một ký tự bất kỳ;
- `%` khớp một chuỗi bất kỳ;
- `\` là ký tự thoát.

Có 3 chỗ dùng cách này để xác định một người:

| Chỗ | Dùng để | Hậu quả trên code cũ (đã tái hiện bằng test) |
|---|---|---|
| `controllers/auth.ts` — `login` | tìm tài khoản theo tên đăng nhập hoặc mã nhân viên, mọi tổ chức | gõ `lg_<tag>` vào tài khoản `lgx<tag>` (hai người trùng mật khẩu thì vào nhầm người); gõ `%<tag>` vẫn vào được (200); tên kết thúc bằng `\` trả 500 khi phần trước `\` khớp đầu một tên hoặc mã có thật dài hơn (production trước bản sửa: `v\` → 500) |
| `services/PayrollService.ts` — `saveSalarySlip` (lưu 1 phiếu và lưu hàng loạt) | tìm nhân viên theo mã khi lưu phiếu lương | phiếu lương mã `pl_<tag>` bị ghi cho nhân viên mã `PLX<tag>`; mã `PL%` ghi cho một nhân viên bất kỳ |
| `controllers/mobileIdentity.ts` — tự đăng ký trên app | kiểm tra email đã có tài khoản chưa | `ab_cd.<tag>@example.com` bị từ chối (409) chỉ vì đã có `abxcd.<tag>@example.com` |

`findFirst` không sắp xếp. Khi có nhiều dòng khớp, người được chọn phụ thuộc thứ tự lưu trong database. Vì vậy các test cũ đặt tên `sa_<tag>` lúc đạt lúc không.

## Thay đổi

Cả 3 chỗ dùng SQL `LOWER(cột) = LOWER($1)`. Vẫn không phân biệt hoa thường như trước, vì `ILIKE` của Postgres cũng so bằng `lower()`. Khác biệt duy nhất: `_`, `%`, `\` giờ là ký tự thường.

**Đăng nhập**
- Lấy tối đa 2 tài khoản có tên đăng nhập hoặc mã nhân viên khớp.
- Đúng 1 tài khoản: chạy luồng cũ, giữ nguyên:
  - tài khoản bị khóa → 403;
  - sai mật khẩu → 401;
  - nâng cấp mật khẩu cũ sang bcrypt;
  - JWT 365 ngày;
  - AuthSession.
- 0 tài khoản, hoặc từ 2 tài khoản trở lên: 401 "Invalid username or password", giống hệt sai mật khẩu. Không chọn bừa một người.
- Một người khớp cả tên lẫn mã của chính mình (ví dụ `nv123456` / `NV123456`) vẫn tính là 1 tài khoản.
- Lúc đăng nhập chưa biết tổ chức, nên câu truy vấn không lọc `organizationId`, như trước.

**Lưu phiếu lương theo mã**
- Chỉ tìm trong nhân viên đang hoạt động của tổ chức, như trước.
- Hai nhân viên đang hoạt động trùng mã: trả 400 "Mã nhân viên '…' đang dùng cho nhiều nhân viên đang hoạt động; sửa mã trùng rồi lưu lại". Không ghi gì. Trước đây chọn bừa một người.

**Tự đăng ký**
- Email đã có (không phân biệt hoa thường) vẫn bị từ chối 409.
- Chỉ hết từ chối nhầm.

**Không đổi**
- Thông báo lỗi, giới hạn số lần đăng nhập, API, giao diện web và mobile.
- Database: không có migration.

**Rà các chỗ còn lại dùng `mode: 'insensitive'`**
- `mobileIdentity.ts:41`: giữ nguyên. Đây là kiểm tra trùng cho mã tự sinh `NV` + 6 chữ số, nên không thể chứa ký tự đại diện.
- `PayrollService.ts:1614–1620`: giữ nguyên. Đây là ô tìm kiếm và bộ lọc phòng ban dùng `contains`.

**Test cũ cập nhật theo truy vấn mới, cùng commit**
- `tests/dev-auth-payload.test.ts` và `tests/mobile-identity.test.ts`: mock `$queryRaw`.
- `tests/helpers/fakePayrollDb.ts`: mô phỏng câu tìm mã nhân viên.

## Test đã chạy

Mọi test HTTP chạy trên Postgres cục bộ, container `tracking_ux_e2e`. Database thử `p0test_login` và `p0test_login_new` được dựng bằng `migrate deploy`, đủ 40 migration.

| Lệnh | Kết quả |
|---|---|
| `npx tsc --noEmit -p .` (apps/api-server) | 0 lỗi |
| `tests/login-exact-match-http.test.ts` (mới, 10 trường hợp) | 10/10 trên code sửa; **1/10 trên code gốc** (tái hiện lỗi) |
| 26 bộ `tests/*-http.test.ts` cũ: code gốc `ca6632b2` rồi code sửa, cùng database | kết quả giống hệt: 25/26 bộ đạt. `accounting-m2-http` hỏng 1 test ở cả hai lần (lỗi cũ, xem dưới) |
| 28 bộ HTTP trên `b89fb53c` (thêm `account-holder-not-personal-http` từ main và test mới) | 27/28 bộ đạt; chỉ còn lỗi cũ ở `accounting-m2-http` |
| test mới sau khi chỉnh phép thử `\` (`a816b265`) | 10/10 |
| `tests/payroll-p0-realdb.test.ts` (PayrollService trên Postgres thật, có lưu phiếu đồng thời) | 17/17 |
| `tests/payroll-p0-hardening.test.ts` / `tests/financial-rbac-p0.test.ts` | 26/26 / 16/16 |
| jest: `dev-auth-payload`, `mobile-identity`, `payroll-publication-notification`, `payroll-run-api` | 4 bộ, 29/29 |

Test mới kiểm các trường hợp:
- tên có `_`, `%`, `\`;
- hai tài khoản chỉ khác nhau ở vị trí ký tự đại diện, cùng mật khẩu;
- gõ khác hoa thường;
- đăng nhập bằng mã nhân viên;
- một người khớp cả tên lẫn mã;
- định danh trùng giữa 2 tài khoản, kể cả khác tổ chức → 401, nội dung giống hệt sai mật khẩu;
- dò bằng `%`, `_` và `\` ở cuối → 401;
- tài khoản bị khóa → 403;
- JWT 365 ngày, AuthSession và `/auth/me`;
- phiếu lương:
  - ghi đúng người và đúng tổ chức, lưu hai lần vẫn một phiếu;
  - mã `%` hoặc `_` không tìm thấy ai;
  - mã trùng → 400;
  - người giữ mã đã nghỉ thì bỏ qua;
  - nhân viên thường bị 403;
- tự đăng ký với email có `_` hoặc `%`, và email trùng khác hoa thường → 409.

Lệnh chạy lại (mật khẩu database thử lấy bằng `docker inspect tracking_ux_e2e`, không ghi ra đây):

```bash
cd apps/api-server
P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:55439/p0test_login RATE_LIMIT_LOGIN=100000 npx tsx tests/login-exact-match-http.test.ts
```

Test tự tạo tổ chức và tài khoản với mật khẩu ngẫu nhiên, nên không cần tài khoản thử.

**Lỗi cũ, không do thay đổi này:** test `accounting-m2-http` "Payroll is untouched: … the database refuses a directly-posted payroll record" hỏng y hệt trên commit gốc `ca6632b2`. Lỗi là `AccountingEntry_check2` từ chối dòng mà test tự chèn để thử.

### Lần chạy cuối

Chạy trên commit `b89fb53c` (`origin/main` + bản sửa), database `p0test_login`:
- 27/28 bộ đạt;
- `login-exact-match-http` 10/10;
- `account-holder-not-personal-http` 6/6;
- 25 bộ cũ còn lại đạt đủ;
- `accounting-m2-http` 13/14, cùng lỗi cũ ở trên;
- `tests/auth-sessions.test.cjs` đạt.

## Rủi ro còn lại

1. **Định danh trùng trên production: đã kiểm, không có.**
   - Một tài khoản có tên hoặc mã trùng (không phân biệt hoa thường) với tài khoản khác sẽ không đăng nhập bằng định danh đó được nữa. Hiện chưa có trường hợp nào như vậy.
   - Đã chạy câu 1–3 (gộp thành một câu chỉ đọc) ngày 07/11 lúc khoảng 00:30, trong Supabase SQL Editor. Dự án là `xeetniywuqndwmuprvck` ở Tokyo, dự án duy nhất đang chạy; DB có 41 migration, mới nhất `20261117090000_accounting_file_library`.
   - Kết quả:
     - **0** định danh dùng chung giữa hai tài khoản;
     - **0** mã nhân viên trùng giữa hai nhân viên đang làm trong cùng tổ chức;
     - 3 tên đăng nhập, 0 mã, 0 email có `_`, `%` hoặc `\`;
     - tổng 5 tài khoản, cả 5 đang hoạt động.
   - Thêm một câu chỉ đọc để đếm, không lấy tên: với dữ liệu hiện có, **code cũ chưa từng có thể khớp nhầm người thật** (0/0/0). Nghĩa là không có tên đăng nhập, mã đăng nhập hay mã trên phiếu lương nào của người này khớp mẫu của người khác.
   - Supabase SQL Editor còn giữ 2 truy vấn nháp "Untitled query" (mục PRIVATE) do tôi tạo. Có thể xóa.
2. Người từng gõ nhầm ký tự mà vẫn vào được nhờ lỗi (ví dụ gõ `_` thay cho `-` trong mã) sẽ phải gõ đúng. Câu 3 đếm số tên, mã, email có `_`, `%`, `\`.
3. Đăng nhập thêm một truy vấn, khoảng một vòng gọi database.
4. Không có index theo `LOWER(...)`, nên câu truy vấn quét cả bảng User, giống `ILIKE` cũ. Bảng nhỏ nên không đáng kể.
5. Chưa thử trên trình duyệt hay điện thoại. Giao diện và hợp đồng API không đổi; API đã kiểm bằng test HTTP.

```sql
-- 1) Tên đăng nhập / mã nhân viên (không phân biệt hoa thường) thuộc về hơn một tài khoản: sau bản sửa sẽ bị từ chối
SELECT ident, COUNT(DISTINCT id) AS accounts, STRING_AGG(DISTINCT kind, ', ') AS fields
FROM (
  SELECT id, LOWER("username") AS ident, 'username' AS kind FROM "User"
  UNION ALL
  SELECT id, LOWER("employeeCode"), 'employeeCode' FROM "User" WHERE "employeeCode" IS NOT NULL
) t
GROUP BY ident HAVING COUNT(DISTINCT id) > 1 ORDER BY ident;

-- 2) Mã nhân viên dùng chung bởi 2 nhân viên đang hoạt động trong cùng tổ chức: lưu phiếu lương theo mã sẽ bị từ chối
SELECT "organizationId", LOWER("employeeCode") AS code, COUNT(*) AS active_employees
FROM "User" WHERE "isActive" = true AND "employeeCode" IS NOT NULL
GROUP BY 1, 2 HAVING COUNT(*) > 1;

-- 3) Số tên / mã / email có _ % \ (những người từng bị lỗi ảnh hưởng)
SELECT COUNT(*) FILTER (WHERE strpos("username", '_') > 0 OR strpos("username", '%') > 0 OR strpos("username", chr(92)) > 0) AS usernames,
       COUNT(*) FILTER (WHERE strpos("employeeCode", '_') > 0 OR strpos("employeeCode", '%') > 0 OR strpos("employeeCode", chr(92)) > 0) AS codes,
       COUNT(*) FILTER (WHERE strpos("email", '_') > 0 OR strpos("email", '%') > 0) AS emails
FROM "User";
```

## Triển khai (đã làm 06/11/2026)

Chỉ deploy API (Render). Không có migration, không đổi web và mobile; app 1.0.6 không cần cập nhật.

1. **Câu SQL kiểm trùng:** chạy sau khi deploy (07/11 lúc khoảng 00:30), không có định danh trùng. Xem "Rủi ro còn lại", mục 1.
2. **Đẩy `main`:** fast-forward `6d6542dc..a816b265`. Đã kiểm `ls-remote` ngay trước khi đẩy.
3. **Render:** Manual Deploy → "Deploy latest commit".
   - Deploy `dep-dbn076nf3r2c73bq2350` bắt đầu 23:43, "Deploy live for a816b26" lúc 23:46.
   - Log build: "40 migrations found … No pending migrations to apply".
4. **Kiểm trên production, không dùng tài khoản thật:** gửi đăng nhập với tên `v\`.
   - Trước deploy: 500 "Internal server error", vì `ILIKE` báo lỗi khi gặp ký tự thoát ở cuối mẫu.
   - Sau deploy: 401 "Invalid username or password".
   - Thay đổi này chứng minh code mới đang chạy.
   - `/health` 200 (0,44 giây).
5. **Vercel:** tự deploy web từ cùng lần đẩy (`tracking-o3s5fyit3…`, Ready, Production). Code web không đổi; `https://fieldpulse-baolong.vercel.app/` và `/login` trả 200.
6. **Chưa làm:** đăng nhập thật trên web và app. Tôi không dùng tài khoản của ai. Chủ nên thử bằng tên đăng nhập và bằng mã nhân viên.

**Sau đó:** phiên khác đẩy và deploy `8d3a918` (kho tài liệu, migration `20261117090000_accounting_file_library`), live lúc 00:08 ngày 07/11.
- `8d3a918` chứa bản sửa: `a816b265` là tổ tiên của nó, và 3 file sửa không đổi từ đó.
- Thử lại `v\` lúc 00:36: 401.

**Quay lại nếu cần:** Render → Rollback về deploy `dep-dbmva9uc6qcc73clfua0` (commit `bf3d522`).
- Nay việc quay lại cũng gỡ luôn bản kho tài liệu của phiên khác.
- Nếu chỉ muốn bỏ bản sửa đăng nhập, revert `055bd865` trên `main` rồi deploy lại. Không có migration nên dữ liệu không đổi. Web không cần quay lại.

## Trả lời 9 câu (CLAUDE.md §7)

1. **Giao diện thật:** không đổi.
2. **Người dùng thao tác:** như cũ. Tên hoặc mã có `_`, `%`, `\` giờ đăng nhập đúng người.
3. **Số bước giảm:** không áp dụng.
4. **API và database:**
   - 3 câu tìm người dùng `LOWER(...) = LOWER($1)`;
   - định danh trùng thì từ chối;
   - không có migration.
5. **Web và mobile liên thông:** hợp đồng API không đổi. Chưa thử đăng nhập thật trên trình duyệt hay thiết bị.
6. **Test đạt:** xem bảng trên.
7. **Phần chưa chạy:** đăng nhập thật trên web và điện thoại.
8. **Commit trên `main`:**
   - `055bd865`: sửa và test;
   - `61f93e2b`: báo cáo;
   - `a816b265`: chỉnh phép thử;
   - commit tài liệu này.
9. **Tự nghiệm thu:**
   - API đã nghiệm thu bằng test trên Postgres thật.
   - Production đã chạy code mới (phép thử `v\`: 500 → 401).
   - Đăng nhập thật do chủ thử.
