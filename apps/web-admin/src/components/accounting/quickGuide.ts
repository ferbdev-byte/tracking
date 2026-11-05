/**
 * "Bắt đầu nhanh cho kế toán mới": the written guide shown at the top of /accounting/guide (accounting UX redesign).
 * Text only, so it stays true to the screens: every button named here exists with exactly this label.
 * The picture chapters below it on that page still cover the other tabs (Sao kê, Tiền công ty, Báo cáo, Thiết lập, Sổ quỹ).
 */
export type GuideSection = { id: string; title: string; steps: string[]; note?: string };

export const QUICK_GUIDE: GuideSection[] = [
  {
    id: "moi-ngay",
    title: "Mỗi ngày bắt đầu ở “Việc hôm nay”",
    steps: [
      "Mở Kế toán. Trang đầu tiên là “Việc hôm nay”.",
      "Xem hàng “Tiền công ty”: tiền đã cấp, đã chi, còn lại theo sổ, việc chưa đối soát, tạm ứng chưa quyết toán, cảnh báo.",
      "Làm danh sách “Việc cần xử lý” từ trên xuống. Mỗi dòng có một nút đưa đến đúng chỗ cần làm. Việc xong sẽ tự ẩn.",
      "Cần ghi một khoản mới: dùng các nút ở “Bắt đầu một việc” bên phải.",
    ],
  },
  {
    id: "ghi-khoan-chi",
    title: "Ghi một khoản chi (hoặc khoản thu)",
    steps: [
      "Bấm “Ghi khoản chi” (hoặc “Ghi khoản thu”).",
      "Bước 1 – Khoản gì, của ai: chọn nhóm nếu muốn, ghi mục đích, chọn người nhận trong danh mục (hoặc thêm mới).",
      "Bước 2 – Số tiền và ngày: gõ số tiền (dấu chấm tự thêm), ngày phát sinh mặc định là hôm nay.",
      "Bước 3 – Chứng từ: chọn ảnh hoặc PDF. Chưa có thì ghi lý do. Khoản chi cần một trong hai trước khi ghi nhận.",
      "Bước 4 – Tiền đã chi chưa: chọn “Đã chi” khi tiền đã thực sự đi (ghi tiền mặt hay chuyển khoản, số phiếu hoặc mã giao dịch), hoặc “Chưa” để ghi sau.",
      "Bước 5 – Kiểm tra và ghi nhận: đọc lại, rồi bấm “Ghi nhận khoản chi”. Màn hình hiện từng bước máy chủ đã xác nhận, rồi mở hồ sơ với trạng thái thật.",
    ],
    note: "Chưa chắc thông tin? Bấm “Chỉ lưu nháp” ở bước 5; sau đó mở hồ sơ và bấm “Ghi nhận” khi đã đúng. Hệ thống không chuyển tiền ngân hàng: chỉ ghi lại việc đã làm bên ngoài.",
  },
  {
    id: "tam-ung",
    title: "Tạm ứng",
    steps: [
      "Vào mục “Tạm ứng”, bấm “Đưa tạm ứng”: ghi người nhận, số tiền, mục đích; chọn đã đưa tiền chưa; bấm Ghi nhận.",
      "Khi người nhận nộp chứng từ: mở khoản ứng, bấm “Quyết toán / hoàn ứng”, chọn “Quyết toán chi phí đã sử dụng”.",
      "Khi người nhận trả lại tiền thừa: mở khoản ứng, bấm “Quyết toán / hoàn ứng”, chọn “Đã nhận hoàn tiền”.",
      "Khoản còn treo hiện ở “Việc hôm nay” cho đến khi quyết toán xong. Quyết toán chi phí không tạo thêm một lần chi.",
    ],
  },
  {
    id: "cong-no",
    title: "Công nợ",
    steps: [
      "Vào mục “Công nợ”: bấm “Ghi khoản phải trả” (công ty còn nợ nhà cung cấp) hoặc “Ghi khoản phải thu” (khách còn nợ công ty), nhớ ghi hạn thanh toán.",
      "Khi trả hoặc thu tiền: mở khoản nợ, bấm “Ghi đã trả” hoặc “Ghi đã thu”. Trả nhiều lần được; số còn lại hệ thống tự tính.",
      "Bộ lọc “Quá hạn” cho biết khoản nào đã qua hạn.",
    ],
  },
  {
    id: "luong",
    title: "Lương",
    steps: [
      "Hoàn tất và phát hành bảng lương ở Công & Lương.",
      "Vào mục “Lương” trong Kế toán, bấm “Lập hồ sơ thanh toán” ở từng phiếu lương.",
      "Mở hồ sơ, kiểm tra rồi bấm “Kiểm tra & gửi duyệt”. Lương luôn cần chủ duyệt; kế toán không tự phát hành phiếu lương.",
      "Sau khi chủ duyệt và tiền đã chuyển bên ngoài: mở hồ sơ, bấm “Ghi đã chi”.",
    ],
  },
  {
    id: "sao-ke",
    title: "Sao kê và đối soát",
    steps: [
      "Cần chủ thiết lập tài khoản ngân hàng trước. Khi chưa có, màn hình ghi “Chưa thiết lập tài khoản ngân hàng…”; các việc thu, chi bằng tiền mặt, tạm ứng, công nợ vẫn làm bình thường.",
      "Khi đã có: vào “Sao kê & đối soát”, nhập file sao kê, phân loại từng dòng, rồi ghép dòng với hồ sơ.",
    ],
  },
  {
    id: "nhap-excel",
    title: "Nhập thu chi, công nợ từ Excel",
    steps: [
      "Vào “Chứng từ & dữ liệu”, chọn tệp Excel (.xlsx) hoặc CSV. Chưa có mẫu thì bấm “Tải tệp mẫu”.",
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
      "Ghi nhận bị dừng giữa chừng: các bước có dấu ✓ đã lưu, bấm lại nút Ghi nhận để làm phần còn lại; không bị ghi trùng.",
    ],
  },
  {
    id: "tim-lai",
    title: "Tìm lại hồ sơ, chứng từ, lịch sử",
    steps: [
      "Vào “Thu & Chi”, “Tạm ứng” hoặc “Công nợ”, chọn tháng và gõ tên người hoặc nội dung vào ô tìm.",
      "Mở hồ sơ: tab “Chứng từ” để tải tệp, tab “Lịch sử” để xem ai đã làm gì, lúc nào.",
    ],
  },
];
