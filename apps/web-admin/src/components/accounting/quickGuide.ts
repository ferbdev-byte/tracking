/**
 * "Bắt đầu nhanh cho kế toán mới": the written guide shown at the top of /accounting/guide (accounting UX redesign).
 * Text only, so it stays true to the screens: every button named here exists with exactly this label.
 * The picture chapters below it on that page still cover the other tabs (Sao kê, Tiền công ty, Báo cáo, Thiết lập, Sổ quỹ),
 * shown to the SUPER_ADMIN only since 06/11/2026 (those pages are the owner's).
 */
export type GuideSection = { id: string; title: string; steps: string[]; note?: string };

export const QUICK_GUIDE: GuideSection[] = [
  {
    id: "moi-ngay",
    title: "Mỗi ngày bắt đầu ở “Hôm nay”",
    steps: [
      "Mở Kế toán. Trang đầu tiên là “Hôm nay”. Cột bên trái (trên điện thoại: hàng trên cùng) là các mục, mỗi mục một màu và một dòng nói mục đó dùng để làm gì.",
      "Các ô lớn ở đầu trang cho biết việc chính: biến động chờ xác nhận, khoản thiếu hóa đơn, ứng chưa quyết toán, công nợ đến hạn, lương chờ ghi chi. Bấm ô để đến đúng chỗ làm.",
      "Xem cột bên phải: “Số theo sổ” (tạm ứng chưa quyết toán, cảnh báo). Chủ công ty thấy thêm “Tiền công ty” theo ngân hàng: tiền đã cấp, đã chi, còn lại, việc chưa đối soát.",
      "Làm danh sách “Việc cần xử lý” từ trên xuống. Mỗi dòng có một nút đưa đến đúng chỗ cần làm. Việc xong sẽ tự ẩn.",
      "Cần ghi một khoản mới: dùng các nút ở “Bắt đầu một việc” bên phải.",
    ],
  },
  {
    id: "so-tay-tuan",
    title: "Sổ tay việc tuần của kế toán",
    steps: [
      "Mỗi chiều: vào “Biến động ACB”, xác nhận các dòng ở nhóm “Chờ xác nhận”. Dòng chưa có hóa đơn thì bấm “Gắn hóa đơn”.",
      "Thứ Hai, việc 1: tải file sao kê tuần trước từ ứng dụng ACB về máy, dạng Excel hoặc CSV.",
      "Thứ Hai, việc 2: vào “Biến động ACB” › “Sao kê công ty”, bấm “Nhập sao kê”. Chọn tài khoản bạn giữ, chọn file, xem bảng xem trước rồi bấm nhập. Dòng đã có tự bỏ qua.",
      "Thứ Hai, việc 3: ở “Sao kê công ty”, bấm thẻ “Chưa khớp”. Mỗi dòng bấm “Đối soát”, chọn khoản đã ghi đúng người nhận và số tiền, ghi căn cứ, rồi bấm “Xác nhận khớp”.",
      "Thứ Hai, việc 4: vào “Giấy tờ” › “Chứng từ & dữ liệu”, xem hóa đơn còn thiếu và gắn nốt.",
      "Cuối tháng, việc 1: ở “Sao kê công ty”, chọn “Kỳ sao kê” là tháng vừa xong. Thẻ “Chưa khớp” còn dòng nào thì ghép nốt, hoặc báo chủ công ty.",
      "Cuối tháng, việc 2: vào “Ứng và công nợ” › “Ứng tiền”, xem khoản ứng nào chưa quyết toán. Ở “Trả lương”, ghi chi các phiếu lương đã chuyển tiền.",
      "Cuối tháng, việc 3: ở “Sao kê công ty”, bấm “Xuất Excel · mọi trang” để lấy file đưa vào phần mềm kế toán.",
    ],
    note: "Nút “Nhập sao kê” và “Đối soát” chỉ hiện với tài khoản chủ công ty giao cho bạn giữ. Ghép nhầm thì bấm “Gỡ khớp” và ghi lý do. Mọi lần nhập, ghép, gỡ khớp đều vào nhật ký, chủ công ty xem được.",
  },
  {
    id: "ghi-khoan-chi",
    title: "Ghi một khoản chi (hoặc khoản thu)",
    steps: [
      "Bấm “Ghi khoản chi” (hoặc “Ghi khoản thu”). Mọi thứ nằm trên một màn hình.",
      "Người nhận (hoặc người trả): gõ tên rồi bấm chọn trong danh sách, hoặc bấm “+ Thêm mới”. Khoản không có người cụ thể (ví dụ phí ngân hàng) thì để trống.",
      "Gõ số tiền (dấu chấm tự thêm) và nội dung.",
      "Chọn “Đã chi” khi tiền đã thực sự đi (tiền mặt hoặc chuyển khoản), hoặc “Chưa” để ghi tiền sau ở hồ sơ.",
      "Có chứng từ thì chọn ảnh hoặc PDF. Chưa có vẫn ghi được: hồ sơ ghi “thiếu chứng từ”, bổ sung sau ở tab Chứng từ của hồ sơ.",
      "Ngày khác hôm nay, nhóm, kho, ghi chú, số phiếu: mở “Thêm chi tiết”. Để trống số phiếu thì hệ thống tự đánh số.",
      "Bấm nút Ghi ở cuối màn hình (ví dụ “Ghi khoản chi 1.500.000 đ”). Màn hình hiện từng bước máy chủ đã xác nhận, rồi mở hồ sơ với trạng thái thật.",
    ],
    note: "Chưa chắc thông tin? Bấm “Lưu nháp”; sau đó mở hồ sơ và bấm “Ghi nhận” khi đã đúng. Hệ thống không chuyển tiền ngân hàng: chỉ ghi lại việc đã làm bên ngoài.",
  },
  {
    id: "bien-dong",
    title: "Biến động ACB: tiền ra vào tự về",
    steps: [
      "Vào “Biến động ACB”. Giao dịch của tài khoản bạn giữ tự về từ ngân hàng: không cần chụp màn hình, không cần gõ lại.",
      "Nhóm “Chờ xác nhận”: bấm nút cho biết đây là khoản gì (Mua hàng, Chi phí, Ứng tiền, Tiền thu, Tiền cấp, Chuyển giữa tài khoản), xem lại người nhận hoặc người trả, rồi bấm “Xác nhận”.",
      "Để nguyên dấu “Lần sau tự nhận khoản giống thế này”: lần sau máy tự nhận khoản giống vậy và đưa vào nhóm “Máy đã nhận”.",
      "Nhóm “Máy đã nhận”: xem lại rồi bấm “Xác nhận tất cả”, hoặc bấm “Đổi” ở dòng máy nhận chưa đúng.",
      "Có hóa đơn thì bấm “Gắn hóa đơn”. Chưa có vẫn ghi được: hồ sơ ghi “thiếu chứng từ”, gắn sau.",
    ],
    note: "Máy không tự ghi sổ khi chưa có người bấm. Bấm hai lần, hoặc mất mạng rồi bấm lại, vẫn chỉ có một hồ sơ. Khoản đã xác nhận ở đây thì không ghi tay lại ở “Thu chi”.",
  },
  {
    id: "tam-ung",
    title: "Ứng tiền",
    steps: [
      "Vào “Ứng và công nợ” › “Ứng tiền”. “Ứng lương” là trả trước một phần lương, tự trừ vào phiếu lương. “Ứng tiền công việc” là đưa trước để mua vật tư, đi công tác, sau đó quyết toán.",
      "Ứng lương: ở tab “Ứng lương”, chọn nhân viên, nhập số tiền ứng, bấm “Xác nhận ứng lương”. Khi đã chuyển tiền: bấm “Đã chuyển khoản” ở dòng đó.",
      "Ứng tiền công việc: ở tab “Ứng tiền công việc”, bấm “Ứng tiền công việc”, chọn nhân viên, nhập số tiền và mục đích, chọn đã đưa tiền chưa, rồi bấm “Ghi ứng tiền”.",
      "Khi người nhận nộp chứng từ: mở khoản ứng, bấm “Quyết toán / hoàn ứng”, chọn “Quyết toán chi phí đã sử dụng”.",
      "Khi người nhận trả lại tiền thừa: mở khoản ứng, bấm “Quyết toán / hoàn ứng”, chọn “Đã nhận hoàn tiền”.",
      "Khoản còn treo hiện ở “Hôm nay” cho đến khi quyết toán xong. Quyết toán chi phí không tạo thêm một lần chi.",
    ],
  },
  {
    id: "cong-no",
    title: "Công nợ",
    steps: [
      "Vào “Ứng và công nợ” › “Công nợ”: bấm “Ghi khoản phải trả” (công ty còn nợ nhà cung cấp) hoặc “Ghi khoản phải thu” (khách còn nợ công ty), nhớ ghi hạn thanh toán.",
      "Khi trả hoặc thu tiền: mở khoản nợ, bấm “Ghi đã trả” hoặc “Ghi đã thu”. Trả nhiều lần được; số còn lại hệ thống tự tính.",
      "Bộ lọc “Đến hạn hoặc quá hạn” cho biết khoản nào đến hạn trong 7 ngày tới hoặc đã qua hạn; “Quá hạn” chỉ hiện khoản đã qua hạn.",
    ],
  },
  {
    id: "luong",
    title: "Lương",
    steps: [
      "Hoàn tất và phát hành bảng lương ở Công & Lương.",
      "Vào “Ứng và công nợ” › “Trả lương”, bấm “Lập hồ sơ thanh toán” ở từng phiếu lương.",
      "Mở hồ sơ, kiểm tra rồi bấm “Kiểm tra & gửi duyệt”. Lương luôn cần chủ duyệt; kế toán không tự phát hành phiếu lương.",
      "Sau khi chủ duyệt và tiền đã chuyển bên ngoài: mở hồ sơ, bấm “Ghi đã chi”.",
    ],
  },
  {
    id: "sao-ke",
    title: "Sao kê và đối soát (chủ công ty)",
    steps: [
      "Số dư và báo cáo tiền do chủ công ty xem. Kế toán xem được giao dịch công ty ở “Biến động ACB” › “Sao kê công ty”; giao dịch cá nhân không hiện. Tài khoản bạn được giao giữ thì bạn tự nhập sao kê và ghép dòng của tài khoản đó (xem “Sổ tay việc tuần của kế toán”).",
      "Cần chủ thiết lập tài khoản ngân hàng trước. Khi chưa có, màn hình ghi “Chưa thiết lập tài khoản ngân hàng…”; các việc thu, chi bằng tiền mặt, tạm ứng, công nợ vẫn làm bình thường.",
      "Khi đã có: vào “Tiền công ty” › “Nhập sao kê & đối soát”, nhập file sao kê, phân loại từng dòng, rồi ghép dòng với hồ sơ.",
    ],
  },
  {
    id: "nhap-excel",
    title: "Nhập thu chi, công nợ từ Excel",
    steps: [
      "Vào “Giấy tờ” › “Chứng từ & dữ liệu”, chọn tệp Excel (.xlsx) hoặc CSV. Chưa có mẫu thì bấm “Tải tệp mẫu”.",
      "Kiểm tra cột hệ thống đã nhận; sai thì chọn lại. Tệp không có cột Loại thì chọn loại cho mọi dòng.",
      "Đọc bảng xem trước: “Sẽ nhập”, “Có thể trùng” (tích “Vẫn nhập” nếu đúng là khoản khác), “Đã nhập trước”, “Lỗi”. Chưa có gì được lưu ở bước này.",
      "Bấm “Nhập dữ liệu”. Dòng lỗi: bấm “Tải danh sách lỗi”, sửa trong Excel rồi nhập lại; dòng đã nhập sẽ tự bỏ qua.",
    ],
    note: "Dữ liệu ở Google Sheets: Tệp › Tải xuống › Microsoft Excel (.xlsx), rồi nhập tệp đó. Hệ thống chưa kết nối thẳng với Google Sheets.",
  },
  {
    id: "trang-thai",
    title: "Các trạng thái nghĩa là gì",
    steps: [
      "Hồ sơ: “Bản nháp” (chưa vào sổ) · “Đã ghi nhận” (kế toán đã đưa vào sổ, không cần người duyệt) · “Chờ duyệt” / “Đã duyệt” / “Bị trả lại” (chỉ với lương và hồ sơ cần người duyệt) · “Đã hủy”.",
      "Tiền: “Chưa chi” · “Đã chi một phần” · “Đã chi đủ” (với khoản thu: thu; công nợ: trả; tạm ứng: đưa). Chỉ ghi khi tiền đã thực sự đi hoặc về.",
      "Đối chiếu hồ sơ: kiểm tra lại số còn lại của một hồ sơ. Khác với đối soát sao kê (ghép dòng ngân hàng với hồ sơ).",
    ],
  },
  {
    id: "bi-chan",
    title: "Khi bị chặn",
    steps: [
      "“Khoản này cần chứng từ trước khi ghi nhận”: đính kèm tệp, hoặc ghi lý do chưa có.",
      "“Chưa thiết lập tài khoản ngân hàng…”: chọn Tiền mặt, hoặc chọn “Chưa” rồi ghi tiền sau; báo chủ thiết lập tài khoản.",
      "Lương không ghi nhận trực tiếp được: gửi chủ duyệt.",
      "Khoản đã ghi tiền không sửa trực tiếp: mở hồ sơ, tab Tiền, bấm “Báo sai sót / đề nghị điều chỉnh”; người khác sẽ duyệt.",
      "Ghi bị dừng giữa chừng: các bước có dấu ✓ đã lưu, bấm lại nút Ghi để làm phần còn lại; không bị ghi trùng.",
    ],
  },
  {
    id: "tim-lai",
    title: "Tìm lại hồ sơ, chứng từ, lịch sử",
    steps: [
      "Vào “Thu chi”, hoặc “Ứng và công nợ” rồi chọn “Ứng tiền” hay “Công nợ”; chọn tháng và gõ tên người hoặc nội dung vào ô tìm.",
      "Mở hồ sơ: tab “Chứng từ” để tải tệp, tab “Lịch sử” để xem ai đã làm gì, lúc nào.",
    ],
  },
];
