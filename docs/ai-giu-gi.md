# Ai giữ gì

Trang này ghi ai đứng tên từng dịch vụ hệ thống đang dùng, ai thay khi người đó vắng, và giấy tờ khôi phục cất ở đâu. Chủ điền và sửa. Tệp nằm trong kho mã nên mọi lần sửa đi qua PR do chủ gộp.

**Không ghi ở đây:** mật khẩu, khoá, mã đăng nhập, mã khôi phục, số thẻ. Chỉ ghi tên người và nơi cất, ví dụ "két văn phòng, bìa xanh" hay "trình quản lý mật khẩu của chủ".

Ô trống là chưa ai điền. Cột "Ghi chú" chỉ chép điều mã hay tài liệu trong kho ghi rõ.

| Dịch vụ | Dùng làm gì | Ai đứng tên | Người dự phòng | Giấy tờ, cách khôi phục cất ở đâu | Ghi chú |
|---|---|---|---|---|---|
| Supabase | Cơ sở dữ liệu Postgres của máy chủ API | | | | Địa chỉ nằm trong `apps/api-server/.env`, không có trong kho |
| Render | Chạy máy chủ API | | | | Dịch vụ `tracking-api` (`render.yaml`). Tự triển khai đang tắt: đưa bản mới bằng nút Manual Deploy |
| Vercel | Chạy trang web quản lý | | | | Địa chỉ `fieldpulse-baolong.vercel.app`. Tự triển khai khi đẩy lên `main` |
| Expo (EAS) | Dựng app điện thoại, cập nhật qua mạng (OTA) | | | | Mã dự án EAS ghi trong `apps/mobile/app.config.js` |
| Firebase | Gửi thông báo đẩy tới app Android | | | | Tệp cấu hình `apps/mobile/google-services.json` không đưa vào kho |
| SePay | Nhận biến động tài khoản ngân hàng | | | | Nối ở phần Kế toán, mục ngân hàng |
| Google Drive | Lưu chứng từ kế toán | | | | Chủ (SUPER_ADMIN) nối ở Kế toán › Thiết lập › Lưu trữ |
| ACB | Tài khoản ngân hàng của công ty | | | | Tài liệu kế toán ghi: tiền công ty đang đi qua tài khoản ACB đứng tên cá nhân |
| Tên miền | Trang web công ty | | | | Bài kiểm của phần website nhắc tên miền `baolongscrap.vn` |
| GitHub | Kho mã `tracking` | | | | Kho nằm dưới tài khoản `ferbdev-byte` |

## Khi đổi người

- Người đứng tên nghỉ việc: chuyển quyền sở hữu sang người khác trước ngày nghỉ, rồi sửa dòng ở đây.
- Mất quyền vào một dịch vụ: người dự phòng vào trước, rồi tìm giấy tờ theo cột thứ năm.
