# Sửa mục 4.3: chữ khó hiểu với kế toán

Ngày 11/11/2026. Chỉ đổi chữ và ẩn bớt thứ thừa trên màn hình. Không đổi cách tính tiền, không đổi quyền, không có migration.

## 1. Đã làm gì trên giao diện

| Trước | Sau |
|---|---|
| "SUPER_ADMIN" ở Hôm nay, Thu chi, Biến động ACB, Giấy tờ, Hướng dẫn và các trang của chủ | "chủ công ty" (37 dòng trong Kế toán, 10 câu trong hướng dẫn bằng hình, 1 câu gợi ý khi báo lỗi quyền) |
| Trong hồ sơ: "Người lập: … · Phiên bản 3" | "Người lập: …" |
| Tab Chứng từ: "Tệp chỉ tải qua API có quyền" | "Chỉ kế toán và chủ công ty mở được tệp" |
| Tab Thao tác: "Mỗi thao tác kiểm tra lại quyền, tổ chức, trạng thái và phiên bản trên server" | "Thao tác nào cũng được ghi vào Lịch sử của hồ sơ" |
| Tab Lịch sử: mỗi dòng kèm mã PAYMENT, POST_DIRECT, DOCUMENT_ADD; "Loại: EXPENSE"; ngày 2026-11-10; khoản kế toán tự ghi vẫn hiện "Trạng thái sau: Đã duyệt" | Bỏ mã; "Loại: Chi tiền"; ngày 10/11/2026; "Trạng thái sau: Đã ghi nhận"; "Ghi nhận trực tiếp (không cần người duyệt riêng)" thành "Ghi nhận vào sổ" |
| Bảng "Kiểm tra trước khi ghi nhận" hiện cả ở khoản đã ghi, có câu nhắc "người duyệt" | Chỉ hiện khi hồ sơ còn là bản nháp, bị trả lại hoặc đang chờ duyệt; câu "người duyệt" chỉ còn ở hồ sơ lương |
| Bộ lọc "Bản nháp / bị trả lại", "Chờ duyệt", "Chưa đối chiếu" | "Bản nháp", "Lương, điều chỉnh chờ duyệt"; bỏ nút "Chưa đối chiếu" (nó ra gần hết danh sách) |
| Nhãn "Đối chiếu hồ sơ – Chưa đối chiếu" trên mọi khoản | Nhãn chỉ hiện khi khoản đã được đối chiếu. Nút "Đối chiếu" trong Thao tác vẫn còn |
| Khoản tiền mặt: "Đã ghi đủ tiền. Chưa thấy khớp với dòng sao kê ngân hàng nào." | "Đã ghi đủ tiền." |
| Danh sách: "chưa có chứng từ (đã ghi lý do)" | "chưa có chứng từ" (lý do là câu máy tự điền) |
| Việc ở Hôm nay: "Bản nháp chưa gửi" | "Bản nháp chưa ghi nhận" |

Ảnh: `07-ho-so-da-ghi.jpg`, `08-lich-su.jpg`.

## 2. Người dùng thao tác thế nào

Như cũ. Không có nút hay bước mới.

## 3. Giảm được bao nhiêu bước

Không đổi số bước. Bớt một nút lọc và một nhãn trạng thái không dùng tới.

## 4. API và database

API: một dòng chữ (tên việc "Bản nháp chưa ghi nhận"). Database: không đổi. Bộ lọc "Chưa đối chiếu" vẫn còn ở API, chỉ không còn nút trên web.

## 5. Web và mobile

Chỉ sửa web. App điện thoại chưa rà chữ (đợt rà soát không thử app), nên có thể còn chữ kiểu cũ.

## 6. Test đạt

- Web: `npx tsc --noEmit` 0 lỗi; `npm test` qua hết; chạy riêng cả 94 tệp test, tất cả đạt; `next build --webpack` đạt.
- Thêm một test trong `tests/accounting-ux.test.ts` giữ các điểm trên (không còn mã vai trò ở 7 tệp kế toán thấy, bộ lọc, nhãn đối chiếu, lịch sử).
- Sửa 6 test đang khớp đúng chữ cũ.
- API: `npx tsc --noEmit` 0 lỗi; `tests/accounting-tasks-http.test.ts` 9/9 trên database dựng từ migration.
- Thử bằng trình duyệt trên bản chạy ở máy, đăng nhập vai kế toán: ghi một khoản chi tiền mặt, mở hồ sơ, đọc bốn tab; trên màn không còn chữ "SUPER_ADMIN".

## 7. Chưa làm

- Nhãn "Số dư ACB sau giao dịch": giữ nguyên. Hiện mọi tài khoản đều là ACB, và nhãn này nằm trong ảnh và lời của hướng dẫn bằng hình; đổi thì phải chụp lại hướng dẫn.
- Lời trong video hướng dẫn "Thêm tài khoản kế toán" còn chữ "SUPER_ADMIN" vì chữ đó nằm trong video đã quay; phải quay lại video mới đổi được.
- Lỗi do API trả về (ví dụ khi bấm vào việc không có quyền) có câu còn ghi "SUPER_ADMIN".
- Ảnh trong hướng dẫn bằng hình là ảnh cũ, một số ảnh còn chữ cũ.
- Chưa thử trên bản thật sau khi triển khai phần cần ghi dữ liệu (chỉ xem).

## 8. Commit

Ghi ở cuối báo cáo gửi chủ (API trước, web sau).

## 9. Tự nghiệm thu

Được trên bản chạy ở máy. Trên bản thật chỉ kiểm phần xem.
