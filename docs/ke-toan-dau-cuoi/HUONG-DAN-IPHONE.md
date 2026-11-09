# Người dùng iPhone: dùng FieldPulse thế nào khi chưa có tài khoản Apple

Ngày 09/11/2026. Trả lời câu hỏi của chủ: "chưa có tài khoản Apple để build app iOS, user xài iPhone muốn dùng app thì sao? muốn chụp hóa đơn chứng từ up lên thì làm sao?"

## Trả lời ngắn

| Ai dùng iPhone | Dùng được ngay hôm nay? | Bằng cách nào |
| --- | --- | --- |
| Kế toán, chủ, quản trị | **Có** | Web trên Safari, thêm vào màn hình chính. Ghi thu chi, chụp chứng từ, nộp tiền mặt, xem biến động ACB. |
| Nhân viên hiện trường (chấm công, GPS, check-in ảnh) | **Chưa** | Cần app iOS. App iOS cần tài khoản Apple Developer (99 USD/năm). Web không thay được việc ghi GPS khi khóa máy. |

## 1. Kế toán và chủ: dùng web trên iPhone (làm được ngay)

1. Mở **Safari**, vào `https://fieldpulse-baolong.vercel.app`, đăng nhập như trên máy tính.
2. Bấm nút **Chia sẻ** (ô vuông có mũi tên) → **Thêm vào Màn hình chính** → **Thêm**. Biểu tượng FieldPulse hiện trên màn hình, mở lên như một app.
3. Ghi khoản thu chi: **Kế toán › Thu chi › Ghi nhanh**. Bán hàng theo cân thì bấm **"+ Ghi theo hàng hóa"**, ghi số kg và đơn giá, số tiền tự tính.
4. Chụp chứng từ: trong ô Chứng từ bấm **"Chụp chứng từ"**, camera sau mở ra. Chụp xong ảnh tự thu nhỏ dưới 2 MB và đổi sang JPG (ảnh HEIC của iPhone cũng được) rồi mới gửi.
5. Nộp tiền mặt vào tài khoản: **Thu chi › Tiền mặt theo sổ › Nộp tiền mặt vào tài khoản**.

Lưu ý: ở một số đời iOS, khi mở từ biểu tượng trên màn hình chính, camera có thể hiện màn đen sau khi chuyển qua app khác rồi quay lại. Gặp vậy thì đóng hẳn rồi mở lại, hoặc mở bằng Safari thường. Chưa thử trên iPhone thật; đã thử trên trình duyệt máy tính với cỡ màn hình điện thoại.

## 2. Nhân viên hiện trường: cần app iOS

App chấm công dùng GPS chạy nền (khi khóa máy), chấm công và check-in ảnh có vị trí. Trên iPhone, những việc này chỉ app cài đặt làm được, web không làm được. Muốn cài app lên iPhone của nhân viên thì Apple bắt buộc có tài khoản **Apple Developer Program**.

### Chọn loại tài khoản

| | Cá nhân | Công ty (khuyên dùng) |
| --- | --- | --- |
| Phí | 99 USD/năm | 99 USD/năm |
| Giấy tờ | Apple ID có bảo mật 2 lớp, thẻ thanh toán | Thêm mã **D-U-N-S** của công ty (miễn phí, đăng ký qua Dun & Bradstreet, thường 1–30 ngày) |
| Thời gian duyệt | Thường trong ngày | Vài ngày đến khoảng 2 tuần |
| Tên hiện trên app | Tên người đăng ký | Tên công ty |
| Thêm người cùng quản lý, thử nội bộ | Chỉ một người | Nhiều người |

Khuyên dùng loại **Công ty**: app là của công ty, cần thêm nhiều người, và đổi từ cá nhân sang công ty về sau phải làm việc với Apple. Cần gấp thì đăng ký cá nhân trước để có app sớm.

### Sau khi có tài khoản, việc của chủ (một lần)

1. Đăng ký xong, gửi tôi **tên tài khoản** (Team ID), **không gửi mật khẩu**.
2. Khi tôi chạy lệnh build iOS, chủ tự gõ đăng nhập Apple vào ô ẩn trong terminal. Hoặc chủ tạo **App Store Connect API key** và tự dán vào EAS.
3. Tôi build app iOS (cùng code với Android), đưa lên **TestFlight** và gửi link mời.
4. Nhân viên cài app **TestFlight** từ App Store, bấm link mời, cài FieldPulse.

Bản TestFlight dùng được 90 ngày, sau đó tôi build bản mới. Muốn lâu dài thì đưa lên App Store ở chế độ không công khai (chỉ ai có link mới cài được). Cách này cần Apple duyệt.

### Việc tôi sẽ làm khi có tài khoản

- Thêm cấu hình build iOS vào `apps/mobile/eas.json`. Hiện chỉ có Android.
- Thêm cấu hình thông báo đẩy cho iPhone.
- Thử trên iPhone thật trước khi báo xong.

Lời văn xin quyền camera, vị trí và vị trí nền trong `app.config.js` đã có sẵn.

## Nguồn (đọc ngày 09/11/2026)

- [Apple Developer Program: phí, cá nhân hay công ty, D-U-N-S (Adalo)](https://studio.adalo.com/blog/apple-developer-program-guide)
- [Đăng ký Apple Developer từng bước, 2026 (webtonative)](https://www.webtonative.com/blog/apple-developer-program-enrollment)
- [Cá nhân hay công ty (Choicely)](https://www.choicely.com/blog/individual-vs-organization-developer-account)
- [Giới hạn của web app trên iOS (MagicBell)](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
- [Lỗi camera trong web app trên màn hình chính iOS (WebKit bug 202884)](https://bugs.webkit.org/show_bug.cgi?id=202884)
