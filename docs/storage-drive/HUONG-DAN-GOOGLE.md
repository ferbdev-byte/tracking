# Bật lưu chứng từ lên Google Drive của công ty

Làm **một lần**, khoảng 15 phút. Ai làm: chủ (hoặc IT) đăng nhập bằng **tài khoản Google của công ty**, tức tài khoản sẽ chứa chứng từ.

Sau khi xong, ảnh hóa đơn, biên nhận, hợp đồng mà kế toán tải lên (trên web hay điện thoại) sẽ tự lưu vào thư mục **"FieldPulse - Chứng từ kế toán"** trên Drive đó. Thư mục chia sẵn theo năm và tháng.

Hệ thống chỉ có quyền `drive.file`: nó chỉ thấy các tệp do chính nó tạo, không đọc được phần còn lại của Drive.

## Phần 1. Tạo "ứng dụng Google" (Google Cloud Console)

1. Mở https://console.cloud.google.com và đăng nhập bằng tài khoản Google của công ty.
2. Ở thanh trên cùng, bấm chọn dự án rồi chọn **New project**. Đặt tên `FieldPulse Drive`, rồi bấm **Create**.
3. Vào menu **APIs & Services › Library**. Tìm **Google Drive API** và bấm **Enable**.
4. Vào menu **Google Auth Platform** (tên cũ: OAuth consent screen) và bấm **Get started**:
   - App name: `FieldPulse`. User support email: email công ty.
   - Audience: **External**. Nếu công ty dùng Google Workspace và mọi người cùng tên miền thì chọn **Internal**.
   - Contact email: email công ty. Đồng ý điều khoản, rồi bấm **Create**.
5. Vào **Audience** và bấm **Publish app**, để trạng thái thành **In production**.
   - Bắt buộc làm bước này. Nếu để "Testing", Google tự cắt quyền sau 7 ngày và chứng từ sẽ quay về lưu trong database.
   - Quyền `drive.file` không thuộc loại "nhạy cảm", nên thường không phải chờ Google duyệt lâu.
6. Vào **Data access** và bấm **Add or remove scopes**. Chọn `.../auth/drive.file`, `openid` và `.../auth/userinfo.email`, rồi bấm **Update** và **Save**.
7. Vào **Clients** và bấm **Create client**:
   - Application type: **Web application**. Name: `FieldPulse API`.
   - Mục **Authorized redirect URIs**, bấm **Add URI** rồi dán đúng dòng này:
     `https://tracking-ih70.onrender.com/api/v1/storage/google/callback`
   - Bấm **Create**. Google hiện **Client ID** và **Client secret**. Để cửa sổ đó mở cho Phần 2.
   - Không gửi hai mã này qua chat hay Zalo.

## Phần 2. Dán vào Render (máy chủ API)

1. Mở https://dashboard.render.com và chọn dịch vụ **tracking**, rồi vào **Environment**.
2. Bấm **Add Environment Variable** và thêm từng dòng:

   | Key | Value |
   | --- | --- |
   | `GOOGLE_OAUTH_CLIENT_ID` | Client ID vừa nhận |
   | `GOOGLE_OAUTH_CLIENT_SECRET` | Client secret vừa nhận |
   | `GOOGLE_OAUTH_REDIRECT_URI` | `https://tracking-ih70.onrender.com/api/v1/storage/google/callback` |
   | `BANK_SECRETS_KEY` | **Chỉ thêm nếu chưa có.** Mã ngẫu nhiên 32 byte dạng base64; xem cách tạo bên dưới. Đã có thì **không đổi**, vì đổi sẽ làm hỏng các kết nối đã lưu. |

   Cách tạo `BANK_SECRETS_KEY` trên máy, rồi dán kết quả vào ô Value (không gửi cho ai):

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

3. Bấm **Save, rebuild and deploy**. Chờ khoảng 3 phút đến khi Events báo **Deploy live**.

## Phần 3. Kết nối (1 phút)

1. Đăng nhập web bằng tài khoản SUPER_ADMIN, vào **Kế toán › Thiết lập**, rồi kéo xuống mục **Lưu trữ chứng từ**.
   - Nếu mục này còn báo thiếu cấu hình, nó ghi rõ tên biến còn thiếu trên Render.
2. Bấm **Kết nối Google Drive**. Chọn đúng tài khoản Google của công ty và bấm **Cho phép**.
3. Trang quay lại và báo "Đã kết nối Google Drive". Từ giờ tệp mới tự lên Drive.
4. Nếu đã có tệp cũ trong database, bấm **Chuyển … tệp cũ lên Drive**.

## Lưu ý

- **Không xóa tệp trong thư mục "FieldPulse - Chứng từ kế toán" trên Drive.** Hệ thống mở chứng từ từ chính các tệp đó.
  - Lỡ xóa thì khôi phục từ Thùng rác của Drive trong vòng 30 ngày.
  - Đổi tên hay chuyển thư mục thì không sao.
- Khi Google tạm lỗi, tệp vẫn được giữ trong database, không mất. Mục Lưu trữ sẽ hiện lỗi; khi Drive chạy lại, bấm Chuyển tệp cũ.
- **Ngắt kết nối**: tệp mới lưu lại vào database. Tệp đã ở trên Drive chỉ mở được khi kết nối lại **đúng tài khoản Google cũ**.
- Mỗi lần kết nối hay ngắt đều được ghi vào nhật ký (ai, lúc nào, tài khoản Google nào).
