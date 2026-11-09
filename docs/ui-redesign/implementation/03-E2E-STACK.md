# 03 — Stack E2E cục bộ cho web-admin (api-server + Postgres thử)

Ngày: 2026-11-03. Mục đích: lái trình duyệt qua web-admin (redesign Calm Enterprise) với 4 vai trò web (SUPER_ADMIN, ADMIN, ACCOUNTANT, IT + developer) trên một CSDL **thử, dùng xong vứt**, không chạm production Supabase và không chạm container `tracking_db`.

Không sửa source ứng dụng. File mới: `apps/api-server/scripts/dev-e2e-local.cjs`, `apps/api-server/scripts/e2e-local.seed.example.json`, `apps/web-admin/scripts/dev-e2e-local.cjs`, `.claude/launch.json` (thêm 2 cấu hình), tài liệu này.

## 1. Thành phần và cổng

| Thành phần | Địa chỉ | Ghi chú |
|---|---|---|
| PostgreSQL thử | container `tracking_e2e`, `postgres:15`, `127.0.0.1:55433`, db `e2e`, user `postgres` | URL `postgresql://postgres:e2e_local@127.0.0.1:55433/e2e` — **dùng `127.0.0.1`, không `localhost`** (lần kết nối đầu qua `localhost` ~2 s làm Prisma báo P2028) |
| api-server | `http://127.0.0.1:4001` | `npm run dev` (ts-node-dev) do `scripts/dev-e2e-local.cjs` bọc; `/health` không cần auth |
| web-admin | `http://127.0.0.1:3001` | `next dev -p 3001` do `apps/web-admin/scripts/dev-e2e-local.cjs` bọc, `NEXT_PUBLIC_API_URL=http://127.0.0.1:4001` |

Mọi giá trị (cổng, URL CSDL, JWT secret thử, khóa mã hóa bank thử, mật khẩu, danh sách tài khoản) nằm trong `apps/api-server/scripts/e2e-local.seed.example.json`. Đó là file ví dụ cục bộ, **không phải bí mật thật**; đổi giá trị trong file rồi chạy lại `setup --reset` + `seed` nếu cần.

## 2. Dựng từ đầu

Tất cả lệnh chạy tại `apps/api-server` (script tự dùng đường dẫn tuyệt đối nên cwd khác cũng được).

```powershell
docker run -d --name tracking_e2e -e POSTGRES_PASSWORD=e2e_local -e POSTGRES_DB=e2e -p 127.0.0.1:55433:5432 postgres:15
node scripts/dev-e2e-local.cjs setup     # safe-prisma db push → SQL thô 5 migration ngân hàng → bật RLS → prisma generate
node scripts/dev-e2e-local.cjs seed      # tổ chức, vai trò, quyền, 11 tài khoản, dữ liệu mẫu (chạy lại được)
node scripts/dev-e2e-local.cjs env       # xem env sẽ được bơm (secret đã che)
```

`setup` từ chối nếu CSDL đã có bảng; `setup --reset` xóa `schema public` của CSDL thử rồi dựng lại (chỉ mất dữ liệu e2e). Thứ tự SQL thô sau `db push` (đối chiếu `tests/accounting-fixture.cjs:28-34`; 20261030/20261102/20261103 đã có trong `schema.prisma` nên không áp lại): `20261031090000_accounting_bank`, `20261104090000_accounting_bank_m1`, `20261105090000_bank_provider_integration`, `20261106090000_bank_polling`, `20261107090000_accounting_m2_posting` (idempotent), rồi `ENABLE ROW LEVEL SECURITY` cho 8 bảng Accounting* mà `db push` tạo. Kết quả: 47 bảng, 16 ràng buộc CHECK trên bảng Accounting*.

## 3. Khởi động / tắt hằng ngày

- Qua Browser pane: `.claude/launch.json` có `api-e2e` (cổng 4001) và `web-admin-e2e` (cổng 3001); chạy `api-e2e` trước. Cấu hình `web-admin` cũ (cổng 3100, trỏ API mặc định 4000) giữ nguyên.
- Thủ công: `node apps/api-server/scripts/dev-e2e-local.cjs` (API) và `node apps/web-admin/scripts/dev-e2e-local.cjs` (web). Ctrl+C tắt cả cây tiến trình (`taskkill /T`).
- Kiểm tra nhanh API đang chạy: `node scripts/dev-e2e-local.cjs smoke` (SUPER_ADMIN) hoặc `smoke --as vongoccuong`; exit 0 = `/health` 200 + login 200 có token + `/auth/me` 200.
- Chạy lệnh khác với đúng env thử: `node scripts/dev-e2e-local.cjs run npx prisma studio`.
- Tắt CSDL: `docker stop tracking_e2e` (giữ dữ liệu) / `docker start tracking_e2e` để dùng lại.

## 4. Tài khoản theo vai trò

Mật khẩu dùng chung cho mọi tài khoản: trường `"password"` trong `scripts/e2e-local.seed.example.json` (không ghi ở đây). Đăng nhập bằng `username` hoặc `employeeCode`.

| username | Vai trò | Vào web-admin | Ghi chú |
|---|---|---|---|
| `superadmin` | SUPER_ADMIN | có | duyệt kế toán/lương, cấp vai trò, kết nối ngân hàng |
| `admin` | ADMIN | có | đủ quyền RBAC nghiệp vụ; không thấy tài chính |
| `accountant` | ACCOUNTANT | có | kế toán, lương, sổ phụ ngân hàng |
| `vongoccuong` | IT | có, **developer** | `DEV_TOOLS_ENABLED=true` + `DEV_USER_IDS=e2e-user-it` → login trả `isDeveloper: true`; mở được `/admin/system/health`, `/admin/system/overview`, `/admin/sessions/active`, `/dev/*` |
| `manager` | MANAGER | **bị chặn ở trang login** | API vẫn cấp token (kiểm được), web từ chối vì role ∉ {ADMIN, IT, SUPER_ADMIN, ACCOUNTANT} (`login/page.tsx:104`, `lib/auth.ts:35`); quản lý Phòng Kỹ thuật |
| `nv01`…`nv05` | USER (rbac EMPLOYEE) | bị chặn ở trang login | nhân viên; `nv05` chế độ EXEMPT |
| `nv06` | USER | 403 ngay ở API | tài khoản đã khóa (`isActive=false`) |

Vai trò hệ thống (`Role.isSystem`, `organizationId=null`): SUPER_ADMIN, ADMIN, MANAGER, EMPLOYEE, ACCOUNTANT, IT. Quyền: ADMIN/IT/SUPER_ADMIN đủ 16 quyền; MANAGER 12; EMPLOYEE 8; ACCOUNTANT 6 (`users.view`, `tracking.view`, `attendance.view`, `reports.view`, `leave.view`, `report.view`). Sau đó `seed` gọi thêm `scripts/seed-leave-report-permissions.ts`, `scripts/seed-schedule-permissions.ts`, `scripts/sync-org-permissions.js` (đều idempotent).

## 5. Dữ liệu mẫu (tổ chức `e2e-org` — Công ty TNHH E2E Demo)

- 3 phòng ban (Kỹ thuật, Kinh doanh, Kế toán – Hành chính), 3 đội; `manager` được gán quản lý Phòng Kỹ thuật.
- 2 geofence (tròn 300 m quanh trụ sở 9.9787/105.1033; đa giác Công trình Khu A), 2 task + 3 điểm task.
- 30 ca làm việc tuần này cho 5 người, giờ sẵn sàng theo tuần của `nv01`, 1 ngày nghỉ linh hoạt của `nv05` (hôm nay).
- Chấm công: 4 ca hôm qua đã kết thúc (có nghỉ trưa), 2 ca hôm nay ACTIVE (`nv01`, `nv02`) + 24 điểm GPS quanh trụ sở, 3 check-in (không ảnh).
- 5 đơn nghỉ phép (2 PENDING, 2 APPROVED, 1 REJECTED), 4 báo cáo ngày, 3 thông báo, 3 dòng audit.
- Lương: kỳ tháng trước PUBLISHED (4 phiếu đủ khoản mục, 4 hồ sơ lương), kỳ tháng này DRAFT (2 phiếu), 1 điều chỉnh lương PENDING do kế toán lập (SUPER_ADMIN duyệt).
- Kế toán: 3 đối tác, 2 tài khoản tiền (Vietcombank …1234 có `statementKey` VCB1234, quỹ tiền mặt), 5 chứng từ (EXPENSE DRAFT, ADVANCE APPROVED đã chi + quyết toán 700k, PAYABLE APPROVED đã trả 4/10 triệu, RECEIVABLE SUBMITTED, INCOME APPROVED đã thu), 3 dòng tiền, 15 dòng lịch sử.
- Ngân hàng: 1 lần nhập sao kê, 4 dòng sao kê MANUAL/REAL (2 dòng đã khớp dòng tiền, 1 FUNDING, 1 chưa phân loại), **0 kết nối nhà cung cấp** — tạo kết nối SANDBOX từ UI bằng `superadmin` (có `BANK_SECRETS_KEY` thử nên lưu được khóa).

Mọi id bắt đầu bằng `e2e-`; `seed` chạy lại chỉ upsert.

## 6. Cách script giữ an toàn

- Script **không bao giờ đọc `.env`**. Mọi biến mà `.env` production định nghĩa (DATABASE_URL, DIRECT_URL, PORT, JWT_SECRET, NEXT_PUBLIC_API_URL, EXPO_PUBLIC_API_URL, WEB_ADMIN_ORIGIN, RATE_LIMIT_*, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TEST_MODE_MOCK_STORAGE) đều được đặt tường minh; `dotenv` không ghi đè biến đã có nên không giá trị production nào lọt vào.
- Thêm lớp thứ hai: API chạy với `NODE_OPTIONS=--require scripts/dev-e2e-local.cjs`; ở chế độ preload script biến `dotenv.config()` thành no-op (log `[e2e] dotenv.config() bypassed for …\.env`). Đã thấy dòng này trong stderr khi khởi động.
- Lệnh schema đi qua `scripts/safe-prisma.js` (cả DATABASE_URL và DIRECT_URL tường minh; tên db `e2e` được cho phép qua `SAFE_PRISMA_ALLOW_DATABASES=e2e`); `seed` gọi `scripts/lib/assert-local-write-target.js` sau khi bơm env (lần chạy đầu khi chưa bơm env, guard đã **từ chối đúng** vì rơi về `.env` production — không ghi gì).
- Prisma CLI vẫn in "Environment variables loaded from .env" (nó tự nạp file) nhưng dòng `Datasource … at "127.0.0.1:55433"` xác nhận đích; CLI không dùng biến nào khác.
- Ngân hàng: `BANK_LIVE_ENABLED=false`, `BANK_WEBHOOKS_ENABLED=false`, `BANK_WORKER_ENABLED=false`, `BANK_POLLING_ENABLED=false`; chỉ kết nối SANDBOX kích hoạt được. Lưu trữ: `TEST_MODE_MOCK_STORAGE=true`, không có Supabase client (ảnh check-in/file lương ghi vào `apps/api-server/uploads/`; upload avatar báo "Supabase Storage is not configured"). Firebase/mobile-identity, self-registration, location-retention: tắt.
- Nới hạn mức để lái 4 vai trò liên tục: `RATE_LIMIT_LOGIN=1000`, `RATE_LIMIT_API=5000`; `AUTH_SESSIONS_ENABLED=true`, `DEV_SNAPSHOTS_ENABLED=true`.

## 7. Giới hạn cần nhớ khi đọc kết quả E2E

1. **CSDL dựng bằng `db push` không có các CHECK thô của `20261030090000_internal_accounting`** (`schema.prisma` không diễn tả được): `approvedBy <> createdBy`, `decidedBy <> requestedBy` (AccountingAdjustment), `kind ∈ {…}`/`status ∈ {…}`/`amount > 0 …` trên AccountingEntry/Settlement/Movement/Document/Adjustment, `RECEIVABLE/PAYABLE` phải có `dueDate`, `PAYROLL ⇔ payrollSlipId`, và XOR của `ManagerAssignment` (20260927). **Hệ quả: nút "ghi nhận trực tiếp" (M2 direct post) và mọi đường ghi tự duyệt sẽ "thành công" ở local dù production (migrate deploy) chặn** — xem `docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md`. Chỉ các CHECK trong 5 migration ngân hàng + `AccountingAccount_*_chk` + `AccountingEntry_direct_not_payroll_chk` (20261107) là có mặt (16 ràng buộc). Mọi khẳng định "đường ghi hoạt động" phải kiểm lại trên schema dựng từ migration (PGlite fixture hoặc `migrate deploy` vào CSDL thử).
2. RLS được bật nhưng vô hiệu vì server kết nối bằng owner (`postgres`) — giống production về mặt hành vi của app.
3. `prisma/seed.ts` cũ **không chạy được** với schema hiện tại (`Argument organization is missing` vì `User.organizationId` bắt buộc) — lỗi có sẵn, không thuộc stack này; `seed` của script thay thế hoàn toàn.
4. `scripts/seed-and-backfill.js` không được gọi (bước backfill `organizationId: null` không hợp lệ với schema hiện tại); phần quyền/vai trò của nó đã nằm trong `seed`.
5. Khi API khởi động, `express-rate-limit` in `ValidationError … ERR_ERL_KEY_GEN_IPV6` (keyGenerator tùy biến trong `src/middleware/apiSecurity.ts`): cảnh báo có sẵn, server vẫn chạy; không phải lỗi của stack.
6. Cron auto-checkout vẫn chạy mỗi phút: sau 17:30 (Asia/Ho_Chi_Minh) 2 ca ACTIVE mẫu sẽ bị tự đóng — chạy lại `seed` để mở lại.
7. Máy đang dùng Node v24.16 trong khi `engines` khai báo 22.x; không thấy lỗi nhưng ghi nhận.
8. Socket.IO realtime dùng cùng JWT/CORS; `CORS_ORIGIN` cho phép `http://127.0.0.1:3001` và `http://localhost:3001` — mở web ở một trong hai, không dùng cổng khác.

## 8. Kết quả kiểm chứng khởi động (2026-11-03, máy local)

| Bước | Kết quả |
|---|---|
| `docker run … tracking_e2e` | `pg_isready` sau < 5 s |
| `setup` | db push 1.2 s; 5 SQL thô áp xong; 47 bảng; `prisma generate` v5.22.0 |
| `seed` | 16 quyền, 6 vai trò, 74 grant, 11 tài khoản, dữ liệu mục 5 |
| Khởi động API (`node scripts/dev-e2e-local.cjs`, nền) | `GET /health` 200 sau 4 s; stderr có `[e2e] dotenv.config() bypassed` |
| `smoke` (superadmin) | login 200, token JWT 3 phần, `/auth/me` 200, `role: SUPER_ADMIN` |
| `smoke --as vongoccuong` | login 200, `role: IT`, **`isDeveloper: true`** |
| `smoke --as manager` | login 200 ở API (web sẽ chặn theo role) |
| `smoke --as nv06` | 403 "Account has been disabled" (đúng kỳ vọng) |
| Tắt | `taskkill /T` — cổng 4001 trống sau 2 s |

web-admin chưa khởi động (người điều phối chạy qua `web-admin-e2e`); wrapper mới chỉ `node --check`.

## 9. Dọn dẹp

```powershell
# Ctrl+C trong cửa sổ chạy wrapper là đủ (wrapper taskkill /T cả cây); nếu còn sót:
Get-NetTCPConnection -LocalPort 4001,3001 -State Listen | ForEach-Object { taskkill /PID $_.OwningProcess /T /F }
docker rm -f tracking_e2e       # xóa CSDL thử (dữ liệu e2e mất hẳn; không ảnh hưởng tracking_db)
```

Giữ lại `apps/api-server/uploads/` nếu muốn xem file mock đã ghi; xóa nếu không cần. Không có gì được commit.

## 10. Sự cố thường gặp

| Triệu chứng | Xử lý |
|---|---|
| `database … is not reachable` | `docker start tracking_e2e` (script in sẵn lệnh `docker run` nếu chưa có container) |
| `the e2e database already has tables` | `setup --reset` |
| `cannot load @prisma/client` khi `seed` | chạy `setup` (prisma generate) |
| Guard `[safe-prisma]`/`assert-local-write-target` từ chối | env chưa được bơm — luôn chạy qua `node scripts/dev-e2e-local.cjs <lệnh>` hoặc `run …`, không gọi `npx prisma` trần |
| Prisma P2028 / timeout kết nối đầu | URL phải là `127.0.0.1`, không `localhost` |
| Cổng 4001/3001 bận | `Get-NetTCPConnection -LocalPort 4001 -State Listen` → `taskkill /PID <pid> /T /F` |
| Login web báo không có quyền dù API 200 | role không thuộc 4 vai trò web (xem mục 4) |
