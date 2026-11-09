-- =============================================================================================
-- 32b — (TÙY CHỌN) TẠO ROLE CHỈ ĐỌC CHO KIỂM TOÁN
-- !!! KHÔNG CHẠY khi chủ doanh nghiệp chưa duyệt riêng file này. !!!
--
-- Đây là thao tác THAY ĐỔI QUYỀN trên database production, tách riêng khỏi các câu SELECT (32a).
-- Không cần file này để làm báo cáo 32: chạy 32a theo hướng dẫn 32c là đủ.
-- Chỉ dùng nếu sau này muốn một tài khoản riêng, lâu dài, chỉ có quyền đọc.
--
-- Nếu duyệt: chủ tự đặt mật khẩu mạnh thay cho <MẬT_KHẨU_DO_CHỦ_ĐẶT> và tự lưu, KHÔNG gửi cho ai.
-- Role này: chỉ SELECT, mọi transaction mặc định là chỉ đọc, không đọc được các bảng của schema auth/storage.
-- =============================================================================================

-- CREATE ROLE audit_readonly LOGIN PASSWORD '<MẬT_KHẨU_DO_CHỦ_ĐẶT>';
-- ALTER ROLE audit_readonly SET default_transaction_read_only = on;
-- ALTER ROLE audit_readonly SET statement_timeout = '15s';
-- GRANT CONNECT ON DATABASE postgres TO audit_readonly;
-- GRANT USAGE ON SCHEMA public TO audit_readonly;
-- GRANT SELECT ON ALL TABLES IN SCHEMA public TO audit_readonly;

-- Thu hồi khi xong kiểm toán:
-- REVOKE SELECT ON ALL TABLES IN SCHEMA public FROM audit_readonly;
-- REVOKE USAGE ON SCHEMA public FROM audit_readonly;
-- REVOKE CONNECT ON DATABASE postgres FROM audit_readonly;
-- DROP ROLE audit_readonly;

-- Các dòng trên đều đang bị chú thích (--) nên dán nhầm cả file cũng không thực thi gì.
