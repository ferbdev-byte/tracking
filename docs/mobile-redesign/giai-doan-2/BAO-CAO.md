# App v2: làm lại giao diện app (06/11/2026)

Yêu cầu của chủ: "làm lại hoàn toàn giao diện app, dùng tasteskill.dev lên ý tưởng và design lại theo hướng của trang web, cho phép thiết kế khá đi nhưng thân thiện, có animation, dễ dùng".

**Trạng thái:** đã phát hành.
- `main` đã lên 12a86e5f.
- OTA nhóm `9d11d268-cb47-4f20-bca4-da6bb685a1ad` đã lên nhánh production, runtime 1.0.6.
- Không đổi API hay database, không cần deploy Render.

## Ý tưởng (từ tasteskill)

tasteskill có hướng riêng cho màn hình app ("app screens", bản 2.1.5). Hướng này yêu cầu ba điều:
- màn nào cũng trả lời một câu hỏi trước tiên, và khối lớn nhất là câu trả lời;
- màu dùng cho dữ liệu, không dùng cho khung;
- sản phẩm phải có "khuôn mặt" riêng, không giống một bộ mẫu.

Tôi chọn phong cách **pastel-consumer**: bo góc lớn, ô màu nhạt theo ý nghĩa, nút dạng viên thuốc. Phong cách này hợp với chủ trương giữ bảng màu web: navy là màu nhấn duy nhất, các ô màu nhạt lấy theo đúng nghĩa trên web, không dùng màu cam.

Phần "mạnh tay" nằm ở bốn điểm:
1. **Font Be Vietnam Pro**, vẽ riêng cho tiếng Việt.
2. **Dải navy** ở đầu Hôm nay, kèm đồng hồ ca cỡ lớn và **dải thời gian 07:30 → 17:30** (yếu tố chỉ app này có).
3. **Thanh tab nổi** có viên navy trượt theo tab đang chọn.
4. **Chuyển động có độ nảy:** nhấn thì lún rồi bật lại, các khối hiện dần khi mở màn, dải ca chạy đầy.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**
- **Toàn app:**
  - font mới cho mọi chữ;
  - thẻ bo 20, nút và bộ lọc dạng viên;
  - sheet bo 28, có độ nảy khi mở;
  - tiêu đề lớn (28) đặt thẳng trên nền, không còn dải trắng;
  - thanh tab nổi.
- **Hôm nay:** dải navy gồm lời chào, đồng hồ ca 40 px, dải ca 07:30 → 17:30 (phần đã làm đầy dần, chấm "bây giờ" nhấp nháy khi đang ghi), ô GPS / Điểm vị trí / Đồng bộ, và nút trắng (Bắt đầu ca / Check-in ảnh). Lối tắt có màu theo ý nghĩa như web: lương xanh lá, bảng công xanh dương, xin phép tím, báo cáo vàng.
- **Ca làm:** thẻ navy cho đồng hồ và tín hiệu GPS; thẻ "Bắt đầu ca làm" màu navy; quy định giờ có biểu tượng cho từng dòng.
- **Đăng nhập:** dải navy chứa lời chào, thẻ đăng nhập trắng nổi lên trên.
- **Tôi:** thẻ hồ sơ màu navy, ảnh đại diện có viền trắng.
- **Công việc, Lương, Đội, Nghỉ phép, Báo cáo, Thông báo:** bộ lọc và nút chuyển dạng viên, mục đang chọn tô navy.
- **Phiếu lương:** số tiền dùng font của app (không còn monospace).

**2. Người dùng thao tác thế nào:** không đổi. Cùng tab, cùng nút, cùng luồng; không bỏ chức năng nào.

**3. Giảm được bao nhiêu bước:** 0 bước. Đây là việc đổi giao diện. Phần dễ dùng hơn nằm ở chỗ khác:
- nút chính to hơn (56 px dạng viên);
- câu trả lời lớn nhất nằm ngay đầu màn;
- lối tắt có màu để nhận ra nhanh.

**4. API và database:** không đổi gì.

**5. Web và mobile:**
- Dùng chung bảng màu của web (navy và các ô màu nhạt theo ý nghĩa). Web không bị sửa.
- Lần phát hành gộp thêm thay đổi kế toán đợt 2 của phiên khác (API 61a69ee9, web dca447e3), đã có sẵn trên `main`. Phần app trong lần này chỉ gồm hai commit giao diện.

**6. Test nào đạt** (đều chạy trong worktree `w1app`):
- `npx tsc --noEmit`: đạt.
- 31/32 test `tests/*.test.cjs`: đạt.
  - Test còn lại, `mobile-assign-inbox`, hỏng y hệt trên commit gốc 01861043 (hiển thị "Xong 09:40" phụ thuộc ngày giờ máy). Đây là lỗi cũ.
- `tests/mobile-design.test.ts`: đạt, 42 cặp tương phản.
  - Test này mới thêm phần kiểm: mọi màu trên dải navy đạt 4.5:1, cỡ chữ 13–47 px, font đúng theo độ đậm.
- 7 test `.ts` khác (developer-tools, gap001, gap002b-sync, gap004, mobile-identity, syncLocationsOnly, watchdog) không chạy được bằng `tsx` ở cả commit gốc lẫn bây giờ. Đây là lỗi cách chạy, không phải lỗi mới.
- Test đã sửa vì thanh tab đổi cấu trúc và chuyển sang file `navigation/TabBar.tsx`: mobile-foundation, mobile-motion, accounting-mobile, shell-profile.
- **Emulator Android** (APK thử chỉ dành cho emulator, versionCode 1, trỏ vào API thử cục bộ; EAS 63baeb45 rồi 2ccb854d từ commit 2412ce4d):
  - font nạp được;
  - đăng nhập, điều khoản, Hôm nay, Ca làm (chưa vào ca và đang trong ca), Công việc, Lương, Tôi, sheet Đăng xuất;
  - Kế toán và sheet Ghi khoản (tài khoản kế toán);
  - Đội (tài khoản quản lý);
  - viên navy trượt (video `chuyen-tab.mp4`, ảnh từng khung `15-chuyen-tab-tung-khung.jpg`).

**7. Phần chưa chạy hoặc chưa kiểm**
- Chưa thử trên điện thoại thật. Chưa đo tốc độ.
- Chưa kiểm ở 360/320 dp và cỡ chữ hệ thống 130%. Emulator chỉ chạy ở 411 dp.
- Các màn phụ (chi tiết công việc, giao việc, bản đồ đội, chứng từ, ứng lương, chi tiết bút toán) chỉ đổi theo thành phần chung, chưa chụp riêng từng màn.
- Chấm đỏ ở nút chuyển Lương chưa thấy trên máy, vì tài khoản thử lúc đó không có phiếu mới.
- Bản OTA chưa được xác nhận đã về tới máy nhân viên nào.

**8. Commit**
- b6d88ba8: giao diện v2.
- 2412ce4d: sửa các lỗi thấy trên emulator. Chữ tab trắng nằm trên nền trắng khi đang chuyển; nhãn "MỚI" làm cắt chữ "Phiếu lương"; số tiền ở phiếu lương còn dùng monospace.
- 36271ae5, 12a86e5f: gộp `main`.
- Commit báo cáo này.

**9. Đã tự nghiệm thu được chưa:** được, trên emulator. Ảnh trong thư mục này đều là ảnh chụp thật từ emulator, trừ `xem-truoc-hom-nay-du-lieu-mau.jpg` (xem trước trên trình duyệt, dữ liệu mẫu, có ca đang chạy lúc 10:05).

## Ảnh

| Màn | Ảnh |
|---|---|
| Đăng nhập | `01-dang-nhap.jpg` |
| Hôm nay, nhân viên, ngoài giờ vào ca | `02-hom-nay-nhan-vien.jpg`, `03-hom-nay-cuon.jpg` |
| Hôm nay, đang trong ca (tài khoản IT) | `04-hom-nay-dang-trong-ca.jpg` |
| Ca làm, chưa vào ca / đang trong ca | `05-ca-lam-chua-vao-ca.jpg`, `06-ca-lam-dang-trong-ca.jpg` |
| Công việc, Lương, Tôi | `07-cong-viec.jpg`, `08-luong.jpg`, `09-toi.jpg` |
| Sheet Đăng xuất | `10-sheet-dang-xuat.jpg` |
| Kế toán (tài khoản kế toán) | `11-ke-toan-hom-nay.jpg`, `12-ke-toan.jpg`, `13-sheet-ghi-khoan.jpg` |
| Đội (tài khoản quản lý) | `14-doi.jpg` |
| Chuyển tab (từng khung, video) | `15-chuyen-tab-tung-khung.jpg`, `chuyen-tab.mp4` |
| Lỗi đã sửa: nhãn MỚI cắt chữ ở Lương | `loi-luong-truoc-sua.jpg` |

Ảnh trước khi làm lại: `../giai-doan-1/apk/`.

## Cách tự thử

- Mở app trên điện thoại đang cài APK 1.0.6, đóng hẳn rồi mở lại để nhận OTA. Bản mới có chữ Be Vietnam Pro, dải navy ở Hôm nay và thanh tab nổi.
- Tài khoản thử cục bộ nằm trong `apps/api-server/scripts/e2e-local.seed.example.json`: nv01, accountant, manager, vongoccuong.

## Rủi ro và quay lại

- **Font:** nếu font chưa nạp xong trong 3 giây hoặc nạp lỗi, app vẫn mở bằng font hệ thống (không chặn đăng nhập hay chấm công).
- **Phạm vi:** không đụng GPS, chấm công, hàng đợi đồng bộ, BackgroundTasks hay phiên đăng nhập. Chỉ sửa phần hiển thị.
- **Quay lại OTA:** đăng lại bản trước bằng lệnh dưới, với nhóm trước là `4d9dccb0` (commit f30cdf8b).

  ```bash
  npx eas-cli update:republish --group 4d9dccb0-9ec7-465f-be07-ed9f364b8e62 --destination-branch production
  ```

- **Bản sao lưu production mới nhất** vẫn là bản 05/11 22:58. Lần này không chạy migration nên không cần backup.

## Giả định đã ghi

- "theo hướng của trang web" được hiểu là giữ bảng màu web của FieldPulse (đúng ý chủ hôm 06/11: không cam, màu web ổn), và học cách làm của tasteskill.dev.
- Màu tím cho Xin phép và Nghỉ phép giữ đúng như web, dù tasteskill khuyên không dùng tím. Ý chủ (giữ màu web) được ưu tiên.
- `expo-font` không khai báo thêm trong `package.json`. Nó có sẵn trong Expo và trong APK 1.0.6, nên không phải đổi file lock.
