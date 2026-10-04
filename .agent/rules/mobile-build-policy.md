---
trigger: always_on
---

# MOBILE-BUILD-POLICY.MD - Build Execution Rules

> **Mục tiêu**: Ngăn chặn Agent tự ý chạy các lệnh tốn thời gian như build APK mà không có sự cho phép của người dùng.

---

## 🚫 1. QUY TẮC BUILD APK

1. **Không tự động Build**: KHÔNG BAO GIỜ được tự ý chạy lệnh `eas build`, `gradlew assembleRelease` hoặc bất kỳ lệnh build APK/AAB nào sau khi sửa file.
2. **Luôn hỏi ý kiến**: Sau khi sửa xong mã nguồn Mobile, Agent BẮT BUỘC phải thông báo cho người dùng và hỏi xem họ đã sẵn sàng tiến hành Build APK chưa.
3. **Chỉ thực thi khi được phép**: Chỉ khi người dùng xác nhận cho phép thì Agent mới được quyền chạy lệnh.

---
