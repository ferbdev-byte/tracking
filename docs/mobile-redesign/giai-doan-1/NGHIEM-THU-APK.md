# Nghiệm thu giao diện app trên APK thật (emulator Android) — 06/11/2026

Nhánh `feat/salary-advance`, thư mục `C:\Users\CUONG\w1ux`.

Đợt này không push, không deploy API, không phát OTA và không đụng tới APK 1.0.6 nhân viên đang dùng.

## Tóm tắt

**Cách kiểm:**
- Build APK thử từ đúng nhánh hiện tại, cài lên emulator Android 15 (máy ảo Pixel 7, 1080 × 2400, 411 dp).
- App chạy với API thử nghiệm trên máy này và dữ liệu mẫu.
- Mọi ảnh dưới đây chụp thẳng từ màn hình emulator (`adb exec-out screencap`), không phải ảnh mockup.

**Màu: đúng bảng màu web.**
- Navy là màu nhấn duy nhất (nút chính, tab đang chọn, đường dẫn).
- Ô số liệu tô nhạt theo nghĩa, giống web:
  - xanh lá: Thu tháng này;
  - xám xanh: Chi tháng này;
  - xanh dương: Còn phải thu, Công chuẩn, Ngày công;
  - vàng hổ phách: Còn phải trả, Tăng ca;
  - tím: Ngày nghỉ, Nghỉ phép, Vắng.
- Giao diện không có màu cam.

**Máy thật lộ ra 4 lỗi trình bày mà ảnh xem trước trên trình duyệt không thấy. Cả 4 đã sửa ở commit `90b8db9e`:**
1. **Số tiền dài bị cắt.** "Chi tháng này" 11.116.461.111 hiện thành "11.116.461…", ở màn 320 dp và ở màn 360 dp khi cỡ chữ hệ thống là 130%.
2. **Nhãn dài bị cắt.** "Điều chỉnh lương chờ duyệt" (tài khoản Quản trị cấp cao) thành "Điều chỉnh lương chờ duy…", ngay ở cỡ màn phổ biến 411 dp.
3. **Chữ tab bị cắt.** "Công vi…" ở 320 dp; "Hôm n…" và "Công v…" ở 360 dp khi chữ 130%.
4. **Lịch Ngày công chỉ có 6 cột.** "CN" rớt xuống dòng dưới và mọi ngày nằm sai thứ: ngày 02/11 (thứ Hai) nằm dưới cột T4. Lỗi này có từ trước khi làm lại giao diện; code lịch có từ commit `eaf53468`.

**Codex review, 2 lượt:**
- Lượt 1: 4 điểm. Hai điểm đúng là lỗi (số 1 và 2 ở trên), hai điểm không phải lỗi.
- Lượt 2, sau khi sửa: review chuẩn báo không còn lỗi cần xử lý. Review theo tiêu chí xác nhận hai lỗi đã sửa, còn 3 ý mức thấp; giải thích ở mục Codex.

**Test:**
- Typecheck đạt.
- 40 tệp test đạt. 8 tệp lỗi y hệt trên commit trước khi làm lại giao diện (`3d04241b`), là lỗi cũ của môi trường test.
- Bản build JS Android đạt. Hai lần build APK trên EAS đều đạt.

## Ảnh trước / sau khi sửa (chụp trực tiếp từ APK)

| Màn | Trước (APK lần 1, commit `1101950b`) | Sau (APK lần 2, commit `90b8db9e`) |
|---|---|---|
| Kế toán, 320 dp | ![](apk/truoc-04-ke-toan-320dp.jpg) | ![](apk/sau-04-ke-toan-320dp.jpg) |
| Kế toán, 360 dp, chữ 130% | ![](apk/truoc-05-ke-toan-360dp-chu-130.jpg) | ![](apk/sau-05-ke-toan-360dp-chu-130.jpg) |
| Hôm nay (Quản trị), 411 dp | ![](apk/truoc-06-hom-nay-quan-tri-411dp.jpg) | ![](apk/sau-06-hom-nay-quan-tri-411dp.jpg) |
| Hôm nay (Quản trị), 320 dp | ![](apk/truoc-07-hom-nay-quan-tri-320dp.jpg) | ![](apk/sau-07-hom-nay-quan-tri-320dp.jpg) |
| Ngày công, 411 dp | ![](apk/truoc-08-ngay-cong-411dp.jpg) | ![](apk/sau-08-ngay-cong-411dp.jpg) |

Ba màn ở cỡ thường (411 dp, chữ 100%) không có lỗi:
- Hôm nay: ![](apk/truoc-01-hom-nay-411dp.jpg)
- Tháng của bạn: ![](apk/truoc-02-hom-nay-thang-411dp.jpg)
- Kế toán, có số lớn 11,1 tỷ đ: ![](apk/truoc-03-ke-toan-411dp.jpg)

## APK thử

- **File:** `C:\Android\apk\FieldPulse-preview-emulator-ONLY-v2.apk`.
  - Build EAS `a0edf64c-b235-4cd4-b417-62d18efeb066`, profile `preview-emulator`, bản 1.0.6, versionCode 1.
  - Lần 1: `FieldPulse-preview-emulator-ONLY.apk`, build `8b2d530f-bb23-4719-a406-537b82fc64da`.
- **Chỉ dùng trên emulator của máy này:**
  - trỏ tới API thử nghiệm `http://10.0.2.2:4011`, không phải API production, và cho phép http;
  - tắt OTA;
  - versionCode 1, nên Android từ chối cài đè lên APK 1.0.6 (versionCode 10). Điện thoại nhân viên không bị ảnh hưởng.
- **Cấu hình build tạm** chỉ tồn tại trong lúc tải mã lên EAS, rồi được trả lại như cũ và không commit. Gồm:
  - profile `preview-emulator` thêm vào `eas.json`;
  - `app.config.js` đọc biến `FP_PREVIEW_EMULATOR`;
  - bản sao `google-services.json`.

## 9 câu hỏi

1. **Đã làm gì trên giao diện thật:**
   - Cài APK lên emulator, đăng nhập bằng tài khoản mẫu Kế toán và Quản trị cấp cao.
   - Chụp Hôm nay, Kế toán, Ngày công ở 411 / 360 / 320 dp và ở cỡ chữ hệ thống 130%.
   - Sửa 4 lỗi trình bày nêu trên.
2. **Người dùng thao tác thế nào:** không đổi. Số tiền dài tự thu nhỏ cho vừa ô (không nhỏ hơn 13 px), nhãn dài xuống dòng, chữ tab tự thu nhỏ trên máy hẹp, lịch đúng 7 cột từ T2 tới CN.
3. **Giảm được bao nhiêu bước:** số bước không đổi. Người dùng không còn phải đoán số tiền bị cắt hay ngày nằm lệch thứ.
4. **API và database:** không đổi. Dữ liệu mẫu nằm trên database thử nghiệm (container `tracking_ux_e2e`), API thử chạy ở cổng 4011.
5. **Web và mobile liên thông chưa:**
   - Cùng màu với web: 19/19 màu trong `designs/fieldpulse-accounting/project/tokens.json` và 6/6 cặp màu ô so với `calm-accent.css` đều khớp.
   - Cùng API như các giai đoạn trước.
6. **Test nào đạt:** xem mục Kiểm thử.
7. **Phần nào chưa chạy:**
   - Chưa thử trên điện thoại thật, mới thử trên emulator.
   - Camera, push, GPS nền và vân tay chưa thử trong đợt này.
   - Chưa đo tốc độ.
   - APK chính thức (biểu tượng mới, versionCode 11) chưa build.
8. **Commit:** `90b8db9e` (4 bản sửa và test) và commit báo cáo này. Chưa push.
9. **Đã tự nghiệm thu được chưa:** đạt cho 3 màn trên emulator. Chờ chủ nghiệm thu.

## Codex review

Codex chạy bằng bản CLI trong app Codex của chủ (đăng nhập ChatGPT), chế độ chỉ đọc, trên một bản sao code sạch không chứa tệp bí mật.

| Lượt | Phạm vi | Kết quả |
|---|---|---|
| 1, review chuẩn | `3d04241b` → `1101950b` | Không thấy lỗi cụ thể |
| 1, theo tiêu chí (màu, trợ năng, màn hẹp, số liệu, hồi quy) | như trên | 4 điểm, xem bảng dưới |
| 2, review chuẩn | bản sửa `1101950b` → `90b8db9e` | "Không có lỗi cần xử lý" |
| 2, theo tiêu chí | `3d04241b` → `90b8db9e` | 2 lỗi đã sửa xong; còn 3 ý mức thấp |

| Điểm Codex nêu | Kết luận |
|---|---|
| Số tiền dài bị cắt ở 320 dp | **Đúng là lỗi.** Thấy trên emulator, đã sửa |
| Nhãn "Điều chỉnh lương chờ duyệt" bị cắt | **Đúng là lỗi**, xảy ra cả ở 411 dp. Đã sửa |
| Bộ nhớ đệm không bị xoá khi đăng xuất | **Không phải lỗi.** Bộ nhớ đệm chỉ nằm trong RAM, mỗi người một khoá riêng (`acct:<mã người dùng>:…`); Codex cũng xác nhận không có rò chéo giữa hai người. Người cũ đăng nhập lại chỉ thấy số của chính mình kèm giờ cập nhật, rồi số được làm mới ngay. Nếu muốn chặt hơn, có thể thêm lệnh xoá khi đăng xuất; tôi không tự sửa vì chưa có lỗi |
| Ô tĩnh không khai báo vai trò cho trình đọc màn hình | **Không phải lỗi.** Ô có `accessible` và nhãn đầy đủ; TalkBack đọc đúng nhãn |
| Chữ tab có thể nhỏ dưới 13 px | **Chấp nhận.** Chỉ xảy ra trên màn ≤ 320 dp ở cỡ chữ 100% (khoảng 11 px, bằng cỡ chữ tab của app cũ). Đổi lại, chữ không bị cắt |

## Kiểm thử (lệnh đã chạy trong `apps/mobile`)

- `npx tsc --noEmit`: **đạt**, trước và sau khi sửa.
- `node tests/accounting-mobile.test.cjs`: **18/18 đạt**. Phần mới kiểm 4 bản sửa: số tiền tự thu nhỏ, nhãn xuống dòng, chữ tab tự thu nhỏ, lịch dùng 14,28%.
- `npx tsx tests/mobile-design.test.ts`: **đạt**. Màu khớp web, đủ tương phản 4,5:1.
- **Cả bộ test (48 tệp, chạy từng tệp): 40 đạt, 8 lỗi.**
  - Cả 8 lỗi y hệt trên `f60628c3` và `3d04241b` (chạy trên bản sao sạch của từng commit):
    - `developer-tools`: `__DEV__` chưa định nghĩa;
    - `gap001`, `watchdog`: thiếu `Notifications.setNotificationHandler`;
    - `gap002b`, `gap004`, `mobile-identity`: không dịch được `react-native/index.js`;
    - `syncLocationsOnly`: lỗi getter;
    - `mobile-assign-inbox`: test phụ thuộc ngày. Khi cố định giờ máy về ngày mẫu 04/11/2026, test này đạt cả trên commit sửa lẫn trên `3d04241b`.
  - Không có lỗi mới.
- `npx expo export --platform android`: **đạt** (gói Hermes 7,5 MB).
- EAS build APK: **đạt** cả 2 lần.

## Cách tự thử lại trên máy này

1. Bật emulator:
   ```
   C:\Android\Sdk\emulator\emulator.exe -avd fp_test
   ```
   (thêm `-no-window` nếu không cần cửa sổ).
2. Bật API thử nghiệm: `docker start tracking_ux_e2e`, rồi chạy `node scripts/dev-e2e-local.cjs` trong `apps/api-server`. Cấu hình cổng 4011 / container `tracking_ux_e2e` phải sửa tạm trong `scripts/e2e-local.seed.example.json` và trả lại sau khi thử.
3. Cài APK:
   ```
   C:\Android\Sdk\platform-tools\adb.exe install -r C:\Android\apk\FieldPulse-preview-emulator-ONLY-v2.apk
   ```
4. Đăng nhập bằng tài khoản mẫu `accountant` (Kế toán) hoặc `superadmin` (Quản trị cấp cao). Mật khẩu ở trường `password` của `apps/api-server/scripts/e2e-local.seed.example.json`.
5. Đổi cỡ màn để thử máy hẹp: `adb shell wm density 480` (khoảng 360 dp) hoặc `540` (khoảng 320 dp); trả lại bằng `adb shell wm density reset`. Đổi cỡ chữ: `adb shell settings put system font_scale 1.3`; trả lại bằng `1.0`.

## Chuẩn bị phát hành (chưa phát hành)

- **Đang tạm giữ.** Chủ đã chọn "Bắt đầu phát hành". Tôi giữ lại vì phiên "Sửa lỗi Kế toán web trước khi phát hành" vẫn đang sửa lỗi trên một nhánh tách từ `90b8db9e`. Phát hành ngay sẽ đưa các lỗi web đó lên production.
- **Nội dung bản phát hành:** từ `origin/main` `14f34f79` lên HEAD của nhánh này, tua thẳng (fast-forward) được. Gồm 23 commit cộng commit báo cáo này, và 4 migration mới.
- **Chạy thử migration: đạt.** Thử trên database `p0test_rel`, không phải production.
  - Dựng database theo schema ở `14f34f79`, ghi nhận 35 migration cũ là đã chạy, giống production.
  - `prisma migrate deploy` áp 4 migration mới: đạt.
  - Chạy lại từng file lần hai: không lỗi.
  - 4 bảng mới đều bật RLS.
- **Dữ liệu cũ không vi phạm ràng buộc mới.** Mỗi CHECK mới hoặc rộng hơn ràng buộc cũ, hoặc chỉ áp lên cột mới thêm:
  - nhãn giao dịch ngân hàng thêm `PERSONAL` và `ADVANCE_RETURN`;
  - loại tệp chứng từ thêm xlsx và docx, giữ jpeg/png/pdf như cũ.

  Chưa đối chiếu trực tiếp trên dữ liệu production, vì cần chủ cấp quyền truy cập khi sao lưu.
- **OTA:** code mới chỉ dùng các module native đã có trong APK 1.0.6, đối chiếu với `package.json` ở commit build 1.0.6 `9d51d926`. Vì vậy giao diện mới đến điện thoại qua OTA được. Riêng biểu tượng mới cần APK chính thức versionCode 11.

## Rủi ro còn lại / ghi chú

- Màu thông báo trên đèn LED (`lightColor '#FF986A'` trong `src/services/PushNotifications.ts`) còn là cam. Đèn này mặc định không bật và không phải giao diện, nên chỉ ghi lại.
- Ảnh chụp từ emulator. Màu trên màn điện thoại thật có thể lệch nhẹ theo từng máy.
- Biểu tượng app mới và màu thông báo navy chỉ có khi cài APK chính thức mới (versionCode 11). Phần giao diện còn lại đi qua OTA được: mọi module native mà code mới dùng đều đã có trong APK 1.0.6.
