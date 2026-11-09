# Làm lại Kế toán, đợt 1: "Ghi nhanh" trên trang Hôm nay

Ngày 02/11/2026. Nhánh `feat/accounting-rebuild` (worktree `C:\Users\CUONG\w1acct`). Chưa push, chưa deploy.

Thiết kế chung xem ở [THIET-KE.md](../THIET-KE.md); bản mẫu bấm thử ở `designs/accounting-rebuild/prototype/`.

## 1. Đã làm gì trên giao diện thật

Đầu trang **Kế toán › Hôm nay** có thêm thẻ **Ghi nhanh**: một ô gõ, nút Ghi và 4 câu mẫu.

- **Gõ một câu như khi nói**, ví dụ `chi 1tr2 sửa xe Thành Công hôm qua`. Thẻ hiện ngay những gì hệ thống hiểu:
  - loại khoản;
  - số tiền;
  - nội dung;
  - người nhận / trả, khớp với danh bạ có sẵn;
  - ngày;
  - cách trả;
  - nhóm.
- **Thiếu gì thì hệ thống hỏi đúng một câu**, kèm nút bấm một lần:
  - loại khoản;
  - tiền mặt hay chuyển khoản;
  - tài khoản nào, khi công ty có nhiều tài khoản;
  - nợ của ai;
  - hạn trả: 7, 15, 30 ngày hoặc cuối tháng;
  - ứng cho nhân viên nào.
- **Đủ ý thì nút đổi thành "Ghi 1.200.000 đ".** Bấm nút hoặc Enter là xong.
- "Thêm chi tiết" mở biểu mẫu một màn hình hiện có, đã điền sẵn, để thêm chứng từ, kho hoặc ghi chú.
- "Ứng lương" trỏ sang màn Ứng lương sẵn có, vì đó là quy trình riêng có trừ lương.
- Câu gõ được lưu vào ghi chú của hồ sơ ("Ghi nhanh: …"), để biết khoản này nhập từ đâu.

Ảnh chụp từ máy chủ thử ở `http://localhost:3011`, dữ liệu mẫu:

| Hỏi một câu | Đủ ý, sẵn sàng ghi |
|---|---|
| ![](02-hoi-mot-cau.jpg) | ![](01-ghi-nhanh-san-sang.jpg) |

## 2. Người dùng thao tác thế nào

Gõ câu, xem thẻ, rồi bấm Ghi (hoặc Enter). Câu thiếu ý thì bấm thêm một nút trả lời.

## 3. Giảm được bao nhiêu bước

Ví dụ "chi 1tr2 sửa xe Thành Công hôm qua" bằng chuyển khoản:

| | Bước | Ô phải gõ |
|---|---|---|
| Trước | Mở biểu mẫu → chọn người nhận trong danh sách → gõ số tiền → gõ nội dung → chọn "Đã chi" → chọn Chuyển khoản → mở "Thêm chi tiết" để đổi ngày → Ghi: khoảng 8 lần bấm | 3 ô, cộng ngày |
| Sau | Gõ một câu → bấm "Chuyển khoản" → Ghi: 2 lần bấm | 1 ô |

## 4. API và database

**Không đổi API, không đổi database, không có migration.**

Ghi nhanh không tự ghi gì. Câu gõ được đổi thành đúng bản nháp (`Draft`) mà biểu mẫu một màn hình vẫn dùng, rồi chạy **đúng các bước của nút Ghi hiện có**:
1. lưu hồ sơ với id tạo một lần, server dùng `ON CONFLICT DO NOTHING`;
2. ghi nhận;
3. ghi một lần tiền, cũng với id tạo một lần.

Mỗi bước chờ server xác nhận rồi mới sang bước sau. Hỏng giữa chừng thì biểu mẫu hiện bước nào đã xong và cho bấm Ghi để làm tiếp, như trước.

Các chốt an toàn:
- **Không đoán số tiền.** "chi 350" bị hỏi lại; câu có hai số tiền bị yêu cầu ghi riêng.
- **Không tính tiền hai lần.** "trả nợ…" và "thu nợ…" không tạo khoản mới, mà chỉ người dùng tới khoản nợ đã có.
- **Công nợ không bao giờ tự thành "đã trả".**
- **Không có người nhận thì gửi `noParty: true`**, đúng như server yêu cầu, không gửi tên rỗng.
- **Chuyển khoản luôn ghi đúng tài khoản ngân hàng của công ty.** Không có tài khoản nào thì chỉ cho chọn tiền mặt hoặc "chưa trả".
- **Bản nháp phải qua đúng luật kiểm tra của biểu mẫu** (`quickProblems`) mới được ghi.

Mã nguồn:
- `quickLine.ts`: bộ đọc câu;
- `quickLineDraft.ts`: đổi câu thành bản nháp và câu hỏi;
- `QuickLineBox.tsx`: giao diện;
- `MyWork.tsx`, `AccountingWorkspace.tsx`: nối vào trang. `recordEntry(input?)` nhận bản nháp từ Ghi nhanh: không kèm tệp, không lấy lại bước đã xong của biểu mẫu trước.

## 5. Web và mobile đã liên thông chưa

Chưa. App điện thoại vẫn dùng nút "Ghi khoản" của giai đoạn 3. Đưa cùng bộ đọc câu vào app thuộc đợt 4.

## 6. Test

Lệnh chạy trong `apps/web-admin` của worktree `w1acct`:

- **Test mới:**
  - `tests/quick-line.test.ts`: bộ đọc câu, **10/10 đạt**;
  - `tests/quick-line-draft.test.ts`: đổi câu thành bản nháp và câu hỏi, khớp luật `quickProblems` của biểu mẫu, Ghi nhanh không tự ghi, id mới cho mỗi câu. **10/10 đạt.**
  - Cả hai đã thêm vào chuỗi `npm test`.
- **Kiểm kiểu:** `npx tsc --noEmit -p .` **đạt** (sau khi build gói `@tracking/shared-types`).
- **Build:** `npm run build` **đạt**.
- **Cả bộ test web, từng tệp một:** nhánh mới **70/72 đạt**; nhánh gốc (`w1ux`, cùng mã web với `1101950b`) **68/70 đạt**.
  - Hai tệp lỗi giống hệt nhau ở cả hai nhánh, đều có từ trước:
    - `accounting-ux.test.ts`, ca "cash expense with no reference and no file is ready". Đây là lỗi bỏ trống người nhận đang được phiên [Sửa lỗi Kế toán web trước khi phát hành] xử lý.
    - `calm-payroll.test.ts`.
  - Chạy từng ca của `accounting-ux` (không dừng ở ca lỗi đầu tiên): nhánh mới 18 đạt / 1 lỗi, đúng ca cũ.
  - Ca "source contract" đọc mã nguồn để kiểm thứ tự ghi đã được sửa theo chữ ký mới `recordEntry(input?)` và thêm một kiểm tra: câu Ghi nhanh không kế thừa bước đã xong của biểu mẫu trước.
- **Thử thật trên trình duyệt** (API riêng ở cổng 4012, cơ sở dữ liệu thử `e2e_rebuild`, web ở `http://localhost:3013`, tài khoản `accountant`; mật khẩu xem `apps/api-server/scripts/e2e-local.seed.example.json`), rồi kiểm trong cơ sở dữ liệu:

| Câu gõ | Kết quả trong cơ sở dữ liệu |
|---|---|
| `chi 1tr2 sửa xe Thành Công hôm qua` → bấm "Chuyển khoản" → **Enter hai lần** | **1** hồ sơ EXPENSE, đã ghi nhận, 1.200.000 đ, ngày 01/11, gắn Nhà xe Thành Công, nhóm "Vận hành"; **1** lần ghi tiền BANK có tài khoản, mã `PC-20261101-B1EFAB`; lịch sử: CREATE → POST_DIRECT → PAYMENT |
| `chi 50k gửi xe tiền mặt` | 1 hồ sơ "(Không có đối tượng)" (`noParty` đúng), 1 lần ghi tiền mặt `PC-20261102-2C81B2` |
| `nợ Minh Phát 500k vật tư hàn` → bấm "Cuối tháng" | 1 hồ sơ PAYABLE, hạn 30/11, gắn Công ty Vật tư Minh Phát, **không có lần ghi tiền nào** |

| Hỏi hạn trả một chạm | Đã ghi tiền (màn hồ sơ) | "Thêm chi tiết" mở biểu mẫu đã điền sẵn |
|---|---|---|
| ![](04-cong-no-han-mot-cham.jpg) | ![](05-da-ghi-tien.jpg) | ![](03-them-chi-tiet.jpg) |

## 7. Phần chưa chạy hoặc chưa xác minh

- **Không có test HTTP mới**, vì đợt này không đổi API. Đường ghi tiền là đường cũ, đã được các test HTTP trước đây kiểm: id một lần, `ON CONFLICT DO NOTHING`, khoá hàng khi ghi tiền. Lần này chỉ thử thêm "bấm hai lần" trên trình duyệt.
- **Chưa thử:** nhiều người cùng lúc; ứng tiền công việc; ứng lương qua Ghi nhanh; tài khoản không có quyền (Ghi nhanh chỉ nằm trong trang Kế toán, nên vẫn chịu đúng phân quyền cũ).
- **Ghi nhanh chưa học cách trả theo lần trước** (bản mẫu có), nên vẫn hỏi "Tiền mặt hay chuyển khoản?". Phần này làm ở đợt 4 cùng API gợi ý.
- **Không có nút "Hoàn tác"** như bản mẫu, vì tiền đã ghi không được xoá. Sửa sai vẫn bằng điều chỉnh ở màn hồ sơ.
- **Các hồ sơ thử nằm trong `e2e_rebuild`**, không đụng cơ sở dữ liệu của các phiên khác.

## 8. Commit

Một commit trên nhánh `feat/accounting-rebuild`, sau `7b6d7cf7`. Tệp cấu hình thử `e2e-local.seed.example.json` đã được trả lại như cũ trước khi commit.

## 9. Đã tự nghiệm thu được chưa

**Đạt** với những gì đã thử ở mục 6, gồm ghi thật và bấm hai lần. **Chưa đạt** các phần ở mục 7.
