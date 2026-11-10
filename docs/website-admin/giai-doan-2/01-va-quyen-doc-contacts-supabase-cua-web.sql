-- =====================================================================================================================
-- GIAI ĐOẠN 2 · VÁ QUYỀN ĐỌC BẢNG contacts TRÊN SUPABASE CỦA WEB baolongscrap.vn
-- ĐÃ CHẠY ngày 10/11/2026 theo lệnh của chủ ("Chạy câu vá"). Kiểm sau khi chạy: vai anon đọc được 0 dòng (trước đó 3);
-- bảng còn hai chính sách: "Admins can read contacts" (SELECT, authenticated, vai admin) và "Allow public insert contacts" (INSERT, giữ nguyên).
--
-- VẤN ĐỀ (đã kiểm 10/11/2026 bằng vai anon, không đọc dữ liệu thật):
--   bảng public.contacts có chính sách "Allow read contacts" (SELECT, vai public, điều kiện true).
--   Nghĩa là BẤT KỲ AI cầm khóa công khai (anon, khóa này nằm trong mã web mà mọi khách đều tải về)
--   đều đọc được TOÀN BỘ yêu cầu tư vấn: họ tên, số điện thoại, email, nội dung khách gửi.
--   Lúc kiểm, bảng có 3 dòng và cả 3 đều là yêu cầu thử của Claude (09/11/2026). Từ nay form web vẫn lưu mỗi yêu cầu
--   thật vào bảng này (song song với tracking) nên lỗ hổng sẽ lộ dữ liệu khách thật.
--
-- CÁCH VÁ: bỏ quyền đọc công khai; chỉ tài khoản đăng nhập có vai admin (bảng user_roles) mới đọc được.
--   Trang /admin/contacts của web đọc bằng phiên đăng nhập của admin nên vẫn chạy. Form gửi yêu cầu dùng khóa service_role
--   ở phía máy chủ nên không bị ảnh hưởng. Chính sách "Allow public insert contacts" giữ nguyên.
--
-- CÁCH CHẠY: Supabase của WEB (dự án dbbls, không phải của tracking) → SQL Editor → dán cả khối bên dưới → Run.
-- =====================================================================================================================

drop policy if exists "Allow read contacts" on public.contacts;
drop policy if exists "Admins can read contacts" on public.contacts;
create policy "Admins can read contacts" on public.contacts
  for select to authenticated
  using (exists (select 1 from public.user_roles where user_roles.user_id = auth.uid() and user_roles.role = 'admin'::app_role));

-- KIỂM (chạy riêng sau khi vá; kết quả mong đợi là báo lỗi có chữ ANON_AFTER_FIX_ROWS=0):
--   do $$ declare n int; begin set local role anon; select count(*) into n from public.contacts;
--     raise exception 'ANON_AFTER_FIX_ROWS=%', n; end $$;

-- QUAY LẠI (nếu trang /admin/contacts của web hỏng vì lý do nào đó):
--   drop policy if exists "Admins can read contacts" on public.contacts;
--   create policy "Allow read contacts" on public.contacts for select using (true);   -- trở về trạng thái lộ dữ liệu cũ
