# 12 — Hoàn tất và kiểm chứng P0 (giai đoạn 2)

> **Cập nhật (giai đoạn 3, xem `18` §0):** test HTTP đầu–cuối (11/11) đã phát hiện một lỗ hổng mà test đơn vị bỏ sót — hàng audit `PAYROLL_MY_SALARY_SLIPS_VIEW`… (nhân viên tự xem lương) lọt vào nhật ký của IT. Đã sửa bằng cách loại theo tiền tố `PAYROLL_`/`SALARY_`/`ACCOUNTING_`. Câu “IT không thấy `PAYROLL_*`” ở mục F06 bên dưới nay đúng cho **mọi** hành động mang tiền tố đó. So sánh `api-idor-regression` với baseline `HEAD`: cùng 4 điểm FAIL ở cả hai (có sẵn). Blocker Supabase staging vẫn mở.

Ngày 02/11/2026. Đây là tài liệu **hiện hành** cho trạng thái P0; `09`, `10`, `11` là ghi chép giai đoạn 1 và đã được chú thích nơi bị tài liệu này thay thế. Nhánh `fix/financial-p0`, **chưa commit/push/merge/deploy**. Không có thao tác nào trên Supabase hoặc production.

## Môi trường kiểm chứng

- **PostgreSQL 15 thật** trong container Docker riêng `tracking_p0_test` (cổng 55432, database `p0test`), tạo mới cho phiên này. Container `tracking_db` (cổng 5432, có sẵn của người dùng) **không được đụng tới**. Schema dựng bằng `prisma db push` trên database trống.
- Hai `PrismaClient` độc lập = hai connection pool = hai kết nối PostgreSQL thật chạy song song.
- Test thật chỉ chạy khi `P0_REALDB_URL` là `localhost` và tên database chứa `p0test` (có chốt chặn trong test).
- Kiểm thử giao diện/API dùng API thật (`tsx src/index.ts`, cổng 4000) + web-admin dev (cổng 3100) trên database local này, với 4 tài khoản thử tạo riêng (SUPER_ADMIN, IT, ACCOUNTANT, EMPLOYEE); mật khẩu sinh ngẫu nhiên, nằm ngoài repo.
- Dọn dẹp sau khi xong: dừng API/dev server; xóa container thử (lệnh tạo lại ở cuối tài liệu).

## Trạng thái từng phát hiện

| P0 | Trạng thái | Bằng chứng chính | Phần chưa kiểm chứng / chờ quyết định |
|---|---|---|---|
| F01 IT có quyền tài chính | **VERIFIED** | 15 test RBAC (ma trận role, guard router, thứ tự middleware, `canManageAccountRole`); `accounting.test.cjs` (HTTP + SQL thật trên PGlite): IT 403; **đăng nhập thật 4 vai trò + gọi 8 endpoint** (bảng bên dưới); kiểm tra UI từng vai trò | Quy trình bảo trì kỹ thuật có ủy quyền cho IT **chưa được xây** (cần PO) |
| F02 Gán file không kiểm tra tenant/kỳ/file | **VERIFIED** cho phạm vi tenant, kỳ, sở hữu, khóa phiếu; **FIXED BUT NOT VERIFIED** cho nhánh Supabase của kiểm tra file tồn tại | 7 + 2 test (DB giả) và 2 test trên PostgreSQL thật; kiểm tra tồn tại file chạy thật với mock storage trong thư mục tạm; mã cũ chấp nhận slip org khác | `salarySlipObjectExists` nhánh Supabase (`storage.list`) **chưa chạy với bucket thật**; thiết kế fail-closed (lỗi/không cấu hình ⇒ từ chối) |
| F03 Sửa phiếu đã phát hành | **VERIFIED** (chặn) + **quy trình điều chỉnh đã triển khai ở tầng dịch vụ/API và VERIFIED trên PostgreSQL thật**; một phần **BLOCKED** bởi quyết định nghiệp vụ | 3 + 6 test chặn/điều chỉnh trên PG thật (đua publish–override 15 vòng; đua approve/reject/cancel 20 vòng); phiếu gốc không đổi dù 1 byte (`updatedAt` giữ nguyên); không tạo `AccountingEntry`/`AccountingMovement` | Cách khoản chênh lệch đã duyệt đến nhân viên/Kế toán/thanh toán; người “được ủy quyền” duyệt ngoài SUPER_ADMIN; **chưa có giao diện** cho điều chỉnh; chưa test HTTP đầu-cuối của 6 endpoint (có test guard + mã trạng thái thật qua API) |
| F04 Cập nhật không nguyên tử | **VERIFIED** trên PostgreSQL 15 | 25 vòng ghi đồng thời 6 khoản từ hai kết nối: tổng luôn khớp; `FOR UPDATE` chặn writer thứ hai tới khi holder commit (đo bằng thời gian); rollback thật qua vi phạm FK sau khi item/slip đã ghi; retry 5 lần song song không cộng đôi; tạo trùng slip đồng thời chỉ còn 1 dòng; mã cũ **hỏng 25/25 vòng** trên cùng DB | Chưa chạy trên Supabase (qua pgbouncer cổng 6543, chế độ transaction); khóa dòng trong transaction tương thích nhưng cần xác nhận trên môi trường đó |
| F05 Tổng tiền lệch khoản mục | **VERIFIED** (logic) | 4 test: client không thổi phồng được net; không khoản mục ⇒ net theo công thức; số âm/không hợp lệ bị từ chối; phát hành từ chối phiếu có tổng lệch; số tiền BIGINT tối đa 999.999.999.999 chính xác | Quy tắc “server là nguồn chuẩn” cần kế toán xác nhận; dữ liệu cũ lệch sẽ chặn phát hành tới khi lưu lại |
| F06 Audit và quyền xem | **VERIFIED** cho các đường ghi liệt kê; phần đọc/xem còn fire-and-forget | Test thật: mọi đường ghi (tạo/sửa/xóa kỳ, upsert/xóa phiếu, lưu phiếu, override/reset, gán/thay file, nhập công, nhập/xóa hồ sơ lương, phát hành/thu hồi/mở lại, 4 bước điều chỉnh) tạo đúng một dòng audit **cùng transaction**; audit lỗi ⇒ nghiệp vụ rollback (FK thật); metadata có role, result, reason, before/after (BigInt chính xác); hồ sơ lương chỉ ghi số lượng/ID, **không** ghi số tiền; quyền xem: SUPER_ADMIN thấy `PAYROLL_*` kể cả actor IT kèm before/after, IT không thấy, ADMIN không thấy (14 test) | `PAYROLL_CHANGE_REJECTED` (lần thử bị từ chối) và các audit xem/xem trước file là best-effort ngoài transaction (chủ đích: không có thay đổi để rollback) |

### Kết quả gọi API thật theo vai trò (đăng nhập thật, JWT thật)

Mã HTTP; 400 = qua cổng quyền rồi bị từ chối bởi kiểm tra dữ liệu (đúng, vì dữ liệu thử cố ý không hợp lệ).

| Endpoint | SUPER_ADMIN | IT | ACCOUNTANT | EMPLOYEE |
|---|---|---|---|---|
| GET /accounting/context, /accounting/entries | 200 | **403** | 200 | **403** |
| GET /admin/payroll/periods | 200 | **403** | 200 | **403** |
| POST …/assign-salary-file | 400 | **403** | 400 | **403** |
| POST /admin/payroll/slips/:id/adjustments | 400 | **403** | 400 | **403** |
| POST /admin/payroll/adjustments/:id/approve | 400 | **403** | **403** | **403** |
| GET /admin/audit-logs | 200 | 200 (kỹ thuật) | **403** | **403** |
| GET /payroll/my-salary-slips | 200 | 200 | 200 | 200 |

### Phiên và làm mới quyền

Đã kiểm tra bằng token cũ: hạ vai trò ACCOUNTANT→EMPLOYEE trong DB ⇒ API trả **403** (JWT vẫn ghi ACCOUNTANT nhưng máy chủ đọc DB); khôi phục ⇒ 200; vô hiệu hóa tài khoản ⇒ 403; bật lại ⇒ 200. Độ trễ tối đa **30 giây** (cache `authUserCache`) khi sửa thẳng DB; các thao tác qua màn quản lý tài khoản gọi `invalidateAuthUserCache` nên có hiệu lực ngay (đã đọc mã, **chưa đo** qua UI). Menu giao diện lấy vai trò từ token nên giữ nguyên tới khi đăng nhập lại; quyền thực thi vẫn do API.

### Giao diện theo vai trò (trình duyệt thật)

- **ACCOUNTANT:** đăng nhập form thành công (trước đây bị chặn: trang đăng nhập chỉ nhận ADMIN/IT/SUPER_ADMIN — **lỗi thật được phát hiện và sửa**); menu: Bảng điều khiển, Công & Lương, Không gian Kế toán, Thư viện ảnh; mở được Không gian Kế toán.
- **IT:** `/accounting` hiện “Không có quyền truy cập”; menu không có Kế toán; **tab “Lập & gửi lương” trước đây vẫn hiện — đã sửa**, `?tab=payroll` tự chuyển về chấm công; vẫn có Nhật ký, Hướng dẫn. Câu chữ cũ “…SUPER_ADMIN và IT được truy cập” đã sửa.
- **SUPER_ADMIN:** đủ menu và cả hai tab Công & Lương.
- **EMPLOYEE:** đăng nhập form bị từ chối (“Bạn không có quyền truy cập FieldPulse Admin”), không lưu token; mở `/accounting` khi chưa có token ⇒ về `/login`.
- Chưa chụp từng nút trong màn Kế toán theo vai trò; chưa có UI cho luồng điều chỉnh.

## Thay đổi trong giai đoạn 2

- **Backend:** `services/PayrollService.ts` (audit transactional cho mọi đường ghi, điều chỉnh sau phát hành, kiểm tra file, `keyBelongsToOrg` khi ký URL), `controllers/payroll.ts` (6 handler điều chỉnh, ánh xạ 403/409), `routes/payroll.ts` (6 route, duyệt/từ chối chỉ SUPER_ADMIN), `controllers/audit.ts`, `utils/payrollAudit.ts`, `utils/storage.ts` (`salarySlipObjectExists`, gốc mock cấu hình được), `utils/accountAuthority.ts` (SUPER_ADMIN quản lý cả IT), `prisma/schema.prisma` + migration mới.
- **Frontend:** `app/login/page.tsx` (nhận ACCOUNTANT), `components/payroll/WorkPayWorkspace.tsx` (ẩn tab lương), `components/accounting/AccountingWorkspace.tsx`, `app/accounting/guide/page.tsx` (câu chữ).
- **Test mới/sửa:** `api-server/tests/payroll-p0-realdb.test.ts` (17, PostgreSQL thật), `payroll-p0-hardening.test.ts` (26), `financial-rbac-p0.test.ts` (15), `web-admin/tests/financial-role-gating.test.ts`, và 5 test cũ cập nhật theo chính sách (xem `10`), thêm `account-security-regression.test.ts` (SUPER_ADMIN reset được tài khoản IT; IT không reset được IT/SUPER_ADMIN/ACCOUNTANT).
- **Script:** `npm run test:financial-p0` và `test:financial-p0:realdb` trong `apps/api-server/package.json`.

## Migration

**Có 1 migration, chỉ thêm, không động dữ liệu:** `prisma/migrations/20261102090000_payroll_adjustments/migration.sql` — `CREATE TYPE PayrollAdjustmentStatus`, bảng `PayrollAdjustment`, `PayrollAdjustmentLine`, 3 index, 5 khóa ngoại (FK `slipId` là `RESTRICT`: phiếu có điều chỉnh không xóa được). Đã chứng minh: áp dụng lên database dựng từ schema **trước** thay đổi ⇒ `prisma migrate diff` báo **trống (không lệch)**. **Chưa chạy trên Supabase/production.** Rollback: `DROP TABLE "PayrollAdjustmentLine", "PayrollAdjustment"; DROP TYPE "PayrollAdjustmentStatus";` (chỉ khi chưa có điều chỉnh thật cần giữ). Nhắc lại: theo audit F20, chuỗi migration lịch sử của repo không tái dựng được schema đầy đủ từ database trống; mình dùng `db push` trên DB thử, **không** chạy `migrate deploy` toàn chuỗi.

## Chạy kiểm tra (kết quả thật)

| Hạng mục | Kết quả |
|---|---|
| `payroll-p0-realdb.test.ts` (PostgreSQL 15, 2 kết nối) | **17/17** |
| Đối chứng mã cũ trên cùng DB (25 vòng ghi đồng thời) | tổng lệch khoản mục **25/25** vòng |
| `payroll-p0-hardening.test.ts` | 26/26 |
| `financial-rbac-p0.test.ts` | 15/15 |
| jest: `account-security-regression`, `account-role-assignment`, `payroll-run-api`, `audit-metadata`, `payroll-publication-notification` | 5 suite, 56 test pass |
| Suite Kế toán trên PGlite (`accounting`, `-workflow`, `-bank`), `accounting-payroll-authority`, `payroll-operator-notification` | pass cả 5 |
| `tsc --noEmit` api-server / web-admin | 0 lỗi / 0 lỗi |
| web-admin `npm test` | pass (gồm `financial-role-gating`) |
| web-admin `npx next build` | exit 0 |
| `api-idor-regression.test.ts` trên DB thử (với `JWT_SECRET` đặt) | **4 FAIL** ở điểm kiểm tra điểm danh/vị trí/data-retention (mã 200 thay vì 201; validation `days≥90`); không liên quan lương; **chưa so với baseline HEAD** nên không kết luận do thay đổi này hay có sẵn |
| `payroll-system.test.ts` | **BLOCKED**: chốt chặn của test chỉ chấp nhận project ref Supabase dev; không nới lỏng chốt chặn |
| ESLint | **BLOCKED** (môi trường `@typescript-eslint` hỏng trên máy này) |

## Quyết định nghiệp vụ chưa được chốt

1. Khoản chênh lệch của điều chỉnh đã duyệt được **áp dụng** thế nào (hiển thị cho nhân viên, nguồn cho Kế toán, bù/thu hồi tiền). Hiện chỉ lưu bản ghi liên kết phiếu gốc; không tạo giao dịch thanh toán.
2. “Người được ủy quyền” duyệt điều chỉnh: hiện chỉ SUPER_ADMIN, và **không** ai tự duyệt yêu cầu của chính mình ⇒ tổ chức chỉ có một SUPER_ADMIN cần ACCOUNTANT lập yêu cầu.
3. Server là nguồn chuẩn cho tổng lương (cảnh báo thay vì từ chối khi client gửi khác).
4. Quy trình bảo trì có ủy quyền cho IT; IT không có tầng “chỉ xem tài chính”.
5. “SUPER_ADMIN quản lý các vai trò, gồm IT”: đã áp dụng cho **quản lý tài khoản** (reset/khóa/xóa/sửa hồ sơ IT). Việc **cấp** vai trò IT/SUPER_ADMIN/ACCOUNTANT qua form tài khoản vẫn bị chặn như thiết kế cũ — cần xác nhận có muốn mở không.

## Việc chưa làm trên production / ngoài phạm vi

Không deploy, không migration, không seed, không chạy test trên Supabase. Chưa xây giao diện điều chỉnh. Chưa xác minh nhánh Supabase của kiểm tra file và hành vi `FOR UPDATE` qua pgbouncer. Không thiết kế lại UX (theo yêu cầu).

## Điều kiện để sang P1

Đã đáp ứng: F01–F06 có bằng chứng; test thật trên PostgreSQL. **Chưa đủ để kết luận “sẵn sàng triển khai production”.** Cần: (a) chạy lại `test:financial-p0:realdb` và suite DB cũ trên **DB dev/staging Supabase** (kiểm tra pgbouncer và storage thật), (b) PO chốt 5 quyết định trên, (c) so `api-idor-regression` với baseline, (d) review/commit có chọn lọc (`git add -p`; working tree còn ~320 thay đổi chưa liên quan). Khi (a)–(d) xong, có thể bắt đầu P1.

## Tạo lại môi trường kiểm chứng

```bash
docker run -d --name tracking_p0_test -e POSTGRES_PASSWORD=p0test_local -e POSTGRES_DB=p0test -p 55432:5432 postgres:15-alpine
# schema (chỉ database local này):
DATABASE_URL=postgresql://postgres:p0test_local@localhost:55432/p0test DIRECT_URL=postgresql://postgres:p0test_local@localhost:55432/p0test npx prisma db push --skip-generate
P0_REALDB_URL=postgresql://postgres:p0test_local@localhost:55432/p0test npm run test:financial-p0:realdb --workspace=@tracking/api-server
docker rm -f tracking_p0_test
```
