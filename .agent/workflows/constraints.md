---
description: Thiết lập và kiểm soát hàng rào chất lượng (Quality Bar) cho dự án
---

# /constraints - Thiết lập Hàng rào Chất lượng (Constraint-Driven Development)

$ARGUMENTS

Kích hoạt kỹ năng `constraint-driven-development` (Addy Osmani).

---

## 🟢 BƯỚC 1: Quét cấu hình hiện tại (Detect first)
- Đọc `package.json`, test runner, lint config, CI workflows hiện có.
- Không hỏi lại những thông tin đã có sẵn trong repo.

## 🟡 BƯỚC 2: Định hình CONSTRAINTS.md
Thiết lập ngưỡng chất lượng tối thiểu (Floor):
1. **Types & Lint**: 0 warning, 0 error trên diff.
2. **Secrets & Security**: Không commit credentials, API keys (chạy scanner).
3. **Performance & Memory**: Không gây re-render loop, memory leak trên mobile, limit query PostgreSQL.
4. **Exceptions Table**: Ghi rõ ngoại lệ (nếu có), người chịu trách nhiệm và ngày hết hạn ngoại lệ.

## 🔵 BƯỚC 3: Lệnh con
- `/constraints check`: Kiểm tra code hiện tại trên branch so với hàng rào chất lượng.
- `/constraints guard`: Kiểm tra diff xem có hành vi hạ thấp tiêu chuẩn chất lượng (xóa test, hạ coverage threshold, bỏ qua lint rule).
- `/constraints ratchet`: Ghi nhận chỉ số đo được hôm nay làm mức sàn tối thiểu mới.
