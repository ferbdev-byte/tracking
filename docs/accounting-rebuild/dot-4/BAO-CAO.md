# Làm lại Kế toán, đợt 4 (phần a): Ghi nhanh tự điền như lần trước

Ngày 02/11/2026. Nhánh `feat/accounting-rebuild`. Chưa push, chưa deploy, không có migration.

## 1. Đã làm gì trên giao diện thật

**Với người nhận/trả đã từng có tiền đi hoặc về, Ghi nhanh tự điền như lần trước:**
- **cách trả** theo lần ghi tiền gần nhất với người này (tiền mặt hay chuyển khoản), nên không hỏi lại "Tiền mặt hay chuyển khoản?";
- **nhóm** theo lần ghi gần nhất có nhóm thật (bỏ qua "Khác" và nhóm trống).

Thẻ ghi rõ phần tự điền, ví dụ: "Tự điền: tiền mặt như lần trước với Nhà xe Thành Công, nhóm 'Vận hành / lương / tạm ứng' như lần trước".

**Những gì người dùng nói vẫn được ưu tiên:**
- câu gõ có "ck" hoặc "tiền mặt" thì theo câu gõ;
- bấm nút trả lời thì theo nút;
- câu có từ chỉ nhóm (ví dụ "sửa xe", "dầu") thì theo câu.

**Chuyển khoản vẫn phải đúng tài khoản công ty.** Công ty có nhiều tài khoản thì vẫn hỏi "Tiền qua tài khoản nào?". Người chưa từng có tiền đi hoặc về thì vẫn hỏi như cũ.

![](01-tu-dien-nhu-lan-truoc.jpg)

## 2. Người dùng thao tác thế nào

Gõ câu rồi bấm Ghi. Với người quen, câu hỏi "Tiền mặt hay chuyển khoản?" biến mất.

## 3. Giảm được bao nhiêu bước

Với người nhận/trả quen, mỗi khoản bớt **1 lần bấm** (câu hỏi cách trả). Ví dụ "chi 500k Thành Công" chỉ còn: gõ, rồi Ghi.

## 4. API và database

- **Thêm `GET /accounting/quick/context`.**
  - Chỉ đọc, lọc theo `organizationId`, trả tối đa 300 người nhận/trả đang dùng.
  - Mỗi người có `lastMethod`: cách của lần ghi tiền gần nhất, chỉ tính hồ sơ đã ghi nhận và không tính bút toán đảo.
  - Mỗi người có `lastCategory`: nhóm gần nhất, không tính "Khác" và nhóm trống.
  - Chỉ dùng các trường mà biểu mẫu vốn đã hiện. Không lộ dòng sao kê, lương hay dữ liệu riêng.
- **Web lấy danh bạ từ đường này.** Nếu API cũ chưa có đường này, web lùi về `/parties`, nên web mới vẫn chạy với API cũ.
- Không có migration.

## 5. Web và mobile đã liên thông chưa

Chưa. App vẫn dùng nút "Ghi khoản". Đưa ô Ghi nhanh và bộ đọc câu vào app là việc riêng của app (xem mục 7).

## 6. Test

- **Test HTTP mới** `apps/api-server/tests/quick-context-http.test.ts` đạt **3/3** trên `p0test_rebuild` **và** `p0test_rebuild_migr` (dựng từ migration):
  - chưa đăng nhập 401; IT và EMPLOYEE 403;
  - lấy đúng cách trả của lần ghi tiền mới nhất: chuyển khoản sau một lần tiền mặt cũ hơn thì ra BANK;
  - lấy đúng nhóm thật gần nhất, bỏ qua "Khác";
  - người chưa có tiền đi hoặc về thì không tự điền gì;
  - tổ chức khác không thấy; gọi đường này không ghi gì.
- **Test web:** `quick-line-draft` **11/11**. Ca mới kiểm: tự điền theo lần trước; câu gõ và nút bấm thắng; từ chỉ nhóm trong câu thắng; nhiều tài khoản vẫn hỏi; người mới vẫn hỏi.
- **Các test liên quan vẫn đạt:** `quick-line` 10/10, `ledger-state` 4/4, `sure-match` 2/2, `my-work` 6/6. `accounting-ux` vẫn chỉ lỗi ca cũ.
- **Kiểm kiểu và build:** API `tsc` **đạt**; web `tsc` **đạt**; web build **đạt**.
- **Trình duyệt** (`http://localhost:3013`, dữ liệu `e2e_rebuild`): gõ "chi 500k Thành Công" thì thẻ hiện "Tiền mặt, đã chi" và dòng "Tự điền: tiền mặt như lần trước…". Đối chiếu cơ sở dữ liệu: lần ghi tiền gần nhất với người này đúng là CASH, ngày 06/11.

## 7. Phần chưa làm của đợt 4

Các phần này **chưa làm**, đề xuất ưu tiên theo thứ tự:
1. **Quy tắc cho dòng sao kê lặp lại** (ví dụ phí SMS hằng tháng): tự tạo hồ sơ nháp để bấm một lần xác nhận. Việc này cần một bảng quy tắc mới, tức là có migration, nên cần làm cẩn thận cùng test HTTP.
2. **Nhắc việc**:
   - nợ đến hạn, gửi người phụ trách;
   - ứng tiền chưa quyết toán, nhắc nhân viên qua app;
   - thiếu chứng từ quá hạn.

   Dùng bảng `Notification` và `deliverPushNotification` có sẵn. Cần chủ duyệt ai nhận thông báo nào.
3. **App điện thoại dùng cùng bộ đọc câu**: thêm ô Ghi nhanh vào màn Kế toán của app. Đây là việc của nhánh app, gửi tới máy qua OTA sau khi API mới đã lên production.

## 8. Commit

Một commit trên `feat/accounting-rebuild`, sau đợt 3 (`fccb0c89`).

## 9. Đã tự nghiệm thu được chưa

**Đạt** phần a như ghi ở mục 6. Các phần ở mục 7 chưa làm.
