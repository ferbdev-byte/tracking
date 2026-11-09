# Làm lại Kế toán, đợt 2: năm khu, mỗi khoản một chữ trạng thái

Ngày 02/11/2026. Nhánh `feat/accounting-rebuild`. Chưa push, chưa deploy.

## 1. Đã làm gì trên giao diện thật

**Menu Kế toán: từ 10 mục còn 5 khu, cộng nút bánh răng.**
- Năm khu: **Hôm nay · Sổ thu chi · Ngân hàng · Lương · Báo cáo**.
- Nút **⚙ Thiết lập** nằm cuối thanh. Bánh răng luôn hiện, kể cả trên màn hẹp, nơi các icon khác bị ẩn.
- Các mục cũ không mất, chỉ chuyển vào một hàng phụ ngay dưới khu của chúng:

| Khu | Hàng phụ bên trong | Trước đây là |
|---|---|---|
| Sổ thu chi | Thu & Chi · Ứng tiền · Công nợ · Chứng từ & dữ liệu | 4 mục riêng trên menu |
| Ngân hàng | Cần xử lý · Nhập sao kê & đối soát (giữ như cũ) | "Sao kê & đối soát" |
| Báo cáo | Tổng quan · Tiền công ty | "Báo cáo" và "Tiền công ty" |
| Thiết lập (⚙) | Tài khoản, Hướng dẫn, Sổ quỹ ACB (cũ) | "Thiết lập" |

- **Không đổi URL nào.** Mỗi trang cũ mở đúng khu và sáng đúng mục:
  - `/accounting/data` → Sổ thu chi › Chứng từ & dữ liệu;
  - `/accounting/worklist` → Ngân hàng;
  - `/accounting/cashflow` → Báo cáo › Tiền công ty;
  - `/accounting/accounts` → ⚙.
- **Mỗi khoản trong danh sách chỉ hiện một chữ trạng thái**, dùng đúng 4 chữ của chủ: Đã lưu hồ sơ · Đã ghi nhận · Đã ghi tiền · Đã đối soát ngân hàng.
  - Nếu khoản đang vướng một việc thì hiện việc gấp nhất: Bị trả lại, Chờ duyệt, Điều chỉnh chờ duyệt, Quá hạn, "đã chi một phần", "thiếu chứng từ", "chưa quyết toán".
  - Rê chuột hoặc dùng trình đọc màn hình sẽ nghe câu giải thích.
  - **Mở hồ sơ vẫn thấy đủ các chip theo từng chiều như cũ** (FourStatusBar). Ở chỗ cần chi tiết không có gì bị gộp. "Đã ghi nhận" không bao giờ nói là tiền đã đi; "Đã ghi tiền" không nói là đã khớp ngân hàng.
- Hai câu hướng dẫn nhắc tên menu cũ "Sao kê & đối soát" đã đổi thành "Ngân hàng".

| Menu 5 khu, Sổ thu chi › Công nợ | Mỗi khoản một chữ | Báo cáo › Tiền công ty |
|---|---|---|
| ![](01-menu-5-khu-so-thu-chi.jpg) | ![](02-cong-no-mot-chu.jpg) | ![](03-bao-cao-tien-cong-ty.jpg) |

## 2. Người dùng thao tác thế nào

Chọn khu trên thanh menu, rồi chọn trang trong hàng phụ nếu khu có nhiều trang. Việc hằng ngày vẫn bắt đầu ở Hôm nay bằng Ghi nhanh (đợt 1).

## 3. Giảm được bao nhiêu bước

- **Thanh menu từ 10 mục còn 5 khu cộng 1 nút.** Người mới chỉ cần nhớ 5 chữ.
- **Cột trạng thái mỗi dòng từ tối đa 4–5 chip còn 1 chữ.** Đọc một dòng không phải ghép nhiều chip để hiểu.
- Số lần bấm để tới một trang không tăng. Khu Sổ thu chi mở thẳng Thu & Chi, nên mở Ứng tiền hay Công nợ thêm 1 lần bấm trong hàng phụ (trước là 1 lần bấm trên menu).

## 4. API và database

Không đổi API, không đổi database, không có migration.

Chữ trạng thái được tính từ các trường hồ sơ đã có, bằng hàm thuần `ledgerState.ts`: status, đã trả, còn lại, hạn, số chứng từ, đã khớp ngân hàng, điều chỉnh chờ duyệt.

## 5. Web và mobile đã liên thông chưa

Chưa đổi app. App đã có cách gom riêng: một nút "Ghi khoản" và các ô số liệu.

## 6. Test

- **Test mới:** `tests/ledger-state.test.ts` **4/4 đạt**. Kiểm từng chữ trạng thái, và kiểm rằng danh sách dùng một chữ trong khi hồ sơ vẫn giữ FourStatusBar đầy đủ. Đã thêm vào chuỗi `npm test`.
- **Sửa test theo menu mới**, đúng ý định cũ là không mất mục nào và URL giữ nguyên:
  - `my-work.test.ts`: danh sách nhãn, cộng thêm kiểm hàng phụ của khu;
  - `visual-guides.test.cjs`: danh sách mục; mỗi trang có hình hướng dẫn vẫn mở đúng chương của nó.
- **Cả bộ test web, từng tệp:** **71/73 đạt**. Hai lỗi giống hệt nhánh gốc: `accounting-ux` (ca "cash expense…", lỗi bỏ trống người nhận) và `calm-payroll`. Chạy riêng từng ca của `accounting-ux`: 18 đạt / 1 lỗi cũ.
- **Kiểm kiểu:** `npx tsc --noEmit -p .` **đạt**. **Build:** `npm run build` **đạt**.
- **Trình duyệt** (`http://localhost:3013`, tài khoản `accountant`): mở từng trang và kiểm mục nào đang sáng.

| Trang | Thanh menu | Hàng phụ |
|---|---|---|
| `/accounting` › Sổ thu chi | Sổ thu chi | Thu & Chi; bấm Công nợ thì sáng Công nợ |
| `/accounting/data` | Sổ thu chi | Chứng từ & dữ liệu |
| `/accounting/worklist` | Ngân hàng | Cần xử lý · Nhập sao kê & đối soát (giữ nguyên) |
| `/accounting/cashflow` | Báo cáo | Tiền công ty |
| `/accounting/accounts` | ⚙ Thiết lập, icon vẫn hiện ở màn hẹp | — |

## 7. Phần chưa chạy hoặc chưa xác minh

- **"Sổ thu chi" chưa gộp thu, chi, ứng, công nợ thành một danh sách.** Hiện vẫn là các trang cũ trong cùng một khu. Gộp thật cần API lọc nhiều loại cùng lúc; để đợt sau nếu cần.
- **Ảnh hướng dẫn bằng hình (`public/guides`) vẫn chụp menu cũ.**
- Chưa thử trên điện thoại thật. Thanh menu vẫn cuộn ngang như trước.

## 8. Commit

Một commit trên `feat/accounting-rebuild`, sau đợt 1 (`a765b703`).

## 9. Đã tự nghiệm thu được chưa

**Đạt** với những gì ghi ở mục 6. **Chưa đạt** các phần ở mục 7.
