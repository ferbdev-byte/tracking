# Vào vai kế toán: "Kế toán nội bộ" trên hub có dễ dùng không

Ngày thử: 10/11/2026. Người thử: Claude, đóng vai một kế toán nội bộ nhiều kinh nghiệm, đăng nhập bằng tài khoản vai trò Kế toán.

## 1. Kết luận

**Ghi chép hằng ngày thì dễ và nhanh. Phần "sổ sách" mà một kế toán nhiều kinh nghiệm quen dùng thì còn thiếu, và có một việc họ sẽ vướng ngay tuần đầu: khoản đã ghi thì không sửa, không hủy được.**

- Ghi một khoản chi tiền mặt có ảnh hóa đơn: một màn hình, lưu mất khoảng 2 giây trên máy thử.
- Tạm ứng, quyết toán, công nợ: đúng cách kế toán vẫn làm, không cần học lại.
- Chưa có: sổ quỹ đúng nghĩa, in phiếu thu chi, số phiếu liên tục, tổng nợ theo từng đối tượng, khóa sổ tháng.
- Kế toán không xem được số dư ngân hàng và không tự đối chiếu được. Việc đó đang giao cho chủ, là người không có nghiệp vụ.
- Trên bản thật hiện chưa khai tài khoản nào, nên kế toán **chưa ghi được khoản chuyển khoản nào**, chỉ ghi được tiền mặt.

Lưu ý về cách đọc: phần "thiếu so với nghề" là theo thói quen chung của kế toán nội bộ ở Việt Nam. Kế toán mới của bạn mới là người quyết định cái nào thật sự cần; nên đưa họ xem mục 4.2.

## 2. Mình đã thử thế nào

- Bản chạy thử trên máy, code đúng bằng nhánh `main` hiện tại (`e984574f`), database thử riêng dựng từ toàn bộ migration, dữ liệu mẫu của dự án. Không đụng bản thật.
- Màn hình 1366×768 (laptop văn phòng phổ biến) và 1920×1080.
- Đã làm thật, từ đầu đến cuối: ghi khoản chi, khoản thu, mua bán theo kg, rút tiền mặt, ứng lương, ứng tiền công việc rồi quyết toán và hoàn ứng, khoản phải thu rồi thu một phần, báo sai sót rồi đăng nhập vai chủ để duyệt, xuất Excel, tìm kiếm, lọc, đổi tháng.
- Cuối cùng xóa trắng dữ liệu kế toán của database thử để xem đúng cảnh bản thật hôm nay (chưa có tài khoản nào).
- 62 kịch bản chạy bằng trình duyệt tự động. Số kịch bản (s10, s22…) và tên ảnh `.png` nhắc trong bài là của đợt rà soát; nhật ký và ảnh gốc nằm ở máy làm việc, không đưa vào repo. Các ảnh `.jpg` trong thư mục này là ảnh **sau khi sửa** mục 4.1 (xem [BAO-CAO-SUA-MUC-4-1.md](BAO-CAO-SUA-MUC-4-1.md)).

## 3. Từng mục

| Mục | Kế toán nhiều kinh nghiệm dùng có dễ không | Điểm vướng lớn nhất |
|---|---|---|
| Hôm nay | Dễ hiểu, hơi dài | Thẻ "Khoản thiếu hóa đơn" dẫn tới chỗ không có danh sách các khoản đó |
| Thu chi | Ghi thì dễ. Xem lại như một cuốn sổ thì khó | Không sửa, không hủy được. Không có sổ quỹ. Ô tiền mặt không tự cập nhật |
| Ứng và công nợ | Ứng tiền công việc và công nợ: dễ, đúng nghề | Trả lương phải làm từng người, mỗi người 4 bước |
| Giấy tờ | Dễ, hợp ngành | Nút xuất Excel sổ thu chi nằm ở đây, kế toán sẽ tìm ở Thu chi |
| Biến động ACB | Chưa dùng được | Cần nối ngân hàng và giao người giữ tài khoản |
| Hướng dẫn | Có video và chữ theo đúng nút | Còn chữ "SUPER_ADMIN" |

### 3.1 Hôm nay (s01, s02, s57, s58; ảnh `02-home-tall.png`, `59-home-1920.png`)

Làm tốt: câu chào, số việc đang chờ, danh sách việc làm từ trên xuống, mỗi việc có nút đưa đến đúng chỗ. Khi chưa có dữ liệu, trang nói rõ là không có việc nào.

Vướng:
- Ở 1366×768 trang dài khoảng 3,6 màn hình. Phải cuộn gần hai màn hình mới tới danh sách "Việc cần xử lý".
- Thẻ "Khoản thiếu hóa đơn" ghi 7, bấm vào thì mở Kho tài liệu, ở đó không có danh sách 7 khoản này. Kế toán không có chỗ nào lọc "khoản thiếu chứng từ"; trang có bộ lọc đó ("Minh bạch thu chi") chỉ chủ thấy. Việc "Bổ sung chứng từ" chỉ hiện trong danh sách sau 7 ngày.
- "Kiểm tra cuối ngày" chỉ có một dòng (chứng từ còn trong hạn). Không kiểm tiền mặt. Lúc sổ tiền mặt đang âm 18 triệu, trang vẫn ghi "Không có cảnh báo" (s26).
- "Công nợ đến hạn hoặc quá hạn" liệt kê cả khoản còn 7 ngày mới tới hạn.

### 3.2 Thu chi

Làm tốt (s04 đến s10, s23 đến s25, s27, s28, s52; ảnh `06-chi-details.png`, `24-goods-filled.png`):
- Một màn hình cho khoản chi hoặc thu. Tìm đối tượng không cần gõ dấu. Thêm đối tượng mới bằng một lần bấm. Nút lưu ghi lại số tiền ("Ghi khoản chi 350.000 đ"). Lưu xong có dòng xác nhận kèm số phiếu và nút "Ghi khoản chi khác".
- Lỡ đóng form giữa chừng, lần mở sau hỏi "Tiếp tục bản đó".
- Ghi theo hàng hóa: 1.200 kg × 15.000 tự ra 18.000.000, nhiều dòng tự cộng, tên hàng cũ được gợi ý lại.
- Trả tiền mặt từ 5 triệu thì hiện lời nhắc về quy định phải chuyển khoản. Đúng điều kế toán sẽ nhắc.
- Rút và nộp tiền mặt được tính là chuyển nội bộ, không tính vào chi. Khi sổ tiền mặt âm, ô giải thích vì sao và phải ghi gì.
- Ghi nhanh bằng một câu hiểu đúng "1tr2", "2,5tr", "850 nghìn", "hôm qua", "ngày 8/11", "ck"; thiếu thông tin thì hỏi lại chứ không đoán.

Vướng:
- **Không sửa, không hủy được khoản đã ghi** (s11 đến s19, kiểm cả trong code `workflow.ts`). Gõ nhầm 350.000 thay vì 530.000: kế toán chỉ có nút "Báo sai sót" nằm trong tab Tiền, viết lý do bằng chữ. Chủ phải mở hồ sơ, gõ lý do, tick xác nhận rồi duyệt. Duyệt xong hệ thống chỉ đảo dòng tiền; giá trị hồ sơ vẫn là 350.000. Ghi 530.000 vào thì bị chặn ("Số tiền vượt số còn lại"). Kết cục: hoặc ghi lại đúng số sai rồi thêm một khoản 180.000, hoặc lập khoản mới và để khoản cũ nằm mãi trong "Chưa thu/chi xong". Sai nội dung, sai đối tượng, sai ngày, sai nhóm thì không có cách nào.
- **Ô "Tiền mặt theo sổ" không tự cập nhật** sau khi ghi một khoản tiền mặt (s10: ghi chi 500.000, ô vẫn 2.850.000 sau 8 giây; s22 cũng vậy). Tải lại trang mới đúng. Hai ô tổng tháng và danh sách thì cập nhật ngay.
- Danh sách không phải sổ quỹ (ảnh `03-thuchi-tall.png`): không có cột số phiếu, không ghi tiền mặt hay chuyển khoản, thu và chi chung một cột, không có dòng tổng, không có số tồn sau mỗi dòng, xếp theo lúc nhập chứ không theo ngày.
- Ô "Đã chi trong tháng" tính cả tiền ứng và tiền trả nợ nhà cung cấp, còn danh sách ngay dưới chỉ có khoản thu chi. Không dò tổng với danh sách được. Ô "Chưa thu/chi xong" ghi 2 khoản, bấm bộ lọc cùng tên chỉ ra 1 (s30).
- Chi tiền mặt nhiều hơn số tiền mặt trên sổ không có cảnh báo lúc ghi (s25: chi 19.616.000 khi sổ còn 1.500.000).
- Số phiếu dạng `PC-20261110-30FDC9`, không liên tục. Phiếu điều chỉnh mang cả mã dài `DC-7c535968-c0f6-…`. Tiền hoàn ứng (tiền vào) lại mang số "PC-" của phiếu chi (s42).
- Tìm trong danh sách (s30, s31): gõ "tan hiep" không ra, phải gõ đủ dấu; không tìm được theo số tiền hay số phiếu.
- Bấm F5 thì quay về Hôm nay. Bấm nút Back của trình duyệt thì ra khỏi Kế toán (s32). Lý do: chuyển giữa Hôm nay, Thu chi, Ứng và công nợ không đổi địa chỉ trang.
- Ngày, nhóm, số phiếu nằm trong "Thêm chi tiết". Nhập hóa đơn của hôm trước phải mở thêm một lần cho mỗi khoản.
- Nhóm chỉ có 5 nhóm chung cho cả thu lẫn chi (form khoản chi vẫn mời chọn "Thu từ khách hàng"). Để trống thì thành "Khác".
- Ghi nhanh chọn nhầm đối tượng khi trùng một chữ (s21): "thu tiền xã Vĩnh Bình 45 triệu" gán cho "Khách hàng Hòa Bình", tiền mặt. Ở màn 1366×768 dòng đối tượng nằm dưới mép màn hình (ảnh `21-ghinhanh-preview.png`), bấm Enter là lưu. Không hiểu "mua 2 tấn sắt giá 15k", "trả lương tháng 10"; "nộp 20tr vào tài khoản" bị hiểu là một khoản chi.
- Bàn phím (s53): mở form con trỏ chưa nằm sẵn trong ô nào; gõ tên đối tượng rồi Enter không chọn, phải Tab rồi Enter.
- Sửa bản nháp và lập hồ sơ trả lương vẫn dùng form 4 bước kiểu cũ, khác form một màn hình (s34, s47).

### 3.3 Ứng và công nợ

Làm tốt (s39 đến s45; ảnh `45-congno-after.png`):
- Ứng tiền công việc: đưa tiền, quyết toán bằng chứng từ, nhận lại tiền thừa. Số còn treo tự tính, khoản còn mở của tháng trước không bị sót.
- Công nợ: hạn thanh toán, trả nhiều lần, số còn lại tự tính, tổng phải thu và phải trả.
- Ứng lương: tick nhiều người, nhập tiền, xác nhận một lần; tự trừ vào phiếu lương.

Vướng:
- **Kế toán tự ứng lương cho chính mình được**, không ai duyệt, không có mức trần (s36; code `salaryAdvance.ts` không có điều kiện nào). Đây là việc của chủ quyết.
- Khoản ứng lương đã xác nhận thì không hủy được (chọn nhầm người, nhầm tiền). Nhân viên đã nhận thông báo trên điện thoại.
- Nút ghi là "Đã chuyển khoản" nhưng bên trong chọn được tiền mặt; mặc định là chuyển khoản; không chọn được ngày.
- Các form "Ghi đã chi", "Ghi đã thu", hoàn ứng mặc định "Chuyển khoản", trong khi form một màn hình mặc định "Tiền mặt". Dễ ghi nhầm quỹ.
- Quyết toán tạm ứng là một số tiền kèm một dòng chữ. Chi phí bên trong (xăng, ăn, sửa xe) không có nhóm, nên không vào được báo cáo chi theo nhóm.
- Công nợ không có tổng theo từng đối tượng, không có bảng để gửi khách hay nhà cung cấp xác nhận.
- **Trả lương** (s46, s47; ảnh `47-traluong-record.png`): mỗi phiếu lương một hồ sơ riêng, không có nút lập cho cả kỳ. Mỗi hồ sơ mở form 4 bước, rồi theo lời trang ghi là gửi chủ duyệt, chuyển tiền, ghi đã trả. 20 nhân viên là 20 hồ sơ và 20 lần chủ duyệt mỗi tháng. Mình chỉ mở tới bước 1 của form, chưa đi hết luồng này.

### 3.4 Giấy tờ (s48, s49, s56; ảnh `48-giayto-tall.png`)

Làm tốt: kho tài liệu chia đúng loại giấy của ngành (hợp đồng, biên bản nghiệm thu, chứng từ chất thải nguy hại, phiếu cân…), lọc theo xã, tháng, hạn; có nút tải cả bộ hồ sơ thành một tệp nén (chưa bấm thử); "Mở" xem được ngay; hợp đồng theo xã với đơn giá mỗi tấn; có phần nhập thu chi từ Excel kèm tệp mẫu (chưa nhập thử).

Vướng:
- "Xuất Sổ thu chi ra Excel" nằm cuối trang này. File xuất ra (kèm theo: `so-thu-chi-2026-11.xlsx`) là danh sách hồ sơ: không có số phiếu, không có tiền mặt hay chuyển khoản, không có số tồn. Cột tên "Số chứng từ" thật ra là số tệp đính kèm.
- Trong hồ sơ, chứng từ chỉ có nút "Tải ↓"; muốn xem ngay phải sang Kho tài liệu.
- Mỗi tài liệu mang 4 nhãn trạng thái, trong đó "Chưa sao lưu offline" hiện trên mọi tệp.
- Giới hạn tệp: 2 MB khi gắn vào hồ sơ, 5 MB ở kho. Ảnh điện thoại được tự thu nhỏ trước khi gửi (đọc trong code `phonePhoto.ts`, chưa thử bằng ảnh điện thoại thật). PDF quét lớn hơn 2 MB bị từ chối ở hồ sơ.

### 3.5 Biến động ACB và Hướng dẫn (s54, s55)

- Biến động ACB: kế toán chưa được giao giữ tài khoản thì trang chỉ có một câu giải thích. Đúng với bản thật hiện nay.
- Hướng dẫn: 6 video việc hằng ngày và 11 mục chữ. Mình không mở xem video. Chữ hướng dẫn tả "Bắt đầu một việc" nằm bên phải; điều đó chỉ đúng ở màn hình rộng, ở 1366 px nó nằm phía dưới.

### 3.6 Cảnh bản thật hôm nay: chưa khai tài khoản nào (s60, s61; ảnh `60-empty-thuchi.png`, `61-empty-ck.png`)

- Ghi khoản chi tiền mặt: được ngay.
- Chọn "Chuyển khoản": hiện "Chưa thiết lập tài khoản ngân hàng…" và không lưu. Rút, nộp tiền mặt cũng không ghi được.
- Chưa khai tiền mặt đầu kỳ nên ghi khoản chi đầu tiên là sổ tiền mặt âm ngay.

Nghĩa là muốn "tất cả làm trên hub" thì bước khai tài khoản (đang tạm ngưng) phải làm trước khi kế toán mới bắt đầu.

## 4. Danh sách vấn đề, xếp theo thứ tự nên làm

### 4.1 Lỗi thật, sửa nhỏ, không đổi cách tính tiền

**Cả 9 mục dưới đây đã sửa ngày 11/11/2026.** Cách sửa, test và ảnh: [BAO-CAO-SUA-MUC-4-1.md](BAO-CAO-SUA-MUC-4-1.md).

1. Ô "Tiền mặt theo sổ" không tự cập nhật sau khi ghi (s10, s22).
2. Thẻ "Khoản thiếu hóa đơn" dẫn sai chỗ; kế toán không có danh sách khoản thiếu chứng từ (s58).
3. Tiền hoàn ứng mang số phiếu chi "PC-" (s42).
4. F5 về Hôm nay, nút Back ra khỏi Kế toán (s32).
5. Tìm kiếm phải gõ đủ dấu; không tìm theo số tiền, số phiếu (s30, s31).
6. Mặc định "Chuyển khoản" ở form ghi tiền sau, "Tiền mặt" ở form một màn hình (s18, s42).
7. Ghi nhanh gán nhầm đối tượng khi trùng một chữ; "nộp … vào tài khoản" thành khoản chi (s21).
8. Dòng gợi ý trong form báo sai sót nói về ngày và số tiền mà form không có; "Bước tiếp theo (việc của bạn)" khi đang chờ người khác duyệt (s13, s14).
9. Ngoài phạm vi kế toán, thấy khi đăng nhập vai chủ: trang Tiền công ty vẫn ghi "Công ty chưa mở được tài khoản doanh nghiệp" (`CompanyMoney.tsx` dòng 82). Ghi nhớ của dự án nói câu này sai và đã gỡ ở chỗ khác từ 09/11.

### 4.2 Thiếu so với cách kế toán nội bộ làm việc

1. Sửa và hủy khoản đã ghi.
2. Sổ quỹ tiền mặt: ngày, số phiếu, nội dung, thu, chi, tồn; in được. In phiếu thu, phiếu chi. Số phiếu liên tục.
3. Cảnh báo khi chi quá số tiền mặt trên sổ; chỗ ghi số tiền đếm được cuối ngày.
4. Danh mục nhóm chi phí riêng cho chi, riêng cho thu; chi phí trong quyết toán tạm ứng có nhóm.
5. Tổng nợ theo từng đối tượng, bảng đối chiếu công nợ.
6. Trả lương cả kỳ một lần.
7. Tổng mua, bán, tồn theo mặt hàng (hiện chỉ lưu từng dòng kg × giá).
8. Ngày chứng từ nằm ngay trên form.
9. Khóa sổ tháng (trang đang ghi "việc khóa kỳ đang chờ chủ quyết").

### 4.3 Chữ khó hiểu với kế toán

- "SUPER_ADMIN" ở Hôm nay, Thu chi, Biến động ACB, Giấy tờ, Hướng dẫn. Chỗ khác đã gọi là "chủ".
- Trong hồ sơ: "Phiên bản 3"; "Mỗi thao tác kiểm tra lại quyền, tổ chức, trạng thái và phiên bản trên server"; "Tệp chỉ tải qua API có quyền"; tab Lịch sử hiện PAYMENT, POST_DIRECT, DOCUMENT_ADD, "Loại: EXPENSE", ngày kiểu 2026-11-10.
- Dấu vết luồng duyệt cũ: bộ lọc "Chờ duyệt", "Bản nháp / bị trả lại", việc "Bản nháp chưa gửi", bảng "Kiểm tra trước khi ghi nhận" hiện cả ở khoản đã ghi và nhắc "người duyệt".
- "Đối chiếu hồ sơ – Chưa đối chiếu" trên mọi khoản; bộ lọc "Chưa đối chiếu" ra gần hết danh sách. Khoản tiền mặt vẫn ghi "Chưa thấy khớp với dòng sao kê ngân hàng nào".
- "chưa có chứng từ (đã ghi lý do)": lý do là câu máy tự điền, không phải kế toán viết.
- Nhãn "Số dư ACB" cố định tên ngân hàng.

### 4.4 Việc chỉ chủ quyết được

1. **Khai tài khoản, tiền mặt đầu kỳ, người giữ tài khoản.** Chưa làm thì kế toán không ghi được chuyển khoản.
2. **Kế toán có được xem số dư ngân hàng theo sổ và bảng đối chiếu tuần không.** Hiện chỉ chủ thấy (quyết định 06/11). Với dữ liệu thử, bảng đó báo lệch 18.450.000 đ kèm danh sách nguyên nhân (s50); xử lý danh sách đó cần người có nghiệp vụ. Với kế toán nhiều kinh nghiệm, hợp lý hơn là kế toán đối chiếu, chủ xem kết quả.
3. Kế toán có được tự sửa hoặc hủy khoản mình ghi không (ví dụ trong ngày, hoặc trước khi khóa sổ), hay lần nào cũng cần chủ duyệt.
4. Ứng lương cho chính kế toán: có cần chủ duyệt, có mức trần không.
5. Báo cáo Tổng quan của chủ hiện chỉ tính giao dịch đã có trên sao kê ngân hàng (s51: báo "đã chi 4.000.000 đ" trong khi kế toán đã ghi hơn 20 triệu tiền mặt). Có đưa tiền mặt vào không.
6. Có khóa sổ tháng không.

## 5. Chưa thử

- Kế toán trên app điện thoại.
- Công & Lương: chỉ mở màn đầu (s62).
- Biến động ACB với ngân hàng thật (kết nối đang tắt), nhập Excel, tải ảnh điện thoại thật, thêm hợp đồng (chỉ xem form).
- Bản thật: mọi thứ ở trên là bản chạy thử trên máy với dữ liệu mẫu.

## 6. Việc còn lại sau đợt rà soát

- Mục 4.3 (chữ khó hiểu): đã sửa ngày 11/11/2026, xem `BAO-CAO-SUA-MUC-4-3.md` (còn hai điểm chưa làm, ghi trong báo cáo đó).
- Mục 4.2 (thiếu so với nghề): chưa làm. Nên đưa kế toán mới xem trước khi làm.
- Mục 4.4: chờ chủ quyết.
- Trang gửi kế toán mới (tài liệu riêng của chủ) đang hỏi 5 câu mà chủ đã trả lời là "tất cả làm trên hub", nên cần viết lại trước khi gửi.
