# Bước 3: Tải bộ hồ sơ (07/11/2026)

Làm theo đặc tả `docs/accounting-research/DAC-TA-WEB-CAP-CAO.md`, mục 8, bước 3: tải cả bộ hồ sơ thành một tệp nén có mục lục, và ghi lại mỗi lần tải.

**Trạng thái:** đã phát hành. API `b71f9d0d` chạy trên Render từ 01:25 ngày 07/11 (không có migration). Phần web là commit kế tiếp, push sau khi API chạy; Vercel tự deploy.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

- **Kho tài liệu** (Sổ thu chi › Chứng từ & dữ liệu), ngay dưới bộ lọc:
  - nút **"Tải bộ hồ sơ đang lọc"**: tải đúng những tài liệu danh sách đang hiện;
  - ô **"Năm"** và nút **"Tải cả năm"**: tải mọi giấy tờ của một năm, khi thanh tra hay kiểm tra.
- **Chi tiết hợp đồng:** nút **"Tải bộ hồ sơ hợp đồng"**. Bộ này gồm giấy tờ của hợp đồng và chứng từ của các khoản thu chi đã gắn vào hợp đồng.
- **Bên trong tệp nén:**
  - các tệp được đánh số từ cũ đến mới, ví dụ "001 - Hợp đồng 12-2026.pdf";
  - tệp **00-MUC-LUC.csv** (mở bằng Excel) liệt kê từng tệp: loại, đối tác, hợp đồng, ngày trên giấy, ghi chú, khoản thu chi gắn kèm (tên, số tiền, ngày), người tải lên, lúc tải lên.

**2. Người dùng thao tác thế nào**

- **Gửi xã lập hồ sơ:** lọc theo xã hoặc mở hợp đồng, rồi bấm tải.
- **Gửi dịch vụ kế toán:** chọn tháng, rồi bấm "Tải bộ hồ sơ đang lọc".
- **Khi thanh tra:** gõ năm, rồi bấm "Tải cả năm".

**3. Giảm được bao nhiêu bước**

- **Trước đây:** mở và tải từng tệp một, tự đặt tên, tự lập danh sách.
- **Bây giờ:** 1 lần bấm, có sẵn mục lục.

**4. API và database xử lý ra sao**

- **`GET /accounting/library/bundle`** nhận cùng bộ lọc với danh sách kho tài liệu, thêm hai bộ lọc mới:
  - `year`: một năm;
  - `entryId`: giấy tờ của một khoản.
- **Kiểm trước khi gửi byte đầu tiên:**
  - tối đa 200 tệp và 80 MB mỗi bộ;
  - quá giới hạn thì trả 413, kèm lời nhắc lọc hẹp lại;
  - không có gì khớp thì trả 404.
- **Mỗi lần tải ghi nhật ký `ACCOUNTING_LIBRARY_BUNDLE`:** ai tải, bộ lọc nào, bao nhiêu tệp, bao nhiêu byte. Bị từ chối thì không ghi.
- **Tệp nén do một bộ ghi ZIP nhỏ tự viết** (`services/accounting/zip.ts`), không thêm thư viện mới.
  - Tệp để nguyên, không nén lại, vì PDF và ảnh vốn đã nén.
  - Tên tệp giữ nguyên tiếng Việt.
  - Máy chủ đọc và gửi từng tệp một, không giữ cả bộ trong bộ nhớ (Render gói Free có ít bộ nhớ).
- **Không ghi gì vào bảng tiền. Không đổi quyền:** chỉ ACCOUNTANT và SUPER_ADMIN.

**5. Web và mobile đã liên thông chưa**

- **Web:** xong.
- **App điện thoại:** không đổi.

**6. Test nào đạt**

- **API typecheck:** đạt.
- **Test HTTP mới `accounting-bundle-http`: 5/5**, trên database thử dựng bằng `migrate deploy`. Test tự giải nén tệp nhận được để kiểm:
  - đủ từng tệp, giống từng byte, đúng mã CRC;
  - đúng thứ tự và đúng tên đánh số;
  - mục lục đúng nội dung;
  - nhật ký ghi đúng người tải, đúng bộ lọc, số tệp và số byte.
- **Các trường hợp khác trong test mới:**
  - lọc theo khoản và theo năm;
  - SUPER_ADMIN cũng tải được;
  - nhân viên, quản lý, IT bị 403;
  - công ty khác không bao giờ thấy giấy tờ của mình;
  - không có gì khớp thì trả 404;
  - hơn 200 tệp thì trả 413, không gửi gì, không ghi nhật ký.
- **Test HTTP cũ** trên cùng database:
  - `accounting-library` 9/9;
  - `accounting-contracts` 8/8;
  - `accounting-files` 10/10;
  - `mobile-accounting` 5/5.
- **Web:**
  - typecheck đạt;
  - `document-inbox` 10/10;
  - `contracts` 4/4;
  - **`npm run test:all` 78/79.** Chỉ `calm-payroll` hỏng, lỗi cũ.
  - `npm run build` đạt.
- **Trình duyệt tích hợp, môi trường thử cục bộ:** bấm "Tải bộ hồ sơ đang lọc" thì máy chủ trả 200 và màn báo "Đã tải bộ hồ sơ. Mục lục nằm trong tệp 00-MUC-LUC.csv.".

**7. Phần nào chưa chạy hoặc chưa kiểm**

- **Tệp tải về trong trình duyệt tích hợp:** chưa mở ra xem được, vì trình duyệt này không hiện tệp tải về. Nội dung tệp nén đã được test HTTP kiểm từng byte.
- **Mở mục lục bằng Excel thật:** chưa kiểm. Tệp có dấu BOM UTF-8 để Excel đọc đúng tiếng Việt.
- **Bộ "một đợt nghiệm thu"** cần bước 4 (đợt nghiệm thu), chưa có.
- **Nút tải riêng chứng từ của một khoản** chưa đặt trên màn chi tiết khoản. API đã hỗ trợ (`entryId`).
- **Chưa thử trên production** khi đăng nhập thật.

**8. Commit**

- `b71f9d0d`: API (bộ ghi ZIP, route, test HTTP). Push trước. Render deploy bấm lúc 01:21, chạy từ 01:25.
- Commit kế tiếp: web, test web, báo cáo này và ảnh.

**9. Đã tự nghiệm thu được chưa**

Được, trên môi trường thử cục bộ và bằng test HTTP giải nén từng tệp.

## Ảnh

Ảnh chụp từ trình duyệt tích hợp, trên môi trường thử cục bộ. Tài liệu là dữ liệu mẫu.

| Màn | Ảnh |
|---|---|
| Kho tài liệu: nút tải bộ hồ sơ, tải cả năm, thông báo đã tải | `01-tai-bo-ho-so.jpg` |

## Giả định đã ghi

- **Giới hạn 200 tệp, 80 MB mỗi bộ,** để máy chủ Render gói Free không hết bộ nhớ. Bộ lớn hơn thì tải theo từng tháng.
- **Tải bộ hồ sơ không đổi quyền xem:** ai xem được tài liệu trong kho thì tải được bộ hồ sơ.

## Rủi ro và quay lại

- **Không có migration.**
- **Quay lại API:** trên Render, deploy lại commit API của bước 2 (`9f9be0aa`).
- **Quay lại web:** promote bản deploy trước trên Vercel.
