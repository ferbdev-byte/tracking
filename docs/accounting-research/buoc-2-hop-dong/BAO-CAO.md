# Bước 2: Hợp đồng bản nhẹ (07/11/2026)

Làm theo đặc tả `docs/accounting-research/DAC-TA-WEB-CAP-CAO.md`, mục 8, bước 2.

Về quyền sửa giá, chủ quyết ngày 07/11/2026:

> "ko kế toán sửa giá làm gì làm k cần biết nhma khớp chứng từ hóa đơn biến động số dư là đc"

Nghĩa là: kế toán tạo và sửa hợp đồng, kể cả đơn giá, không cần chủ duyệt. Mọi lần sửa đều được ghi lịch sử (giá trị trước và sau). Chủ chỉ cần sổ khớp với chứng từ, hóa đơn và biến động số dư; phần khớp này là trọng tâm của bước 4.

**Trạng thái:** đã phát hành. API `9f9be0aa` chạy trên Render từ 00:59 ngày 07/11; log build ghi đã áp migration `20261118090000_accounting_contract`. Phần web là commit kế tiếp, push sau khi API chạy; Vercel tự deploy.

## 9 câu trả lời

**1. Đã làm gì trên giao diện thật**

- **Sổ thu chi › Hợp đồng** (`/accounting/contracts`), menu mới đặt sau "Chứng từ & dữ liệu".
  - Danh sách hợp đồng. Mỗi dòng có: số và tên hợp đồng, đối tác, đơn giá mỗi tấn (đã hoặc chưa gồm VAT), khối lượng tối đa, giá trị, thời hạn ("Đang thực hiện" hoặc "Đã hết hạn"), đã ghi phải thu và đã thu, đã ghi chi và đã trả, số giấy tờ.
  - Nút **"Thêm hợp đồng"** mở một màn: đối tác, số hợp đồng, đơn giá mỗi tấn, ngày ký. Các thông tin còn lại nằm trong "Thêm chi tiết".
  - **"Mở"** một hợp đồng:
    - xem số tiền phải thu, đã thu, còn phải thu và đã chi;
    - sửa hợp đồng, lưu thì báo "Lần sửa này được ghi vào lịch sử";
    - xem danh sách khoản thu chi của hợp đồng, có nút "Bỏ khỏi hợp đồng" và ô tìm khoản để gắn thêm;
    - xem giấy tờ của hợp đồng (lấy từ kho tài liệu) và tải giấy tờ lên thẳng vào hợp đồng.
- **Chi tiết khoản thu chi** (tab Thông tin): thêm ô **"Hợp đồng"** ngay dưới "Kho / công trình". Đổi ô này chỉ đổi nhãn, không đổi tiền.
- **Kho tài liệu:**
  - "Sửa thông tin" có thêm ô "Hợp đồng";
  - danh sách hiện "HĐ số …" dưới tên đối tác.

**2. Người dùng thao tác thế nào**

- **Thêm hợp đồng:** bấm "Thêm hợp đồng", chọn xã, gõ số hợp đồng và đơn giá, rồi "Lưu hợp đồng".
- **Gắn khoản thu chi:** mở hợp đồng, gõ vài chữ vào ô tìm, bấm "Gắn vào hợp đồng". Hoặc mở khoản thu chi và chọn hợp đồng trong ô "Hợp đồng".
- **Thêm giấy tờ:** mở hợp đồng, chọn tệp. Loại giấy được đoán theo tên tệp, đối tác lấy theo hợp đồng.

**3. Giảm được bao nhiêu bước**

- **Trước đây:** không có chỗ ghi hợp đồng. Muốn biết một xã đã trả bao nhiêu, đã chi bao nhiêu cho xã đó, có những giấy gì, thì phải lọc và cộng tay từ sổ thu chi và kho tài liệu.
- **Bây giờ:** mở một hợp đồng là thấy cả tiền lẫn giấy tờ.

**4. API và database xử lý ra sao**

- **Migration `20261118090000_accounting_contract`** (chỉ thêm, chạy lại không lỗi):
  - **Bảng mới `AccountingContract`**, bật RLS. Các chốt chặn trong bảng:
    - số hợp đồng không trùng trong cùng một đối tác;
    - đơn giá, giá trị không âm, khối lượng lớn hơn 0;
    - ngày hết hạn phải sau ngày ký;
    - đối tác phải cùng công ty: khóa ngoại kép (đối tác, tổ chức).
  - **Thêm cột `contractId`** vào `AccountingFile` và `AccountingEntry`. Cả hai dùng khóa ngoại kép (hợp đồng, tổ chức), nên **chính database** từ chối gắn hợp đồng của công ty khác.
- **API:**
  - `GET/POST /accounting/contracts`, `GET/PUT /accounting/contracts/:id`.
  - `POST /accounting/entries/:id/contract`: gắn hoặc bỏ nhãn hợp đồng.
  - Kho tài liệu nhận thêm `contractId` khi tải lên, khi sửa thông tin và khi lọc (`/library?contractId=`).
- **Chống ghi trùng và ghi đè:**
  - Mã hợp đồng được tạo một lần trên màn hình, nên bấm hai lần không tạo hai hợp đồng.
  - Sửa phải gửi kèm số phiên bản. Hai người sửa cùng lúc thì một người được lưu, người kia được báo tải lại.
  - Lưu lại đúng giá trị cũ thì không ghi gì.
- **Lịch sử:**
  - Nhật ký ghi `ACCOUNTING_CONTRACT_CREATE` và `ACCOUNTING_CONTRACT_UPDATE`, có giá trị trước và sau.
  - Gắn hợp đồng vào khoản ghi `CONTRACT_LINK` trong lịch sử của khoản đó, hiện là "Đổi hợp đồng của khoản".
- **Không có đường ghi tiền mới.**
  - Số tiền phải thu, đã thu và đã chi chỉ đọc từ các khoản và dòng tiền sẵn có. Khoản đã hủy không tính.
  - Khoản đã đối chiếu ngân hàng vẫn giữ trạng thái "Đã đối chiếu" khi đổi nhãn hợp đồng, vì nhãn không phải tiền.

**5. Web và mobile đã liên thông chưa**

- **Web:** xong.
- **App điện thoại:** không đổi, chưa chọn được hợp đồng. Khoản ghi trên app thì gắn hợp đồng trên web.

**6. Test nào đạt**

- **API typecheck:** đạt.
- **Test HTTP mới `accounting-contracts-http`:** 8/8, trên database thử dựng bằng `migrate deploy`. Các trường hợp:
  - nhân viên, quản lý, IT bị 403;
  - công ty khác bị 404, kể cả ở mức database;
  - bấm hai lần;
  - hai người sửa cùng lúc;
  - phiên bản cũ bị từ chối;
  - cộng đúng tiền đã thu, đã chi và bỏ khoản đã hủy;
  - khoản đã đối chiếu vẫn giữ trạng thái đối chiếu;
  - giấy tờ lấy đúng đối tác của hợp đồng;
  - database từ chối giá âm, khối lượng 0, ngày sai.
- **Test HTTP cũ** trên cùng database:
  - `accounting-library` 9/9;
  - `accounting-files` 10/10;
  - `mobile-accounting` 5/5;
  - `accounting-release-fixes` 6/6;
  - `entry-import` 13/13;
  - `accounting-tasks` 9/9;
  - `accounting-parties` 21/21.
- **`accounting-m2-http` 13/14:** trường hợp hỏng ("Payroll is untouched") **hỏng y hệt trên commit gốc** `823d65b9`. Đây là lỗi cũ: dữ liệu mẫu của test thiếu phiếu lương.
- **Migration:** chạy lần hai không lỗi.
- **Web:**
  - typecheck đạt;
  - test mới `contracts` 4/4;
  - `document-inbox` 9/9;
  - `npm run build` đạt.
  - **`npm run test:all`: 78/79.** Chỉ `calm-payroll` hỏng, lỗi cũ (hỏng y hệt trên commit gốc ở bước 1).
  - Đã sửa `my-work` và `visual-guides` cho có menu "Hợp đồng" mới.
- **Trình duyệt tích hợp, `http://localhost:3021`, tài khoản kế toán thử:**
  - danh sách 2 hợp đồng mẫu: đúng số phải thu, đã thu, đã chi, giấy tờ;
  - mở chi tiết;
  - sửa đơn giá 43.900.000 → 45.000.000 rồi lưu, báo "Đã lưu hợp đồng";
  - mở khoản thu chi thì ô "Hợp đồng" hiện đúng hợp đồng đã gắn.

**7. Phần nào chưa chạy hoặc chưa kiểm**

- **Lịch sử sửa hợp đồng chưa có màn để xem.** Dữ liệu đã ghi trong nhật ký; trang minh bạch ở bước 4 sẽ hiện ra.
- **Đợt nghiệm thu và số tấn đã nghiệm thu** thuộc bước 4, chưa làm.
- **Chưa kiểm:** màn hẹp (điện thoại), và thao tác khi đăng nhập thật trên production.

**8. Commit**

- `9f9be0aa`: API (migration, service, route, test HTTP). Push trước. Render deploy bấm lúc 00:48, chạy từ 00:59; bước khởi động lâu hơn thường lệ khoảng 8 phút.
- Commit kế tiếp: web, test web, báo cáo này và ảnh.

**9. Đã tự nghiệm thu được chưa**

Được, trên môi trường thử cục bộ. Ảnh ở thư mục này.

## Ảnh

Ảnh chụp thật từ trình duyệt tích hợp, trên môi trường thử cục bộ. Số liệu là **dữ liệu mẫu**.

| Màn | Ảnh |
|---|---|
| Danh sách hợp đồng | `01-danh-sach-hop-dong.jpg` |
| Chi tiết hợp đồng (tiền, khoản, giấy tờ) | `02-chi-tiet-hop-dong.jpg` |
| Sửa đơn giá, đã lưu | `03-sua-don-gia-da-luu.jpg` |
| Ô "Hợp đồng" trên chi tiết khoản thu chi | `04-o-hop-dong-tren-khoan.jpg` |

## Cách tự thử

1. Mở https://fieldpulse-baolong.vercel.app/accounting/contracts.
2. Bấm "Thêm hợp đồng", chọn một xã, gõ số hợp đồng và đơn giá, rồi lưu.
3. Mở hợp đồng vừa tạo, tìm một khoản thu chi, bấm "Gắn vào hợp đồng".

## Giả định đã ghi

- **"Đã thu" và "đã trả"** là tiền thật đã ghi nhận trên khoản (phiếu thu, phiếu chi, chuyển khoản), đã trừ phần bị đảo. "Đã ghi phải thu" và "đã ghi chi" là số tiền của các khoản.
- **Khoản thu tính vào hợp đồng** là thu và phải thu. **Khoản chi tính vào hợp đồng** là chi, phải trả và ứng tiền công việc. Chuyển nội bộ và lương không tính.
- **Số hợp đồng không trùng trong cùng một đối tác.** Hai xã khác nhau dùng chung một số vẫn được.

## Rủi ro và quay lại

- **Quay lại API:** trên Render, deploy lại commit API của bước 1 (`8d3a9181`).
- **Migration chỉ thêm bảng và cột,** nên code cũ vẫn chạy được.
- **Quay lại web:** `npx vercel@latest promote <deployment trước> --yes`.
