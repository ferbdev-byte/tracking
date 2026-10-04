# GAP-004-B IMPLEMENTATION REPORT — WEB ADMIN ORGANIZATION MANAGEMENT

> **Status:** `GAP-004-B IMPLEMENTED — READY FOR FINAL VERIFICATION`  
> **Date:** 2026-09-28  
> **Scope:** `apps/web-admin/**`  
> **Environment:** Node.js, Next.js 16 (App Router), React 19, Tailwind CSS v4  

---

## 1. TỔNG QUAN (SUMMARY)

Thực hiện hoàn chỉnh và nghiêm ngặt gói công việc **GAP-004-B (Web Admin Organization Structure UI)** theo đúng tiêu chuẩn Strict Mode:
- Xây dựng giao diện Web Admin quản lý toàn diện: **Organization → Departments → Teams → Manager Assignments**.
- Cập nhật **Account Create Form** và **Employee Profile Edit Form** sang định dạng ID thứ bậc chuẩn hóa (canonical hierarchy IDs: `departmentId`, `teamId`).
- Đảm bảo cơ chế **Delete Safety (HTTP 409)** và **XOR Semantics** của Manager Assignment được xử lý chuẩn xác, không dùng optimistic delete, không bypass backend RBAC.
- Bảo vệ toàn vẹn hệ thống backend (`apps/api-server`), không sửa Prisma schema, không tạo migration, không can thiệp database.

---

## 2. BẢNG AUDIT CONTRACT THỰC TẾ (PHASE 1 AUDIT)

| Hạng mục | Contract thực tế | File liên quan | Vấn đề | Hướng xử lý |
| :--- | :--- | :--- | :--- | :--- |
| **Organization Management** | `GET /api/v1/admin/organization`<br>`PUT /api/v1/admin/organization` (body `{ name }`) | `apps/api-server/src/controllers/organization.ts`<br>`apps/api-server/src/routes/admin.ts` | Multi-tenant organizationId được resolve từ AuthContext, chỉ cho phép cập nhật tên tổ chức (`name`). | Hiển thị read-only Organization ID, chỉ cho phép cập nhật `name`, không tạo UI đổi tenant tùy ý. |
| **Department Management** | `GET /api/v1/admin/departments`<br>`POST /api/v1/admin/departments`<br>`PUT /api/v1/admin/departments/:id`<br>`DELETE /api/v1/admin/departments/:id` | `apps/api-server/src/controllers/departments.ts`<br>`apps/api-server/src/routes/admin.ts` | Xóa Department trả `409 Conflict` nếu còn teams, users hoặc manager assignments. Không được optimistic delete. | Bắt mã lỗi 409, giữ nguyên danh sách trên UI, hiển thị thông báo lỗi chi tiết giải thích dependency, refresh state khi thành công. |
| **Team Management** | `GET /api/v1/admin/teams`<br>`POST /api/v1/admin/teams`<br>`PUT /api/v1/admin/teams/:id`<br>`DELETE /api/v1/admin/teams/:id` | `apps/api-server/src/controllers/teams.ts`<br>`apps/api-server/src/routes/admin.ts` | Tạo Team bắt buộc có `departmentId` hợp lệ trong cùng Org; Xóa Team trả 409 nếu còn users hoặc managers. | Form tạo bắt buộc chọn Department; dropdown Team lọc theo Department; xử lý 409 Conflict khi xóa. |
| **Manager Assignment** | `GET /api/v1/admin/manager-assignments`<br>`POST /api/v1/admin/manager-assignments`<br>`DELETE /api/v1/admin/manager-assignments/:id` | `apps/api-server/src/controllers/managers.ts`<br>`apps/api-server/src/routes/admin.ts` | Strict XOR: chỉ chấp nhận `departmentId` HOẶC `teamId`, cấm cả hai hoặc không gửi cái nào. Cấm self-assign và self-revoke (403). | Giao diện Radio button chuyển đổi giữa Department và Team, chỉ gửi duy nhất 1 scope. Xử lý lỗi 403 nếu cố tự gán/thu hồi quyền. |
| **Account Hierarchy** | `POST /api/v1/admin/accounts`<br>`PUT /api/v1/admin/accounts/:id/profile` | `apps/api-server/src/controllers/admin.ts`<br>`apps/api-server/src/routes/admin.ts` | Dữ liệu cũ dùng text tự do `department: string`; API canonical nhận `departmentId` & `teamId`. | Thay input text tự do bằng select `departmentId` và select `teamId`, tự động reset team khi đổi department, giữ nguyên các trường khác. |
| **Navigation & Auth** | JWT token trong localStorage, header `Authorization: Bearer <token>`, middleware `requirePermission('system.manage')` | `apps/web-admin/src/lib/auth.ts`<br>`apps/web-admin/src/components/Sidebar.tsx` | `authFetch` cũ tự động redirect về login khi gặp 403, làm mất thông báo lỗi quyền hạn trên giao diện. | Sửa `authFetch` chỉ redirect khi 401, cho phép 403 trả về để UI hiển thị banner thiếu quyền `system.manage`. |

---

## 3. CÁC TỆP ĐÃ THAY ĐỔI & TẠO MỚI (FILES CREATED / MODIFIED)

1. **`apps/web-admin/src/lib/organizationApi.ts`** *(Tạo mới)*
   - Xây dựng typed API client wrapper hoàn chỉnh cho Organization, Departments, Teams, Manager Assignments và Candidate Users.
   - Định nghĩa lớp `OrganizationApiError` chuẩn hóa phân loại lỗi: `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`.
   - Triển khai logic tạo payload Manager Assignment tuân thủ strict XOR semantics.

2. **`apps/web-admin/src/lib/auth.ts`** *(Chỉnh sửa)*
   - Sửa hàm `authFetch`: chỉ redirect về `/login` khi gặp lỗi `401 Unauthorized` (token hết hạn/không hợp lệ).
   - Cho phép response `403 Forbidden` trả về nguyên bản để UI component bắt được và hiển thị cảnh báo không đủ quyền hạn.

3. **`apps/web-admin/src/app/organization/page.tsx`** *(Tạo mới)*
   - Xây dựng trang quản lý tổ chức theo hierarchy: **Organization → Departments → Teams → Manager Assignments**.
   - Thẻ Organization: hiển thị thông tin, modal đổi tên (`PUT`), vô hiệu hóa nút khi đang lưu, chống double-submit.
   - Quản lý Department: danh sách, tạo mới, sửa tên, xác nhận xóa, xử lý `409 Conflict` kèm thông báo phụ thuộc chi tiết, hiển thị thống kê số lượng đội ngũ và nhân sự trực thuộc.
   - Quản lý Team: hiển thị đội ngũ trực thuộc từng phòng ban, tạo mới bắt buộc chọn phòng ban, sửa tên, xác nhận xóa với xử lý `409 Conflict`.
   - Phân công Quản lý: danh sách assignment, modal phân công áp dụng radio XOR giữa Department và Team, nút thu hồi (Revoke) có xác nhận, xử lý lỗi `403` khi cố tự thao tác với quyền của chính mình.
   - Xử lý trạng thái: `loading`, `empty state`, `error state`, `success toast`, màn hình cảnh báo `403 Forbidden` khi thiếu quyền `system.manage`.

4. **`apps/web-admin/src/components/Sidebar.tsx`** *(Chỉnh sửa)*
   - Thêm mục navigation **Organization** (`/organization`) với biểu tượng `Building2`.

5. **`apps/web-admin/src/app/accounts/page.tsx`** *(Chỉnh sửa)*
   - Thay trường text `department` cũ bằng 2 dropdowns chuẩn: `departmentId` (chọn phòng ban) và `teamId` (chọn đội ngũ).
   - Đồng bộ động: đổi phòng ban tự động lọc danh sách đội ngũ và reset `teamId` nếu đội ngũ cũ không thuộc phòng ban mới.
   - Thêm cột "Phòng ban / Đội ngũ" trong bảng danh sách tài khoản, ánh xạ ID sang tên trực quan.

6. **`apps/web-admin/src/app/employees/[id]/page.tsx`** *(Chỉnh sửa)*
   - Nâng cấp modal chỉnh sửa hồ sơ nhân viên (`PUT /api/v1/admin/accounts/:id/profile`) sử dụng `departmentId` và `teamId` selects.
   - Hiển thị tên phòng ban và đội ngũ trên thẻ thông tin tóm tắt hồ sơ.

7. **`apps/web-admin/package.json`** *(Chỉnh sửa)*
   - Bổ sung lệnh `"test": "npx tsx tests/organization-ui-logic.test.ts"`.

8. **`apps/web-admin/tests/organization-ui-logic.test.ts`** *(Tạo mới)*
   - Bộ unit/integration logic test kiểm thử API error classification, XOR semantics, hierarchy auto-reset, delete safety preservation và canonical name resolution.

---

## 4. CHI TIẾT TÍNH NĂNG ĐÃ TRIỂN KHAI (FEATURES IMPLEMENTED)

### 4.1 Organization Management
- Đọc thông tin Organization từ `GET /api/v1/admin/organization`.
- Cho phép đổi tên Organization qua `PUT /api/v1/admin/organization`.
- Không expose trường `organizationId` cho phép chỉnh sửa tùy tiện.
- Đầy đủ trạng thái loading, error, success feedback và vô hiệu hóa nút submit khi đang lưu.

### 4.2 Department Management
- Danh sách phòng ban (`GET /api/v1/admin/departments`).
- Tạo phòng ban (`POST /api/v1/admin/departments`).
- Sửa tên phòng ban (`PUT /api/v1/admin/departments/:id`).
- Xóa phòng ban (`DELETE /api/v1/admin/departments/:id`) với modal xác nhận.
- **Delete Safety**: Khi API trả HTTP 409 (còn phụ thuộc teams, users hoặc managers), giữ nguyên danh sách trên UI, hiển thị thông báo lỗi chi tiết từ server, không tự động retry và không optimistic-delete.
- Hiển thị số lượng đội ngũ và nhân sự trực thuộc trên từng phòng ban.

### 4.3 Team Management
- Danh sách đội ngũ hiển thị phân nhóm theo từng phòng ban (`GET /api/v1/admin/teams`).
- Tạo đội ngũ (`POST /api/v1/admin/teams`) với trường chọn phòng ban cha bắt buộc.
- Sửa tên đội ngũ (`PUT /api/v1/admin/teams/:id`).
- Xóa đội ngũ (`DELETE /api/v1/admin/teams/:id`) với modal xác nhận và xử lý HTTP 409 khi còn nhân sự/quản lý.
- Hiển thị số lượng nhân sự trực thuộc trên từng thẻ đội ngũ.

### 4.4 Manager Assignment (XOR Semantics)
- Danh sách các phân công quản lý hiện có (`GET /api/v1/admin/manager-assignments`).
- Modal phân công quản lý mới:
  - Chọn nhân sự từ danh sách tài khoản hợp lệ.
  - Chọn loại phạm vi bằng Radio: **Phòng ban** HOẶC **Đội ngũ (Team)**.
  - Nếu chọn Phòng ban: chỉ gửi `departmentId`, không gửi `teamId`.
  - Nếu chọn Đội ngũ: chọn Phòng ban cha để lọc đội ngũ, chỉ gửi `teamId`, không gửi `departmentId`.
  - Client-side validation chặn việc gửi cả hai hoặc không gửi cái nào trước khi gọi API.
- Thu hồi phân công (`DELETE /api/v1/admin/manager-assignments/:id`) có modal xác nhận trước khi xóa.
- Xử lý lỗi `403` khi user cố tự gán hoặc tự thu hồi quyền quản lý của chính mình.

### 4.5 Account Form Canonical Hierarchy
- Form tạo tài khoản mới:
  - Dropdown chọn Phòng ban (`departmentId`).
  - Dropdown chọn Đội ngũ (`teamId`) lọc theo phòng ban đã chọn.
  - Tự động reset `teamId` khi đổi phòng ban nếu team cũ không khớp.
  - Không gửi team thuộc phòng ban khác.
  - Hỗ trợ tài khoản chưa gán phòng ban hoặc chưa gán team.
- Form chỉnh sửa hồ sơ nhân viên trong `employees/[id]`:
  - Load đúng `departmentId` và `teamId` từ backend.
  - Cho phép điều chỉnh phòng ban và đội ngũ chuẩn hóa.

### 4.6 Navigation & Access Control
- Tích hợp mục "Organization" vào `Sidebar.tsx`.
- Giao diện thân thiện khi gặp lỗi `403 Forbidden`: hiển thị màn hình thông báo rõ ràng yêu cầu quyền `system.manage`, không đẩy user vào vòng lặp chuyển hướng.
- Không làm ảnh hưởng đến các trang Dashboard, Accounts, Employees, Reconciliation.

---

## 5. BẢO MẬT & PHÂN QUYỀN (SECURITY REVIEW)

- **Organization Boundary**: Không sử dụng `organizationId` do client tự nhập; mọi API request gửi kèm JWT token và backend `loadAuthContext` tự động phân giải `organizationId` từ database.
- **No Client-side Security Bypass**: Frontend chỉ hỗ trợ hiển thị và tương tác; backend API là nguồn quyết định cuối cùng (single source of truth) về quyền hạn và tính hợp lệ của dữ liệu.
- **No Sensitive Data Logging**: Không ghi log token JWT, password thô hoặc dữ liệu nhạy cảm ra console.
- **No Direct DB Access**: Toàn bộ thao tác đều thông qua các RESTful API endpoints đã được bảo vệ bởi middleware `requirePermission`.

---

## 6. KẾT QUẢ KIỂM THỬ THỰC TẾ (TESTS ACTUALLY RUN)

Mọi kiểm thử dưới đây đều đã được thực thi thực tế trong môi trường:

| STT | Lệnh kiểm thử | Kết quả | Chi tiết |
| :---: | :--- | :---: | :--- |
| 1 | `npx tsc --noEmit` (tại `apps/web-admin`) | **PASS** | 0 lỗi TypeScript, toàn bộ các file mới và sửa đổi đều đúng kiểu. |
| 2 | `npm run build` (tại `apps/web-admin`) | **PASS** | Production build thành công 100% với Next.js 16 Turbopack cho tất cả 8 static/dynamic routes. |
| 3 | `npm test` (tại `apps/web-admin`) | **PASS** | Chạy `tests/organization-ui-logic.test.ts`, 5/5 nhóm test logic frontend đều pass. |
| 4 | `npx ts-node run-targeted-tests.ts` (tại `apps/api-server`) | **PASS** | Toàn bộ 8 bộ regression tests backend đều pass 100%: |
| | ├── `npx tsc --noEmit` | **PASS** | Type check backend hoàn hảo. |
| | ├── `tests/gap004-org-crud.test.ts` | **PASS** | Org, Department, Team CRUD & Cross-org isolation pass. |
| | ├── `tests/gap004-manager-assignment.test.ts` | **PASS** | Manager assignment XOR, Cross-org, Self-assign denial pass. |
| | ├── `tests/gap004-user-hierarchy.test.ts` | **PASS** | User department/team assignment & immediate scope pass. |
| | ├── `tests/gap004-delete-safety.test.ts` | **PASS** | Department 409 (User, Team, Manager) & Team 409 pass. |
| | ├── `tests/authorization-review.test.ts` | **PASS** | Multi-manager, Scope, Permission, Cross-org, IDOR pass. |
| | ├── `tests/api-idor-regression.test.ts` | **PASS** | Employee, Manager, Admin & IDOR regression pass. |
| | └── `tests/socket-authorization.test.ts` | **PASS** | Socket room isolation & unauthorized rejection pass. |

---

## 7. XÁC NHẬN AN TOÀN DỮ LIỆU (DATABASE SAFETY CONFIRMATION)

- [x] KHÔNG chạy `prisma migrate reset`
- [x] KHÔNG chạy `prisma db push`
- [x] KHÔNG tạo hoặc chạy migration mới
- [x] KHÔNG chạy `DROP`, `TRUNCATE` hoặc thao tác xóa database
- [x] KHÔNG sửa đổi Prisma schema
- [x] KHÔNG chạy destructive seed
- [x] KHÔNG chỉnh sửa mã nguồn backend `apps/api-server/**`
- [x] KHÔNG can thiệp mobile app hay GPS/tracking services

---

## 8. GIỚI HẠN & VẤN ĐỀ TỒN ĐỌNG (KNOWN LIMITATIONS & BLOCKERS)

- **Remaining Blockers:** Không có. Toàn bộ tính năng UI và kiểm thử hồi quy backend đều hoạt động chính xác.
- **Known Limitations:**
  - Danh sách Candidate Users trong modal Manager Assignment hiện hiển thị toàn bộ tài khoản trong cùng Organization; khi quy mô doanh nghiệp lớn (> 1000 users), có thể bổ sung pagination/search server-side trong giai đoạn tối ưu hóa tiếp theo.

---

## 9. TỔNG KẾT THAY ĐỔI (GIT DIFF SUMMARY)

Chỉ có các file thuộc phạm vi `apps/web-admin/**` được tạo mới và cập nhật:
- `apps/web-admin/src/lib/organizationApi.ts`
- `apps/web-admin/src/lib/auth.ts`
- `apps/web-admin/src/app/organization/page.tsx`
- `apps/web-admin/src/components/Sidebar.tsx`
- `apps/web-admin/src/app/accounts/page.tsx`
- `apps/web-admin/src/app/employees/[id]/page.tsx`
- `apps/web-admin/package.json`
- `apps/web-admin/tests/organization-ui-logic.test.ts`
- `gap-004b-implementation-report.md`

---

## 10. KẾT LUẬN CUỐI CÙNG (FINAL DECISION)

`GAP-004-B IMPLEMENTED — READY FOR FINAL VERIFICATION`
