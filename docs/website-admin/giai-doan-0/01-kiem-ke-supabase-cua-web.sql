-- =====================================================================================================================
-- GIAI ĐOẠN 0 · KIỂM KÊ SUPABASE CỦA WEB baolongscrap.vn
-- CHỈ ĐỌC: toàn bộ là SELECT. Không có INSERT, UPDATE, DELETE, CREATE, ALTER, DROP.
-- KHÔNG có họ tên, số điện thoại, email, nội dung khách gửi: chỉ có TÊN BẢNG, SỐ DÒNG và NGÀY.
--
-- Cách chạy: Supabase của WEB (không phải của tracking) → SQL Editor → dán TỪNG CÂU (bôi đen một câu rồi bấm Run;
-- trình soạn thảo chỉ hiện kết quả của câu cuối) → chụp hoặc sao chép bảng kết quả dán lại cho Claude.
-- Nếu một câu báo lỗi "column ... does not exist", bỏ qua câu đó và ghi lại tên lỗi.
-- KHÔNG gửi khóa API, mật khẩu hay chuỗi kết nối. Không cần chúng.
-- =====================================================================================================================


-- ==== Câu 1 · Bảng nào có, bao nhiêu dòng (đếm chính xác)
select t.table_name as bang,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', t.table_schema, t.table_name), false, true, '')))[1]::text::bigint as so_dong
from information_schema.tables t
where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
order by so_dong desc, bang;


-- ==== Câu 2 · Lần ghi gần nhất và số dòng mới trong 30 ngày của mỗi bảng (để biết phần nào còn được dùng)
select c.table_name as bang, c.column_name as cot,
       (xpath('/row/m/text()', query_to_xml(format('select max(%I) as m from public.%I', c.column_name, c.table_name), false, true, '')))[1]::text as moi_nhat,
       (xpath('/row/n/text()', query_to_xml(format('select count(*) filter (where %I >= now() - interval ''30 days'') as n from public.%I', c.column_name, c.table_name), false, true, '')))[1]::text as trong_30_ngay,
       (xpath('/row/n/text()', query_to_xml(format('select count(*) filter (where %I >= now() - interval ''365 days'') as n from public.%I', c.column_name, c.table_name), false, true, '')))[1]::text as trong_365_ngay
from information_schema.columns c
join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
where c.table_schema = 'public'
  and c.data_type in ('timestamp with time zone', 'timestamp without time zone', 'date')
  and c.column_name in ('created_at', 'updated_at', 'inserted_at', 'timestamp', 'date', 'check_in_time', 'recorded_at', 'start_date', 'viewed_at')
order by c.table_name, c.column_name;


-- ==== Câu 3 · Cấu trúc các bảng (tên cột và kiểu, không có dữ liệu)
select table_name as bang, column_name as cot, data_type as kieu, is_nullable as cho_phep_null
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;


-- ==== Câu 4 · Bảng nào đã bật bảo mật theo dòng (RLS) và có những chính sách nào
select c.relname as bang, c.relrowsecurity as da_bat_rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as so_chinh_sach
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;


-- ==== Câu 5 · Tệp đã tải lên (ảnh bài viết, bằng chứng chấm công...): tên kho, số tệp, tổng dung lượng, tệp mới nhất
select o.bucket_id as kho, b.public as cong_khai, count(*) as so_tep,
       coalesce(sum((o.metadata ->> 'size')::bigint), 0) as tong_byte, max(o.created_at) as tep_moi_nhat
from storage.objects o
left join storage.buckets b on b.id = o.bucket_id
group by o.bucket_id, b.public
order by tong_byte desc;


-- ==== Câu 6 · Tài khoản đăng nhập khu admin (chỉ số lượng và ngày, không có email)
select count(*) as so_tai_khoan,
       max(last_sign_in_at) as dang_nhap_gan_nhat,
       count(*) filter (where last_sign_in_at >= now() - interval '30 days') as dang_nhap_trong_30_ngay,
       count(*) filter (where last_sign_in_at >= now() - interval '365 days') as dang_nhap_trong_365_ngay
from auth.users;


-- ==== Câu 7 · Phân quyền (đếm theo vai trò, không có tên người). Nếu báo lỗi cột "role" thì bỏ qua câu này.
select role as vai_tro, count(*) as so_nguoi
from public.user_roles
group by role
order by so_nguoi desc;


-- ==== Câu 8 · Yêu cầu tư vấn theo tháng, 18 tháng gần nhất (để biết khối lượng thật). Nếu báo lỗi cột thì bỏ qua.
select date_trunc('month', created_at)::date as thang, count(*) as so_yeu_cau
from public.contacts
group by 1
order by 1 desc
limit 18;


-- ==== Câu 9 · Yêu cầu tư vấn theo trạng thái (cho biết có ai xử lý trong khu admin không). Nếu báo lỗi cột thì bỏ qua.
select status as trang_thai, count(*) as so_yeu_cau, min(created_at)::date as som_nhat, max(created_at)::date as muon_nhat
from public.contacts
group by status
order by so_yeu_cau desc;
