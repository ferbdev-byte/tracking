# Sổ theo dõi tối ưu hiệu năng

Mỗi lần thử ghi một dòng, kể cả lần bỏ, để không thử lại ý tưởng đã thất bại.

## 2026-11-04 · Kế toán web tải chậm

**Nguyên nhân đo được.** Cơ sở dữ liệu Supabase ở Tokyo (`ap-northeast-1`). Dịch vụ API trên Render không khai báo `region` trong `render.yaml`, nên chạy ở vùng mặc định Oregon. Mỗi câu truy vấn tốn khoảng 100–120 ms đi về. Một số API chạy 6–16 câu nối đuôi nhau, nên độ trễ cộng dồn.

**Cách đo.** API thử nghiệm cục bộ (`dev-e2e-local.cjs`, dữ liệu mẫu) nối vào Postgres qua proxy cộng 50 ms mỗi chiều (≈124 ms một lượt). Mỗi API gọi 7 lần nối tiếp, lấy trung vị. Script: `scratchpad/perf/latency-api.cjs`, `bench.cjs` (không commit).

| Ý tưởng | Trước → Sau (trung vị) | Kết luận | Lý do |
|---|---|---|---|
| `/accounting/summary`: 2 truy vấn chạy song song | 373 → 252 ms | giữ | Bớt một lượt đi về |
| `/accounting/tasks`: 10 nhóm việc chạy song song, thêm vào theo thứ tự cũ | 1371 → 497 ms | giữ | Từ 10 lượt nối tiếp còn khoảng 3–4 |
| `/accounting/bank/worklist`: 4 nhóm × 2 truy vấn + 2 truy vấn song song | 1370 → 494 ms | giữ | Như trên |
| `/bank-integration/flow/summary`: 6 truy vấn song song | 872 → 374 ms | giữ | Như trên |
| `/bank-integration/cofounder/summary`: 15 truy vấn + tổng hợp dòng tiền + kết nối + số dư sổ song song; số dư sổ tính các tài khoản cùng lúc | 3497 → 746 ms | giữ | Như trên; cảnh báo vẫn xếp đúng thứ tự cũ |
| Bỏ chờ `/context` trước khi tải danh sách hồ sơ | chưa làm | bỏ | Lợi một lượt yêu cầu, nhưng giao diện sẽ có lúc chưa biết người đang xem là ai (ẩn/hiện nút duyệt). Không đáng rủi ro ở màn tài chính |

Độ đúng: 9/9 tasks, 36/36 bank provider, 15/15 bank polling, 14/14 M2 (worklist, số dư sổ, tổng quan đồng sáng lập), 21/21 parties, tất cả trên PostgreSQL thật (p0test). `tsc` 0 lỗi.

**Còn lại, cần chủ sản phẩm quyết.** Đặt API và cơ sở dữ liệu cùng vùng mới bỏ được phần độ trễ gốc. Ví dụ chuyển cả hai về Singapore, gần người dùng ở Việt Nam. Render không đổi vùng của dịch vụ đang chạy, nên phải tạo dịch vụ mới ở vùng đó.
