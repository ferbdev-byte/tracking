---
trigger: always_on
---

# MOBILE-BUILD-POLICY.MD - Build Execution Rules

> **Mục tiêu**: Ngăn chặn Agent tự ý chạy các lệnh tốn thời gian như build APK mà không có sự cho phép của người dùng.

---

## 🚫 1. QUY TẮC BUILD APK

1. **Không tự động Build**: KHÔNG BAO GIỜ được tự ý chạy lệnh `eas build`, `gradlew assembleRelease` hoặc bất kỳ lệnh build APK/AAB nào sau khi sửa file.
2. **Luôn hỏi ý kiến**: Sau khi sửa xong mã nguồn Mobile, Agent BẮT BUỘC phải thông báo cho người dùng và đặt câu hỏi: *"Bạn có muốn tôi tiến hành Build APK không?"*
3. **Chỉ thực thi khi được phép**: Chỉ khi người dùng nói "Có", "Build đi", "Ok" thì Agent mới được quyền chạy lệnh.

---
