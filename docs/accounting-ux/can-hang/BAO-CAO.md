# Kế toán nội bộ: căn thẳng hàng các ô, nút và bảng (09/11/2026)

Chủ báo: "trong phần kế toán nội bộ có rất nhiều mục chưa thẳng hàng". Ảnh chụp kèm theo là ba chỗ: bảng Ứng lương, ô Tháng cạnh nút Tải lại, hàng lọc ở Giấy tờ.

## 1. Đã làm gì
Đo mọi trang Kế toán bằng script `scripts/ui-checks/align-audit.cjs`. Script mở trang trên web thử, rồi đo chiều cao và vị trí từng ô, từng nút trên cùng một hàng và từng dòng bảng có ô nhập. Tổng cộng 41 màn, gồm cả các form mở bằng nút, đo bằng tài khoản chủ và tài khoản kế toán.

**Trước khi sửa: 129 chỗ lệch.** Gom lại còn 5 nguyên nhân, sửa tại gốc:

| Nguyên nhân | Sửa |
| --- | --- |
| Ô trong bảng căn lên trên, còn nút và ô nhập nằm giữa hàng, nên chữ và số cao hơn nút từ 5 đến 35px | Mọi ô bảng Kế toán căn giữa hàng (`vertical-align: middle`) |
| Ô "Tháng" đặt cứng 36px, nút "Tải lại" cỡ nhỏ 32px, đứng cạnh ô 40px | Bỏ chiều cao đặt cứng, nút cùng cỡ 40px, hàng căn theo đáy ô |
| Ô "Đối tác" nằm trong lớp bọc riêng nên thiếu khoảng cách 4px dưới nhãn, cao hơn các ô bên cạnh | Thêm khoảng cách 4px như các ô khác |
| Nhóm nút có ô kèm nhãn (Kỳ sao kê ở trang Sao kê, chân phần Ứng lương) căn theo giữa cả khối nhãn | Nhóm nào có nhãn thì căn theo đáy ô |
| Ô số tiền cỡ lớn cao 44px, đứng cạnh ô ngày 40px | Ô số tiền cao 40px như các ô khác, vẫn giữ chữ to |

**Sau khi sửa: 0 chỗ lệch trên cả 41 màn.**

Ảnh sau khi sửa:
- [bảng Ứng lương và ô ghi chú](01-ung-luong-bang-va-ghi-chu.jpg)
- [Tháng và Tải lại](02-ung-luong-thang-va-tai-lai.jpg)
- [hàng lọc Giấy tờ](03-giay-to-hang-loc.jpg)
- [Thu chi](04-thu-chi-thang-tim-va-bang.jpg)

## 2–3. Người dùng thao tác thế nào, giảm bao nhiêu bước
Thao tác không đổi; chỉ đổi cách xếp trên màn hình. Nhãn ô ghi chú ứng lương rút gọn lại: "Ghi chú (không bắt buộc, nhân viên không thấy)". Ô tìm ở Thu chi hẹp hơn một chút (260px), để cả hàng Tháng, Tìm, Tải lại nằm trên một dòng ở màn 1366px.

## 4–5. API, database, mobile
Không đổi. Chỉ sửa web: `accounting-calm.css`, `AccountingWorkspace.tsx`, `SalaryAdvancePanel.tsx`.

## 6. Test
- `npx tsc --noEmit`: đạt.
- `npm run test:all`: 87/87.
- `npm test`: exit 0.
- `npm run build`: đạt.
- Script đo: 0 chỗ lệch, trước đó 129.

## 7. Chưa kiểm
- Màn hẹp (điện thoại hoặc máy tính bảng) chưa đo, vì script chạy ở độ rộng 1366px. Màn hẹp thì các ô tự xuống dòng.
- Form "Thêm chi tiết cho tệp sắp tải" không mở được bằng script, nhưng hàng ô của form này đã được đo ở lần đầu (lệch 4px) và cùng nguyên nhân đã sửa.

## 8–9. Commit và phát hành
Xem commit `fix(web): Kế toán …` trên `main`. Chỉ có web, Vercel tự deploy. Quay lại: promote bản Vercel trước.
