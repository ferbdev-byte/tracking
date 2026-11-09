# Video hướng dẫn từng bước trong Kế toán: báo cáo (07/11/2026)

Chủ yêu cầu: "làm hướng dẫn chi tiết, bây giờ hay tích hợp video hướng dẫn từng bước vào mục kế toán".

Đã làm **11 video ngắn**, mỗi video là một việc. Đây là thao tác thật trên giao diện thật, quay tự động từ môi trường thử. Video có con trỏ, khung cam chỉ chỗ bấm và phụ đề tiếng Việt "Bước n/N". Tất cả gắn vào **Kế toán › Hướng dẫn**. Bên cạnh trình phát là danh sách bước: bấm một bước thì video tua đến đúng chỗ. Mỗi trang có video thì có thêm nút **Xem video hướng dẫn** ở góc trên.

- Nhánh `feat/accounting-video-guide`, tách từ main `7a87eee8`.
- **Web và app.** Không đổi API hay database. App chỉ đổi phần JavaScript (gửi OTA), không cần cài APK mới.

**Trạng thái phát hành:** xem mục [Phát hành](#phát-hành) ở cuối.

## 11 video

| # | Video | Cho ai | Dài | Bước | Trang có nút |
|---|---|---|---|---|---|
| 1 | Thêm tài khoản ACB của kế toán | Chủ | 0:53 | 7 | Thiết lập |
| 2 | Thêm tài khoản của người cấp tiền (Lê Thanh Duy) | Chủ | 0:42 | 5 | Thiết lập |
| 3 | Giao tài khoản cho kế toán giữ (và Thôi giao) | Chủ | 0:36 | 5 | Thiết lập |
| 4 | Khai số dư đầu | Chủ | 0:43 | 6 | Tiền công ty |
| 5 | Đối chiếu tuần: sổ có khớp ngân hàng không | Chủ | 0:42 | 6 | Tiền công ty |
| 6 | Mỗi ngày bắt đầu ở "Hôm nay" | Kế toán | 0:40 | 6 | Hôm nay |
| 7 | Xác nhận biến động ACB | Kế toán | 0:59 | 8 | Biến động ACB |
| 8 | Ghi một khoản chi tiền mặt | Kế toán | 0:51 | 7 | Thu chi |
| 9 | Ghi nhanh bằng một câu | Kế toán | 0:29 | 4 | (Hôm nay, Thu chi) |
| 10 | Ứng tiền công việc và quyết toán | Kế toán | 1:12 | 9 | Ứng và công nợ › Ứng tiền |
| 11 | Ghi công nợ và ghi đã trả | Kế toán | 1:07 | 8 | Ứng và công nợ › Công nợ |

Tổng cộng 8 phút 54 giây; 11 video nặng khoảng 18 MB. Không có tiếng: chủ đã bỏ giọng đọc (xem câu 7).

- Kế toán chỉ thấy 6 video của kế toán, vì 5 video đầu là việc trên trang chỉ SUPER_ADMIN vào được.
- Chủ thấy cả 11 video.

**Thứ tự video 1 → 5 là đúng thứ tự chủ cần làm khi có tài khoản ACB** (lời giải thích "Thiết lập là sao" trước đó):
1. thêm tài khoản kế toán;
2. thêm tài khoản cấp tiền;
3. giao người giữ;
4. khai số dư đầu;
5. mỗi tuần xem đối chiếu.

Nối SePay **chưa có video**. Chủ để SePay sau, và quay cảnh dán mã SePay giả sẽ dạy sai.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

- **Kế toán › Hướng dẫn** (`/accounting/guide`): phần đầu trang là khối **Video hướng dẫn từng bước**.
  - Trình phát lớn, bên phải là danh sách bước (trên điện thoại thì nằm dưới video). Bước đang phát được tô xanh; bấm một bước thì video tua đến đó.
  - Dưới trình phát là thẻ các video, chia nhóm "Chủ (SUPER_ADMIN): thiết lập và đối chiếu" và "Kế toán: việc hằng ngày". Mỗi thẻ có ảnh bìa, tên, thời lượng và số bước.
  - Mỗi video có dòng **Kết quả** (làm xong thì thấy gì) và nút **Tải video**, để gửi qua Zalo cho kế toán.
  - Mục lục đầu trang có thêm dòng "▶ Video hướng dẫn từng bước".
- **Nút "Xem video hướng dẫn"** ở góc trên các trang có video: Thiết lập, Tiền công ty, Hôm nay, Biến động ACB, Thu chi, Ứng tiền, Công nợ. Bấm vào thì mở trang Hướng dẫn đúng video của trang đó.
  - Trang có video thì nút cũ "Xem hướng dẫn bằng hình ảnh" không hiện nữa, vì ảnh chụp cũ là giao diện trước đợt đổi tab màu.
  - Trang chưa có video (Sao kê cần xử lý, Sổ quỹ ACB, Nhập sao kê…) vẫn giữ hướng dẫn hình ảnh như cũ.
- **Chương ảnh cũ "Thiết lập tài khoản & quỹ"** (ảnh chụp giao diện cũ có tab Tổng quan / Sổ quỹ…) không hiện trên trang Hướng dẫn nữa. Video 1–3 thay cho chương này.
- Video được quay bởi `scripts/video-guides/record.cjs` từ kịch bản `scripts/video-guides/accounting.cjs`. Chữ từng bước nằm trong kịch bản; trang web đọc đúng chữ đó, nên chữ trên trang luôn khớp phụ đề trong video.

**2. Người dùng thao tác thế nào**

- **Chủ:** mở Kế toán › Hướng dẫn, xem 5 video đầu theo thứ tự. Hoặc đang ở Thiết lập thì bấm **Xem video hướng dẫn**.
- **Kế toán:** ở trang đang làm (ví dụ Biến động ACB), bấm **Xem video hướng dẫn**. Video mở đúng việc đó; quên bước nào thì bấm bước đó trong danh sách để xem lại đoạn ấy.
- **Trên app:** mở Kế toán, bấm **Xem video hướng dẫn**, chọn video, chạm bước cần xem.
- Không cần đăng nhập thêm, không cần cài gì. Video phát ngay trong trang (trên app thì phát ngay trong app).

**3. Giảm được bao nhiêu bước**

- Trước: muốn biết cách làm thì phải đọc chữ trong "Bắt đầu nhanh", hoặc xem ảnh cũ không còn đúng giao diện.
- Nay: từ trang đang làm, 1 lần bấm là mở đúng video. Xem lại một bước chỉ cần 1 lần bấm, không phải tua tay.

**4. API và database xử lý ra sao**

- **Không đổi gì.** Không có route mới, migration mới hay quyền mới.
- Video là tệp tĩnh trong `apps/web-admin/public/guides/videos/` (WebM, 1280×800, 20 hình/giây), phát từ Vercel như ảnh hướng dẫn cũ.
- **Dữ liệu trong video là dữ liệu thử**: tổ chức thử "Công ty TNHH E2E Demo", tài khoản thử `superadmin` / `accountant`, database thử `e2e_guide` dựng bằng `migrate deploy` trong một container Docker riêng. Không có dữ liệu production nào trong video.
- Mỗi lần bấm Ghi / Xác nhận trong video là **ghi thật vào database thử**. Bộ quay chỉ đi tiếp khi máy chủ báo thành công: chờ chữ "Đã lưu và ghi nhận…", chờ dòng biến động sang nhóm "Đã ghi", chờ form đóng lại. Nếu không thấy thì dừng hẳn, không ra video. Vì vậy video không bao giờ cho thấy một thao tác chưa thành công như đã xong.

  Lý do làm như vậy: ở lần quay đầu, bài "Quyết toán" thiếu một ô bắt buộc nên nút Xác nhận chưa gửi được, nhưng video vẫn hiện "Đã làm xong". Lỗi này đã bị bắt và sửa trước khi quay lại.

**5. Web và mobile đã liên thông chưa**

- **Đã liên thông (08/11, theo yêu cầu "Làm luôn").** Màn **Kế toán** trên app có nút **Xem video hướng dẫn**, mở màn **Video hướng dẫn**:
  - video lấy thẳng từ web (cùng tệp), phát trong WebView mà APK 1.0.6 đã có;
  - danh sách bước nằm dưới video: bước đang phát được tô, chạm bước thì video tua tới đó;
  - có dòng Kết quả, và danh sách "Video khác" để đổi bài.
- Kế toán thấy 6 video, quản trị cấp cao thấy 11, vai trò khác không thấy video nào (giống web).
- Màn ghi rõ: video quay trên web; trên app, cùng việc nằm ở các thẻ màu của màn Kế toán; mỗi video tốn khoảng 1–2 MB dữ liệu. Không tải được video thì báo, và các bước vẫn đọc được.
- Dữ liệu các bài là bản sao do bộ quay ghi cùng lúc với bản web. Test app kiểm hai bản giống hệt nhau.

**6. Test nào đạt**

- **Web `npm test`:** đạt toàn bộ chuỗi 49 tệp, kể cả `tests/video-guides.test.ts` mới (9 test). Test mới kiểm:
  - chữ từng bước trên trang trùng với kịch bản quay; kịch bản đổi mà chưa quay lại thì test fail;
  - đủ 11 tệp video và ảnh bìa, mỗi video dưới 4 MB;
  - mốc từng bước tăng dần và nằm trong video;
  - kế toán không nhận video của chủ;
  - nút ở từng trang mở đúng video;
  - không có chữ "sếp", "co-founder", "đồng sáng lập", không dùng mã S1–S11;
  - bộ quay chỉ chạy trên web thử cục bộ, không đọc `.env`, và lấy khung hình có mốc giờ thật.
- **Hai test cũ** khớp đúng chỗ mình đổi. Đã sửa trong cùng commit, giữ nguyên ý nghĩa:
  - `accounting-owner-scope`: trang Hướng dẫn không còn nút ảnh cho ai; video nhận vai trò từ trang;
  - `accounting-tabs`: khối "giảm chuyển động" vẫn là khối cuối file CSS. Phần CSS video được đặt trước khối đó.
- **Test ngoài chuỗi có liên quan:** đạt cả 4 (`gallery-contract`, `money-overview`, `my-work`, `visual-guides`).
- **Typecheck web:** đạt.
- **App:** `npx tsc --noEmit` đạt. Test mới `tests/video-guide.test.cjs` đạt (5 nhóm). Cả bộ `tests/*.cjs`: 33/34 đạt. Tệp còn lại là lỗi cũ `mobile-assign-inbox`: test chờ "Xong 09:40" nhưng màn hiện thêm ngày; lỗi đã có từ trước, không liên quan đợt này.
- **App trên emulator** (`fp_test`, APK thử chỉ dành cho emulator `580c4926`, API thử cục bộ, video lấy từ web thật):
  - Kế toán có nút Xem video hướng dẫn. Ảnh: [09](anh/09-app-ke-toan-nut-video.jpg).
  - Màn video: 6 video Kế toán, video "Hôm nay" hiện ảnh bìa và độ dài 0:40.
  - Chạm bước 3 thì video tua tới cảnh "Bước 3/6", phát tiếp, bước 3 được tô. Ảnh: [10](anh/10-app-video-cham-buoc-3.jpg).
  - Đo có ghi giờ: video phát đúng thời gian thật, phần tô tự chuyển từ bước 1 sang bước 2 đúng mốc 0:09.
  - Đổi sang "Xác nhận biến động ACB": nạp video mới (0:59, 8 bước), về đầu trang, xóa phần tô cũ. Ảnh: [11](anh/11-app-doi-video.jpg).
- **Build sạch giống Vercel** (`git archive` → `npm ci` → `next build`): đạt.
- **Thử trên trình duyệt tích hợp** (`http://localhost:3051`, dữ liệu thử):
  - Chủ thấy 11 thẻ, chia 2 nhóm. Bấm bước 4 thì video tua tới 0:19 và phát tiếp; bước 4 được tô. Video giải mã đúng 1280×800.
  - Nút trên Biến động ACB mở `#video-xac-nhan-bien-dong`, đúng video đó.
  - Thiết lập có nút video, không còn nút ảnh đầu trang. Sổ quỹ ACB (chưa có video) vẫn giữ nút ảnh.
  - Hôm nay / Thu chi / Ứng tiền mở đúng video của mục; Trả lương không có nút.
  - Kế toán thấy 6 video. Link tới video của chủ tự quay về video đầu của kế toán. Không có chương ảnh hay bản tải của chủ.
  - Khổ điện thoại 390 px: danh sách bước nằm dưới video, không cuộn ngang. Ảnh: [06](anh/06-huong-dan-dien-thoai.jpg).
- **Video khớp thời gian:** độ dài thật của cả 11 video khớp số ghi trên trang (lệch dưới 0,5 giây). Đã xem khung hình: 16,6 giây là "Bước 2/6", 17,2 giây là "Bước 3/6" (mốc 16,9); bài Công nợ: 58,8 giây là "Bước 7/8", 59,5 giây là "Bước 8/8".
- **Database thử sau khi quay:** mỗi thao tác ghi đúng một lần.
  - 4 hồ sơ ghi tay, mỗi hồ sơ 1 lần ghi tiền. Khoản ứng đã quyết toán 1.850.000 đ.
  - 6 biến động ACB đã gắn nhãn, 5 khoản có hồ sơ (khoản tiền cấp theo thiết kế không tạo hồ sơ).
  - 3 quy tắc "Lần sau tự nhận" đã được lưu.

**Lỗi tìm ra và đã sửa trong lúc làm**

1. Bài Quyết toán thiếu một ô bắt buộc, nhưng bản quay đầu vẫn hiện "Đã làm xong". Đã sửa: mỗi bước Ghi / Xác nhận phải chờ máy chủ báo thành công.
2. Phụ đề "Khai số dư đầu" từng nói "tính được tiền công ty", trong khi màn hình vẫn ghi "Chưa tính được" (còn biến động chưa xác nhận). Đã sửa câu cho đúng.
3. Video bị dồn thời gian khi máy bận: video "Thêm tài khoản" thật dài 0:49 nhưng ghi 0:52, nên bấm bước sẽ tua trễ vài giây. Đã đổi cách quay sang screencast có mốc giờ thật, dựng lại đúng 20 hình/giây.
4. Chọn "Tiền mặt" làm form gọn lại, khung cam ở lại chỗ cũ (trên ô khác). Đã sửa: khung cam bám theo ô sau mỗi thao tác.

**7. Phần nào chưa chạy**

- **Chưa xem trên iPhone / Safari.** Video là WebM (VP8). Chrome, Edge, Cốc Cốc, Firefox và Chrome Android phát được; Safari cũ có thể không phát. Trang vẫn hiện đủ các bước bằng chữ khi không phát được video.
- **Chưa thử trên điện thoại thật.** Web mới thử bằng trình duyệt thu nhỏ 390 px. App mới thử trên emulator.
- **Giọng đọc:** đã thử giọng Piper tiếng Việt, rồi **bỏ theo lời chủ**. Đã xóa bộ Piper vừa tải và tệp nghe thử. Video không có tiếng.
- **Chưa có video cho:** nối SePay (để sau), Trả lương, Giấy tờ / nhập Excel, và các tab sao kê, báo cáo của chủ. Các tab đó vẫn dùng hướng dẫn ảnh cũ.

**8. Commit**

- `15344863` tính năng: trang video, nút từng trang, 11 video, bộ quay, test.
- `16a21c6e` báo cáo này và ảnh.
- `a50136f6` app: màn Video hướng dẫn, nút ở Kế toán, bộ quay ghi thêm bản cho app, test.

**9. Đã tự nghiệm thu được chưa**

Được, cho web (test, build, trình duyệt, từng khung hình) và app trên emulator, như câu 6. Chưa nghiệm thu trên iPhone và trên điện thoại Android thật.

**Cách tự thử**

1. Mở Kế toán › Hướng dẫn; video ở đầu trang.
2. Bấm vài bước ở cột bên phải để xem video tua đúng chỗ.
3. Mở Thiết lập hoặc Biến động ACB, bấm **Xem video hướng dẫn**.
4. Đăng nhập bằng tài khoản kế toán: chỉ thấy 6 video.

## Ảnh

- [01 Trình phát + các bước (chủ)](anh/01-huong-dan-video-chu.jpg)
- [02 Thẻ các video](anh/02-the-video-chu.jpg)
- [03 Thiết lập có nút Xem video hướng dẫn](anh/03-thiet-lap-nut-video.jpg)
- [04 Biến động ACB có nút video (kế toán)](anh/04-bien-dong-nut-video.jpg)
- [05 Trang Hướng dẫn của kế toán](anh/05-huong-dan-ke-toan.jpg)
- [06 Khổ điện thoại](anh/06-huong-dan-dien-thoai.jpg)
- [07 Một khung hình trong video Biến động ACB](anh/07-khung-hinh-video-bien-dong.jpg)
- [08 Một khung hình trong video Khai số dư đầu](anh/08-khung-hinh-video-so-du-dau.jpg)
- [09 App: Kế toán có nút Xem video hướng dẫn](anh/09-app-ke-toan-nut-video.jpg)
- [10 App: chạm bước 3, video tua tới đó](anh/10-app-video-cham-buoc-3.jpg)
- [11 App: đổi sang video khác](anh/11-app-doi-video.jpg)

## Khi giao diện đổi: quay lại video

Đổi chữ ở `scripts/video-guides/accounting.cjs`, rồi quay lại trên database e2e mới seed. Hướng dẫn chạy ở đầu `scripts/video-guides/record.cjs`. Cả 11 bài mất khoảng 13 phút.

Nếu một nút đổi tên, bộ quay dừng và báo đúng bước, kèm ảnh lúc lỗi. Video cũ không bị ghi đè bằng bản sai.

## Rủi ro còn lại

- Mỗi lần quay lại, repo nặng thêm khoảng 18 MB.
- Video là tệp tĩnh công khai, giống ảnh hướng dẫn cũ. Trong video chỉ có dữ liệu thử ("Công ty TNHH E2E Demo").
- Video không tự đổi theo giao diện. Giao diện đổi mà chưa quay lại thì video cũ vẫn hiện; khi đó cần chạy lại bộ quay.

## Phát hành

**Đã phát hành 07/11/2026.** Chỉ có web; không đổi API, database hay app, nên không cần deploy Render hay gửi OTA.

- Push `main` `7a87eee8..16a21c6e`. Vercel tự deploy: `tracking-myzelp6ul` Ready, Production.
- Kiểm trên `https://fieldpulse-baolong.vercel.app`:
  - `/guides/videos/them-tk-ke-toan.webm` trả 200, `video/webm`, đúng 1.719.829 byte như tệp trong máy;
  - `cong-no.webm` trả 200; ảnh bìa trả 200;
  - mã trang `/accounting/guide` (16 tệp) có đủ chữ mới: "Video hướng dẫn từng bước", "Xem video hướng dẫn", mã bài `them-tk-ke-toan` và phụ đề bước.
- **Chưa mở trang live khi đã đăng nhập** (không dùng mật khẩu thật). Bạn tự mở Kế toán › Hướng dẫn để xem.
- **Quay lại bản trước:** `npx vercel@latest promote https://tracking-eanwvxfpp-cuongvongocfes-projects.vercel.app --yes` (bản `7a87eee8`).

**App, 08/11/2026:** gửi OTA, không cần APK mới (màn mới chỉ dùng WebView mà APK 1.0.6 đã có).

- Push `main` `cb1fcece..787350a0` (app `a50136f6` cùng báo cáo).
- OTA nhánh `production`, runtime 1.0.6: nhóm `3d118045-cf50-4598-a207-af75f918ab3f`. Xuất bản từ bản sao sạch của `787350a0` (`git archive` + `npm ci`).
- Kiểm gói đã xuất bản: có `tracking-ih70.onrender.com` (API production), `fieldpulse-baolong.vercel.app` (nơi lấy video) và màn `VideoGuide`; không có `10.0.2.2` của emulator.
- Điện thoại đang chạy 1.0.6 nhận bản này ở lần mở app kế tiếp (có thể phải mở lại app lần nữa).
- **Quay lại bản app trước:** đăng lại nhóm OTA `83261bff` lên nhánh production.
- **Chưa thử trên điện thoại thật**; mới thử trên emulator với APK thử.

