# Logo "Rồng ngậm ngọc" cho app BLS HUB (11/11/2026)

Yêu cầu của chủ, theo thứ tự: "làm lại logo ứng dụng app, yêu cầu animation" → "logo khác" (không dùng dấu ba vạch) → chọn "B · Rồng ngậm ngọc" → "cho t xem qua logo trước" → "Dùng logo này".

**Trạng thái**

- **Bản cập nhật qua mạng (OTA): đã phát** lúc 02:28 ngày 11/11/2026 lên nhánh production, runtime 1.0.6, nhóm `d5902717-16de-4e28-a479-ae9ae66989c5`, từ `main` 0479dd1c. Điện thoại đang cài APK 1.0.6 nhận được khi mở app.
- **APK mới: đã có, và nút tải Android trên trang đăng nhập web đã trỏ sang nó** từ 03:16 ngày 11/11/2026 (bản 1.0.6, versionCode 13: icon con rồng, tên BLS HUB, màn chờ mới). Chi tiết ở mục "APK mới" cuối báo cáo.
- Không đổi API hay database, không cần deploy Render.

## Logo

- Con rồng lấy từ logo công ty (đồ lại nét từ file 512 px trên trang baolongscrap.vn), màu vàng, đặt trên nền mực của app.
- Viên ngọc màu chanh của app nằm trong miệng rồng: "Bảo" là ngọc, "Long" là rồng.
- Ảnh chủ đã duyệt: `01-logo-rong-ngam-ngoc.png`.

Một bản vẽ duy nhất (`apps/mobile/src/components/brand/logoMark.json`) dùng cho cả logo trong app lẫn các file icon, nên hai nơi không thể lệch nhau.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

- **Lúc mở app.** Ngay sau màn chờ của máy là "hình mở app": đĩa mực có con rồng trên nền giấy của app.
  - Trong lúc app khởi động: viên ngọc nhấp nháy và toả sóng, cứ 1,4 giây một vệt sáng lướt qua con rồng. Logo chính là dấu "đang tải".
  - Khi app sẵn sàng: một vệt sáng cuối, viên ngọc loé lên, rồi hình mờ đi để lộ màn đầu tiên (0,7 giây).
  - Trước đây dấu ba vạch cũng có chuyển động, nhưng nó nằm sau màn chờ của máy nên gần như không ai thấy (ảnh `00-truoc-mo-app-tung-khung.png`: chỉ lóe lên trong một khung hình).
- **Màn Đăng nhập.** Con rồng lướt vào từ đuôi tới đầu như một nét bút, một vệt sáng chạy qua, viên ngọc hiện ra và toả một vòng sóng. Sau đó cứ 2,4 giây có một vòng sóng nhẹ.
- **Ngoài màn hình điện thoại** (cần cài APK mới): icon con rồng, tên "BLS HUB", màn chờ của máy cùng màu giấy với app, icon thông báo hình con rồng.
- **Máy bật "Giảm chuyển động / Tắt hiệu ứng động":** logo đứng yên, app vào thẳng màn đầu (ảnh `07-giam-chuyen-dong-tung-khung.png`).
- **Chốt an toàn.** Hình mở app phủ kín màn hình, nên nó không bao giờ được phép kẹt lại. Nếu vì lý do nào đó chuyển động không chạy, sau 5 giây kể từ lúc app sẵn sàng hình tự biến mất.

**2. Người dùng thao tác thế nào:** không đổi. Mở app như cũ, đăng nhập như cũ.

**3. Giảm được bao nhiêu bước:** 0 bước. Đây là việc đổi logo. Ngược lại, mở app lâu hơn một chút để chuyển động kịp diễn ra:
- Đo trên máy ảo với bản thật, từ lúc chạm icon tới lúc thấy màn Đăng nhập: trước khoảng 2,0 giây, sau khoảng 2,7 giây. Tức là thêm khoảng 0,7 giây.
- Với người đã đăng nhập, app vốn phải chờ máy chủ xác nhận phiên, và hình mở app chạy ngay trong lúc chờ đó. Phần thêm vì vậy ít hơn; con số này chưa đo được vì máy ảo không dùng tài khoản thật.
- Nếu chủ thấy chậm, có thể rút ngắn bằng một bản cập nhật qua mạng (hai con số trong `LaunchIntro.tsx` và `LogoMotion.tsx`).

**4. API và database:** không đổi gì. Không deploy Render, không migration.

**5. Web và mobile**
- Web chỉ đổi một chỗ, đi cùng APK mới: nút tải Android trên trang đăng nhập (`apps/web-admin/src/components/login/appLinks.ts`).
- Logo của hub trên web chưa đổi theo con rồng (chủ chỉ yêu cầu logo app).

**6. Test nào đạt**

- `npx tsc --noEmit` trong `apps/mobile`: đạt.
- `node tests/brand-logo.test.cjs`: đạt, 7 nhóm kiểm:
  1. app và bộ sinh icon vẽ cùng một file;
  2. hình rồng kín nét, viên ngọc không chạm rồng, tất cả nằm trong vùng an toàn của icon Android;
  3. logo tĩnh và logo động dựng được ở cả ba chế độ;
  4. luật chuyển động: chỉ chạy trên luồng native, mỗi động tác một dòng thời gian, tôn trọng Giảm chuyển động, có chốt 5 giây;
  5. `App.tsx` đặt hình mở app lên trên màn đầu và giữ nguyên trình tự khởi động;
  6. màn Đăng nhập có logo động;
  7. các file icon và `app.config.js`.
- Cả bộ test mobile, chạy từng file: 46/54 đạt. 8 file lỗi y hệt trên `main` trước khi đổi logo (developer-tools, gap001, gap002b-sync-403, gap004, mobile-assign-inbox, mobile-identity, syncLocationsOnly, watchdog): lỗi cũ.
- Dựng đúng các component này trên trình duyệt (react-native-web, đồng hồ giả để dừng từng khung): đủ ba chế độ chuyển động và cả lúc chuyển từ hình mở app sang màn Đăng nhập. Thêm phép thử "không có khung hình nào": trước khi có chốt an toàn hình kẹt mãi, sau khi có chốt hình rời đi đúng 5 giây.
- **Máy ảo Android 15 với công cụ thử** (dev client, nạp code từ máy này):
  - 13 lần mở nguội và 3 lần mở trong lúc phải chờ nạp code khoảng 30 giây: không lỗi;
  - tắt hiệu ứng động của máy: logo đứng yên, không kẹt;
  - chỉ đặt "thời lượng hiệu ứng" của máy về 0: chuyển động vẫn chạy, không kẹt.
- **Máy ảo với bản thật**: cài file APK production 1.0.6 (versionCode 11) rồi để nó tự nhận bản cập nhật từ nhánh production, giống điện thoại nhân viên:
  - nhận bản cập nhật trong khoảng 8 giây, mở lại thấy logo rồng (ảnh 03 đến 06, video `mo-app.mp4`);
  - 30/30 lần mở nguội không lỗi, hệ thống không ghi thêm bản crash nào;
  - bấm "Cập nhật ngay" ngay trong app (bảng "Cập nhật ứng dụng"): app nạp lại vào bản mới, không lỗi (ảnh 08);
  - tắt hiệu ứng động: logo đứng yên rồi vào Đăng nhập (ảnh 07);
  - đối chứng trước khi phát: bản đang chạy (dấu ba vạch) 20/20 lần mở nguội.
- Gói cập nhật được kiểm trước khi phát: có địa chỉ API production, không có địa chỉ máy ảo hay cổng thử, có code mới, đủ các giá trị cấu hình của bản production.
- **Máy ảo với APK mới** (versionCode 13, tải từ đúng link trên web rồi cài đè lên bản đang có):
  - danh sách app hiện icon con rồng và tên "BLS HUB" (ảnh 09);
  - chạm icon: icon nở ra thành nền giấy có đĩa rồng, nối liền sang hình mở app rồi vào Đăng nhập, không giật và không đổi cỡ giữa chừng (ảnh 10, 11);
  - 35/35 lần mở nguội không lỗi, hệ thống không ghi thêm bản crash nào.
- **Web:** `tests/app-download.test.ts` 3/3 đạt, typecheck web đạt. Trang thật `https://admin.baolongscrap.vn/login` đã chứa link APK mới (đọc lại HTML của trang lúc 03:25).

**7. Phần chưa chạy hoặc chưa kiểm**

- Chưa thử trên điện thoại thật.
- Chưa thử mở app ở trạng thái đã đăng nhập trên bản thật, vì máy ảo không dùng tài khoản thật. Đường này mới thử trên công cụ thử với dữ liệu mẫu (vào màn điều khoản rồi Hôm nay, không lỗi).
- Chưa xác nhận bản cập nhật đã về tới máy nhân viên nào.
- Phần "Ghi nhanh" của phiên khác đi kèm bản cập nhật (commit `969858dc`) chưa được nhìn bằng mắt trên app. Ba tình huống phiên đó nêu đã có test tự động chạy đúng hàm lập kế hoạch của app (commit `1fe8902e`, `quick-line-mobile` 13/13 đạt, tôi đã chạy lại): "chi 500k xăng xã Vĩnh Bình" không bị gán cho đối tượng khác có chữ "Bình"; hai đối tượng trùng tên "Tân Hiệp" thì app hỏi chọn ai và lưu đúng người được bấm; "nộp 20tr vào tài khoản" và "rút 5tr" không tạo hồ sơ. Còn lại là xem câu hỏi hiện ra thế nào trên thẻ Ghi nhanh.
- iPhone: chưa có app (đang chờ tài khoản Apple Developer).
- Lỗi tự thoát hiếm gặp của thư viện điều hướng (mục "Phát hiện ngoài lề"): đã tìm ra nguyên nhân, chưa sửa.

**8. Commit** (đều trên `main`)

- `8e6d9375`: logo rồng, hình mở app, logo ở Đăng nhập, các file icon, test.
- `0479dd1c`: chốt an toàn 5 giây cho hình mở app.
- `de149327`: versionCode 13 cho APK mới.
- `d603a892`: nút tải Android trên trang đăng nhập web trỏ sang APK mới.
- `b55f754b` và commit cập nhật sau đó: báo cáo này.

**9. Đã tự nghiệm thu được chưa:** được, trên máy ảo với bản thật (APK 1.0.6 + bản cập nhật vừa phát).

## Ảnh

| Nội dung | Ảnh |
|---|---|
| Trước khi đổi: mở app bản đang chạy (dấu ba vạch), từng khung | `00-truoc-mo-app-tung-khung.png` |
| Logo chủ đã duyệt | `01-logo-rong-ngam-ngoc.png` |
| Các file icon và màn chờ sinh ra từ bản vẽ | `02-icon-va-splash.png` |
| Bản thật: mở app từ lúc chạm icon, từng khung (cách nhau 0,18 giây) | `03-mo-app-tung-khung.png` |
| Bản thật: hình mở app cận cảnh (cách nhau 0,05 giây) | `04-hinh-mo-app-can-canh.png` |
| Bản thật: logo ở màn Đăng nhập cận cảnh (cách nhau 0,07 giây) | `05-dang-nhap-can-canh.png` |
| Bản thật: màn Đăng nhập | `06-dang-nhap.png` |
| Bản thật: máy tắt hiệu ứng động, logo đứng yên | `07-giam-chuyen-dong-tung-khung.png` |
| Bản thật: bấm "Cập nhật ngay" trong app, từng khung | `08-cap-nhat-trong-app-tung-khung.png` |
| Video mở app trên bản thật | `mo-app.mp4` |
| APK mới: icon và tên trong danh sách app | `09-apk-moi-icon-va-ten.png` |
| APK mới: chạm icon để mở app, từng khung (cách nhau 0,15 giây) | `10-apk-moi-mo-app-tung-khung.png` |
| APK mới: khoảnh khắc icon nở ra thành màn chờ (cách nhau 0,03 giây) | `11-apk-moi-cham-icon-can-canh.png` |

Trong các ảnh 03, 07, 08 và video, icon chữ F trên nền trắng lúc đầu là màn chờ của APK cũ. APK mới thay nó bằng con rồng (ảnh 10).

## Cách tự thử

- Trên điện thoại đang cài APK 1.0.6: mở app. Nếu hiện bảng "Cập nhật ứng dụng" thì bấm "Cập nhật ngay"; nếu không thì đóng hẳn app rồi mở lại. Từ lần mở đó, trước khi vào màn đầu sẽ thấy đĩa mực có con rồng.
- Muốn xem logo ở màn Đăng nhập: tab Tôi → "Đăng xuất khỏi thiết bị" (dữ liệu chờ đồng bộ được giữ lại).
- Chạy thử ở máy này: tài khoản mẫu nằm trong `apps/api-server/scripts/e2e-local.seed.example.json`.

## Rủi ro và quay lại

- **Mở app lâu hơn khoảng 0,7 giây** (xem câu 3).
- **Cho tới khi cài APK mới**, màn chờ của máy và icon ngoài màn hình vẫn là hình cũ: lúc mở app sẽ thấy chữ F một thoáng rồi mới tới con rồng.
- **Phạm vi:** không đụng GPS, chấm công, hàng đợi đồng bộ, BackgroundTasks hay phiên đăng nhập. Trình tự khởi động trong `App.tsx` giữ nguyên; chỉ đổi thứ hiện lên trong lúc chờ.
- **Quay lại bản trước (dấu ba vạch)** bằng một lệnh, chạy trong `apps/mobile`:

  ```bash
  npx eas-cli update:republish --group a81965bb-2811-45d0-abe6-2b4e9ab2e9e2 --destination-branch production
  ```

- Lần này không chạy migration nên không cần backup.

## Phát hiện ngoài lề: app có thể tự thoát khi mở (rất hiếm). Lỗi của thư viện, không phải của logo

Trong lúc thử logo, app trên máy ảo tự thoát 2 lần ngay lúc mở. Tôi dừng lại tìm nguyên nhân trước khi phát hành, vì thoạt nhìn giống như do phần chuyển động mới gây ra.

**Kết luận: không phải do logo.** Đây là lỗi tranh chấp giữa hai luồng bên trong thư viện điều hướng `react-native-screens` 4.26.2, có sẵn trong mọi APK 1.0.6 đang dùng.

- Lúc khởi động, thư viện này đăng ký một "bộ nghe" với hệ thống vẽ giao diện. Việc đăng ký bị gọi gần như cùng lúc từ hai luồng mà không có khóa.
- Nếu hai luồng chen nhau đúng một khoảnh khắc rất ngắn, hệ thống giữ một con trỏ tới vùng nhớ đã bị trả lại. Lần vẽ giao diện kế tiếp đụng vào vùng nhớ đó và app thoát.
- Bằng chứng: hai bản ghi lỗi của máy ảo giống hệt nhau (cùng một lệnh gọi, cùng kiểu con trỏ "ghép nhầm" giữa hai khối nhớ) và khớp với mã nguồn của thư viện.
- Cả hai lần đều xảy ra khi công cụ thử phải chờ khoảng 30 giây mới nạp xong code, là tình huống làm hai luồng dễ chen nhau hơn. Sau đó, 50 lần mở nguội của bản thật (20 lần bản cũ, 30 lần bản mới) không lần nào gặp. Trên điện thoại thật khả năng xảy ra thấp, nhưng không bằng 0.

**Hậu quả nếu gặp:** app đóng lại lúc vừa mở, mở lại là chạy bình thường. Không mất dữ liệu: chấm công và điểm GPS chờ gửi vẫn nằm trong máy.

**Cách sửa:** đổi thứ tự hai dòng trong phần Android của thư viện. Vì là mã native nên phải build APK mới, và cần một cách vá thư viện không ảnh hưởng tới việc build web và API. Tôi không gộp việc này vào đợt logo: nó nằm ngoài yêu cầu và chưa kiểm chứng được trong đêm. Đã đề xuất thành một việc riêng.

## Giả định đã ghi

- "Logo ứng dụng app" được hiểu là logo của app điện thoại: icon ngoài màn hình, logo ở màn Đăng nhập và lúc mở app. Logo của hub trên web giữ nguyên.
- Icon ngoài màn hình điện thoại không thể chuyển động (Android và iPhone đều không cho). Phần "animation" vì vậy nằm ở lúc mở app và ở màn Đăng nhập.
- Con rồng được đồ lại từ file ảnh 512 px. Nếu công ty có file gốc dạng vector thì nét sẽ sắc hơn khi phóng rất to; ở cỡ icon và trong app không thấy khác biệt.
- Bản cập nhật qua mạng mang kèm một sửa đổi của phiên làm việc khác đã nằm trên `main` (commit `969858dc`: bộ đọc câu "Ghi nhanh" của app khớp lại với web). Phần đó do phiên kia làm; ở đây chỉ chạy lại test của nó (`quick-line-mobile`, 12/12 đạt).

## APK mới

- **Build:** EAS `e867c1c1-3545-482d-9a78-a880428464a2`, profile production, bản 1.0.6, versionCode 13. Gửi lúc 02:09, xếp hàng 44 phút, xong lúc 03:12 ngày 11/11/2026.
- **Link** (cũng là link của nút Android trên trang đăng nhập web): `https://expo.dev/artifacts/eas/45YfPW92mdTTMBXaH2IRCTkysxdX2KG6i8tdxn3ogNQ.apk`, 181 MB.
  - EAS xóa file này ngày 10/12/2026. Trước ngày đó phải thay link trong `appLinks.ts` (build mới, hoặc bản sao đặt trên Drive công ty).
  - Bản sao trên máy này: `C:\Android\apk\FieldPulse-1.0.6-vc13-production.apk`.
- **Đổi gì so với APK đang dùng:** icon con rồng, tên "BLS HUB", màn chờ của máy cùng nền giấy với app, icon thông báo. Không thêm module native nào; vẫn runtime 1.0.6, nên máy cài APK cũ và máy cài APK mới nhận cùng các bản cập nhật.
- **Không ai phải cài lại gấp.** APK cũ đã có logo mới bên trong app; cài APK mới chỉ để đổi icon, tên và màn chờ.
- **Cài đè:** cài thẳng lên bản đang dùng (cùng chữ ký, versionCode cao hơn), Android giữ nguyên dữ liệu của app. Trên máy ảo tôi đã cài đè thành công; riêng việc "vẫn còn đăng nhập sau khi cài đè" chưa kiểm được vì máy ảo không có phiên đăng nhập thật.
- **Code đóng sẵn trong APK** là bản logo trước commit `969858dc`. Lần mở đầu có mạng, app tự tải bản cập nhật mới nhất như mọi máy khác.
- **Đã thử trên máy ảo:** xem câu 6. Ghi thêm cho trung thực: trong 4 lần quay cảnh mở app bằng lệnh (không chạm icon), có 1 lần thấy một nháy đen khoảng 0,1 giây trước màn chờ; 2 lần quay mở bằng cách chạm icon thì không thấy. Chưa biết trên máy thật có gặp không.
