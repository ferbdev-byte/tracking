# Làm lại giao diện app mobile theo taste-skill — đợt 1 (06/11/2026)

Yêu cầu của chủ: giữ màu web đang dùng (Calm, xanh navy), bỏ màu cam, làm lại hết giao diện app cho hiện đại, dễ dùng, có chuyển động thật nhưng nhẹ và không chậm; tạo lại biểu tượng app; không viết lại app bằng ngôn ngữ khác.

Ảnh "trước" dựng từ commit gốc `90dd7102`, ảnh "sau" dựng từ commit `f60628c3`, cùng một bộ dữ liệu mẫu. Đây là **bản xem trước trên trình duyệt (react-native-web)**, không phải ảnh chụp trên điện thoại.

> **Cập nhật cùng ngày (đợt 1b):** các ô số liệu đã chuyển sang tô màu nhạt theo web. Xem mục "Đợt 1b" cuối báo cáo. Ảnh 02–11 dưới đây là bản trước đợt 1b, khi ô số liệu còn nền trắng.

| Trước | Sau |
|---|---|
| ![Hôm nay trước](01-hom-nay-truoc.png) | ![Hôm nay sau](02-hom-nay-sau.png) |
| ![Hôm nay cuộn xuống trước](03-hom-nay-cuon-truoc.png) | ![Hôm nay cuộn xuống sau](04-hom-nay-cuon-sau.png) |
| ![Kế toán trước](05-ke-toan-truoc.png) | ![Kế toán sau](06-ke-toan-sau.png) |
| (trước: 5 ô màu nằm sẵn trên đầu màn) | ![Bảng Ghi khoản](07-ghi-khoan-sau.png) |
| ![Ca làm trước](08-ca-lam-gps-truoc.png) | ![Ca làm sau](09-ca-lam-gps-sau.png) |
| ![Ngày công trước](10-ngay-cong-truoc.png) | ![Ngày công sau](11-ngay-cong-sau.png) |
| ![Biểu tượng trước](12-bieu-tuong-truoc.png) | ![Biểu tượng sau](13-bieu-tuong-sau.png) |

## 1. Đã làm gì trên giao diện

- **Màu:** chỉ dùng bảng màu của web. Navy `#1B2F5B` là màu nhấn duy nhất cho thao tác (nút chính, tab đang chọn, đường dẫn). Màu trạng thái (xanh lá, vàng, đỏ) chỉ dùng cho trạng thái thật và luôn nhỏ. Bỏ hết cam và các ô tô màu riêng của bản cũ. Từ đợt 1b, ô số liệu tô màu nhạt giống web, theo ý nghĩa của số.
- **Khung chung (mọi màn đổi theo):**
  - Thanh tiêu đề trắng có một đường kẻ mảnh như web (trước là dải navy bo góc). Thanh trạng thái điện thoại đổi sang chữ tối.
  - Thanh tab dưới: nền trắng, kẻ mảnh phía trên, không bóng đổ. Tab đang chọn có chữ navy và một viên nền nhạt sau biểu tượng; chữ tab 13px (trước 11px).
  - Nút chính navy cao 48px, chữ 16px. Thẻ trắng viền mảnh, bo 12px. Chip trạng thái bo 6px. Bảng chọn trượt từ dưới lên, bo 16px.
  - Chữ đọc 16px, nhãn 13px, không còn chữ dưới 13px trên các màn nghiệp vụ, không còn chữ IN HOA làm nhãn.
- **Hôm nay:** đầu màn trắng (lời chào, chuông, ảnh đại diện). Thẻ "Ca làm hôm nay" có vòng giờ làm nền sáng. Ô số liệu theo kiểu ô của web (đợt 1b: tô màu theo ý nghĩa). "Việc hôm nay" và "Nhịp hoạt động" dùng một kiểu hàng danh sách chung. Lối tắt có biểu tượng nét navy trong ô viền mảnh.
- **Kế toán:**
  - Trên cùng là số dư và số liệu tháng (đợt 1b: ô tô màu theo web, lưới 2 × 2).
  - Bên dưới là **một nút "Ghi khoản"**, bấm vào mở bảng chọn: Ghi khoản chi · Ghi khoản thu · Ứng lương · Ứng tiền công việc · Chụp chứng từ. Mỗi dòng có một câu gợi ý ngắn.
  - "Chứng từ còn thiếu" là danh sách hàng 56px.
- **Ca làm:** thanh tiêu đề trắng (chỉ đổi kiểu, không đổi logic). Khối GPS bỏ chữ in hoa.
- **Các màn khác:**
  - Thông báo: biểu tượng nét chung một kiểu.
  - Ngày công: ô số liệu theo kiểu web (đợt 1b). Trên lịch, ngày "Quên kết ca" giờ khác hẳn ngày "Nghỉ"; trước đây hai ô gần như trùng màu.
  - Tôi: nền trắng phía trên; dòng "Mã nhân viên: …" thay cho "MÃ: …".
  - Màn khóa vân tay: nền sáng.
  - Đăng nhập: bỏ chữ in hoa, thông báo "Đăng nhập thành công" có dấu tích tự vẽ.
- **Chuyển động (chỉ để trình bày, không chặn thao tác):**
  - Bấm: nút và thẻ thu về 98,5% trong 90 ms rồi trở lại, không nảy.
  - Đổi trạng thái: 150–300 ms, cùng một đường cong `cubic-bezier(.2,.8,.2,1)`.
  - Dấu hiệu "đang chạy": chấm đứng yên và một vòng lan ra rồi mờ dần mỗi 2,4 giây. Chỉ có khi ca đang chạy (Hôm nay) hoặc GPS đang có tín hiệu (Ca làm). Vòng tự dừng khi app chạy nền, khi màn không ở phía trước, hoặc khi máy bật giảm chuyển động.
  - Số tiền và số đếm lăn một lần tới giá trị thật (300 ms). Máy đọc màn hình luôn đọc số cuối cùng.
  - Dấu tích tự vẽ trong thông báo thành công.
  - Viên nền của tab giãn ra khi chọn. Bảng chọn trượt lên. Các khung chờ có nhịp sáng nhẹ.
  - Mọi chuyển động tắt khi máy bật "Giảm chuyển động".
- **Biểu tượng app:**
  - Chữ F trong ghim vị trí, màu trắng trên nền navy. Ảnh nền màn khởi động: ghim navy trên nền trong suốt.
  - Màu thông báo đổi từ cam sang navy.
  - Bộ ảnh tạo lại bằng `node scripts/generate-mobile-brand.cjs` (dùng Chrome chạy ẩn, không cần module ảnh).

## 2. Người dùng thao tác thế nào

- Nhân viên: mở app vào Hôm nay. Nút chính vẫn là "Bắt đầu ca" hoặc "Check-in ảnh" như cũ, vị trí và chữ không đổi.
- Kế toán: tab Kế toán, bấm **Ghi khoản**, chọn loại, rồi điền màn một trang như cũ. Bấm ra ngoài bảng, kéo bảng xuống hoặc bấm X để đóng.

## 3. Giảm được bao nhiêu bước

- **Không giảm bước ghi tiền.** Mỗi việc ghi giờ cần 2 chạm (Ghi khoản → chọn loại), trước đây chỉ 1 chạm vào ô. Đây là cách chủ yêu cầu: màn đầu gọn, số liệu lên trước, chỉ một nút chính. Nếu chủ muốn giữ 1 chạm cho việc dùng nhiều nhất (ví dụ "Ghi khoản chi"), có thể thêm một nút phụ sau.
- Thời gian chờ: lần thứ hai mở Kế toán trong cùng phiên, số liệu cũ hiện ngay và tự làm mới ngầm. Mở Kế toán ngay sau Hôm nay cũng có sẵn số liệu, vì Hôm nay đã tải trước số dư và số liệu tháng. **Chưa đo trên thiết bị.**

## 4. API và database

- Không đổi API, không đổi database, không có migration mới.
- Bộ nhớ đệm mới (`src/api/cacheFirst.ts`):
  - chỉ nằm trong bộ nhớ, tách theo từng người đăng nhập, **không ghi xuống máy**, nên số tiền của công ty không còn lại trên điện thoại khi tắt app;
  - hai màn hỏi cùng một dữ liệu thì dùng chung một lần gọi;
  - lần gọi lỗi không được giữ: nếu làm mới thất bại, màn hiện lỗi thay cho số cũ;
  - sau khi duyệt hoặc từ chối điều chỉnh lương, danh sách giữ tạm bị xóa ngay.
- Danh sách dài ở Danh bạ nhân sự và Xin phép giới hạn số dòng vẽ mỗi lượt để cuộn mượt hơn.

## 5. Web và mobile đã liên thông chưa

- Giao diện dùng chung màu (bảng Calm của `designs/fieldpulse-accounting/tokens.json`), bo góc (6/8/12/16) và thang chữ với web. Khác duy nhất: chữ đọc trên điện thoại 16px, trên web 15px. Đã báo phiên làm web.
- Dữ liệu dùng cùng API với web như các giai đoạn trước.
- Không sửa file nào trong `apps/web-admin`.

## 6. Test đạt (lệnh đã chạy trong `apps/mobile`)

- `npx tsc --noEmit`: **đạt**, không lỗi.
- Chạy từng file trong `tests/` (`node tests/*.test.cjs`, `npx tsx tests/*.test.ts`): **40 đạt, 8 lỗi. Cả 8 lỗi đều là lỗi cũ:**
  - **`mobile-assign-inbox`:** chỉ lỗi vì dữ liệu mẫu gắn ngày cố định 04/11/2026 (hiện "Xong 09:40 04/11" thay vì "Xong 09:40"). Chạy lại với đồng hồ đặt về ngày đó (`node -r fake-now.cjs`, chỉ dùng khi chạy test) thì **đạt toàn bộ**, gồm cả lưới số liệu tháng mới và các kiểm tra cấu hình app mới.
  - **7 file còn lại** (`developer-tools`, `gap001`, `gap002b-sync-403`, `gap004`, `mobile-identity`, `syncLocationsOnly`, `watchdog`) không nạp được trong môi trường test (thiếu `__DEV__`, giả lập thông báo, lỗi biên dịch react-native). Chạy trên bản sạch của commit gốc `90dd7102` thì **lỗi y hệt**, không do đợt này.
- Test mới và test đã sửa trong đợt này:
  - `cache-first` (mới): dùng chung một lần gọi, giữ theo người dùng, không giữ lần gọi lỗi, chỉ nằm trong bộ nhớ.
  - `mobile-design`: mọi khóa màu cũ đều phải là màu Calm; navy là màu nhấn duy nhất; thêm các cặp tương phản 4,5:1.
  - `mobile-presentation`: chữ trạng thái GPS viết thường; vòng "đang chạy" chỉ hiện khi GPS thật sự có tín hiệu.
  - `shell-profile`: dòng "Mã nhân viên".
  - `mobile-assign-inbox`: `versionCode` 11, màu thông báo navy, không còn mã màu cam.
- Các test vẫn đạt sau khi đổi giao diện: `mobile-foundation` (tab, nhãn, trạng thái), `mobile-motion` (giảm chuyển động, dừng vòng lặp), `accounting-mobile` (17/17), `salary-advance-mobile` (6/6), `home-shift`, `token-session-hardening` (thanh trạng thái chữ tối).

## 7. Phần chưa chạy hoặc chưa xác minh

- **Chưa thử trên điện thoại.** Chuyển động, độ mượt, màu thật, camera, push, TalkBack: chưa xác minh trên thiết bị. Tốc độ: **chưa đo trên thiết bị**.
- Thanh tab, màn đăng nhập và màn Tôi chưa có ảnh xem trước (chỉ kiểm bằng test). Mới chụp năm khu: Hôm nay, Kế toán, bảng Ghi khoản, khối GPS, số liệu ngày công.
- **Biểu tượng mới, màu thông báo navy và `versionCode` 11 chỉ lên máy khi build và cài APK mới:**
  `eas build --platform android --profile production`.
  Nhân viên phải cài APK mới mới thấy biểu tượng mới. Phiên bản vẫn là `1.0.6`, nên bản cập nhật OTA vẫn tới được cả máy cài APK cũ lẫn APK mới.
- **Chưa đẩy OTA.** Màn Kế toán gọi các API của Giai đoạn 3–4, mà các API này chưa có trên production. Phải deploy API trước (đang chờ chủ chạy sao lưu database), sau đó mới đẩy OTA giao diện.

## 8. Commit

Một commit riêng cho đợt này: `feat(mobile): làm lại giao diện theo taste-skill …`, trên nhánh `feat/salary-advance`, chưa push. Mã commit nằm trong báo cáo cuối của phiên.

## 9. Đã tự nghiệm thu được chưa

- **Một phần.** Đạt: typecheck, toàn bộ test mobile chạy được, và ảnh trước/sau ở trên.
- Còn thiếu: thử trên điện thoại thật và cài APK mới.

## Giả định đã chọn

- Nhãn "MỚI" trên phiếu lương và bảng công giữ nguyên chữ hoa. Đây là huy hiệu ngắn đã quen với nhân viên, và test đang khớp đúng chữ này.
- Giữ chữ nhỏ ở hai chỗ: bảng chẩn đoán (chỉ dành cho kỹ thuật) và hình mờ trên ảnh check-in.
- Thông báo push vẫn dùng ảnh `notification-icon.png` cũ. Ảnh này vốn là hình trắng, Android tự tô màu navy theo cấu hình.

## Cách xem

- Ảnh: thư mục này.
- Trên điện thoại: sau khi deploy API, đẩy OTA nhánh `production`. Muốn có biểu tượng mới thì cài APK mới.
- Tài khoản thử: theo file seed `apps/api-server/scripts/e2e-local.seed.example.json`. Không ghi mật khẩu ở đây.

---

## Đợt 1b — ô số liệu tô màu theo web (06/11/2026)

**Quyết định:** chọn cách 3. Ô số liệu của app lấy màu tô nhạt của web, cùng ý nghĩa thì cùng màu, và trong app không có màu cam hay màu đào ở bất cứ đâu. Căn cứ là các câu của chủ:
- "app và web phải có mối liên kết giao diện";
- "t khá thích màu này", nói về các ô tô màu trên web;
- "ko dùng màu cam", nói về app. Ô cam của web (`#C2410C`) chính là màu cam chủ đã bỏ trên app.

**Đã làm:**
- Thêm một kiểu ô dùng chung, `ui/FigureTile`, theo đúng công thức ô của web (`calm-accent.css`):
  - nền: màu nền nhạt pha 40% vào trắng;
  - viền: màu đậm pha 22% vào màu đường kẻ;
  - số: hiện bằng màu đậm;
  - biểu tượng: tùy chọn, trong ô vuông 32px bo 10px.
  
  Màu đúng bằng các cặp của web: xanh dương, xanh lá, vàng hổ phách, tím, xám xanh, đỏ (đỏ chỉ dùng cho vấn đề thật).
- Phạm vi chỉ gồm ô số liệu ở Hôm nay, Kế toán và Ngày công. Mọi thứ khác của `f60628c3` giữ nguyên: đầu màn trắng, navy cho thao tác, hàng danh sách không tô màu, cùng chuyển động.
- Gán màu theo ý nghĩa, chép từ web:

| Ô trong app | Màu | Chỗ tương ứng trên web |
|---|---|---|
| Số dư Sổ quỹ ACB | xanh dương, biểu tượng ngân hàng | Sổ quỹ "Số dư hệ thống cuối kỳ" |
| Thu tháng này | xanh lá | "Đã thu trong tháng" |
| Chi tháng này | **xám xanh** (web dùng cam, app không dùng cam) | "Đã chi trong tháng" |
| Còn phải thu | xanh dương | "Khách còn phải trả công ty" |
| Còn phải trả (· n quá hạn) | vàng hổ phách; dòng quá hạn chữ vàng đậm | "Công ty còn phải trả" |
| Hôm nay: Công chuẩn | xanh dương | thẻ HR "Tổng giờ làm việc" |
| Hôm nay: Ngày nghỉ | tím | thẻ HR "Nghỉ phép & Vắng mặt" |
| Hôm nay: Lương | trắng (web không có ô tương ứng) | — |
| Hôm nay: Việc cần xử lý, Thiếu chứng từ, Điều chỉnh chờ duyệt | trắng (là số đếm việc) | như "Chưa thu/chi xong", "Quá hạn" |
| Ngày công: Ngày công | xanh dương | "Tổng giờ làm việc" |
| Ngày công: Tăng ca | vàng hổ phách | "Tổng giờ tăng ca" |
| Ngày công: Nghỉ phép, Vắng | tím | "Nghỉ phép & Vắng mặt" |
| Ngày công: Đi trễ, Quên kết ca | trắng; số khác 0 thì hiện chữ đỏ (đi trễ) hoặc vàng (quên kết ca), như ghi chú trên web | ghi chú trong thẻ HR |

- Ngày công: số "Vắng" khác 0 cũng hiện chữ đỏ, như ghi chú "Vắng chưa có phép" trên web. Lịch ngày công vẫn giữ màu và chú thích riêng.

| Trước (f60628c3, ô trắng) | Sau (đợt 1b, tô màu theo web) |
|---|---|
| ![Kế toán ô trắng](14-ke-toan-o-trang.png) | ![Kế toán ô màu](15-ke-toan-o-mau.png) |
| ![Hôm nay Kế toán hôm nay trước](16-hom-nay-ke-toan-o-trang.png) | ![Hôm nay Kế toán hôm nay sau](17-hom-nay-ke-toan-o-mau.png) |
| ![Hôm nay Tháng của bạn trước](18-hom-nay-thang-o-trang.png) | ![Hôm nay Tháng của bạn sau](19-hom-nay-thang-o-mau.png) |
| ![Ngày công trước](20-ngay-cong-o-trang.png) | ![Ngày công sau](21-ngay-cong-o-mau.png) |

**Kiểm tra:**

- `npx tsc --noEmit`: **đạt**.
- Cả bộ test: **40 đạt, 8 lỗi**. Vẫn đúng 8 lỗi cũ như mục 6. `mobile-assign-inbox` chạy với ngày mẫu thì **đạt toàn bộ**; phần này kiểm cả nhãn đọc màn hình của ô Kế toán và ô Ngày công.
- `mobile-design`:
  - 6 cặp màu bằng đúng `calm-accent.css` của web;
  - công thức pha 40% / 22% còn khớp với web;
  - không có `#C2410C` hay `#FFE7DA` trong app;
  - chữ màu đậm, chữ thường, chữ phụ và chữ trạng thái trên mọi nền ô đều đạt 4,5:1; biểu tượng trên ô vuông của nó cũng đạt.
- `accounting-mobile` (18/18): ô nào màu nào theo bảng trên; ô đếm việc và ô Lương giữ nền trắng; số đếm bằng 0 không đổi màu.

**Chưa xác minh:** màu thật trên màn hình điện thoại. Ảnh trên là bản xem trước trên trình duyệt với dữ liệu mẫu. Chưa có thay đổi API hay database nào.

**Commit:** một commit riêng sau `f60628c3`, cùng nhánh `feat/salary-advance`, chưa push.
