# Lưu chứng từ lên Google Drive của công ty — báo cáo (09/11/2026)

Chủ hỏi "kho lưu trữ ở đâu?" và muốn SUPER_ADMIN có một chỗ đăng nhập Google để thêm Drive của công ty làm bộ nhớ online. Việc này đã xong. Từ nay chứng từ không còn phải nằm trong database (database có dung lượng giới hạn).

## 1. Đã làm gì trên giao diện thật

Trong **Kế toán › Thiết lập** có thêm thẻ **Lưu trữ chứng từ** (chỉ SUPER_ADMIN thấy):
- Ghi rõ chứng từ đang nằm ở đâu: database hay Google Drive, kèm tài khoản Google nào. Có đếm số tệp ở mỗi nơi.
- Nút **Kết nối Google Drive**: đăng nhập Google, bấm Cho phép, quay về đúng chỗ này với dòng "Đã kết nối".
- Nút **Chuyển … tệp cũ lên Drive**: chuyển dần các tệp đang ở database.
- Nút **Ngắt kết nối**: có một bước xác nhận bằng chữ dễ hiểu.
- Khi máy chủ chưa bật Google, ghi đúng tên các biến IT phải thêm trên Render.

Ảnh chụp trên bản thử (Google giả): `docs/storage-drive/giai-doan-1/01…06`.

## 2. Người dùng thao tác thế nào

- **Chủ:** làm một lần theo `docs/storage-drive/HUONG-DAN-GOOGLE.md` (tạo ứng dụng Google, dán 3 biến vào Render). Sau đó bấm Kết nối Google Drive và bấm Cho phép.
- **Kế toán và nhân viên:** không thay đổi gì. Tải chứng từ như cũ trên web hay điện thoại, và tệp tự lên Drive vào thư mục `FieldPulse - Chứng từ kế toán/<năm>/<tháng>`.

## 3. Giảm được bao nhiêu bước

Kế toán không thêm bước nào. Chủ không phải tự sao lưu chứng từ ra Drive: hệ thống tự đưa lên.

## 4. API và database xử lý ra sao

- **Database:** migration `20261121090000_storage_google_drive` chỉ thêm, không sửa dữ liệu cũ.
  - Bảng `StorageConnection` có RLS; mỗi công ty chỉ có một kết nối đang chạy.
  - Quyền Google được **mã hóa** trước khi lưu, không lưu dạng chữ thường.
  - Bảng tệp có thêm các cột `storage`, `externalId`, `byteSize`. Tệp trên Drive thì database chỉ giữ mã tệp.
- **Quyền:** chỉ `drive.file`, tức hệ thống chỉ thấy các tệp do chính nó tạo, không đọc phần còn lại của Drive. Tệp không bao giờ để công khai: muốn mở phải qua đúng kiểm tra quyền của Tracking.
- **Chống mất tệp và sai tệp:**
  - Drive lỗi thì tệp vẫn lưu vào database và mục Lưu trữ báo lỗi.
  - Chỉ dùng bản trên Drive khi mã MD5 của Google khớp tệp gốc.
  - Khi chuyển tệp cũ, bản trong database chỉ bị xóa sau khi bản trên Drive đã kiểm khớp.
  - Mỗi lần mở tệp từ Drive đều so mã SHA-256 lúc tải lên. Tệp bị sửa trên Drive thì bị từ chối (409), không mở như chứng từ gốc.
  - Tệp bị xóa trên Drive thì báo rõ, kèm cách khôi phục từ Thùng rác.
- **Chống ghi hai lần:**
  - Cùng một tệp tải hai lần, kể cả cùng lúc, chỉ giữ một bản.
  - Hai lần bấm "Chuyển tệp cũ" cùng lúc thì mỗi tệp chỉ chuyển một lần.
  - Hai lần quay về từ Google cùng lúc thì vẫn chỉ có một kết nối.
- **Chỉ một tài khoản Google:** khi đã có chứng từ trên Drive, không cho nối tài khoản Google khác (với quyền `drive.file`, tài khoản khác không mở được tệp cũ).
- **Không giữ kết nối khi chờ Google:** tệp được tải lên Drive *trước* giao dịch database ngắn, nên hồ sơ và kết nối database không bị giữ trong lúc chờ Google.
- **Nhật ký:** kết nối, ngắt và chuyển tệp đều ghi vào nhật ký hệ thống.
- **Lỗi cũ sửa kèm:** hàm ghi log lỗi bất ngờ tự văng khi gặp lỗi thường (không phải lỗi database), làm sập tiến trình API. Đã tái hiện trên commit gốc 44d8c0eb và có test.

## 5. Web và mobile đã liên thông chưa

App điện thoại tải và mở chứng từ qua cùng API, nên không phải sửa app hay ra OTA. Chưa thử trên điện thoại với Drive thật.

## 6. Test nào đạt

| Phần | Lệnh | Kết quả |
| --- | --- | --- |
| API | `npx tsc --noEmit -p .` | đạt |
| API | `tests/storage-drive-http.test.ts` (Postgres thật dựng bằng `migrate deploy`, Google giả) | 18/18 |
| API | 16 bộ HTTP cùng khu vực (chứng từ, kho tài liệu, bộ hồ sơ, hợp đồng, ứng lương, log lỗi…) | đều đạt |
| Web | `npx tsc`, `tests/drive-storage.test.ts` | đạt, 6/6 |
| Web | `npm run test:all`, `npm run build` | 88/88, đạt |
| Kế toán ảo | `scripts/ui-checks/run-accountant-bot.cjs` | 13/13 (chạy lại sau khi sửa) |
| Trình duyệt | bản thử với Google giả | đạt: kết nối → quay về "Đã kết nối" → chuyển tệp cũ → mở tệp đúng 1200 byte → ngắt |

Có một lượt soát độc lập (fp-money-guard) cho bản đầu `5cbf01a0`, tìm ra 2 lỗi nặng và 2 lỗi vừa. Tất cả đã sửa trong `5614e1fe` trước khi phát hành:
- nối tài khoản Google khác thì mất quyền mở tệp cũ;
- chuyển tệp cũ không kiểm bản trên Drive;
- tải lên Drive nằm trong giao dịch database;
- chuyển tệp nạp cả lô vào bộ nhớ.

## 7. Phần nào chưa chạy

- **Chưa nối Google thật.** Chủ cần làm Phần 1–2 của `HUONG-DAN-GOOGLE.md` (Google Cloud và Render). Đến lúc đó mục Lưu trữ ghi "Máy chủ chưa bật kết nối Google Drive", và chứng từ vẫn lưu trong database như trước.
- Chưa thử với Google thật: mới thử với Google giả, giả lập đúng các lệnh Drive mà hệ thống dùng.
- Phiên kết nối chỉ dùng được một lần và hết hạn sau 10 phút, nhưng chưa gắn với trình duyệt (rủi ro thấp: cần lấy được đường dẫn của chủ trong 10 phút đó).

## 8. Commit

- `5cbf01a0` API.
- `5614e1fe` API sửa theo lượt soát. Render báo **Deploy live for 5614e1f**. Production có migration `20261121090000`, bảng có RLS, đủ 6 cột mới. Đường quay về `/api/v1/storage/google/callback` trả 302 đúng.
- `572b439c` web. Vercel production **READY** (`tracking-k7gr1f03j`).

## 9. Đã tự nghiệm thu được chưa

Đã nghiệm thu được mọi thứ chạy được mà không cần Google thật. Phần còn lại là chủ bật Google rồi bấm Kết nối.

## Rủi ro còn lại và cách quay lại

- **Sao lưu:** sau khi chuyển tệp lên Drive, bản sao lưu database không còn chứa nội dung chứng từ; bản chính nằm trên Drive. Nên dùng **tài khoản Google của công ty**, không dùng Gmail cá nhân.
- **Không xóa tệp trong thư mục chứng từ trên Drive.** Có xóa nhầm thì khôi phục từ Thùng rác trong 30 ngày.
- **Quay lại:**
  - Web: `npx vercel@latest promote <bản trước> --yes`.
  - API: deploy lại `8251dc4` trên Render.
  - Migration chỉ thêm nên code cũ vẫn chạy. Riêng tệp **đã lên Drive** thì code cũ không mở được, cho tới khi deploy lại bản mới; dữ liệu không mất.
