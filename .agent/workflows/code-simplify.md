---
description: Rút gọn code, giảm độ phức tạp và tăng tính bảo trì nhưng giữ nguyên hành vi 100%
---

# /code-simplify - Đơn giản hóa & Rút gọn Code

$ARGUMENTS

Kích hoạt kỹ năng `code-simplification` (Addy Osmani).

---

## 🟢 BƯỚC 1: Xác định phạm vi & Đọc quy ước
- Xác định đoạn code/file mục tiêu (các thay đổi gần nhất hoặc file được chỉ định).
- Nắm rõ mục đích, hàm gọi (callers), edge cases và test coverage hiện tại trước khi chạm vào code.

## 🟡 BƯỚC 2: Rà soát các điểm có thể đơn giản hóa
- **Deep nesting**: Đổi thành guard clauses hoặc tách helper function.
- **Hàm quá dài**: Tách theo nguyên lý đơn nhiệm (Single Responsibility).
- **Nested ternaries (toán tử 3 ngôi lồng nhau)**: Đổi thành `if/else` hoặc `switch/match`.
- **Đặt tên chung chung**: Đổi thành tên rõ nghĩa.
- **Code trùng lặp**: Gộp thành hàm dùng chung.
- **Dead code**: Xác nhận không còn ai gọi rồi xóa dứt điểm.

## 🔵 BƯỚC 3: Thực thi từng bước (Incremental)
- Áp dụng từng thay đổi nhỏ. Chạy test/build sau mỗi bước.
- Nếu test fail hoặc hành vi thay đổi: Rollback ngay lập tức và xem xét lại.

## 🔴 BƯỚC 4: Kiểm chứng & Hoàn tất
- Chạy type-check (`tsc`), lint và test.
- Đảm bảo diff tinh gọn, không phát sinh regression bug.
