# Quyền tài khoản và thu hồi kết nối

- Tài khoản vận hành đã chỉ định: `baolongscrap` dùng SUPER_ADMIN, `vongoccuong` dùng IT.
- Server lấy vai trò từ ngữ cảnh người dùng đã xác thực trong database, không cấp quyền chỉ vì tên đăng nhập.
- IT có quyền vào khu kế toán/bảng lương (xem và nhập liệu) nhưng không dùng các thao tác chỉ dành cho SUPER_ADMIN: tạo/xóa/thu hồi/mở lại kỳ lương, tạo tài khoản, cấp hoặc đổi vai trò, đổi cờ theo dõi ngoài ca. ACCOUNTANT giữ quyền payroll giới hạn.
- Chỉ SUPER_ADMIN được tạo tài khoản và cấp/đổi vai trò, và chỉ giữa USER, MANAGER, ADMIN; IT, SUPER_ADMIN, ACCOUNTANT không cấp qua form nhân viên. Chỉ IT được sửa, khóa, xóa hoặc đặt lại mật khẩu tài khoản IT; SUPER_ADMIN không tác động được lên tài khoản IT. Không đổi vai trò của chính mình qua API sửa profile.
- Role đích phải tồn tại trong tổ chức hiện tại hoặc là role toàn hệ thống. `roleId` rỗng và cặp tên/ID mâu thuẫn bị từ chối.
- RBAC lưu vai trò thực; `User.role` tương thích cũ lưu USER, MANAGER hoặc ADMIN khớp role được cấp (role EMPLOYEE hiển thị là USER).
- Khóa/xóa tài khoản, đổi vai trò/phòng/nhóm hoặc thay đổi phân công manager sẽ ngắt socket ở private room của đúng tài khoản. Sửa tên/thông tin liên hệ hoặc gửi lại roleId không thay đổi không ngắt kết nối.
- Không thay đổi thu thập GPS, lọc tọa độ, SQLite/offline queue, thứ tự sync, payload vị trí, API lưu GPS hoặc cách broadcast tới các room tổ chức.

Kiểm chứng bằng test controller dùng database/socket giả (`account-security-regression.test.ts`) và test quyền payroll web (`payroll-authority.test.ts`). Các test này không thay thế kiểm thử trên thiết bị thật hoặc database tích hợp.

Chạy test API từ `apps/api-server`: `node ../../node_modules/jest/bin/jest.js --runInBand --runTestsByPath tests/account-security-regression.test.ts`.
Test payroll web nằm trong lệnh `npm test --workspace=web-admin` hiện có.
