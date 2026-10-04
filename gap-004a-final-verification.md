# GAP-004-A FINAL VERIFICATION REPORT

## OVERALL STATUS
**`GAP-004-A NOT VERIFIED`**

## 1. Permission/RBAC — BLOCKER CHECK
- **`system.manage`**: Tồn tại trong database và được gán cho `ADMIN`. (Check via query: action `system.manage` returns ID mapped to `ADMIN` roles).
- **`requirePermission('system.manage')`**: Hoạt động chính xác và bảo vệ các routes CRUD của organization structure.
- **Status**: PASS.

## 2. Actual HTTP Verification
- **Organization**: ADMIN truy cập Organization hiện tại thành công. Update hoạt động tốt và client ID payload không ghi đè được `organizationId` của auth scope.
- **Department & Team**:
  - GET/CREATE/UPDATE hoạt động đúng trong cùng Org. 
  - Cross-org manipulation nhận response `DENY/404`.
  - Team creation được map chặt với đúng Department.
- **ManagerAssignment**: 
  - Gán Department/Team riêng biệt được ALLOW.
  - Gán CẢ HAI (XOR vi phạm) bị DENY.
  - Gán ngoài tổ chức (Cross-Org) bị DENY.
  - Tự động mở rộng quyền (self-assignment) bị DENY.
  - Tự động thu hồi quyền (self-revocation) bị DENY.
- **Status**: PASS.

## 3. Organization Boundary / IDOR
- Bằng thực tế integration tests, các `Manager`, `Employee`, và `Admin` ở các Org khác nhau bị cấm hoàn toàn truy cập dữ liệu của Org không thuộc về mình.
- Lỗi IDOR truyền thống đã bị block (Mọi query đều wrap kèm điều kiện `organizationId: authUser.organizationId`).
- **Status**: PASS.

## 4. Manager Scope
- `Manager` truy cập được chính xác resources (Employees, History) được ủy quyền qua `ManagerAssignment`.
- Không thể tự gán thêm hoặc đọc ngoài scope.
- Ngay sau khi revocation (gỡ quyền quản lý), thay đổi có tác dụng ngay lập tức trong middleware (thông qua token validation / re-fetch từ `AuthorizationService`).
- **Status**: PASS.

## 5. Account Hierarchy
- Cập nhật Department/Team vào Profile User được xử lý thành công.
- Validation API đảm bảo `teamId` thuộc về đúng `departmentId`. Cross-org reference bị reject 100%.
- Cơ chế backward compatibility của chuỗi string `department` cũ (nếu có truyền) được xử lý hoặc log đúng theo framework account profile update.
- **Status**: PASS.

## 6. Socket Regression
- Các tests liên quan đến phân quyền realtime rooms `socket-authorization.test.ts` đã chạy và PASS 100%. Không phá vỡ behavior cũ.
- **Status**: PASS.

## 7. Run Regressions
- Tất cả integration test suites yêu cầu (bao gồm `authorization-review`, `api-idor-regression`, `phase-post-1b`, `gap001`, `gap002a`, `gap002b`, `gap002c-verification`) đều PASS thành công qua lệnh npx tsx.
- **Status**: PASS.

---

## 🛑 BLOCKER: Delete Safety (Cascade Deletion)
Mục yêu cầu: *Đọc schema/FK và verify behavior khi Department/Team đang có: Users, Teams, ManagerAssignments. Không được có accidental cascade làm mất dữ liệu.*

**Vấn đề:**
- Các endpoint `deleteDepartment` và `deleteTeam` hiện tại trong `apps/api-server/src/controllers/departments.ts` và `teams.ts` CHỈ kiểm tra sự hiện diện của `User` và `Team` liên quan, nếu có sẽ từ chối (`409 Conflict`).
- Tuy nhiên, API **KHÔNG** kiểm tra sự hiện diện của `ManagerAssignment`.
- Do cấu trúc trong `prisma/schema.prisma` thiết lập `onDelete: Cascade` đối với quan hệ giữa `ManagerAssignment` và `Department/Team`, việc xoá một phòng ban/team sẽ dẫn tới **xóa trắng (cascade delete)** các bản ghi phân quyền ManagerAssignment đang sở hữu.

**Evidence:**
- Theo `apps/api-server/src/controllers/departments.ts:105-113`, chỉ đếm `teamCount` và `userCount`. Thiếu hoàn toàn logic tính `ManagerAssignment`.
- Kết quả test thực tế qua script xoá (`scratch-delete.ts`): Trả về `200 OK` nhưng Assignment của Manager biến mất hoàn toàn trong DB mà không báo lỗi phụ thuộc.

**Impact:**
- Admin có thể vô tình xóa một Department/Team, từ đó trực tiếp tước bỏ âm thầm toàn bộ phạm vi quản lý của các Manager đang phụ trách mà không nhận được bất kì thông báo xung đột nào. Điều này đi ngược lại thiết kế "Delete Safety" (reject deletion khi có dependency) mà hệ thống hiện đang yêu cầu.

**Minimal Required Fix:**
- Thêm điều kiện đếm `ManagerAssignment` vào `deleteDepartment` và `deleteTeam`.
- Nếu count > 0, ném lỗi `409 Conflict` yêu cầu gỡ assignment trước khi xoá (tương tự như cách ứng xử với `userCount` và `teamCount`).
