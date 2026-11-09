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

### Chủ đã chọn: tài khoản cá nhân (09/11/2026)

Phí 99 USD/năm, bằng loại công ty. Không cần mã D-U-N-S nên làm được ngay.

Cần biết trước khi đăng ký:
- Trên TestFlight và App Store, app hiện **họ tên thật của người đứng tên**, không hiện tên công ty. Nên để chủ đứng tên.
- Chỉ người đứng tên quản lý chứng chỉ và tài khoản. Người được mời vào App Store Connect chỉ dùng được App Store Connect.
- Muốn đổi sang tài khoản công ty về sau thì gửi yêu cầu cho Apple; app được giữ nguyên. Khi đó cần mã D-U-N-S, và Apple có thể xử lý vài tuần.

### Bước 1: chủ tự đăng ký (khoảng 30 phút)

Tôi không đăng ký hay trả phí thay được: đây là tạo tài khoản và thanh toán.

1. Bật **xác thực hai yếu tố** cho Apple ID của chủ: Cài đặt › tên của bạn › Đăng nhập & Bảo mật.
2. Vào `https://developer.apple.com/programs/enroll/` hoặc mở app **Apple Developer** trên iPhone. Đăng nhập Apple ID, chọn loại **Individual** (cá nhân).
3. Điền họ tên đúng như giấy tờ, địa chỉ, số điện thoại. Đồng ý điều khoản, rồi trả phí bằng thẻ.
4. Chờ email **"Welcome to the Apple Developer Program"**.

### Bước 2: sau khi có tài khoản, việc của chủ (một lần)

1. Gửi tôi **Team ID** (10 ký tự, ở developer.apple.com › Account › Membership details). **Không gửi mật khẩu.**
2. Khi tôi chạy lệnh build iOS, chủ tự đăng nhập Apple ID vào ô ẩn trong terminal. Mã xác thực hai yếu tố sẽ về iPhone của chủ.
3. Thêm app iOS vào dự án Firebase `fieldpulse-bao-long` để nút "Đăng nhập Google" chạy trên iPhone. Tôi hướng dẫn từng bước khi tới lúc. File tải về gửi qua EAS, không đưa vào mã nguồn.

### Bước 3: cài app cho nhân viên

| | TestFlight bằng link công khai (khuyên dùng) | Cài thẳng (ad hoc) |
| --- | --- | --- |
| Nhân viên làm gì | Cài app **TestFlight** từ App Store, bấm link mời, cài FieldPulse | Mở link đăng ký máy, chờ tôi build lại, mở link cài, rồi bật **Chế độ nhà phát triển** (Cài đặt › Quyền riêng tư & Bảo mật) |
| Apple duyệt | Có, cho bản thử đầu tiên | Không |
| Giới hạn | Tối đa 10.000 người. Mỗi bản dùng 90 ngày, tôi build bản mới trước khi hết hạn | Tối đa 100 iPhone mỗi năm. Thêm máy mới thì phải build lại |
| Hợp khi | Từ vài người trở lên, có người vào người ra | Một hai máy cần gấp, trước khi Apple duyệt xong |

Lý do không dùng nhóm thử nội bộ của TestFlight: với tài khoản cá nhân, người thử nội bộ phải là người dùng App Store Connect có vai trò như Developer hay Marketing. Như vậy nhân viên sẽ vào được trang quản lý app.

Bản sửa nhỏ vẫn tới iPhone qua cập nhật trong app, giống Android hiện nay. Chỉ phải build lại khi bản TestFlight sắp hết 90 ngày hoặc khi thêm phần native.

Khi duyệt bản thử, Apple có thể hỏi vì sao app dùng vị trí lúc khóa máy. Tôi soạn sẵn câu trả lời: vị trí chỉ để chấm công và ghi lộ trình trong giờ làm, nhân viên được báo trước.

### Việc tôi sẽ làm khi có tài khoản

- Thêm phần iOS vào `apps/mobile/eas.json`. Hiện chỉ có Android.
- Đăng ký mã app iOS `com.tracking.mobile` với Apple. Nếu mã này đã có người dùng thì đổi mã riêng cho iOS; Android giữ nguyên.
- Cấu hình đăng nhập Google cho iPhone. Hiện chưa có, và build iOS sẽ thiếu phần này nếu bỏ qua.
- Thông báo đẩy: khi build, EAS tạo khóa APNs. App đã gửi thông báo qua Expo nên server không phải sửa.
- Thử trên iPhone thật (máy của chủ hoặc một nhân viên) trước khi báo xong.

Lời xin quyền camera, vị trí, vị trí nền và Face ID trong `app.config.js` đã có sẵn.

## Nguồn (đọc ngày 09/11/2026)

- [Apple Developer Program: phí, cá nhân hay công ty, D-U-N-S (Adalo)](https://studio.adalo.com/blog/apple-developer-program-guide)
- [Đăng ký Apple Developer từng bước, 2026 (webtonative)](https://www.webtonative.com/blog/apple-developer-program-enrollment)
- [Cá nhân hay công ty (Choicely)](https://www.choicely.com/blog/individual-vs-organization-developer-account)
- [Giới hạn của web app trên iOS (MagicBell)](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
- [Lỗi camera trong web app trên màn hình chính iOS (WebKit bug 202884)](https://bugs.webkit.org/show_bug.cgi?id=202884)
- [Thêm người thử nội bộ, tài khoản cá nhân và App Store Connect (Apple)](https://www.developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers)
- [Cài thẳng (ad hoc) bằng EAS, giới hạn 100 máy (Expo)](https://docs.expo.dev/build/internal-distribution/)
- [Chế độ nhà phát triển trên iOS 16 trở lên (Expo)](https://docs.expo.dev/guides/ios-developer-mode/)
- [Đổi tài khoản cá nhân sang công ty (Median)](https://median.co/blog/how-to-change-your-apple-developer-account-from-individual-to-organization)
