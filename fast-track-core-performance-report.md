# BÁO CÁO FAST TRACK — CORE STABILITY & PERFORMANCE

> **Chế độ**: FAST TRACK MODE — CORE STABILITY + PERFORMANCE FIRST  
> **Thời gian thực hiện**: 2026-09-28  
> **Trạng thái phê duyệt**: **IMPLEMENTED — READY FOR UAT**  

---

## 1. Changes Made (Các thay đổi đã thực hiện)

Chỉ thực hiện những thay đổi chính xác, khoanh vùng hẹp theo đúng nguyên tắc "Change Budget":

1. **`apps/api-server/src/controllers/admin.ts`**:
   - **`getDashboard`**:
     - Thêm projection cột `select: { id: true }` khi query `User`, tránh load toàn bộ các trường dư thừa (password, email, phone, metadata).
     - Ràng buộc trực tiếp các query con (`attendance`, `checkin.count`, `recentCheckins`, `recentAttendances`, `locations.groupBy`) theo danh sách `userId: { in: userIds }` thuộc quyền hạn thay vì quét toàn bộ bảng dữ liệu.
     - Xử lý early-exit trả về cấu trúc rỗng ngay lập tức nếu tổ chức hoặc scope không có nhân viên nào (`totalEmployees === 0`), loại bỏ hoàn toàn 5 câu truy vấn database không cần thiết.
     - Thay thế vòng lặp O(N*M) với `.find()` tuyến tính bằng `Map` pre-indexing tra cứu O(1) cho trạng thái chấm công (`activeAttendanceMap`).
   - **`getEmployees`**:
     - Early return danh sách rỗng nếu `empIds.length === 0`.
     - Giới hạn query `location`, `attendance`, `checkin` chặt chẽ theo `userId: { in: empIds }` của các nhân viên thuộc phạm vi phân quyền, triệt tiêu nguy cơ cross-tenant/unbounded table scan.
     - Bỏ việc load trường ảnh `imageUrl` trong `checkinsToday` của danh sách nhân viên (chỉ lấy khi xem chi tiết modal).
     - Tối ưu tra cứu từ O(N*M) sang O(N) bằng cách dựng các cấu trúc tra cứu `Map`: `activeAttendanceMap`, `latestAttendanceMap`, `latestLocMap`, `checkinCountMap`, `lastCheckinTimeMap`.
   - **`getDailyReconciliation`**:
     - Giới hạn query `attendances` và `checkins` theo `userId: { in: userIds }`.
     - Chuyển đổi toàn bộ logic `.filter().sort()` lồng nhau trong `users.map` sang `Map` index O(1), loại bỏ hoàn toàn độ phức tạp O(N^2).

---

## 2. Performance Changes (Các tối ưu hóa hiệu năng cụ thể)

1. **Backend Database Queries (N+1 & Table Scans Elimination)**:
   - **Bounded Scoping**: Query vị trí GPS (`location.findMany distinct: ['userId']`) trước đây quét trên toàn bộ `locationScope` tổ chức lớn, nay được khóa chặt bằng `userId: { in: empIds }` theo đúng danh sách nhân sự được phân quyền xem.
   - **Column Projection**: Giảm tải payload mạng và RAM của database server khi loại bỏ việc nạp các trường dữ liệu nặng (`imageUrl`, `passwordHash`, thông tin chi tiết không sử dụng trong bảng tổng quan).
   - **Algorithmic Complexity**: Giảm độ phức tạp xử lý từ O(N^2) xuống O(N) tại `getDashboard`, `getEmployees`, và `getDailyReconciliation` nhờ cơ chế hash map lookup.

2. **Realtime Socket & UI Re-render Verification**:
   - Xác minh file `apps/web-admin/src/hooks/useRealtimeTracking.ts`: Khi nhận event `user_location_update`, client chỉ cập nhật đúng item của nhân viên đó trong danh sách `setEmployees(prev => ...)` và cập nhật marker tương ứng. Tuyệt đối **không** gọi lại `fetchInitialState` hay refetch toàn bộ trang.
   - Xác minh `apps/web-admin/src/components/Map.tsx` & `AnimatedEmployeeMarker.tsx`: Sử dụng `React.memo`, animate marker trực tiếp thông qua Leaflet marker ref mà không unmount/recreate DOM marker. Cờ `hasFitBounds` ngăn chặn việc giật map hoặc gọi lại `fitBounds` khi có ping GPS mới.

3. **Data Boundaries**:
   - Lịch sử di chuyển (`getEmployeeHistory`) được phân tách riêng biệt, chỉ truy vấn khi người dùng mở modal chi tiết nhân viên với ngày cụ thể (`start`, `end` GMT+7), không bao giờ nạp trước lịch sử di chuyển vào danh sách dashboard.

---

## 3. Core Verification (Kiểm tra tính đúng đắn của Core)

| Thành phần | Trạng thái | Chi tiết xác minh |
| :--- | :---: | :--- |
| **Authentication** | ✅ PASS | Đăng nhập JWT, `getMe`, phân giải role (`ADMIN`, `MANAGER`, `USER/STAFF`), kiểm tra organization context hợp lệ. |
| **Attendance** | ✅ PASS | Bắt đầu ca (Check-in), kết thúc ca (Check-out), lưu tọa độ `startLatitude/Longitude`, `endLatitude/Longitude`, độ chính xác GPS. |
| **GPS Ingestion** | ✅ PASS | Ghi nhận tọa độ batch, cập nhật `lastKnownLocation`, gắn timestamp và tính toán `secondsSinceLastGps`. |
| **Tracking Status** | ✅ PASS | Mô hình 6 trạng thái (`LIVE`, `RECENT`, `STALE`, `OFFLINE`, `NOT_TRACKING`, `NOT_STARTED`) chính xác theo mốc thời gian thực; không bao giờ hiển thị GPS cũ là LIVE. Phân định rạch ròi giữa Vị trí Check-in và Vị trí cuối (Last Known Location). |
| **Realtime** | ✅ PASS | Socket.IO room isolation theo `org_<orgId>` và `dept_<deptId>` / `team_<teamId>`. Sự kiện GPS và Check-in chỉ phát đến đúng đối tượng được ủy quyền. |
| **Layout Dashboard** | ✅ PASS | Layout CSS Grid ổn định (`1fr 380px`), không co rút, map và sidebar danh sách nhân viên hoạt động độc lập. |

---

## 4. Security Verification (Xác minh Bảo mật & Phân quyền)

Đã chạy toàn bộ bộ kiểm thử hồi quy bảo mật nâng cao:
1. **Organization Isolation (Multi-tenant)**:
   - Token của Org A không thể truy cập, đọc, sửa hay xóa bất kỳ tài nguyên nào (User, Department, Team, Checkin, Location, History) của Org B.
   - Thao tác tạo tài khoản mới từ Admin luôn bắt buộc thừa kế `organizationId` của Admin, chặn hoàn toàn injection tổ chức.
2. **Manager Scoping**:
   - Manager chỉ nhìn thấy và nhận event của nhân viên trong Department hoặc Team được phân công qua `ManagerAssignment`.
   - Mọi nỗ lực tự mở rộng quyền hoặc truy cập lịch sử/vị trí của nhân viên ngoài phạm vi đều bị chặn (HTTP 403 Forbidden).
3. **Staff Self-Scope**:
   - Nhân viên chỉ được xem và tạo dữ liệu (Check-in, GPS, Attendance) cho chính mình; tấn công giả mạo `userId` bị từ chối 100%.
4. **Delete Safety (GAP-004-A Regression)**:
   - Xóa Department có User, Team hoặc ManagerAssignment -> Bị chặn với HTTP 409 Conflict. Dữ liệu và quyền của Manager được bảo toàn nguyên vẹn trong DB.
   - Xóa Team có User hoặc ManagerAssignment -> Bị chặn với HTTP 409 Conflict.
5. **Socket Authorization**:
   - Kết nối Socket không có token hợp lệ bị ngắt kết nối ngay lập tức.
   - Sự kiện checkin/vị trí chỉ phát tới client có quyền trong room.

---

## 5. Tests (Kết quả kiểm thử thực tế)

Tất cả các lệnh kiểm thử bắt buộc đều đã chạy và đạt kết quả tuyệt đối:

### 1. API Server Check & Regression
- **TypeScript**: `npx tsc --noEmit`  
  👉 **PASS** (Exit code: 0)
- **Targeted Test Suite**: `npx ts-node run-targeted-tests.ts`  
  👉 **PASS** (Exit code: 0)  
  *Danh sách 9 test suite thành công:*
  1. `Type check`: PASS
  2. `gap004-org-crud`: PASS (Org, Dept, Team CRUD & Cross-org protection)
  3. `gap004-manager-assignment`: PASS (XOR Dept/Team assignment & self-expansion blocking)
  4. `gap004-user-hierarchy`: PASS (User-Dept-Team binding & scope resolution)
  5. `gap004-delete-safety`: PASS (409 Conflict for dependencies & DB state retention)
  6. `authorization-review`: PASS (Permission + Scope matrix, Cross-org, IDOR)
  7. `api-idor-regression`: PASS (Batch location fake userId, Self checkin, Data boundary)
  8. `socket-authorization`: PASS (Room routing, Scoped events, Unauthorized disconnect)
  9. `tracking-status-location`: PASS (6 tracking states, stale thresholds, backward compatibility)

### 2. Web Admin Check & Build
- **TypeScript**: `npx tsc --noEmit`  
  👉 **PASS** (Exit code: 0)
- **Unit Tests**: `npm test`  
  👉 **PASS** (Exit code: 0)  
  *Toàn bộ 5 kịch bản UI Logic: Error status classification, XOR semantics, Hierarchy filter & auto-reset, Delete safety 409 preservation, Account hierarchy mapping.*
- **Production Build**: `npm run build`  
  👉 **PASS** (Next.js 16.3.6 Turbopack compiled successfully, 8/8 routes generated).

### 3. Mobile Check
- **TypeScript**: `npx tsc --noEmit`  
  👉 **PASS** (Exit code: 0)

### 4. Shared Types Check
- **TypeScript**: `npx tsc --noEmit`  
  👉 **PASS** (Exit code: 0)

---

## 6. Deferred Work (Các hạng mục hoãn lại có chủ đích)

Theo chỉ thị FAST TRACK và Change Budget:
1. **Cosmetic / Micro-animations**: Không viết thêm hiệu ứng CSS/animation phức tạp không ảnh hưởng tới vận hành nghiệp vụ.
2. **Database Migration / Schema Alteration**: Không thay đổi schema Prisma do schema hiện tại đã đáp ứng đầy đủ và ổn định.
3. **Playwright / Cypress E2E Setup**: Không cài đặt thêm thư viện test nặng gây chậm tiến độ.
4. **Third-party Map Tile Caching Service**: Bản đồ OpenStreetMap / Leaflet hiện tại đáp ứng tốt và ổn định, hoãn các giải pháp tile-server riêng tư.

---

## 7. Remaining Manual UAT (Các hạng mục cần kiểm thử thủ công trên thiết bị thực)

Các tính năng bắt buộc phải thao tác trực quan trên trình duyệt và thiết bị di động thực:

1. **Thao tác GPS thực tế trên thiết bị di động**:
   - Bật ứng dụng Expo Mobile trên điện thoại thật với quyền vị trí `Foreground` & `Background`.
   - Thực hiện di chuyển thực tế ngoài đường để kiểm tra độ trễ ping GPS và chuyển trạng thái từ `RECENT` sang `LIVE`.
2. **Chấm công có chụp ảnh thực tế**:
   - Sử dụng camera điện thoại chụp ảnh khuôn mặt thật và gửi check-in tại hiện trường.
   - Mở Web Admin xem popup ảnh và tọa độ check-in trên bản đồ.
3. **Trải nghiệm kéo thả và zoom bản đồ trên Web Admin**:
   - Mở màn hình Dashboard trên trình duyệt (`http://localhost:3000`), kiểm tra việc click vào marker nhân viên, mở modal lịch sử đường đi (Breadcrumb trail).
4. **Mất kết nối mạng đột ngột (Offline Mode)**:
   - Tắt Wifi/4G trên điện thoại khi đang trong ca làm việc, sau đó bật lại để xác nhận tính năng sync điểm vị trí từ hàng đợi SQLite nội bộ lên server.

---

## 8. Final Status (Trạng thái cuối cùng)

```text
IMPLEMENTED — READY FOR UAT
```
