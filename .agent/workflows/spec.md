---
description: Bắt đầu phát triển theo đặc tả (Spec-Driven Development) trước khi viết code
---

# /spec - Thiết lập Đặc tả Kỹ thuật (Spec-Driven Development)

$ARGUMENTS

Kích hoạt kỹ năng `spec-driven-development` (Addy Osmani).

---

## 🟢 BƯỚC 1: Làm rõ yêu cầu & Phạm vi
Phỏng vấn nhanh (hỏi tối đa 3-4 câu trọng tâm hoặc tự suy luận với default hợp lý):
1. Mục tiêu cốt lõi & đối tượng người dùng.
2. Acceptance Criteria (tiêu chí nghiệm thu) cụ thể.
3. Ràng buộc công nghệ (stack, backward compatibility).
4. Boundary: Những việc BẮT BUỘC làm, việc CẦN HỎI LẠI, và việc CẤM LÀM.

## 🟡 BƯỚC 2: Soạn thảo SPEC.md
Tạo file `SPEC.md` với cấu trúc chuẩn:
- **Objective**: Mục tiêu bài toán.
- **Commands & Interface**: API signature, UI specs, CLI arguments.
- **Project Structure**: File nào được thêm, file nào được sửa.
- **Testing Strategy**: Kịch bản kiểm thử (happy path, edge cases, error cases).
- **Boundaries & Non-goals**: Giới hạn phạm vi.

## 🔵 BƯỚC 3: Xác nhận với người dùng trước khi code
Trình bày bản tóm tắt Spec cho người dùng và chờ phê duyệt trước khi chuyển sang bước `/build` hoặc `/plan`.
