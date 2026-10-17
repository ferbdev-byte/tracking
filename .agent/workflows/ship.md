---
description: Kiểm tra toàn diện trước khi phát hành (Fan-out review + Go/No-Go decision)
---

# /ship - Đánh giá & Chuẩn bị Phát hành An toàn

$ARGUMENTS

Kích hoạt kỹ năng `shipping-and-launch` (Addy Osmani).

---

## 🟢 PHA A: Phân tích đa góc độ (Fan-out Review)
Tiến hành kiểm tra đồng thời 3 khía cạnh:
1. **Code Quality**: Kiểm tra tính đúng đắn, dễ bảo trì, N+1 query, dead code.
2. **Security**: Rà soát lỗ hổng OWASP, token/secrets handling, xác thực quyền hạn (auth/authz).
3. **Verification**: Kiểm tra độ phủ test, edge cases, xử lý lỗi mạng/ngoại lệ.

## 🟡 PHA B: Tổng hợp quyết định (GO / NO-GO)
- **Blockers (Bắt buộc sửa trước khi ship)**: Bất kỳ lỗ hổng bảo mật nghiêm trọng hoặc lỗi runtime tiềm tàng.
- **Recommended fixes (Nên sửa)**: Cải tiến hiệu năng hoặc tối ưu nhỏ.
- **Acknowledged risks (Rủi ro chấp nhận)**: Ghi chú rủi ro và phương án ứng phó.

## 🔵 PHA C: Kế hoạch Rollback (Bắt buộc)
Trước khi ra quyết định **GO**, phải có:
1. Điều kiện kích hoạt rollback (trigger conditions - vd: tỷ lệ crash tăng > 1%, API 500 spike).
2. Quy trình rollback cụ thể (vd: revert commit, rollout OTA về version trước).
3. Thời gian phục hồi mục tiêu (Recovery Time Objective).
