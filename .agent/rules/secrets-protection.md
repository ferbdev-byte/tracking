---
trigger: always_on
---

# SECRETS-PROTECTION.MD - Secrets Guardrails

> **Mục tiêu**: Ngăn chặn rò rỉ thông tin nhạy cảm.

---

## 🚫 1. FORBIDDEN ACTIONS (Cấm tuyệt đối)

1. **Không bao giờ đọc trực tiếp nội dung các file `.env` hoặc `.env.*`**.
2. **Không in, sao chép, hoặc sử dụng bất kỳ khóa bí mật (API Key, Mật khẩu, Database URL) nào trong các lệnh terminal (ví dụ: `pg_dump`), mã nguồn tải lên, hoặc đoạn hội thoại.**
3. **Cấm commit các file chứa thông tin nhạy cảm**. Luôn xác minh `.gitignore` đã loại trừ `.env` trước khi thực hiện `git add`.
4. Nếu vô tình nhận được thông tin nhạy cảm, **tuyệt đối không lặp lại** thông tin đó trong bất kỳ phản hồi hoặc log nào.
