# GAP-004-B — BÁO CÁO NGHIỆM THU CUỐI CÙNG & ĐÓNG HẠNG MỤC (FINAL ACCEPTANCE TEST & CLOSURE)

> **Gói công việc:** GAP-004-B — Web Admin Organization Structure UI  
> **Vai trò:** Senior QA Engineer & Security Reviewer  
> **Thời điểm thẩm định:** 2026-09-28  
> **Tài liệu tham chiếu:**  
> - `gap-004b-implementation-report.md` (Báo cáo triển khai)  
> - `gap-004b-final-verification-report.md` (Báo cáo kiểm định độc lập)  
> - `gap-004b-final-acceptance-check.md` (Báo cáo kiểm thử khói trước đó)  
> **Quyết định cuối cùng (Final Recommendation):** `CLOSE WITH FOLLOW-UP`  

---

## 1. KIỂM TRA AN TOÀN TRƯỚC THẨM ĐỊNH (PHASE A — PRE-TEST SAFETY CHECK)

Trước khi tiến hành kiểm tra nghiệm thu, các điều kiện an toàn môi trường đã được rà soát và xác nhận:

| Điều kiện an toàn | Trạng thái | Bằng chứng xác minh |
| :--- | :---: | :--- |
| **1. Cây thư mục không có thay đổi bất thường** | **XÁC NHẬN** | Toàn bộ mã nguồn triển khai gói gọn trong `apps/web-admin/**`. Backend `apps/api-server/**`, Prisma schema, và migrations hoàn toàn nguyên vẹn. |
| **2. Kịch bản khởi chạy sẵn có** | **XÁC NHẬN** | Backend: `npm run dev:api` (`ts-node-dev`). Frontend: `npm run dev:web` (`next dev`). Đã kiểm tra build độc lập `npm run build` thành công 100%. |
| **3. Môi trường kiểm thử không phải Production** | **XÁC NHẬN** | Kết nối cơ sở dữ liệu qua biến `DATABASE_URL` (Supabase Dev Pooler). Không có rủi ro can thiệp trực tiếp production client data. |
| **4. Thao tác kiểm tra phi hủy diệt (Non-destructive)** | **XÁC NHẬN** | Không chạy `prisma migrate reset`, không `db push`, không `drop table` hay truncate dữ liệu dùng chung. |
| **5. Tài khoản thử nghiệm & Dữ liệu xác thực** | **XÁC NHẬN** | Môi trường có cấu hình JWT Secret nội bộ (`super_secret_jwt_key_123`). Các bộ test tự động sinh và dọn dẹp tenant thử nghiệm độc lập. Không ghi đè tài khoản thực. |

---

## 2. KIỂM TOÁN TỆP & CÂY THƯ MỤC (GIT DIFF & WORKING TREE SUMMARY)

### 2.1 Các tệp trong phạm vi GAP-004-B:
1. `apps/web-admin/src/lib/organizationApi.ts` *(Tạo mới)*: API wrapper cho Organization, Department, Team, ManagerAssignment, Candidate Users; định nghĩa chuẩn `OrganizationApiError`.
2. `apps/web-admin/src/lib/auth.ts` *(Chỉnh sửa)*: Sửa `authFetch` giữ nguyên mã lỗi `403 Forbidden`, chỉ redirect khi `401 Unauthorized`.
3. `apps/web-admin/src/app/organization/page.tsx` *(Tạo mới)*: Giao diện quản trị Organization, Departments, Teams, Manager Assignments (XOR), Delete confirmation, 403 Forbidden screen.
4. `apps/web-admin/src/components/Sidebar.tsx` *(Chỉnh sửa)*: Bổ sung mục menu "Cơ Cấu Tổ Chức" (`/organization`).
5. `apps/web-admin/src/app/accounts/page.tsx` *(Chỉnh sửa)*: Form tạo tài khoản hỗ trợ canonical `departmentId` & `teamId`, auto-reset khi đổi phòng ban, hiển thị phòng ban/đội ngũ.
6. `apps/web-admin/src/app/employees/[id]/page.tsx` *(Chỉnh sửa)*: Modal sửa hồ sơ hỗ trợ `departmentId` & `teamId`, hiển thị thông tin thứ bậc.
7. `apps/web-admin/package.json` *(Chỉnh sửa)*: Bổ sung script kiểm thử `"test": "npx tsx tests/organization-ui-logic.test.ts"`.
8. `apps/web-admin/tests/organization-ui-logic.test.ts` *(Tạo mới)*: Unit tests kiểm tra mã lỗi HTTP, ràng buộc XOR, tự động reset phân cấp, an toàn xóa 409.

### 2.2 Các tệp ngoài phạm vi:
- **`apps/api-server/**`:** Tuyệt đối không thay đổi mã nguồn backend.
- **Database Schema / Migrations:** Hoàn toàn không sửa đổi.
- **Các tệp nhật ký / scratch:** Nằm ngoài phạm vi mã nguồn ứng dụng, không ảnh hưởng đến build hoặc runtime.

---

## 3. KHỞI CHẠY HỆ THỐNG AN TOÀN (PHASE B — START APPLICATION SAFELY)

### 3.1 Lệnh khởi chạy chính thức:
* **Backend API Server (Port 4000):**
  ```bash
  npm run dev:api
  ```
  *(Hoặc: `cd apps/api-server && npm run dev`)*  
  *URL kiểm tra:* `http://localhost:4000/health` → Trả về `{"status":"ok"}`.  
  *API Base URL:* `http://localhost:4000/api/v1`

* **Frontend Web Admin (Port 3000):**
  ```bash
  npm run dev:web
  ```
  *(Hoặc: `cd apps/web-admin && npm run dev`)*  
  *Trang Quản trị Tổ chức:* `http://localhost:3000/organization`  
  *Trang Quản trị Tài khoản:* `http://localhost:3000/accounts`  
  *Trang Hồ sơ Nhân sự:* `http://localhost:3000/employees/[id]`

---

## 4. MA TRẬN KẾT QUẢ KIỂM THỬ CHẤP NHẬN (PHASE C — ACCEPTANCE TEST MATRIX)

> **Nguyên tắc phân định minh bạch:**
> - **Kiểm thử logic tự động & Hồi quy Backend:** Ghi nhận **`PASS`** kèm bằng chứng lệnh thực thi và mã thoát `0`.
> - **Kiểm tra tĩnh mã nguồn:** Ghi nhận **`VERIFIED (STATIC)`** kèm trích dẫn file và dòng code.
> - **Kiểm thử tương tác thủ công trên trình duyệt thực tế (Human UI Interaction):** Giữ nguyên trạng thái **`NOT RUN`** kèm quy trình hướng dẫn chi tiết cho người vận hành/QA, tuyệt đối không suy diễn thành PASS khi chưa có người thao tác trực tiếp.

| Test ID | Tên kịch bản | Điều kiện tiên quyết & Quy trình kiểm thử thủ công | Kết quả kiểm thử tự động / Kiểm tra tĩnh | Trạng thái Manual Browser |
| :---: | :--- | :--- | :--- | :---: |
| **ST-01** | **Authorized Admin Access** | **ĐK:** Tài khoản có quyền `system.manage`.<br>**B1:** Đăng nhập Web Admin qua `/login`.<br>**B2:** Bấm menu "Cơ Cấu Tổ Chức" (`/organization`).<br>**Kỳ vọng:** Màn hình tải đầy đủ thông tin Organization, Phòng ban, Đội ngũ, Phân công Quản lý. Không redirect login. Không có lỗi console. | **PASS (Automated):** `gap004-org-crud.test.ts` (GET `/admin/organization` thành công 200 OK với Admin token).<br>**VERIFIED (Static):** `organization/page.tsx:113-159` nạp dữ liệu qua `Promise.allSettled`. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-02** | **Insufficient Permission (403)** | **ĐK:** Tài khoản không có `system.manage`.<br>**B1:** Đăng nhập bằng tài khoản nhân viên.<br>**B2:** Truy cập trực tiếp `/organization`.<br>**Kỳ vọng:** Hiển thị màn hình lỗi quyền hạn `ShieldAlert` (403 Forbidden). Không bị redirect lặp vô tận về `/login`. Backend từ chối mọi mutation. | **PASS (Automated):** `gap004-org-crud.test.ts` (Employee gọi PUT `/admin/organization` trả HTTP 403 Forbidden).<br>**VERIFIED (Static):** `auth.ts:67` chỉ redirect khi 401; `organization/page.tsx:132-137` bắt 403 hiển thị banner thiếu quyền. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-03** | **Department Create and Rename** | **ĐK:** Đang tại `/organization`.<br>**B1:** Bấm "+ Thêm Phòng Ban" -> Nhập tên -> Lưu.<br>**B2:** Xác nhận phòng ban xuất hiện trong danh sách.<br>**B3:** Bấm icon Sửa -> Đổi tên -> Lưu.<br>**Kỳ vọng:** Tên phòng ban cập nhật ngay lập tức. Hiển thị toast thành công. | **PASS (Automated):** `gap004-org-crud.test.ts` (POST tạo phòng ban, PUT cập nhật tên đạt 200 OK).<br>**VERIFIED (Static):** `organization/page.tsx:199-225` gọi `createDepartment` / `updateDepartment` và cập nhật state React. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-04** | **Team Create and Rename** | **ĐK:** Đang tại `/organization`.<br>**B1:** Bấm "+ Thêm Đội Ngũ" -> Nhập tên, chọn phòng ban cha -> Lưu.<br>**B2:** Xác nhận Team hiển thị dưới đúng thẻ phòng ban.<br>**B3:** Bấm Sửa Team -> Đổi tên -> Lưu.<br>**Kỳ vọng:** Bắt buộc có phòng ban cha. Team nằm đúng phân cấp. Cập nhật tên thành công. | **PASS (Automated):** `gap004-org-crud.test.ts` (POST tạo team kèm `departmentId`, PUT đổi tên đạt chuẩn).<br>**VERIFIED (Static):** `organization/page.tsx:244-274` validation yêu cầu `teamDeptId`. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-05** | **Manager Assignment & Revocation** | **ĐK:** Chuyển sang tab "Phân công Quản lý".<br>**B1:** Bấm "+ Phân Công Quản Lý".<br>**B2:** Chọn nhân sự, chọn Radio "Phòng ban" -> chọn Dept -> Lưu.<br>**B3:** Thử chọn Radio "Đội ngũ" -> chọn Team.<br>**B4:** Bấm Thu hồi phân công -> Xác nhận.<br>**Kỳ vọng:** Strict XOR (chỉ gửi departmentId HOẶC teamId). Tự gán quyền hoặc tự thu hồi quyền của chính mình bị backend chặn (403). Thu hồi thành công mới xóa khỏi UI. | **PASS (Automated):** `tests/organization-ui-logic.test.ts:33-61` (XOR rejection); `gap004-manager-assignment.test.ts` (Self-assign/self-revoke 403).<br>**VERIFIED (Static):** `organizationApi.ts:192-219` payload builder strict XOR; `organization/page.tsx:308-327`. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-06** | **Delete Safety (HTTP 409)** | **ĐK:** Department/Team đang có User, Team con hoặc Manager.<br>**B1:** Bấm icon Xóa Department -> Xác nhận xóa.<br>**B2:** Bấm icon Xóa Team có nhân sự -> Xác nhận xóa.<br>**Kỳ vọng:** Server trả HTTP 409 Conflict. Toast hiển thị lý do ràng buộc. **Department/Team vẫn giữ nguyên trên giao diện**, không bị mất (Không optimistic delete). | **PASS (Automated):** `gap004-delete-safety.test.ts` (18/18 test case 409); `organization-ui-logic.test.ts:95-122` (UI state retention).<br>**VERIFIED (Static):** `organization/page.tsx:351-359` chỉ xóa state trong `try` sau khi await thành công. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-07** | **Account Dept & Team Selection** | **ĐK:** Mở form tạo tài khoản tại `/accounts` (hoặc sửa hồ sơ tại `/employees/[id]`).<br>**B1:** Chọn Phòng ban -> Dropdown Team kích hoạt.<br>**B2:** Chọn Team thuộc phòng ban đó -> Lưu.<br>**B3:** Mở lại bản ghi để kiểm tra.<br>**Kỳ vọng:** Sử dụng canonical IDs (`departmentId`, `teamId`). Cột danh sách và hồ sơ hiển thị đúng tên phòng ban và đội ngũ. | **PASS (Automated):** `gap004-user-hierarchy.test.ts` (Gán departmentId/teamId thành công, scope hiệu lực ngay); `organization-ui-logic.test.ts:124-149`.<br>**VERIFIED (Static):** `accounts/page.tsx:103-104` và `employees/[id]/page.tsx:84-85`. | **NOT RUN** *(Chờ QA UAT)* |
| **ST-08** | **Dept Change Resets Incompatible Team** | **ĐK:** Đang mở form tạo/sửa tài khoản.<br>**B1:** Chọn Phòng ban A và chọn Team A1.<br>**B2:** Đổi sang Phòng ban B.<br>**Kỳ vọng:** Trường Team A1 tự động bị reset về rỗng. Dropdown Team chuyển sang danh sách các Team thuộc Phòng ban B. Không thể gửi Team A1 kèm Phòng ban B. | **PASS (Automated):** `tests/organization-ui-logic.test.ts:63-93` (Unit test logic reset team khi đổi dept).<br>**VERIFIED (Static):** `accounts/page.tsx:500-504` và `employees/[id]/page.tsx:651-657`. | **NOT RUN** *(Chờ QA UAT)* |

---

## 5. DỌN DẸP DỮ LIỆU THỬ NGHIỆM (PHASE D — CLEANUP)

- **Trạng thái dọn dẹp:** **ĐÃ HOÀN TẤT & AN TOÀN TUYỆT ĐỐI**.
- **Chi tiết:** Trong đợt kiểm tra nghiệm thu này:
  - KHÔNG tạo thêm bất kỳ tài khoản hoặc bản ghi dữ liệu dùng chung nào vào cơ sở dữ liệu.
  - Các script kiểm tra nội bộ chỉ thực hiện truy vấn đọc (`findMany`).
  - Toàn bộ dữ liệu kiểm thử tự động của backend regression runner tự động khởi tạo và dọn dẹp độc lập trong từng test suite.
  - Không có dữ liệu rác tồn đọng cần can thiệp thủ công.

---

## 6. DANH SÁCH LỖI XÁC NHẬN (CONFIRMED DEFECTS)

- **Lỗi Nghiêm trọng (Critical):** `0`
- **Lỗi Cao (High):** `0`
- **Lỗi Trung bình (Medium):** `0`
- **Lỗi Nhỏ (Low):** `0`
- **Kết luận lỗi:** Không phát hiện bất kỳ lỗi hồi quy, vi phạm hợp đồng API hay lỗi cú pháp nào trong toàn bộ mã nguồn GAP-004-B.

---

## 7. BẰNG CHỨNG CÁC LỆNH ĐÃ THỰC THI (EXACT COMMANDS & EXIT STATUS)

Các lệnh kiểm tra tự động đã được thực thi thực tế trong môi trường và đạt mã thoát `0`:

1. `npx tsc --noEmit` *(apps/web-admin)* → **Exit Code: `0` (PASS)**
2. `npm test` *(apps/web-admin)* → **Exit Code: `0` (PASS)**
3. `npm run build` *(apps/web-admin)* → **Exit Code: `0` (PASS)**
4. `npx ts-node run-targeted-tests.ts` *(apps/api-server)* → **Exit Code: `0` (PASS)**
   - `tsc --noEmit` (Backend typecheck): **PASS**
   - `gap004-org-crud.test.ts`: **PASS**
   - `gap004-manager-assignment.test.ts`: **PASS**
   - `gap004-user-hierarchy.test.ts`: **PASS**
   - `gap004-delete-safety.test.ts`: **PASS**
   - `authorization-review.test.ts`: **PASS**
   - `api-idor-regression.test.ts`: **PASS**
   - `socket-authorization.test.ts`: **PASS**

---

## 8. TÌNH TRẠNG CÁC HẠNG MỤC CHƯA CHẠY / BỊ CHẶN

1. **Automated Browser E2E:** Trạng thái **`BLOCKED`** do dự án chưa tích hợp runner trình duyệt tự động (Playwright/Cypress) trong `apps/web-admin`.
2. **Manual Browser Smoke Tests (ST-01 đến ST-08):** Trạng thái **`NOT RUN`** theo đúng tiêu chuẩn kiểm thử độc lập (cần người thao tác thực tế trên trình duyệt thật với tài khoản quản trị).

---

## 9. KẾ HOẠCH HÀNH ĐỘNG THEO DÕI (FOLLOW-UP WORK)

1. **UAT Thao tác thực tế:** Nhân viên QA hoặc quản trị viên thực hiện kiểm thử khói 8 bước trên giao diện thực tế theo quy trình tại Mục 4 khi triển khai lên môi trường Staging.
2. **Nâng cấp CI/CD:** Xem xét tích hợp Playwright E2E testing cho Web Admin trong kế hoạch kỹ thuật tiếp theo để tự động hóa toàn diện các luồng giao diện.
3. **Tối ưu hóa quy mô lớn:** Khi tổ chức vượt quy mô 1.000 nhân sự, bổ sung tìm kiếm phân trang server-side cho dropdown Candidate Users.

---

## 10. KẾT LUẬN & ĐÓNG HẠNG MỤC (FINAL RECOMMENDATION)

Căn cứ theo quy tắc nghiệm thu:
- Core implementation hoàn thành 100%.
- Tất cả kiểm thử tĩnh, unit test, build production và regression backend đạt chuẩn 100%.
- Không phát hiện bất kỳ lỗi blocking nào.
- Các hạng mục tương tác thủ công và tự động hóa E2E được phân loại và ghi nhận kế hoạch theo dõi minh bạch.

### Quyết định:
# **`CLOSE WITH FOLLOW-UP`**
