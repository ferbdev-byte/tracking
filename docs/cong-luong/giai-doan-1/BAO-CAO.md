# Làm lại Công & Lương trên web: báo cáo (07/11/2026)

Chủ yêu cầu "design lại công và lương". Đợt này làm theo đúng cách đã làm lại Kế toán:
- mỗi khu có màu, biểu tượng và một dòng nói khu đó để làm gì;
- đổi khu thì nội dung hiện lên nhẹ;
- mỗi kỳ lương cho thấy đang ở bước nào.

Không đổi URL, quyền, nút bấm hay API. Không có migration. App điện thoại không đổi.

## Đổi gì

| Chỗ | Trước | Bây giờ |
|---|---|---|
| Đầu trang Công & Lương | 2 tab chữ xám | 2 thẻ màu có biểu tượng và một dòng giải thích: **Kiểm tra chấm công** (xanh dương, "Giờ làm, đi trễ, quên kết thúc ca: ghi từ app") và **Lập & gửi lương** (xanh lá, "Nhập Excel công, lập phiếu lương, gửi nhân viên"). Thẻ chấm công có chip vàng "n ngày cần xem". |
| Cần xác nhận | Nút xám như hai nút bên cạnh | Chữ vàng; khi mở thì khung danh sách cũng viền vàng và có tiêu đề vàng. |
| Đổi khu, đổi chế độ xem | Nội dung thay ngay | Nội dung hiện lên trong 0,3 giây. Tắt khi máy bật "giảm chuyển động". |
| Danh sách kỳ lương | Chỉ có trạng thái kỹ thuật | Có dải "4 bước trả lương mỗi tháng" màu và cột **Đang ở bước** cho từng kỳ: Bước 1/4 Chưa có bảng công · Bước 2–3/4 Lập phiếu, chờ phát hành · Bước 4/4 Đã gửi phiếu, chờ chuyển tiền · Đã thu hồi. |
| Trang một kỳ lương | Nút và số liệu, không nói đang ở đâu | Khung **"Kỳ lương này đang ở bước nào"** với 4 bước màu, bước đang làm nổi lên (xem phần dưới). |
| Hộp xác nhận "Phát hành bảng công", "Xóa kỳ công", "Phát hành phiếu lương" | Tên kỳ và số nhân viên là chữ trắng trên nền trắng, chữ xanh, vàng, đỏ nhạt khó đọc (màu của giao diện tối cũ) | Chữ đậm màu thường, khung xanh hoặc vàng nhạt dễ đọc. **Đây là lỗi thật:** người duyệt không đọc được mình sắp phát hành cho bao nhiêu người. |

### Bốn bước của một kỳ lương

1. **Nhập công Excel** (xanh dương). Xong khi kỳ đã có bảng công; ghi "n nhân viên trong kỳ".
2. **Lập phiếu lương** (xanh lá). Ghi "x/y phiếu sẵn sàng". Xong khi đủ phiếu.
3. **SUPER_ADMIN duyệt và phát hành** (tím).
   - Kế toán đọc "Chờ SUPER_ADMIN kiểm tra và phát hành".
   - SUPER_ADMIN đọc "Bạn kiểm tra rồi bấm Phát hành phiếu lương".
   - Xong khi phiếu lương đã phát hành.
4. **Chuyển tiền cho nhân viên** (vàng). Ghi "Chuyển khoản ngoài hệ thống, rồi ghi ở Kế toán › Trả lương". **Bước này không bao giờ hiện là "xong"**, vì hệ thống không có bằng chứng tiền đã chuyển.

Kỳ đã thu hồi không có bước nào "đang làm"; khung ghi "Đã thu hồi: SUPER_ADMIN mở lại bản nháp để sửa".

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**
- Đã làm 3 màn: Công & Lương (`/timesheets`, `/payroll`, `/reconciliation`), danh sách kỳ lương và trang một kỳ (`/payroll/<id>`).
- Đã thử bằng trình duyệt trên bản chạy ở máy (database thử dựng từ migration và dữ liệu mẫu), với tài khoản SUPER_ADMIN và ACCOUNTANT, trên máy tính 1440 px và điện thoại 375 px.
- Ảnh trong `anh/`:
  - [01 Kiểm tra chấm công](anh/01-kiem-tra-cham-cong.jpg)
  - [02 Cần xác nhận](anh/02-can-xac-nhan.jpg)
  - [03 Lập & gửi lương (kế toán)](anh/03-lap-gui-luong-ke-toan.jpg)
  - [04 Kỳ lương, 4 bước (SUPER_ADMIN)](anh/04-ky-luong-4-buoc-super-admin.jpg)
  - [05 Hộp xác nhận phát hành đã đọc được](anh/05-hop-xac-nhan-phat-hanh.jpg)
  - [06 Kỳ lương (kế toán): không có nút phát hành, bước 3 "Chờ SUPER_ADMIN"](anh/06-ky-luong-ke-toan.jpg)
  - [07 Điện thoại: chấm công](anh/07-dien-thoai-cham-cong.jpg)
  - [08 Điện thoại: kỳ lương](anh/08-dien-thoai-ky-luong.jpg)

**2. Người dùng thao tác thế nào**
- Thao tác vẫn như cũ:
  1. Vào Công & Lương, chọn tháng.
  2. Bấm thẻ màu để chọn khu.
  3. Trong "Lập & gửi lương", bấm "Tiếp tục lập lương" để mở kỳ.
- Trên trang kỳ, khung 4 bước cho biết ai làm bước tiếp theo.

**3. Giảm được bao nhiêu bước**
- Số lần bấm không đổi.
- Thứ giảm là thời gian đọc để hiểu:
  - ở danh sách, mỗi kỳ ghi sẵn đang ở bước nào, không phải tự suy từ hai nhãn "Công: Bản nháp" và "Phiếu lương: Chưa gửi";
  - "Cần xác nhận" có số ngày hiện ngay trên thẻ.

**4. API và database xử lý ra sao**
- Không đổi gì.
- Bước của kỳ được tính ở trình duyệt từ dữ liệu sẵn có: trạng thái bảng công, trạng thái phiếu lương, số phiếu, số phiếu sẵn sàng.
- Không ghi gì thêm, không chạm tiền.

**5. Web và mobile đã liên thông chưa**
- Không cần: không đổi API.
- App điện thoại có màn riêng cho nhân viên (Ngày công, Bảng công, Phiếu lương). Các màn này đã làm lại ngày 06/11, dùng cùng màu với web mới: Bảng công xanh dương, Phiếu lương xanh lá. Đợt này không sửa app.

**6. Test nào đạt**
- Test mới `tests/work-pay-tabs.test.ts` đạt 3/3 nhóm. Các trường hợp:
  - màu và câu giải thích;
  - kỳ trống;
  - đang lập 3/5;
  - đủ phiếu, kiểm theo vai trò;
  - đã phát hành (bước 4 không bao giờ "xong");
  - số sẵn sàng lạ;
  - kỳ thu hồi;
  - nhãn ở danh sách.
- `calm-payroll.test.ts` **nay đạt hết**. Trước đây test này fail ở "không còn class tối", chính vì chữ trắng trong các hộp xác nhận vừa sửa. Lỗi cũ này có trên mọi bản trước, đã ghi trong các báo cáo trước.
- Đạt: `calm-payroll-adjust`, `financial-role-gating`, `payroll-usability`, `payroll-preparation`, `visual-guides`; `npx tsc --noEmit` đạt.
- Toàn bộ `npm run test:all`, `npm test` và `npm run build`: xem mục "Kết quả chạy toàn bộ" ở cuối.

**7. Phần nào chưa chạy**
- Chưa thử trên production với dữ liệu thật. Sẽ có sau khi Vercel lên bản mới; xem mục "Phát hành".
- Chưa thử kỳ đã phát hành phiếu và kỳ đã thu hồi trên trình duyệt. Dữ liệu mẫu chỉ có kỳ nháp. Hai trạng thái này được kiểm bằng test logic.
- Component `components/calm/SubTabs.tsx` nay không trang nào dùng (trước chỉ Công & Lương dùng). Mình không xóa, để chủ quyết.

**8. Commit nào**: xem mục "Phát hành".

**9. Đã tự nghiệm thu được chưa**
- Được, ở mức test và trình duyệt trên bản chạy ở máy, với hai vai trò SUPER_ADMIN và ACCOUNTANT.
- Quyền không đổi:
  - kế toán chỉ thấy "Lập & gửi lương";
  - kế toán không có nút phát hành;
  - ADMIN và IT vẫn thấy "Kiểm tra chấm công" như trước.

## Kết quả chạy toàn bộ (web)

- `npx tsc --noEmit -p .`: đạt.
- `npm run test:all`: **85/85 file đạt, 0 fail.** Đây là lần đầu không còn file nào fail. `calm-payroll` từng là file fail duy nhất, nay đạt nhờ sửa chữ trắng trong hộp xác nhận.
- `npm test`: cả chuỗi chạy tới test cuối (`work-pay-tabs`).
- `npm run build`: đạt; `/timesheets`, `/payroll`, `/payroll/[id]` build bình thường.

## Thử lại ở máy

- Dựng database thử, rồi bật API và web: `apps/api-server/scripts/dev-e2e-local.cjs` và `apps/web-admin/scripts/dev-e2e-local.cjs` (cấu hình trong `apps/api-server/scripts/e2e-local.seed.example.json`).
- Đăng nhập `superadmin` hoặc `accountant`. Mật khẩu nằm trong file seed đó.
- Mở `/timesheets`, rồi bấm Lập & gửi lương › Tiếp tục lập lương.

## Phát hành

- Commit `f32e9557`, nhánh `feat/cong-luong-redesign`, trên nền main `49ce22d8`. Đã push lên `main`.
- Chỉ đổi web, nên không cần deploy Render và không cần OTA.
- Vercel `tracking-bx5w0fm76`: Ready, Production.
  - Đã kiểm mã JS đang chạy trên fieldpulse-baolong.vercel.app (`/timesheets`, `/payroll`, `/payroll/<id>`), có đủ 3 câu mới: "ngày cần xem", "Kỳ lương này đang ở bước nào", "Lập phiếu, chờ phát hành".
- Quay lại bản trước: `npx vercel@latest promote https://tracking-bfmknv5ra-cuongvongocfes-projects.vercel.app --yes`.
