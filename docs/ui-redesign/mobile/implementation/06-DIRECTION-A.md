# 06 · Hướng A "Xanh thương hiệu" — triển khai vào app mobile

Ngày: 04/11/2026. Chủ sản phẩm thấy giao diện Calm đầu tiên "đơn điệu, chỉ màu trắng, ít thông tin". Đã so 3 hướng màu trên canvas (hàng 8) và chọn **hướng A**, duyệt bản áp cho 14 màn (hàng 7, `designs/fieldpulse-accounting-screens/project/Mobile*.dc.html`), rồi duyệt triển khai.

Chức năng giữ nguyên 100%: không đổi API, payload, khóa lưu trữ, schema SQLite, hàng đợi, đồng bộ, khung giờ riêng tư, RBAC, thông báo đẩy hay deep link. Không cài gói mới.

## Đã đổi

| Phần | Chỗ trong code | Thay đổi |
|---|---|---|
| Màu hướng A | `src/theme/designTokens.ts` (`brand`), `src/theme/index.ts` (`theme.brand`) | Thêm cam (nút chính), xanh trời (chữ phụ trên navy), các màu nhạt cho từng tính năng (xanh, xanh ngọc, cam, tím), chấm trạng thái ca, huy hiệu đỏ. Bộ `calm` giữ nguyên vì phải trùng hệ thiết kế dùng chung với web (`designs/fieldpulse-accounting/project/tokens.json`, kiểm bằng `tests/mobile-design.test.ts`). |
| Bo góc | `src/theme/radius.ts` | Nút/ô nhập 12, thẻ 18, sheet 24 (trước 6/10/16). |
| Nút | `src/components/ui/Button.tsx` | `primary`/`accent` nền cam, chữ trắng. Các kiểu khác giữ nguyên. |
| Chip | `src/components/ui/Chip.tsx` | Bo tròn hẳn. |
| Phần đầu màn | `src/components/ui/ScreenHeader.tsx` + 12 màn dùng nó | Nền navy phủ cả vùng thanh trạng thái, tiêu đề trắng, phụ đề xanh trời, nút quay lại trắng, bo góc dưới 24. Các màn bỏ cạnh `top` của `SafeAreaView` ngay trước phần đầu màn. Màn Tôi giữ phần đầu trong vùng cuộn: vùng an toàn nền navy, vùng cuộn nền sáng. |
| Ca làm | `src/screens/TrackingScreen.tsx` | Phần đầu màn riêng cũng sang navy, tiêu đề trắng, icon lịch sử trắng. |
| Thanh trạng thái | `App.tsx`, `src/screens/LoginScreen.tsx`, `src/components/TermsGate.tsx` | Mặc định chữ sáng (đặt trước cây điều hướng). Đăng nhập và màn Điều khoản nền sáng nên tự đặt chữ tối khi đang hiện. |
| Thanh tab | `src/navigation/AppNavigator.tsx` | Viên nổi bo 22, có bóng, cách mép 12; tab đang chọn nền navy, icon và chữ trắng. Vẫn 5 tab theo vai trò, vùng chạm 56 px. |
| Nút trên nền navy | `LeaveScreen.tsx`, `PayrollListScreen.tsx` | Nút "+" Nghỉ phép nền cam; nút icon của Lương/Bảng công có nền trắng. |
| Hôm nay | `src/components/home/HomeDashboard.tsx`, `src/screens/HomeScreen.tsx` | Xem mục dưới. |
| Đếm điểm GPS | `src/services/LocationQueue.ts` `countLocationsSince` | Câu `SELECT COUNT(*)` chỉ đọc; không đổi bảng hay cách ghi. |

### Màn Hôm nay (theo `MobileHome.dc.html`)

- **Đầu màn navy:** ngày, "Chào <tên>", chuông có số thông báo chưa đọc (chỉ hiển thị, vì app chưa có màn danh sách thông báo), avatar mở Tôi.
- **Ca làm trong đầu màn:**
  - chip trạng thái có chấm màu, đồng hồ giờ làm lớn;
  - giờ vào ca và tổng phút tạm rời, đọc từ dữ liệu ca đã lưu trên máy;
  - thanh tiến độ 07:30 → 17:30 (tăng ca tới 22:00), có dải nghỉ trưa 11:30–13:00 theo đúng tỷ lệ;
  - ba ô: GPS (cùng khung giờ riêng tư với Ca làm), số điểm vị trí hôm nay (SQLite trên máy), số mục chờ đồng bộ;
  - nút cam "Bắt đầu ca" hoặc "Mở Ca làm";
  - khóa vào ca sau 08:15 trừ IT (`canStartAttendance`), cảnh báo chưa cấp quyền vị trí, dòng đồng bộ, câu khung giờ.
- **Đội hôm nay** (MANAGER/ADMIN/SUPER_ADMIN): bốn số từ `GET /api/v1/admin/dashboard`, cùng số tab Đội đang dùng: tổng nhân sự, đã vào ca, chưa vào ca, tín hiệu cũ. Lỗi 403 thì ẩn khối, lỗi khác thì hiện lỗi kèm "Thử lại".
- **Tháng N của bạn:**
  - công chuẩn bằng số ngày trừ 4, và 4 Chủ nhật đầu tháng, theo quyết định 03/11/2026; máy chủ cũng dùng quy tắc `standardWorkDays`;
  - lương thực nhận của phiếu gần nhất, ẩn mặc định, có nút "Hiện số tiền";
  - bảng công gần nhất (ngày công trên công chuẩn);
  - lỗi tải phiếu hiện "Chưa tải được", không hiện "Chưa có".
- **Khối khác:**
  - Việc hôm nay, dùng `buildTodos` như cũ, mỗi loại việc có màu riêng;
  - Lối tắt nhiều màu, "Nhân sự" chỉ hiện cho vai trò khác Nhân viên;
  - Nhịp hoạt động, Thời tiết, thẻ quyền riêng tư;
  - nút "Làm mới" và kéo xuống để làm mới.
- **Giữ đủ trạng thái:** đang tải, lỗi, trống, ngoại tuyến, chưa có quyền vị trí.

## Khác prototype

- **Navy:** giữ `#1B2F5B` của hệ dùng chung, prototype dùng `#16295A`; nhìn gần như trùng.
- **Viền ô nhập:** giữ `#8A94A3`, vì `#98A2B3` của prototype chỉ đạt 2,6:1, chưa đủ 3:1.
- **Chữ cam trên nền cam nhạt:** dùng cam đậm `#9A3412`, vì `#C2410C` chỉ đạt 4,36:1.
- **Font Be Vietnam Pro chưa thêm:** cần gói font mới hoặc file font, mà quy tắc là không cài gói mới. App vẫn dùng font hệ thống, vẫn hiển thị đúng dấu tiếng Việt.
- **"Đội hôm nay":** prototype vẽ "tạm rời" và "tăng ca", nhưng API bảng điều khiển không trả hai số này, nên dùng bốn số đang có.

## Kiểm tra

| Kiểm | Kết quả |
|---|---|
| `npx tsc --noEmit` | 0 lỗi |
| `node tests/*.cjs` | 26/26 pass |
| `npx tsx tests/*.ts` | 8 pass; 7 hỏng sẵn do môi trường, đúng danh sách trước (developer-tools, gap001, gap002b-sync, gap004, mobile-identity, syncLocationsOnly, watchdog) |
| `tests/mobile-design.test.ts` | thêm 11 cặp tương phản của hướng A, tổng 37 cặp đều ≥ 4,5:1 |
| Test mới | `home-shift`: quy tắc tháng, thanh tiến độ, trạng thái GPS. `mobile-presentation`: khối Tháng này, ẩn lương, lỗi khác trống, số chưa đọc, giờ vào ca, khối Đội |
| `npx expo export --platform android` | đóng gói được (7,1 MB) |

Test cũ phải sửa để giữ cùng tiêu chí:
- `mobile-foundation` đi theo cây thanh tab mới (khung › viên);
- `shell-profile` và `terms-consent` thêm mock `expo-status-bar`.

## Kiểm bằng mắt trên máy thật (chưa làm)

- Mọi màn có phần đầu: nền navy phủ vùng thanh trạng thái, chữ thanh trạng thái màu sáng, không bị hở dải sáng ở trên.
- Đăng nhập và Điều khoản: chữ thanh trạng thái màu tối.
- Thanh tab nổi không che nội dung cuối danh sách.
- Hôm nay: chữ dưới thanh tiến độ không chồng nhau trên máy hẹp; ô "Lương" co chữ vừa khung.

## Rủi ro

- Thứ tự gắn thanh trạng thái dựa vào việc Đăng nhập được gỡ khỏi màn hình bằng `navigation.replace`. Nếu sau này đổi sang `navigate`, chữ thanh trạng thái có thể giữ màu tối trên nền navy.
- Phát hành qua OTA, chỉ đổi JS. Không có thay đổi native.
