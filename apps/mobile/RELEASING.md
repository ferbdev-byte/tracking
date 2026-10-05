# QUY TRÌNH PHÁT HÀNH ỨNG DỤNG MOBILE (RELEASING.md)

Tài liệu này quy định rõ cách cập nhật tính năng mới cho ứng dụng FieldPulse (mobile).

## 1. Phân loại thay đổi và phương thức cập nhật

| Loại thay đổi | Ví dụ | Phương pháp cập nhật | Hành động của người dùng (User) |
|---|---|---|---|
| **Sửa đổi JS/Tài nguyên (Non-Native)** | Sửa UI, sửa logic đồng bộ, đổi ảnh màu sắc, xử lý lỗi hàng đợi | **EAS Update (OTA)** | Tự động nhận bản mới ở lần mở app kế tiếp (không cần tải APK mới). |
| **Thay đổi Native (Native Module)** | Thêm thư viện có chứa mã Native (C++/Java/Swift), sửa quyền truy cập trong `app.config.js`, đổi plugin cấu hình | **Build lại APK (EAS Build)** | Phải gỡ APK cũ và cài đặt APK mới. |

## 2. Quy tắc bắt buộc khi sửa đổi Native

**TRƯỚC KHI CHẠY BUILD APK MỚI CÓ THAY ĐỔI NATIVE:**
1. Phải **tăng `version`** trong `app.config.js` (ví dụ từ `"1.0.0"` lên `"1.1.0"`).
2. Khi `version` tăng, `runtimeVersion` (policy `appVersion`) sẽ tự động tăng theo.
3. Việc này đảm bảo các điện thoại cài bản cũ sẽ KHÔNG nhận OTA chứa JS của bản mới (vì nếu nhận sẽ gây văng app do thiếu mã Native).

## 3. Quy trình đẩy OTA (EAS Update)

Chỉ áp dụng khi bạn chắc chắn thay đổi chỉ là JavaScript/Assets. Không dùng AI để chạy các lệnh này.

**Bước 1: Đẩy lên kênh thử nghiệm (`preview`)**
```powershell
eas update --channel preview --message "Mô tả ngắn gọn tính năng"
```

**Bước 2: Kiểm thử (Checklist bắt buộc trên điện thoại của bạn)**
Bạn hãy mở app trên điện thoại của bạn (mở 2 lần để chắc chắn nhận được bản update, xem dòng phiên bản ở màn hình Hồ sơ để xác nhận).
- [ ] Khởi động một ca làm việc mới không văng app.
- [ ] Thoát hẳn app và mở lại vẫn giữ trạng thái đăng nhập và trong ca.
- [ ] Đi bộ lúc màn hình sáng: marker trên bản đồ chạy bình thường.
- [ ] Đi bộ lúc màn hình tắt, sau đó bật lại: marker vẫn cập nhật đầy đủ.
- [ ] Thử tạo một Check-in và xác nhận marker nhảy vị trí mới.
- [ ] Kết thúc/vô hiệu hóa tài khoản khi đang trong ca: GPS ngầm dừng ngay lập tức.
- [ ] Tạo một lô điểm ở ngoài ca: KHÔNG bị đăng xuất vô cớ.

**Bước 3: Đẩy lên kênh chính thức (`production`)**
CHỈ khi đã vượt qua Checklist ở Bước 2.
1. Cấu hình biến môi trường (nếu chưa có):
   ```powershell
   eas env:create --environment production --name EXPO_PUBLIC_API_URL --value "YOUR_URL"
   ```
2. Đẩy update:
   ```powershell
   eas update --channel production --message "Mô tả ngắn gọn" --environment production
   ```
3. Đánh nhãn (Tag) mã nguồn bằng Git cho bản OTA vừa đẩy lên production:
   ```powershell
   git tag -a "ota-1.0.0-v1" -m "Bản OTA đầu tiên"
   git push origin --tags
   ```

## 4. Xử lý sự cố: Quay về bản trước

Nếu phát hiện bản OTA gây lỗi nghiêm trọng, bạn tự quyết định việc quay lại bản cũ bằng 1 trong 2 lệnh sau:

* **Sử dụng lệnh rollback về bản gốc trong APK (hoặc update khác):**
  ```powershell
  npx eas update:rollback --channel preview
  ```

* **Sử dụng lệnh republish để đẩy lại một bản update cũ thành bản mới nhất:**
  ```powershell
  npx eas update:republish --channel preview
  ```

*(Xem `--help` của lệnh trước khi dùng)*
