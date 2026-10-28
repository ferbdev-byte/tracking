# Đăng ký và đăng nhập mobile

## Người dùng

- Tài khoản công ty hiện có tiếp tục dùng tên đăng nhập/mã NV và mật khẩu cũ.
- Đăng ký mới: nhập họ tên, email và mật khẩu; mở email xác minh rồi đăng nhập bằng email.
- Có thể dùng Google để tạo/đăng nhập tài khoản mới.
- Server tạo tài khoản với `User.role = USER`, gắn bộ quyền RBAC `EMPLOYEE` và cấp mã `NV` viết hoa. Chỉ SUPER_ADMIN nâng quyền qua chức năng quản lý tài khoản hiện có.
- Google không tự ghép vào hồ sơ công ty cũ dựa trên email. Email trùng tài khoản cũ sẽ được yêu cầu dùng cách đăng nhập hiện có, tránh nhận nhầm quyền và phiếu lương.
- Đồng ý điều khoản và điều kiện vào ca/GPS vẫn do các luồng hiện có kiểm soát.

## Server

`POST /api/v1/auth/mobile-identity`

Body duy nhất: `{ "idToken": "Firebase ID token" }`. Trường role, tổ chức và mã NV do client gửi bị từ chối. Token được Firebase Admin SDK xác minh; chỉ chấp nhận email đã xác minh và nhà cung cấp password/Google. Firebase UID được gắn duy nhất với tài khoản nội bộ.

Các biến môi trường:

| Biến | Ý nghĩa |
| --- | --- |
| `SELF_REGISTRATION_ENABLED` | Phải bằng `true` để bật |
| `SELF_REGISTRATION_ORGANIZATION_ID` | Tổ chức nhận tài khoản mới; không lấy từ client |
| `SELF_REGISTRATION_ROLE_ID` | ID bộ quyền EMPLOYEE đã kiểm tra; phải là role hệ thống của đúng tổ chức hoặc global |
| `FIREBASE_AUTH_PROJECT_ID` | Project Firebase được tin cậy |

Thiếu cấu hình trả 503; body sai trả 400; token/email không hợp lệ trả 401; tài khoản khóa/sai tổ chức trả 403; email thuộc tài khoản cũ trả 409. Thành công trả `{ token, user }` như đăng nhập cũ.

Migration `20261028093000_firebase_identity` chỉ thêm `User.firebaseUid` nullable và unique index. Không thay role hay dữ liệu GPS.

## Android

Google Sign-In có native module, cần APK 1.0.5 build 9 trở lên. OTA không thêm được native module vào APK 1.0.4. Dùng lại khóa ký Android hiện có để cài đè và giữ dữ liệu.

Firebase JS Authentication dùng bộ nhớ tạm. Sau khi đổi sang phiên đăng nhập FieldPulse, Firebase được đăng xuất; token ứng dụng vẫn dùng SecureStore theo luồng cũ. Không đưa khóa service account vào APK.

Cấu hình SDK công khai nằm trong env của EAS: `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Khóa API Firebase công khai không phải khóa quản trị. Android package và SHA-1 của chứng chỉ ký phải khớp OAuth client trong Firebase.

## Kiểm tra

- Test API: role/tổ chức/mã NV giả, tắt cấu hình, token lỗi, email trùng, tài khoản khóa/sai tổ chức, cấp USER, đua tạo cùng UID, role mặc định không hợp lệ.
- Test mobile: hủy Google không tạo phiên, email chưa xác minh không đổi token, chỉ gửi ID token, giữ nguyên mật khẩu, thông báo lỗi.
- Test tương thích: payload đăng nhập/me và quyền dev cũ; chuẩn hóa mã NV không mất số 0 đầu và dừng khi trùng mã.
- Cần kiểm tra Google và email xác minh trên thiết bị sau khi cài APK; unit test không thay thế kiểm tra này.

## Vận hành

Database có nhiều role EMPLOYEE hệ thống cũ; đăng ký mới chọn đúng ID đã kiểm tra thay vì chọn ngẫu nhiên. Không dọn các role đó trong thay đổi này.

Việc dọn dữ liệu thử tháng 9/2026 chỉ áp dụng cho kỳ đã được người dùng xác nhận của vongoccuong. Nhật ký kiểm toán và hồ sơ lương cơ sở được giữ. Script dọn dữ liệu dừng khi kỳ đó đã bị xóa, tránh ảnh hưởng kỳ tạo lại về sau.
