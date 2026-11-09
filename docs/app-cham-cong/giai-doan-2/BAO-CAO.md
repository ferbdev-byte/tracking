# App chấm công — giai đoạn 2: hướng B "Bạc hà tươi"

Ngày 09/11/2026. Chủ yêu cầu làm lại toàn bộ giao diện app, trẻ trung, nhiều hiệu ứng, không cần theo web. Thiết kế vẽ trước trên Claude Design (`designs/fieldpulse-app-tre-trung/`, 3 hướng), chủ chọn **B · Bạc hà tươi**, rồi làm vào app.

## 1. Đã làm gì trên giao diện thật
- **Toàn app:** nền bạc hà sáng, thẻ trắng bo 24, màu chính xanh mòng két đậm, font Plus Jakarta Sans. Không dùng màu cam.
- **Hôm nay:** lời chào hai dòng đổi theo trạng thái ca. Thẻ chấm công có vòng ngày 07:30 → 17:30, có hiện giờ nghỉ trưa, đồng hồ nằm giữa vòng. Vào ca bằng **trượt để vào ca**. Lối tắt là các viên cuộn ngang.
- **Ca làm:** thẻ xanh đậm, radar lan từ góc khi đang trong ca. Có thanh ngày 07:30 → 17:30 lớn dần tới giờ hiện tại, ô GPS và độ chính xác.
- **Lương:** thanh tab trắng, tab đang chọn tô xanh. Phiếu mới nhất là thẻ xanh, **số tiền ẩn "•••••• ₫" tới khi bấm nút mắt**. Thẻ có công thực tế, trạng thái và nút "Xem chi tiết phiếu". Các tháng cũ là dòng ngắn dưới mục "Các tháng trước".
- **Tôi:** ảnh đại diện trong vòng nét đứt xoay chậm. Đã sửa lỗi chủ thấy: các dòng bị căn giữa, nay căn trái lại. Dòng vân tay dùng cùng ô tròn icon như các dòng khác.
- **Đăng nhập:** chữ tối trên nền bạc hà, ba khối màu trôi chậm.
- **Thanh tab:** icon nhảy nhẹ và có chấm dưới tab đang chọn.

## 2. Người dùng thao tác thế nào
Giống hệt trước, chỉ khác hai chỗ:
- vào ca bằng cách kéo nút sang phải; trình đọc màn hình vẫn có nút "Bắt đầu ca";
- muốn xem số tiền lương thì bấm nút mắt.

## 3. Số bước
Không đổi, trừ một chạm thêm để xem số tiền (cố ý, để người đứng cạnh không nhìn thấy lương).

## 4. API và database
Không đổi. Chỉ đổi app, không có migration.

## 5. Web và mobile
Không đổi web. App phát hành qua OTA.

## 6. Test đạt
- `npx tsc --noEmit`: sạch.
- `node tests/*.cjs`: 33/34 đạt. Riêng `mobile-assign-inbox` là lỗi cũ, phụ thuộc ngày, đã lỗi trên commit gốc.
- `npx tsx tests/*.ts`: 11 đạt. 7 file cũ không nạp được dưới tsx, giống commit gốc.
- Các test đã sửa theo thiết kế mới:
  - `mobile-design` (màu, độ tương phản 64 cặp, font, bo góc);
  - `mobile-pay` (số tiền ẩn, các tháng cũ không hiện tiền);
  - `shell-profile` và `mobile-presentation`.

## 7. Chưa chạy / chưa thử
- Chưa thử trên điện thoại thật, chỉ thử trên emulator (bản dev-client, API thử cục bộ, tài khoản nv01).
- Đồng hồ ca trên emulator đứng ở 00:00 vì dữ liệu thử ghi giờ vào ca 08:05, mà máy lúc thử mới 06:4x.

## 8. Commit
- main `cdc3c2cc`, cùng `71b8b598` (bản theo web trước đó, đã được thay).
- OTA nhóm `1b0cfda4-789f-497b-86c0-7aa1311ff061`, kênh production, runtime 1.0.6.
- Quay lại bản trước:
  ```
  npx eas-cli update:republish --group db7e7e43-59b7-42a3-b130-df9b9c51997b --destination-branch production
  ```

## 9. Tự nghiệm thu
Đạt trên emulator, ở hai cỡ màn 411dp và 360dp. Ảnh chụp trong thư mục này:
- `00`…`08`: các màn ở cỡ thường;
- `09`, `10`: các màn ở cỡ 360dp.

Điện thoại đang cài APK 1.0.6 sẽ nhận bản mới khi mở app lần sau, có thể phải mở hai lần.
