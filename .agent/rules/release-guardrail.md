---
trigger: always_on
---

# RELEASE-GUARDRAIL.MD - Cấm phát hành tự động

> **Mục tiêu**: Ngăn chặn Agent tự ý phát hành code lên điện thoại hoặc môi trường production mà không có lệnh rõ ràng từ người dùng.

---

## 🚫 1. CẤM TUYỆT ĐỐI

Các lệnh sau **KHÔNG BAO GIỜ** được chạy khi chưa có lệnh rõ ràng và cụ thể từ người dùng:

1. `eas update` (mọi biến thể: `--channel`, `--branch`, `--environment`)
2. `eas build` (mọi biến thể: `-p android`, `-p ios`, `--profile`)
3. `eas submit`
4. `expo publish`
5. `npx eas update:republish`
6. `npx eas update:rollback`
7. Bất kỳ lệnh nào có tác dụng đưa code tới thiết bị người dùng cuối (OTA, APK, IPA)
8. `git push` (Không tự động đưa mã nguồn ra ngoài máy mà không có lệnh rõ ràng)

## 🛡️ 2. QUY TRÌNH BẮT BUỘC

Khi người dùng yêu cầu phát hành:

1. **Liệt kê** danh sách file đã thay đổi so với bản OTA/build gần nhất
2. **Phân loại** thay đổi: chỉ-JS hay có native (thư viện, quyền, plugin)
3. **Cảnh báo** nếu có thay đổi native mà runtimeVersion chưa tăng
4. **Hiển thị lệnh** sẽ chạy và chờ người dùng xác nhận
5. **Chỉ chạy** sau khi nhận được xác nhận rõ ràng

## ⚠️ 3. BIẾN MÔI TRƯỜNG

- Khi đẩy OTA, PHẢI kiểm tra `EXPO_PUBLIC_API_URL` có giá trị đúng
- KHÔNG đẩy OTA khi biến môi trường chưa được xác nhận
- Profile `production` trong `eas.json` phải có `env` đầy đủ trước khi đẩy

## 🔒 4. BẢO VỆ CA LÀM VIỆC

- KHÔNG gọi `Updates.reloadAsync()` khi nhân viên đang trong ca (shiftStatus === 'ACTIVE')
- OTA chỉ áp dụng ở lần mở app sau, không ép tải lại giữa chừng
