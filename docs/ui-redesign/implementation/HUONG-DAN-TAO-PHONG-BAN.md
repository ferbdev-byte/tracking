# Tạo phòng ban Vận Hành / Văn Phòng / Kỹ Thuật trên production (bạn tự làm)

Đăng nhập web-admin production bằng tài khoản **SUPER_ADMIN** (gán người vào phòng chỉ SUPER_ADMIN làm được).

## Danh sách (đã viết hoa chữ cái đầu)
| Phòng ban | Thành viên |
|---|---|
| **Vận Hành** | Lê Tuấn Anh · Huỳnh Trung Nghĩa · Nguyễn Hải Dương · Đặng Thành Trọng |
| **Văn Phòng** | Trang Kim Lan · Trần Thanh Bảo |
| **Kỹ Thuật** | Võ Ngọc Cường |

## Bước 1 — Tạo phòng ban
Nếu phòng **Kỹ Thuật** đã có sẵn trên production thì không tạo lại, chỉ gán người.
1. Rail trái → **Phòng ban & Đội nhóm** → tab **Cấu trúc**.
2. Bấm nút **+ Thêm Phòng Ban** (góc phải trên danh sách) → drawer **Thêm Phòng Ban Mới** → Tên: `Vận Hành` → Lưu.
3. Lặp lại với `Văn Phòng` (và `Kỹ Thuật` nếu chưa có).

## Bước 2 — Gán từng người vào phòng
1. Rail trái → **Tài khoản** → tab **Tài khoản**, gõ tên vào ô tìm.
2. Ở dòng người đó, cột Phòng ban / Đội → **Đổi phòng/đội** → chọn phòng → (Đội nhóm để "Chưa gán đội" nếu không dùng đội) → Lưu.
3. Lặp cho cả 7 người.

## Kiểm tra trước khi làm
- Cả 7 người phải **đã có tài khoản**. Ai chưa có: bấm **Thêm Nhân Viên** ở trang Tài khoản trước (họ tên viết hoa chữ đầu như bảng trên), rồi mới gán phòng.
- Tên tài khoản hiện có nếu đang viết HOA toàn bộ (`LÊ TUẤN ANH`) hoặc thường: sửa họ tên ở trang hồ sơ nhân viên (`/employees/<id>` → Chỉnh sửa hồ sơ) cho đúng dạng chữ đầu in hoa.
- Lưu ý bảng lương có thêm **Phan Vũ Hải** và **Bùi Nhựt Thịnh** — chưa được xếp vào phòng nào trong yêu cầu này.
