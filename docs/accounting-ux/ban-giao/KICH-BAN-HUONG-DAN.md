# Kịch bản bàn giao và hướng dẫn Kế toán trên Bảo Long Scrap Hub

Soạn tối 15/11/2026 cho buổi bàn giao ngày 16/11/2026. Dành cho người hướng dẫn (chủ dự án); kế toán không cần đọc file này.

Nguồn: code trên `main` (3b41b1be), báo cáo rà soát vai kế toán ngày 11/11 (`docs/accounting-ux/ra-soat-vai-ke-toan/`), và số đếm đọc từ database production khoảng 22 giờ ngày 15/11 (chỉ đọc, không sửa gì).

**Chưa làm được:** tối nay tôi không mở được các màn Kế toán trên trang thật vì trang đòi đăng nhập và tôi không tự gõ mật khẩu. Các bước dưới đây đã được thử trên bản chạy ở máy ngày 11/11; từ đó tới nay giao diện Kế toán trên `main` không đổi.

## 1. Việc phải làm TRƯỚC buổi hướng dẫn (khoảng 15 phút, tài khoản chủ công ty)

Trên production hiện có: 0 tài khoản tiền, 0 đối tượng, 1 hồ sơ đã ghi, 1 người dùng vai Kế toán.

1. **Khai tài khoản tiền** ở Kế toán › Thiết lập. Chưa khai thì kế toán chỉ ghi được tiền mặt, không ghi được chuyển khoản.
   - Khai quỹ tiền mặt công ty và số tiền mặt đầu kỳ ("Khai tiền mặt đầu kỳ").
   - Khai tài khoản ACB đang dùng cho việc công ty. Tài khoản đứng tên cá nhân nhưng chi việc công ty thì vẫn khai là tiền công ty.
2. **Kiểm tra người dùng vai Kế toán** đang có là của ai. Nếu là kế toán cũ thì tạo tài khoản cho người mới và khóa tài khoản cũ.
3. **Mở sẵn Kế toán › Hướng dẫn** để chắc video và ảnh hướng dẫn mở được trên máy sẽ dùng.
4. Chuẩn bị 2 đến 3 khoản thật của tuần này (một khoản tiền mặt, một khoản chuyển khoản, một khoản có hóa đơn) để làm mẫu. Không ghi khoản giả: hồ sơ đã ghi không xóa được.

## 2. Trình tự buổi hướng dẫn (khoảng 45 phút)

Kế toán thấy 5 thẻ: Hôm nay · Biến động ACB · Thu chi · Ứng và công nợ · Giấy tờ.

| Phút | Làm gì | Nói gì |
|---|---|---|
| 0–5 | Đăng nhập `admin.baolongscrap.vn`, vào Kế toán | Hub là nơi ghi sổ nội bộ hằng ngày: thu chi, ứng tiền, công nợ, chứng từ, trả lương |
| 5–10 | Thẻ **Hôm nay** | Đây là danh sách việc cần làm trong ngày; khoản thiếu chứng từ sẽ hiện ở đây |
| 10–25 | Thẻ **Thu chi**: ghi một khoản chi tiền mặt thật, rồi một khoản chuyển khoản thật | Một màn hình, ngày mặc định hôm nay, mã phiếu tự sinh. Khoản mua bán hàng thì thêm dòng hàng: số cân × đơn giá |
| 25–30 | **Ghi nhanh**: gõ một câu như "chi 350k mua dầu máy cắt tiền mặt" | Hệ thống điền sẵn, kế toán xem lại rồi mới lưu. Trùng tên đối tượng thì nó hỏi chọn ai |
| 30–35 | Thẻ **Ứng và công nợ**: Ứng tiền, Công nợ, Trả lương | Ứng lương được trừ một lần vào kỳ lương. Lương do chủ công ty duyệt, kế toán chỉ chuẩn bị và ghi việc đã trả |
| 35–40 | Thẻ **Giấy tờ**: gắn ảnh hóa đơn cho khoản vừa ghi | Danh sách "chưa có chứng từ" nằm trên cùng; bấm "Gắn chứng từ" là mở đúng hồ sơ. Chụp bằng điện thoại cũng được |
| 40–45 | Tìm lại một khoản: gõ không dấu, số phiếu, hoặc đúng số tiền | Mỗi mục có địa chỉ riêng, F5 và nút Back không làm mất chỗ đang làm |

Cuối buổi chỉ chỗ **Kế toán › Hướng dẫn**: 11 video từng bước và bộ ảnh, để kế toán tự xem lại.

## 3. Ba điều phải nói thẳng, đừng để kế toán tự phát hiện

1. **Hồ sơ đã ghi không sửa và không hủy được.** Ghi sai thì làm điều chỉnh, và điều chỉnh cần chủ công ty duyệt. Vì vậy xem kỹ số tiền trước khi bấm lưu.
2. **Chưa có sổ quỹ có số dư lũy kế, chưa in được phiếu thu chi.** Muốn đưa ra ngoài thì xuất Excel ở thẻ Giấy tờ.
3. **Kế toán không thấy số dư ngân hàng, đối chiếu tuần và báo cáo.** Các phần đó chỉ chủ công ty xem (quyết định ngày 06/11).

## 4. Câu kế toán có kinh nghiệm hay hỏi

- *"Sổ sách thuế, hóa đơn điện tử, báo cáo tài chính làm ở đâu?"* Hub chưa làm các việc này. Hub là sổ nội bộ; nếu cần phần mềm kế toán riêng thì xuất Excel từ hub sang.
- *"Khoản từ 5 triệu chi bằng tài khoản nào?"* Câu này anh nên có câu trả lời sẵn: hiện tiền công ty đi qua tài khoản ACB đứng tên cá nhân.
- *"Ghi nhầm thì sao?"* Xem mục 3, điều 1.
- *"Dùng trên điện thoại được không?"* Được, app BLS HUB có Kế toán: ghi khoản, Ghi nhanh, chụp chứng từ, nộp và rút tiền mặt.

## 5. Còn chờ quyết sau buổi bàn giao

- Nhóm 4.2 và 4.4 trong `DANH-GIA-VAI-KE-TOAN.md`: cho sửa hoặc hủy hồ sơ đã ghi theo cách nào, có làm sổ quỹ và in phiếu không. Nên hỏi ý kế toán mới ngay trong buổi mai.
- Tờ "Gửi kế toán mới" trên Claude Docs vẫn viết theo hướng dùng phần mềm ngoài; cần sửa theo hướng làm hết trên hub trước khi gửi.
- Nối SePay để biến động ACB tự về: vẫn hoãn tới khi có đủ tài khoản.
