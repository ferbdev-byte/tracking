# Bước 5: Nhắc giấy tờ sắp hết hạn, xuất Sổ thu chi ra Excel (07/11/2026)

Theo đặc tả `docs/accounting-research/DAC-TA-WEB-CAP-CAO.md`, mục 8, bước 5. Đây là bước cuối của đặc tả.

**Trạng thái:** đã phát hành. API `df38f0bc` chạy trên Render từ 02:02 ngày 07/11; log build ghi đã áp migration `20261119090000_accounting_file_expiry`. Phần web là commit kế tiếp, push sau khi API chạy; Vercel tự deploy.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

- **Kho tài liệu:**
  - thêm ô **"Ngày hết hạn (giấy phép, bảo lãnh…)"** trong "Sửa thông tin" và trong "Thêm chi tiết" lúc tải lên;
  - danh sách hiện nhãn "Còn 20 ngày hết hạn" hoặc "Đã hết hạn 3 ngày";
  - ô đánh dấu **"Chỉ giấy tờ sắp hết hạn (30 ngày) hoặc đã hết hạn"**.
- **Trang Hôm nay** có hai việc mới:
  - **"Giấy tờ sắp hết hạn"**: nút "Xem giấy tờ" mở kho tài liệu với bộ lọc trên đã bật;
  - **"Hợp đồng sắp hết hạn"**: hợp đồng còn tối đa 30 ngày; nút "Xem hợp đồng" mở trang Hợp đồng.
- **Nhắc mỗi ngày** (thông báo trong app và push) cho kế toán: "Có n giấy tờ hoặc hợp đồng hết hạn trong 30 ngày tới". Mỗi người nhận tối đa một lần mỗi ngày. Thông báo chỉ ghi số lượng, không ghi tên giấy tờ.
- **Chứng từ & dữ liệu › "Xuất Sổ thu chi ra Excel":**
  - chọn tháng rồi bấm "Xuất Excel";
  - tệp có một sheet "Sổ thu chi": ngày, loại, nội dung, đối tượng, nhóm, kho/công trình, số tiền, đã thu/đã trả, còn lại, trạng thái, số chứng từ, lý do thiếu, ghi chú, người lập;
  - và một sheet "Tổng": thu đã ghi, thu đã nhận, chi đã ghi, chi đã trả;
  - khoản đã hủy bị gạch ngang và không tính vào tổng.

**2. Người dùng thao tác thế nào**

- **Ghi ngày hết hạn:** mở giấy tờ, bấm "Sửa thông tin", chọn ngày hết hạn. Hệ thống tự nhắc trước 30 ngày.
- **Gửi dịch vụ kế toán:** chọn tháng, bấm "Xuất Excel", gửi tệp.

**3. Giảm được bao nhiêu bước**

- **Trước đây:** phải tự nhớ ngày hết hạn giấy phép và bảo lãnh. Muốn gửi sổ thu chi thì phải chép tay hoặc lọc từng màn.
- **Bây giờ:** hệ thống tự nhắc; xuất sổ một lần bấm.

**4. API và database xử lý ra sao**

- **Migration `20261119090000_accounting_file_expiry`:** chỉ thêm, chạy lại không lỗi.
  - Cột `AccountingFile.expiresAt` cho phép để trống, có CHECK khoảng 2000–2100.
  - Thêm chỉ mục theo tổ chức và ngày hết hạn.
- **Kho tài liệu:** nhận `expiresAt` khi tải lên và khi sửa thông tin (lịch sử ghi giá trị trước và sau); bộ lọc mới `expiring=1`.
- **`/accounting/tasks`:** thêm nhóm `PAPER_EXPIRING` và `CONTRACT_ENDING`, lọc theo tổ chức.
- **Nhắc việc:** thêm loại `PAPER_EXPIRING`.
  - Mỗi người mỗi ngày chỉ một thông báo, vì mã thông báo được tính từ (người, loại, ngày).
  - Nếu database cũ chưa có bảng hoặc cột này thì đếm là 0, không lỗi.
- **Xuất Excel làm hoàn toàn trên trình duyệt:** đọc lại danh sách khoản thu chi bằng API sẵn có, từng trang một, không ghi gì.

**5. Web và mobile đã liên thông chưa**

- **Web:** xong.
- **App điện thoại:** không đổi mã. App nhận thông báo nhắc qua kênh push sẵn có.

**6. Test nào đạt**

- **API typecheck:** đạt.
- **Test HTTP mới `accounting-expiry-http`: 4/4**, trên database thử dựng bằng `migrate deploy`. Test kiểm:
  - lưu, sửa, xóa ngày hết hạn; ngày sai bị từ chối, cả ở mức database;
  - bộ lọc `expiring=1` ra đúng giấy tờ;
  - trang việc ra đúng 2 giấy tờ và 1 hợp đồng; công ty khác không thấy của mình;
  - nhắc ghi đúng số 3, push không có tên giấy tờ, chạy lần hai trong ngày không gửi thêm.
- **Test HTTP cũ** trên cùng database:
  - `accounting-reminders` 7/7 (đã thêm `PAPER_EXPIRING: 0` vào kết quả mong đợi);
  - `accounting-tasks` 9/9;
  - `accounting-library` 9/9;
  - `accounting-contracts` 8/8;
  - `accounting-bundle` 5/5;
  - `accounting-files` 10/10.
- **Migration:** chạy lần hai không lỗi.
- **Web:**
  - typecheck đạt;
  - test mới `expiry-export` 3/3;
  - `document-inbox` 10/10;
  - `accounting-reminders` (bản web) đã sửa từ 2 lên 3 loại nhắc;
  - **`npm run test:all` 80/81.** Chỉ `calm-payroll` hỏng, lỗi cũ.
  - `npm run build` đạt.
- **Trình duyệt tích hợp, tài khoản kế toán thử:**
  - trang Hôm nay hiện "Giấy tờ sắp hết hạn 1";
  - bấm "Xem giấy tờ" mở `/accounting/data?expiring=1`, ô lọc đã bật, giấy phép hiện "Còn 20 ngày hết hạn";
  - bấm "Xuất Excel" thì báo "Đã xuất 7 khoản của tháng 2026-11 ra Excel.", không có lỗi trên console.

**7. Phần nào chưa chạy hoặc chưa kiểm**

- **Tệp Excel tải về:** chưa mở được trong trình duyệt tích hợp. Phần cộng tổng đã có test riêng.
- **Push trên điện thoại thật:** chưa thử. Test HTTP đã dùng một hàm push giả để kiểm nội dung và chống gửi trùng.
- **Chứng từ chất thải nguy hại chưa nhận liên cuối** chưa có cách theo dõi riêng (cần số chứng từ và từng liên). Hiện có thể ghi ngày hết hạn cho tệp liên chờ.
- **Chưa kiểm:** màn hẹp (điện thoại), và thao tác khi đăng nhập thật trên production.

**8. Commit**

- `df38f0bc`: API (migration, service, route, nhắc việc, test). Push trước. Render deploy bấm lúc 01:58, chạy từ 02:02; bước build đã chạy migration production.
- Commit kế tiếp: web, test web, báo cáo này và ảnh.

**9. Đã tự nghiệm thu được chưa**

Được, trên môi trường thử cục bộ.

## Ảnh

Ảnh chụp từ trình duyệt tích hợp, trên môi trường thử cục bộ. Số liệu là dữ liệu mẫu.

| Màn | Ảnh |
|---|---|
| Trang Hôm nay: việc "Giấy tờ sắp hết hạn" | `01-hom-nay-giay-to-sap-het-han.jpg` |
| Kho tài liệu lọc "sắp hết hạn": "Còn 20 ngày hết hạn" | `02-kho-loc-sap-het-han.jpg` |
| Xuất Sổ thu chi ra Excel | `03-xuat-so-thu-chi-excel.jpg` |

## Giả định đã ghi

- **Mốc nhắc là 30 ngày** trước ngày hết hạn, theo đặc tả. Giấy tờ đã hết hạn vẫn hiện cho tới khi gia hạn (sửa ngày hoặc tải bản mới).
- **Người nhận nhắc là kế toán,** đúng cách nhắc việc hiện có. Chủ chưa chọn thêm người nhận.

## Rủi ro và quay lại

- **Migration chỉ thêm một cột,** nên code cũ vẫn chạy được.
- **Quay lại API:** trên Render, deploy lại commit API của bước 4 (`bbf22345`).
- **Quay lại web:** promote bản deploy trước trên Vercel.
