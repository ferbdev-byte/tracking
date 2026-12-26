# Kiểu C "Bảng hiệu ngoài trời" (đề xuất B240c 26/12/2026, chủ duyệt 07:35, app thật dùng từ B240d)

Hệ thiết kế mới cho app nhân viên, làm theo lệnh `lenh-b240c-thiet-ke-moi.txt`: bỏ Giấy & Mực và hai kiểu A, B. Chỉ giữ rồng y2 và mọi chức năng, logic, lệnh gọi API. Từ B240d, app thật và mọi bản build (APK, OTA) chỉ vẽ kiểu C (`UI_KIEU = 'c'` trong `src/theme/uiKieu.ts`), không có ô chọn kiểu. Ô **Kiểu** chỉ có trên thanh DEMO của bản demo web.

## Ý chính

- Người dùng thu gom, chở và tiêu hủy chất thải. Họ làm ngoài nắng gắt, thường một tay, mạng chập chờn.
- Đọc ở trên, bấm ở dưới. Con số chính in thật to thẳng trên nền, như chữ trên biển báo. Đồng hồ Hôm nay cao 144 px và không nằm trong khung.
- Một khối màu rừng chạy ngang màn ở đáy, gom thao tác chính và thanh tab vào vùng ngón cái.
- Vàng rồng là màu của nút chính và chỉ đặt trên nền rừng.
- Trạng thái nói bằng hình biển báo kèm chữ, không chỉ bằng màu.
- Không bóng đổ, trừ lớp nổi (sheet, toast, nút nổi). Không kính, không đốm trang trí, không hoạt ảnh lặp vô cớ.

## Màu và token

| Tên | Mã | Dùng cho |
| --- | --- | --- |
| Sương | `#F1F4EE` | nền mọi màn |
| Mực rừng | `#0D2B20` | chữ chính (13,7:1 trên nền) |
| Mực nhạt | `#44584D` | chữ phụ (6,9:1 trên nền) |
| Rừng | `#0E3B2C` | khối đáy, nút chính trên nền sáng, thẻ lương |
| Vàng rồng | `#F2C230` | nút chính trên rừng, tab đang chọn (chữ rừng 7,5:1) |
| Vàng đậm | `#D9A514` | vệt quét khi giữ nút (chữ rừng 5,6:1) |
| Viền | `#6A7D71` | ô nhập, nút viền (3,9:1 trên nền) |

- Xanh lấy từ màu lá của baolongscrap.vn, làm đậm cho đủ tương phản dưới nắng. Vàng lấy từ logo rồng y2.
- Màu trạng thái: xanh `#146637` trên `#DDF3E2`, vàng đất `#6B4E00` trên `#FFF1C2`, đỏ `#B3261E` trên `#FBE5E2`. Mọi cặp chữ đạt 4,5:1 trở lên (bài `tests/ui-kieu.test.cjs`).
- Vàng trên nền sương chỉ được 1,5:1, nên vàng không bao giờ nằm trên nền sáng. Bài kiểm cũng giữ luật này.
- Token nằm ở `designTokens.ts` (`outdoor`, `slab`, màu trạng thái C), `radius.ts`, `shadows.ts`, `typography.ts`, `fonts.ts`, `index.ts` (`DOCK_HEIGHT` 68).

## Chữ

- Big Shoulders Bold là chữ biển báo hẹp, dùng cho tiêu đề và con số lớn. Work Sans Regular và Bold dùng cho mọi chữ đọc. Cả hai theo giấy phép OFL, tệp giấy phép nằm cạnh tệp phông.
- Cả hai phông đủ dấu tiếng Việt (đã kiểm bảng mã glyph từng phông).
- Bậc chữ: đồng hồ 144, số chính 92 (68 trên khối Ca làm), tiêu đề màn 40, tiêu đề mục 26, lời chào 30, chữ thân 16, chú thích 15.
- Mọi dòng cao ít nhất 1,2 lần cỡ chữ để dấu tiếng Việt không bị cắt (bài `tests/mobile-design.test.ts`).
- Số lớn chỉ vẽ qua `ui/HeroFigure`: một dòng, tự thu nhỏ cho vừa, không bị cắt. Tiền và giờ dùng số đều nhau.

## Hình khối

- Thẻ bo 22, nút và ô nhập bo 16, sheet bo 28. Khối rừng ở đáy bo 28 hai góc trên, vuông ở dưới, chạy liền xuống dưới thanh tab.
- Nút cao tối thiểu 52 dp (nút lớn 60), ô nhập 52, nút quay lại 48 × 48.
- Nút viền và ô nhập có viền 2 px. Thẻ trắng nằm phẳng trên nền sương.
- Hình trạng thái trên chip: tròn là xong hoặc đang chạy, thoi là thông tin, tam giác là chờ hoặc cần chú ý, vuông là dừng hoặc lỗi, vòng rỗng là chưa bắt đầu.
- Đăng nhập: bảng rừng ở trên có rồng và lời chào chữ trắng. Nền sương trồi lên với hai góc 28, chứa ô nhập và nút.

## Chuyển động

- Bấm: nút lún còn 0,96 rồi bật lại theo lò xo (thẻ 0,98, nút giữ vào ca 0,97).
- **Giữ để vào ca** (`components/home/HoldPlate.tsx`): giữ nút thì vàng đậm quét từ trái sang phải trong 0,9 s rồi mới vào ca. Buông sớm thì vệt rút về và không vào ca, nên chạm nhầm trong túi không chấm công. Trình đọc màn hình thấy một nút, thao tác kích hoạt sẽ vào ca.
- Khối rừng nảy lên khi trạng thái ca đổi. Tab đang chọn mở tấm vàng theo lò xo.
- Khi máy bật Giảm chuyển động, mọi chuyển động tắt. Chỉ còn vệt quét lúc giữ nút, vì đó là phản hồi cho chính thao tác của người dùng.

## Từng màn

- Hôm nay: ngày, lời chào, đồng hồ lớn, vạch giờ ca. Khối rừng ở đáy có giờ vào ca và nút vàng **Giữ để vào ca**; trong ca là **Check-in ảnh**.
- Ca làm: trước ca có bảng rừng với đồng hồ và nút vàng giữ để vào ca. Trong ca, khối đáy hiện thời gian làm và thanh **Trượt để kết thúc ca**.
- Lương: thẻ rừng với số thực lĩnh ẩn đến khi bấm mắt, nút vàng **Xem chi tiết phiếu**, nhãn MỚI màu vàng.
- Điều khoản: chữ thân 16 (kiểu cũ là 14), nút cao 56, tiêu đề 40.
- Các màn khác (Ngày công, Nghỉ phép, Công việc, Thông báo, Tôi, máy ảnh check-in, mất mạng, màn trống, báo lỗi) dùng chung token, nút và hình trạng thái ở trên.

## Chưa làm và giới hạn

- Chưa thử trên điện thoại thật: lệnh cấm máy ảo, và đây là bản demo web.
- Gói app vẫn chứa phông của mọi kiểu: 475 KB phông C và 476 KB phông các kiểu cũ, giữ lại cho bản demo web. Gỡ code Giấy & Mực, A, B thì bỏ luôn phông cũ.
- Tên việc dài trên thẻ Công việc in bằng Big Shoulders 26 nên có thể xuống ba dòng. Chữ vẫn to, dễ đọc, nhưng thẻ dài hơn.
- B240d đổi `UI_KIEU` thành `'c'` và sửa các bài kiểm từng ghim kiểu cũ. Phông nạp lúc mở app (`services/AppFonts.ts`, `Font.loadAsync`), không phải mã native, nên có lẽ OTA là đủ, không cần APK mới. Điều này chưa thử trên điện thoại.
- B240e (anh chọn biểu tượng D, 26/12/2026 08:41): biểu tượng và màn khởi động hệ thống dùng nền sương `#F1F4EE`. Ảnh splash là khung đầu của Mở app: rồng không đĩa, rộng 97 dp, đúng chỗ `LaunchIntro` vẽ khung đó. Mở app bắt đầu từ khung này, không còn hiện dần và cuộn vào vòng. Màn khởi động nằm trong APK, nên thay đổi này cần APK 1.0.8.
