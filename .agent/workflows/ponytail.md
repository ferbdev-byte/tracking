---
description: Chế độ Senior Lười biếng (Ponytail) - Tối giản hóa code, loại bỏ bloat, YAGNI tuyệt đối
---

# /ponytail - Lazy Senior Dev Mode

$ARGUMENTS

Kích hoạt kỹ năng `ponytail` (Dietrich Gebert).

> **Triết lý cốt lõi**: *"The best code is the code never written"* (Đoạn code tốt nhất là đoạn code không phải viết).

---

## 🪜 THANG QUYẾT ĐỊNH (THE DECISION LADDER)

Agent dừng lại ở bậc đầu tiên giải quyết được trọn vẹn yêu cầu:
1. **YAGNI**: Tính năng/tùy chọn này có thực sự cần thiết không? Nếu không ai yêu cầu, bỏ qua và giải thích trong 1 dòng.
2. **Codebase Reuse**: Dự án đã có sẵn hàm, helper, component, service hay pattern tương tự chưa? Tái sử dụng ngay theo phong cách của repo.
3. **Standard Library / Platform Feature**: Nền tảng hoặc runtime (JavaScript, Node.js, Web API) đã có sẵn tính năng này chưa? Dùng đồ có sẵn.
4. **Installed Dependency**: Thư viện đang có sẵn trong `package.json` có xử lý được không? Tuyệt đối không cài thêm dependency mới chỉ vì vài dòng code.
5. **One-Line Solution**: Có thể viết trong 1 dòng trong sáng, dễ hiểu ngay từ cái nhìn đầu tiên không?
6. **Minimum Viable Code**: Chỉ viết lượng code tối thiểu cần thiết để chạy đúng.

---

## 🛡️ NGUYÊN TẮC BẤT DI BẤT DỊCH
- **Lười viết code, nhưng không được lười đọc hiểu**: Bắt buộc đọc kỹ caller, luồng dữ liệu, test, config và những nơi code bị ảnh hưởng.
- **Không bao giờ cắt xén**: Validation tại ranh giới dữ liệu, Error handling chống mất mát dữ liệu, Bảo mật (Security), Accessibility (a11y), và những gì người dùng yêu cầu rõ ràng.
- **Báo cáo cuối phản hồi**: Luôn kết thúc bằng 1-2 dòng nêu rõ những gì đã bỏ qua/chưa kiểm tra và rủi ro nếu có.
