# Công & Lương trên app: màn Lương cùng màu với web (08/11/2026)

Giai đoạn 1 đã làm lại Công & Lương trên web (07/11, commit `f32e9557`). Giai đoạn này đưa cùng cách làm sang màn **Lương** của app nhân viên:
- mỗi mục có màu riêng;
- dưới các nút mục có một dòng nói mục đó để làm gì;
- đổi mục thì nội dung hiện lên nhẹ.

Không đổi API, database, quyền, đường dẫn hay mã native. App chỉ đổi phần JavaScript nên gửi được bằng OTA cho máy đang chạy APK 1.0.6.

## Đổi gì

| Chỗ | Trước | Bây giờ |
|---|---|---|
| 3 nút mục: Phiếu lương · Bảng công · Ứng lương | Chữ xám; mục đang chọn tô xanh navy | Tên mỗi mục mang màu của mục đó. Mục đang chọn được tô kín bằng màu ấy, chữ trắng. |
| Màu | Một màu navy cho cả ba | **Phiếu lương** xanh lá `#0F6E56`, giống "Lập & gửi lương" trên web. **Bảng công** xanh dương `#185FA5`, giống "Kiểm tra chấm công". **Ứng lương** nâu đỏ `#993C1D`, giống "Ứng và công nợ" ở Kế toán. |
| Dòng giải thích | Không có | Một dòng trong khung cùng màu, có biểu tượng: "Số tiền thực lĩnh của bạn mỗi tháng", "Ngày công, ngày nghỉ, tăng ca mỗi kỳ lương", "Khoản bạn ứng trước, sẽ trừ vào phiếu lương". |
| Đổi mục | Nội dung thay ngay | Nội dung hiện lên trong 0,32 giây, giống lúc mở màn. Tắt khi máy bật "giảm chuyển động". |
| Ứng lương chưa có khoản nào | Khung "Chưa có khoản ứng lương" dính sát hai mép màn hình | Có lề hai bên như các thẻ khác. |
| Chữ to trên máy hẹp | Tên các mục có thể chạm vào nhau | Tên mục tự thu nhỏ (tối đa còn 80 %) thay vì tràn. |

Chấm đỏ "có phiếu mới", nhãn MỚI, mở đúng mục từ thông báo, kéo để làm mới: giữ nguyên.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**
- Màn Lương của app: tab **Lương** của nhân viên, và Tôi › Phiếu lương của quản lý và kế toán (cùng một màn).
- Đã thử trên emulator Android (`fp_test`, Pixel 7) với APK thử chỉ dành cho emulator, API thử ở máy, database thử mới dựng từ migration và dữ liệu mẫu, tài khoản nhân viên `nv01`.
- Ảnh trong `anh/`:
  - [01 Phiếu lương](anh/01-phieu-luong.jpg)
  - [02 Bảng công](anh/02-bang-cong.jpg)
  - [03 Ứng lương](anh/03-ung-luong.jpg)
  - [04 Chữ to 1,3 trên máy 360 dp](anh/04-chu-to-may-hep.jpg)

**2. Người dùng thao tác thế nào**
- Như cũ: mở tab Lương, bấm Phiếu lương, Bảng công hoặc Ứng lương.
- Mục nào đang mở thì nhìn màu là biết; dòng ngay dưới nói mục đó chứa gì.

**3. Giảm được bao nhiêu bước**
- Số lần bấm không đổi.
- Giảm thời gian đọc: màu trên app trùng với màu trên web, nên kế toán và nhân viên nói cùng một kiểu, ví dụ "mục xanh lá là phiếu lương".

**4. API và database xử lý ra sao**
- Không đổi gì. Không ghi thêm dữ liệu, không chạm tiền.

**5. Web và mobile đã liên thông chưa**
- Có, về màu: Phiếu lương và Bảng công dùng đúng mã màu của hai khu Công & Lương trên web; Ứng lương dùng màu của khu Ứng và công nợ trong Kế toán (web và app).
- Dữ liệu vẫn lấy từ cùng API như trước.

**6. Test nào đạt**
- `tests/mobile-pay.test.cjs` có thêm phần kiểm:
  - đúng ba màu theo thứ tự;
  - mọi cặp màu đọc được ở mức 4,5:1: tên mục trên nền trắng, chữ trắng trên mục đang chọn, biểu tượng trên ô màu, dòng giải thích trên khung;
  - mở Lương thì chỉ hiện dòng của mục đang mở;
  - mở từ thông báo vào Bảng công hay Ứng lương thì hiện đúng dòng của mục đó;
  - không câu nào nói "đã nhận tiền" hay "đã chuyển khoản".
- Đạt: `mobile-pay`, `salary-advance-mobile`, `bank-feed-mobile`; `npx tsc --noEmit`.
- Cả bộ test app: 33/34 file `.cjs` và 11/18 file `.ts` đạt. 8 file còn lại **cũng fail y hệt trên main gốc `06817e1b`** (đã chạy lại trên một bản sạch của commit đó), tức là lỗi cũ, không do giai đoạn này:
  - `mobile-assign-inbox.test.cjs`: chờ chữ "Xong 09:40", app ghi "Xong 09:40 04/11" vì hôm nay đã là 08/11 (test cố định ngày);
  - `developer-tools`, `gap001-mobile-sqlite-ownership`, `gap002b-sync-403-quarantine`, `gap004-retention-and-retry`, `mobile-identity`, `syncLocationsOnly`, `watchdog` (`.ts`).

**7. Phần nào chưa chạy**
- Chưa thử trên điện thoại thật; mới thử trên emulator.
- Hiệu ứng hiện lên khi đổi mục: ảnh chụp bằng adb chậm hơn 0,32 giây nên không bắt được khung giữa chừng. Hiệu ứng dùng lại đúng cách của màn mở (`ScreenReveal`), và tắt khi máy bật giảm chuyển động.
- Màn Ngày công của tôi, chi tiết phiếu lương, chi tiết bảng công: không đổi. Các màn này đã dùng màu ô số liệu giống web từ đợt 06/11.

**8. Commit nào**: xem mục "Phát hành".

**9. Đã tự nghiệm thu được chưa**
- Được, ở mức test và emulator, với tài khoản nhân viên.
- Không đổi quyền: nhân viên vẫn chỉ thấy phiếu, bảng công và khoản ứng của mình, đã phát hành.

## Thử lại ở máy

- Database thử và API: `apps/api-server/scripts/dev-e2e-local.cjs` (cấu hình `apps/api-server/scripts/e2e-local.seed.example.json`). Lần này đã sửa tạm sang database mới `p0test_luong_app`, cổng API 4011, rồi trả file về đúng bản gốc.
- App: APK thử chỉ dành cho emulator dựng theo ghi chú `android-emulator-testing` (hồ sơ EAS tạm `preview-emulator`, không commit).
- Đăng nhập `nv01`, mật khẩu nằm trong file seed. Mở tab Lương.

## Phát hành

- Commit, nhánh `feat/cong-luong-app`, trên nền main `06817e1b`; đã push lên `main`:
  - `1739246b`: đổi màu ba mục, thêm dòng giải thích và hiệu ứng;
  - `b0f92972`: sửa hai điểm thấy trên emulator (dòng giải thích bị rớt chữ, khung Ứng lương dính mép);
  - `03a46161`: tên mục tự thu nhỏ khi chữ to trên máy hẹp.
- Không có thay đổi API hay web, nên không cần deploy Render. Vercel tự build lại web từ lần push này; web không đổi gì.
- **App: OTA nhóm `0c76d69c`** trên nhánh `production`, runtime 1.0.6, Android.
  - Gửi từ một bản sạch của `03a46161` (`git archive`, `npm ci`), với các biến của hồ sơ `production` trong `eas.json`.
  - Đã kiểm bundle: trỏ API `tracking-ih70.onrender.com`, có các câu mới, không có địa chỉ API thử của emulator.
  - Điện thoại cài APK 1.0.6 nhận bản này ở lần mở app thứ hai sau khi có mạng (lần đầu tải về, lần sau chạy).
- Quay lại bản trước: gửi lại nhóm OTA trước đó `3d118045` (Video hướng dẫn Kế toán):
  `npx eas-cli update:republish --group 3d118045-cf50-4598-a207-af75f918ab3f --branch production`.
- APK thử chỉ dành cho emulator: `C:\Android\apk\FieldPulse-preview-emulator-ONLY-v9-luong.apk` (EAS `b493c994`). Không phát cho nhân viên.
