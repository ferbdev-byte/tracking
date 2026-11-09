# 13 — Thiết kế lại quy trình tài chính/kế toán

Ngày 02/11/2026. **Đặc tả, chưa có mã nào bị sửa cho phần này.** Căn cứ: sáu tài liệu audit `01`–`06`, báo cáo P0 `12`, và mã nguồn hiện tại (`routes/accounting.ts`, `services/accounting/*`, `AccountingWorkspace.tsx`, `PayrollService.ts`). Mọi chỗ ghi **(MỚI)** là đề xuất cần Product Owner (PO) phê duyệt; **(CÓ)** là hành vi đã tồn tại và đã được kiểm chứng trong source. Các quyết định chưa chốt được đánh số **D-xx** và tổng hợp ở mục 9; tài liệu không tự áp đặt câu trả lời cho các quyết định đó.

Tài liệu liên quan: `14` vai trò/UX, `15` máy trạng thái, `16` hướng dẫn, `17` màn hình, `18` lộ trình, `19` nghiệm thu.

## 1. Vấn đề cần giải quyết (từ mã nguồn, không phải ý kiến)

| # | Quan sát | Hệ quả cho người dùng | Nguồn |
|---|---|---|---|
| V1 | `AccountingEntry.status` chỉ là trạng thái hồ sơ; thanh toán là giá trị **suy ra** (`amount − paid`); đối soát là **hai** cơ chế độc lập (`reconciledVersion` trên hồ sơ, `movementId` trên dòng sao kê) | Người mới không biết “xong” nghĩa là gì: đã duyệt, đã chi, đã ghi sổ hay đã khớp ngân hàng | `02` §3–§7 |
| V2 | Cùng một khoản tiền được người dùng nhập tay ở nhiều nơi: hồ sơ → ghi tiền (số tiền, ngày, phương thức, mã giao dịch) → ghép sao kê (xác nhận lại người nhận/ngày/tài khoản bằng tay) → đối chiếu hồ sơ (nhập lại số dư) | Nhập trùng, dễ lệch; không có gợi ý tự điền từ dòng sao kê | `02` §4, §6, §7; F09, F15 |
| V3 | `party`, `category`, `workplace` là chuỗi tự do gõ lại mỗi hồ sơ | Cùng đối tác viết nhiều kiểu, không tổng hợp/chống trùng được | F12, F16 |
| V4 | Không có bước “Kế toán kiểm tra” tách khỏi “Duyệt”; người duyệt là bất kỳ ai thuộc nhóm kế toán khác người lập; không có hạn mức | Không phản ánh quy trình chi thực tế (đề nghị → kiểm tra → duyệt → chi) | `02` §3 |
| V5 | EMPLOYEE không lập/không theo dõi hồ sơ nào (module 403) | Nhân viên hỏi kế toán “hồ sơ của tôi tới đâu” | `04` |
| V6 | Không có luồng cho: thất bại sau ghi nhận, hoàn tiền thương mại, quyết toán tạm ứng cần duyệt, điều chỉnh nghĩa vụ đã duyệt, thanh toán đã trả rồi lương bị điều chỉnh | Dùng “đảo sổ” cho mọi tình huống | F10, F11 |
| V7 | Phiếu lương `PUBLISHED` bất biến (P0), điều chỉnh đã có (P0) nhưng **chưa nối** tới thanh toán/hiển thị cho nhân viên | Điều chỉnh đã duyệt chưa có đầu ra nghiệp vụ | `12` |
| V8 | Không có số dư, khóa kỳ, báo cáo nội bộ có snapshot | Tổng thu/chi bị hiểu nhầm là “số dư ngân hàng” | F08 |
| V9 | Dashboard hiển thị thẻ số liệu nhưng không nói **việc gì cần làm tiếp và ai làm** | Phải tự đi tìm hồ sơ cần xử lý | `05` §F17 |

Không tìm thấy trong source: API ngân hàng, lệnh chuyển tiền, callback thanh toán. Mọi thiết kế dưới đây giữ nguyên thực tế: **hệ thống ghi nhận giao dịch do người dùng xác nhận, không chuyển tiền và không đọc số dư ngân hàng.** Giao diện không được dùng cụm từ gợi ý kết nối ngân hàng (xem `17` §3).

## 2. Nguyên tắc thiết kế

1. **Một sự kiện nghiệp vụ → một hồ sơ; tiền thật → bản ghi tiền; sao kê → bản ghi sao kê.** Ba loại dữ liệu khác nhau, liên kết bằng khóa, không nhập lại số tiền ở lớp sau mà **kế thừa** từ lớp trước.
2. **Bốn trạng thái độc lập**, luôn hiển thị riêng (không gộp thành một nhãn “Hoàn tất”): *hồ sơ* (duyệt), *thanh toán* (đã thu/chi bao nhiêu), *ghi sổ* (bản ghi tiền đã ghi/đã đảo), *đối soát* (đã khớp với sao kê/đã đối chiếu số dư). Định nghĩa chi tiết ở `15`.
3. **Duyệt ≠ chi tiền.** Duyệt chỉ cho phép chi; không tạo bản ghi tiền (đang đúng trong source, giữ nguyên). Phiếu lương “đã phát hành” ≠ “đã trả” (đã có trong source).
4. **Backend là nguồn chuẩn cho mọi tổng tiền** và mọi chuyển trạng thái; giao diện chỉ gợi ý/tự điền, không được tin.
5. **Dữ liệu đã khóa không bị ghi đè**: sửa bằng chứng từ mới liên kết bản gốc (đảo/điều chỉnh/bổ sung), có lý do, người, thời gian, giá trị trước/sau.
6. **Mỗi bước ghi tiền đều idempotent** (UUID + hash nội dung, đã có) và có lịch sử (`AccountingHistory`).
7. **Việc cần làm đi tìm người**, không phải người đi tìm việc: mỗi trạng thái có “người phụ trách tiếp theo” và “hành động tiếp theo” (hộp việc, `17` S01).
8. **Không thêm chức năng khi chưa có quy trình + quyết định PO**; không đổi công thức lương.

## 3. Phân tích từng phân hệ

Cột **Bỏ được / gộp** là bước có thể loại hoặc tự động hóa **mà không làm yếu kiểm soát**; mỗi mục ghi điều kiện. “Tự điền” = dữ liệu hệ thống đã biết, người dùng chỉ xác nhận.

### 3.1 Tổng quan tài chính

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT, SUPER_ADMIN |
| Mục tiêu | Biết hôm nay phải làm gì và có rủi ro nào |
| Điểm bắt đầu | Đăng nhập → “Không gian Kế toán” |
| Bước hiện tại | Chọn kỳ → đọc thẻ (chờ duyệt, chờ thu/chi, ứng chưa quyết toán, nợ quá hạn) → bấm thẻ để lọc danh sách → mở hồ sơ |
| Bỏ được / gộp | Thẻ KPI → thay bằng **hộp việc theo người phụ trách** (S01); chọn kỳ chỉ cần cho báo cáo, không cho việc cần làm |
| Lặp | Phải chọn lại kỳ và bộ lọc mỗi lần |
| Dữ liệu nhập | Kỳ tra cứu |
| Tự điền | Kỳ mặc định = tháng hiện tại; bộ lọc theo vai trò đăng nhập |
| Điều kiện duyệt | — |
| Trạng thái | Không có (chỉ thống kê) |
| Ngoại lệ | Nghĩa vụ mở từ kỳ trước bị bỏ sót nếu chỉ nhìn tháng mới (code đã lấy mọi kỳ, nhưng giao diện không nhấn mạnh) |
| Gây khó hiểu | “Thu/chi ghi sổ” bị đọc như số dư ngân hàng; không có “tiếp theo là gì” |

### 3.2 Hồ sơ thu tiền (INCOME, RECEIVABLE)

| Mục | Nội dung |
|---|---|
| Người thực hiện | Lập: ACCOUNTANT (và EMPLOYEE cho loại được phép, D-04). Duyệt: người khác. Ghi nhận thu: ACCOUNTANT |
| Mục tiêu | Ghi nhận đúng khoản tiền thực nhận, gắn với nguồn thu |
| Điểm bắt đầu | “Lập hồ sơ thu” hoặc từ nghĩa vụ phải thu đã có |
| Bước hiện tại | Form ~10 trường → Lưu nháp → Gửi → Người khác duyệt → Nhận tiền ngoài hệ thống → “Ghi tiền” (số tiền, ngày, phương thức, mã giao dịch, ghi chú, 2 xác nhận) → Đối chiếu |
| Bỏ được / gộp | (a) Với khoản thu có sẵn nghĩa vụ phải thu: không lập INCOME mới, mở RECEIVABLE và ghi thu từng phần (chống thu kép, D-16). (b) Ghi tiền từ dòng sao kê: **tự điền** số tiền/ngày/mã giao dịch/chiều (D-15) |
| Lặp | Số tiền và ngày nhập ở hồ sơ, ở ghi tiền, rồi ở xác nhận ghép sao kê |
| Dữ liệu nhập | Nội dung, đối tượng, tiền, ngày, nhóm; khi ghi nhận: tiền thực, ngày thực, phương thức, mã giao dịch |
| Tự điền | Đối tượng/nhóm từ danh mục (D-16); số còn phải thu từ server; ngày thực = hôm nay; tiền thực = số còn lại; từ sao kê: toàn bộ |
| Điều kiện duyệt | `SUBMITTED`, người duyệt ≠ người lập (CÓ) |
| Trạng thái | Hồ sơ: DRAFT→SUBMITTED→APPROVED; thu: chưa/một phần/đủ (suy ra) |
| Ngoại lệ | Thu thiếu/thừa, thu sai tài khoản, trùng mã giao dịch (đã chặn), thu rồi mới phát hiện sai (đảo) |
| Gây khó hiểu | “Ghi tiền” nghe như *chuyển* tiền; “Đối chiếu” và “Ghép sao kê” khác nhau nhưng tên gần giống |

### 3.3 Hồ sơ chi tiền (EXPENSE, PAYABLE)

| Mục | Nội dung |
|---|---|
| Người thực hiện | Đề nghị: ACCOUNTANT/EMPLOYEE (D-04) → kiểm tra: ACCOUNTANT (MỚI, D-03) → duyệt: SUPER_ADMIN (D-02) → chi và ghi nhận: ACCOUNTANT |
| Mục tiêu | Chi đúng, đủ chứng từ, có người chịu trách nhiệm từng bước |
| Điểm bắt đầu | “Đề nghị chi” (EXPENSE) hoặc nghĩa vụ phải trả có sẵn (PAYABLE) |
| Bước hiện tại | Lập → bổ sung chứng từ hoặc lý do thiếu → gửi → duyệt/trả lại → chi ngoài hệ thống → ghi từng lần → đối soát |
| Bỏ được / gộp | Form nhiều trang → **trình tự 4 bước** (S04); “bổ sung chứng từ” gộp vào bước 2 trước khi gửi (hiện làm sau khi lưu nháp ở màn khác) |
| Lặp | Tên đối tượng, nhóm, kho/công trình gõ lại; ghi nhận lại số tiền và ngày |
| Dữ liệu nhập | Nội dung, đối tượng, nhóm, kho/công trình, số tiền, ngày, hạn, chứng từ/lý do thiếu |
| Tự điền | Từ danh mục đối tác/nhóm; nhân bản từ hồ sơ trước (khoản định kỳ); hạn mặc định theo đối tác (D-16) |
| Điều kiện duyệt | Có ít nhất một chứng từ hoặc lý do thiếu (CÓ); người duyệt ≠ người lập (CÓ); **(MỚI)** đã được kế toán kiểm tra; hạn mức theo D-02 |
| Trạng thái | Hồ sơ + chi suy ra (chưa/một phần/đủ) |
| Ngoại lệ | Thiếu chứng từ; chi vượt hồ sơ (đã chặn); chi nhưng ngân hàng thất bại (chưa có luồng, F10) |
| Gây khó hiểu | Hồ sơ “Đã duyệt” bị hiểu là đã chi |

### 3.4 Phê duyệt

| Mục | Nội dung |
|---|---|
| Người thực hiện | SUPER_ADMIN (D-02/D-07 cho người được ủy quyền) |
| Mục tiêu | Quyết định có cho chi/ghi nhận hay không, dựa trên hồ sơ và chứng từ |
| Điểm bắt đầu | Hộp việc “Chờ tôi duyệt” (MỚI) — hiện phải tự mở danh sách và lọc |
| Bước hiện tại | Mở hồ sơ → xem thông tin/chứng từ → Duyệt hoặc Trả lại (bắt buộc lý do) |
| Bỏ được / gộp | Không cần mở từng hồ sơ để biết thiếu gì: hiển thị **danh sách kiểm tra tự động** (đủ chứng từ, số tiền hợp lý so với lịch sử đối tác, đối tượng trùng) ngay trong thẻ duyệt |
| Lặp | — |
| Dữ liệu nhập | Quyết định + lý do khi trả lại |
| Tự điền | Danh sách kiểm tra; người lập/kiểm tra/ngày |
| Điều kiện duyệt | Xem `15` bảng chuyển trạng thái; không tự duyệt kể cả SUPER_ADMIN (CÓ) |
| Trạng thái | SUBMITTED(→CHECKED, MỚI)→APPROVED/REJECTED |
| Ngoại lệ | Người lập duy nhất (tổ chức một SUPER_ADMIN): phải có người lập khác; không có ngoại lệ tự duyệt |
| Gây khó hiểu | Không rõ ai là người phải duyệt; không có hàng đợi |

### 3.5 Thanh toán (ghi nhận chi/thu thực tế)

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT (người chi ngoài hệ thống); người xác minh theo D-01 |
| Mục tiêu | Ghi đúng khoản tiền **đã** chi/thu ngoài hệ thống, có bằng chứng |
| Điểm bắt đầu | Hồ sơ APPROVED còn số phải chi/thu |
| Bước hiện tại | Mở hồ sơ → “Ghi tiền” → số tiền, ngày, phương thức, mã giao dịch, ghi chú → 2 xác nhận → gửi; không có bước đính kèm bằng chứng thanh toán |
| Bỏ được / gộp | Bỏ 2 checkbox rời bằng **một màn xác nhận tóm tắt** (số tiền, người nhận, phương thức) có chữ “Hệ thống chỉ ghi nhận, không chuyển tiền”; thêm **đính kèm bằng chứng** (ủy nhiệm chi/ảnh) |
| Lặp | Chọn lại hồ sơ từ danh sách; nhập lại số/ngày khi ghép sao kê |
| Dữ liệu nhập | Tiền thực, ngày thực, phương thức (CASH/BANK), mã giao dịch (BANK bắt buộc), bằng chứng |
| Tự điền | Tiền = số còn lại; ngày = hôm nay; từ sao kê: tất cả (D-15) |
| Điều kiện | `APPROVED`; số tiền ≤ còn lại; ngày không tương lai; mã giao dịch duy nhất theo (tổ chức, phương thức) — **tất cả CÓ** |
| Trạng thái | Movement PAYMENT/IN\|OUT; thanh toán suy ra |
| Ngoại lệ | Mất mạng sau commit (gửi lại cùng UUID không cộng đôi — CÓ); chi nhưng thất bại ở ngân hàng/hoàn tiền (F10: **cần D-11**) |
| Gây khó hiểu | Không phân biệt “ghi nhận” và “đã chuyển”; UUID/phiên bản là chi tiết kỹ thuật lộ ra |

### 3.6 Sổ tiền gửi ngân hàng ACB (sao kê nhập thủ công)

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT |
| Mục tiêu | Có bản sao kê trong hệ thống để đối soát với ghi nhận |
| Điểm bắt đầu | Tab Ngân hàng → tải mẫu |
| Bước hiện tại | Lấy sao kê ngoài hệ thống → chuyển sang mẫu 5 cột tiếng Anh → nhập số tài khoản (chuỗi tự do) → chọn file → xem trước → xác nhận |
| Bỏ được / gộp | Chọn tài khoản từ **danh mục** (D-09) thay vì gõ; xem trước báo lỗi theo dòng bằng tiếng Việt; **không** gợi ý đồng bộ tự động |
| Lặp | Gõ tài khoản mỗi lần; sửa file rồi tải lại toàn bộ |
| Dữ liệu nhập | Ngày, mã giao dịch, chiều, số tiền, nội dung (+ tài khoản) |
| Tự điền | Tài khoản từ danh mục; nhận diện cột nếu mẫu chuẩn (chưa hứa tương thích mọi mẫu ACB khi chưa có mẫu thật) |
| Điều kiện | 1–100 dòng, header chính xác, ngày thật, số tiền dương (CÓ); import trùng bỏ qua, khác nội dung rollback (CÓ) |
| Trạng thái | Chưa ghép / đã ghép |
| Ngoại lệ | Một dòng lỗi rollback cả lần (CÓ); import đồng thời trả 409 thay vì “đã có” (F13 bản nhỏ) |
| Gây khó hiểu | Dễ tưởng là sổ tiền gửi có số dư; thực tế **không có số dư đầu/cuối** (F08) — giao diện phải nói rõ “Sao kê do bạn nhập, chưa phải số dư ngân hàng” |

### 3.7 Đối soát

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT (và người khác với người ghi tiền nếu D-01 yêu cầu) |
| Mục tiêu | Mỗi bản ghi tiền BANK khớp đúng một dòng sao kê; chênh lệch được xử lý |
| Điểm bắt đầu | Dòng sao kê chưa ghép hoặc bản ghi tiền BANK chưa khớp |
| Bước hiện tại | Chọn dòng sao kê → chọn movement cùng tiền/chiều (danh sách toàn tổ chức, 50 dòng/trang, lọc ở client) → tự kiểm tra người nhận/ngày/tài khoản → ghi chú + xác nhận → ghép. Riêng: “Đối chiếu hồ sơ” nhập số còn lại + ghi chú |
| Bỏ được / gộp | **Ứng viên tính ở server** (cùng tiền, chiều, ±N ngày) → bỏ lọc client/phân trang; một thao tác “Khớp” khi có đúng một ứng viên; gộp “đối chiếu hồ sơ” vào bước khớp (D-14) |
| Lặp | Nhập lại số tiền khi đối chiếu hồ sơ; xác nhận 3 mục bằng checkbox |
| Dữ liệu nhập | Quyết định khớp + ghi chú khi có chênh lệch |
| Tự điền | Danh sách ứng viên, độ lệch ngày, đề xuất “khả năng cao” |
| Điều kiện | Cùng tổ chức, chưa ghép, chiều/tiền khớp, movement BANK chưa đảo (CÓ); **MỚI**: bỏ ghép có lý do + lịch sử (D-14) |
| Trạng thái | UNMATCHED / MATCHED / DISCREPANCY (MỚI: hiện chỉ có movementId rỗng/đầy) |
| Ngoại lệ | Một dòng sao kê cho nhiều khoản (gộp/phí) — chưa hỗ trợ (D-14); sau khi ghép movement bị đảo |
| Gây khó hiểu | “Đối chiếu hồ sơ” và “Ghép sao kê” là hai chức năng khác nhau cùng tên “đối soát”; `/reconciliation` là *kiểm tra công*, không liên quan tiền |

### 3.8 Tạm ứng (ADVANCE)

| Mục | Nội dung |
|---|---|
| Người thực hiện | Đề nghị: EMPLOYEE hoặc ACCOUNTANT (D-04); duyệt: SUPER_ADMIN; chi, quyết toán, nhận hoàn: ACCOUNTANT |
| Mục tiêu | Chi ứng đúng người, quyết toán đủ chứng từ, hoàn/bổ sung phần chênh |
| Điểm bắt đầu | “Đề nghị tạm ứng” |
| Bước hiện tại | Lập → duyệt → chi (một/nhiều lần) → quyết toán EXPENSE (cần chứng từ hoặc lý do) hoặc hoàn CASH_RETURN → đối chiếu |
| Bỏ được / gộp | Màn **“Còn phải giải trình”** tự tính (đã chi − đã quyết toán − đã hoàn) và một nút theo từng lựa chọn; nhắc hạn quyết toán (D-12) |
| Lặp | Chứng từ dùng chung hồ sơ, không gắn từng quyết toán → chọn lại hồ sơ khi nộp |
| Dữ liệu nhập | Số tiền, mục đích; khi quyết toán: loại (chi/hoàn), số tiền, ngày, ghi chú, chứng từ |
| Tự điền | Số còn phải giải trình; người nhận ứng = người đề nghị |
| Điều kiện | Chi ≤ đã duyệt còn lại; quyết toán/hoàn ≤ chi − đã giải trình (CÓ); **MỚI (D-12)**: duyệt quyết toán riêng |
| Trạng thái | Entry APPROVED; Settlement RECORDED/VOIDED; “Ứng còn mở” = số dư giải trình > 0 |
| Ngoại lệ | Chi vượt ứng (bù chi) chưa có luồng; chưa chi hết số duyệt (đóng phần chưa dùng) chưa có nút |
| Gây khó hiểu | Số dư ứng 0 không có nghĩa đã chi hết số đề nghị |

### 3.9 Công nợ (RECEIVABLE, PAYABLE)

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT; duyệt: SUPER_ADMIN |
| Mục tiêu | Biết ai nợ ai bao nhiêu, đến hạn khi nào, đã thu/trả bao nhiêu |
| Điểm bắt đầu | Tab Công nợ (lọc quá hạn) |
| Bước hiện tại | Tạo nghĩa vụ (đối tượng, hạn bắt buộc) → duyệt → thu/trả từng phần → theo dõi quá hạn → đối chiếu |
| Bỏ được / gộp | Nhóm theo **đối tác có ID** (D-16) và hiện tuổi nợ; nhắc trước hạn ở hộp việc |
| Lặp | Gõ lại tên đối tác ở từng khoản |
| Dữ liệu nhập | Đối tượng, số tiền, hạn |
| Tự điền | Đối tượng từ danh mục, hạn mặc định |
| Điều kiện | Thu/chi ≤ còn lại; hạn bắt buộc (CÓ) |
| Trạng thái | APPROVED + thanh toán suy ra; “quá hạn” = hạn < hôm nay ∧ còn nợ |
| Ngoại lệ | Sửa giá trị nghĩa vụ đã duyệt (F11); bù trừ/xóa nợ/phân bổ nhiều hóa đơn chưa có (ngoài phạm vi trừ khi PO yêu cầu, D-17) |
| Gây khó hiểu | Không phân biệt “đối tác” với chuỗi tên gõ khác nhau |

### 3.10 Payroll

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT (nhập công/hồ sơ lương, lập phiếu, đề nghị chi); SUPER_ADMIN (tạo/xóa/thu hồi kỳ, duyệt điều chỉnh); nhân viên (xem phiếu mình đã phát hành) |
| Mục tiêu | Trả đúng lương từng người đúng kỳ, truy vết được mọi thay đổi |
| Điểm bắt đầu | “Công & Lương” → chọn tháng |
| Bước hiện tại | Nhập công Excel → khớp nhân viên → tính theo hồ sơ lương → kiểm tra/chỉnh khoản → phát hành phiếu (không chuyển tiền) → tạo hồ sơ PAYROLL ở Kế toán (nguồn = phiếu đã phát hành) → duyệt → ghi chi → đối soát |
| Bỏ được / gộp | Chuỗi “đi sang Kế toán rồi quay lại”: hiển thị **trạng thái thanh toán ngay trên phiếu/kỳ lương** (đã chi bao nhiêu/chưa) thay vì phải mở hai module |
| Lặp | Nhập công Excel và nhập khoản gần như cùng dữ liệu; số tiền PAYROLL **không** nhập lại (CÓ, tốt) |
| Dữ liệu nhập | Excel công, hồ sơ lương; chỉnh khoản có ghi chú |
| Tự điền | Khoản theo hồ sơ lương (công thức hiện hành, **không đổi**); tổng do server tính (CÓ, P0) |
| Điều kiện | Phát hành: có file hoặc khoản tính; tổng khớp khoản mục (CÓ, P0); phiếu phát hành bất biến (CÓ, P0); điều chỉnh qua `PayrollAdjustment` (CÓ, P0) |
| Trạng thái | Bảng công (`status`), phiếu lương (`salaryStatus`), điều chỉnh (PENDING/APPROVED/REJECTED/CANCELLED), thanh toán (hồ sơ PAYROLL) — bốn trạng thái, xem `15` §6 |
| Ngoại lệ | Điều chỉnh sau phát hành; đã trả rồi mới phát hiện sai (bổ sung/thu hồi: **D-05**); thu hồi bảng công có thu hồi lương không (F07) |
| Gây khó hiểu | Hai trạng thái PUBLISHED khác nghĩa; thông báo “Lương đã về” gửi khi phát hành, chưa có tiền chuyển |

### 3.11 Báo cáo tài chính nội bộ

| Mục | Nội dung |
|---|---|
| Người thực hiện | ACCOUNTANT, SUPER_ADMIN |
| Mục tiêu | Thấy thu/chi, công nợ, ứng, đối soát của kỳ; xuất để lưu |
| Điểm bắt đầu | Hiện chỉ `GET /accounting/summary` và xuất sao kê ngân hàng; `/reports` là báo cáo **hoạt động**, không phải tài chính |
| Bước hiện tại | Chọn tháng → xem tổng → xuất bank Excel |
| Bỏ được / gộp | — (chưa có báo cáo để rút gọn) |
| Lặp | — |
| Dữ liệu nhập | Kỳ |
| Tự điền | Kỳ, tài khoản |
| Điều kiện | Không có khóa kỳ: ghi lùi ngày làm đổi báo cáo đã xem (F08) |
| Trạng thái | Không có kỳ OPEN/CLOSED |
| Ngoại lệ | Số liệu tạm chênh khi đang ghi |
| Gây khó hiểu | Tổng thu − chi ≠ số dư; **cần D-09, D-10, D-17 trước khi thiết kế báo cáo** |

## 4. Liên kết giữa các phân hệ — nơi người dùng phải nhập lại, và cách bỏ

| # | Hiện nay (nhập lại) | Thiết kế mới | Phụ thuộc |
|---|---|---|---|
| L1 | Ghi tiền (số/ngày/mã) rồi **ghép sao kê** (xác nhận lại) | **“Ghi nhận từ sao kê”**: chọn dòng sao kê chưa ghép → hệ thống điền sẵn → chọn hồ sơ APPROVED phù hợp → **một transaction** tạo Movement + ghép. Hồ sơ phải còn phải chi/thu ≥ số tiền | D-15 |
| L2 | Chọn movement từ 50 dòng/trang rồi lọc ở client | Ứng viên do server trả (`GET /accounting/bank/:id/candidates`, MỚI) | — |
| L3 | “Đối chiếu hồ sơ” nhập lại số còn lại | Hệ thống hiển thị số server tính; người dùng chỉ xác nhận “khớp”/nhập lý do chênh | D-14 |
| L4 | Gõ lại đối tượng/nhóm/kho | Danh mục đối tác & nhóm (`AccountingParty`, `AccountingCategory`, MỚI) | D-16 |
| L5 | Phiếu lương đã phát hành → tự mở Kế toán tạo hồ sơ PAYROLL | Nút “Tạo đề nghị chi lương” ngay trên kỳ lương; **không nhập số tiền** (nguồn = phiếu, CÓ) | — |
| L6 | Điều chỉnh lương đã duyệt không có đầu ra | Điều chỉnh dương → hồ sơ **chi bổ sung** liên kết `PayrollAdjustment`; âm → luồng thu hồi (chọn theo D-05). Không tự tạo thanh toán (yêu cầu PO) | D-05, D-06 |
| L7 | Chứng từ gắn hồ sơ chung | Chứng từ gắn từng **bản ghi tiền/quyết toán** (`AccountingDocument.targetType/targetId`, MỚI) | — |
| L8 | Khoản định kỳ lập từ đầu | “Nhân bản hồ sơ” (sao chép nội dung, không sao chép tiền đã trả/trạng thái) | — |
| L9 | Ứng: phải mở hồ sơ để biết còn phải giải trình bao nhiêu | Hộp việc “Ứng cần quyết toán” hiện số còn lại và hạn | D-12 |

**Nguyên tắc chống nhập trùng:** mỗi trường tiền chỉ được *nhập* ở đúng một nơi (hồ sơ: số tiền nghĩa vụ; ghi tiền: số tiền thực tế). Mọi nơi khác là *tính* hoặc *kế thừa*, không có ô nhập.

## 5. Quy trình chuẩn (tóm tắt; bảng chuyển trạng thái đầy đủ ở `15`)

### 5.1 Thu tiền
Phát sinh khoản thu (lập hồ sơ INCOME, hoặc dùng RECEIVABLE) → **Theo dõi** (hộp việc “Chờ thu”, quá hạn) → **Xác nhận nhận tiền** (người ghi nhận xác nhận đã nhận ngoài hệ thống; số tiền/ngày/phương thức; bằng chứng) → **Ghi nhận** (Movement PAYMENT/IN) → **Đối soát** (khớp sao kê nếu BANK; hoặc xác nhận số dư nếu CASH).
- Ngoại lệ: thu một phần (CÓ), thu thừa (bị chặn; xử lý bằng hồ sơ mới/hoàn trả có lý do), thu sai (đảo, CÓ).
- Chống trùng: UUID + hash + mã giao dịch duy nhất (CÓ); **MỚI**: cảnh báo cùng đối tượng + cùng số tiền + ±3 ngày chưa đối soát.
- Lịch sử: `AccountingHistory` (CÓ).

### 5.2 Chi tiền
Tạo đề nghị → **Kế toán kiểm tra** (CHECKED, MỚI/D-03) → **Super Admin duyệt** → **Thực hiện thanh toán** (ngoài hệ thống) → **Xác minh và ghi nhận** (có bằng chứng; người xác minh theo D-01) → **Đối soát**.
- Duyệt không tạo tiền (CÓ). Chi ≤ còn lại (CÓ).
- Ngoại lệ: trả lại ở bất kỳ bước nào (lý do bắt buộc, CÓ cho SUBMITTED); chi thất bại → **không** ghi nhận; nếu đã ghi nhận mà thất bại → điều chỉnh đảo có lý do (CÓ) và, khi D-11 xác định, luồng “hoàn tiền” tách khỏi “sửa sai”.
- Chống trùng: như thu + cảnh báo trùng hóa đơn (D-16).

### 5.3 Tạm ứng
Đề nghị → Duyệt → **Giải ngân** (ghi nhận chi từng lần, CÓ) → **Nộp chứng từ** (gắn từng khoản quyết toán, L7) → **Quyết toán** (chi phí / hoàn lại; duyệt riêng nếu D-12) → **Hoàn ứng hoặc bổ sung** (hoàn: CÓ; bù chi: chỉ khi D-12 cho phép, hồ sơ mới liên kết).
- Ngoại lệ: nhân viên nghỉ việc khi còn ứng (chuyển sang công nợ phải thu từ nhân viên, cần D-12); quá hạn quyết toán (nhắc ở hộp việc).

### 5.4 Công nợ
Phát sinh (RECEIVABLE/PAYABLE) → **Theo dõi đến hạn** (hộp việc: “đến hạn trong 7 ngày”, “quá hạn”) → **Thu/trả từng phần** (CÓ) → **Đối chiếu** (số còn lại với đối tác) → **Tất toán** (còn lại = 0; bù trừ/xóa nợ **ngoài phạm vi** cho tới khi PO yêu cầu).
- Chống trùng: cùng đối tác + số tiền + ngày + hóa đơn → cảnh báo (D-16).

### 5.5 Payroll
**Tổng hợp dữ liệu** (nhập công, hồ sơ lương) → **Tính lương** (công thức hiện hành, tổng do server) → **Kiểm tra** (danh sách cảnh báo từng dòng; phiếu lệch tổng bị chặn phát hành, CÓ) → **Duyệt** (SUPER_ADMIN duyệt kỳ trước khi phát hành — **MỚI/D-02**; hiện phát hành là một thao tác của kế toán) → **Phát hành** (bất biến, CÓ) → **Thanh toán** (hồ sơ PAYROLL: duyệt riêng, ghi chi từng lần) → **Đối soát**.
- Sau phát hành: chỉ điều chỉnh qua `PayrollAdjustment` (CÓ). Đã thanh toán mà điều chỉnh: **bổ sung** (dương) hoặc **thu hồi** (âm) là chứng từ mới, mỗi cái có duyệt/ghi nhận/đối soát riêng; không sửa khoản đã trả (**D-05, D-06**).
- Nhân viên chỉ thấy điều chỉnh sau khi SUPER_ADMIN **công bố** (MỚI, D-06); hiện API nhân viên **không** trả dữ liệu điều chỉnh (đã kiểm chứng).

## 6. Xử lý thất bại, ngoại lệ, chống trùng (chuẩn chung)

| Tình huống | Hành vi chuẩn | Hiện trạng |
|---|---|---|
| Mất mạng sau khi server đã ghi | Giao diện giữ UUID của thao tác; mở lại → “Kiểm tra trạng thái” gọi lại với cùng UUID, nhận kết quả cũ | Server đúng (CÓ); UI mở hộp thoại mới tạo UUID mới (F13) |
| Hai người cùng thao tác một hồ sơ | Người đến sau nhận 409 “Hồ sơ vừa được cập nhật, tải lại” kèm diff; **version bắt buộc** | Version tùy chọn (F11) → bắt buộc (MỚI) |
| Ghi nhận sai | Không sửa trực tiếp: yêu cầu điều chỉnh + người khác duyệt (CÓ) | CÓ |
| Hoàn tiền thương mại | Chứng từ riêng, không dùng “đảo” | Chưa có (D-11) |
| Thanh toán thất bại | Không ghi nhận; nếu đã ghi: đảo + ghi chú lý do “thất bại” | Chưa phân loại |
| Nhập sao kê lỗi | Báo theo từng dòng; không nhập gì cho tới khi sửa hoặc người dùng chọn “bỏ qua dòng lỗi” (D-15) | Rollback toàn lần (CÓ) |
| Phiếu lương đã phát hành bị sửa | 409 `PAYROLL_PUBLISHED_LOCKED` + gợi ý “Tạo yêu cầu điều chỉnh” | CÓ (409); gợi ý trên UI (MỚI) |
| Chống trùng | UUID+hash+reference duy nhất (CÓ) + cảnh báo trùng nghiệp vụ (MỚI) | một phần |
| Lịch sử | Mọi thao tác ghi → `AccountingHistory`/`AuditLog` cùng transaction (CÓ Accounting + Payroll P0) | CÓ |

## 7. Chứng minh thiết kế giúp ích — phương pháp và số liệu có căn cứ

**Lưu ý trung thực:** chưa đo trên người dùng thật, nên **không** tuyên bố “nhanh hơn X%”. Dưới đây là số bước/trường đếm từ mã hiện tại và thiết kế mới (phân tích tĩnh); `19` quy định cách đo thực tế (thử nghiệm có thời gian).

| Tác vụ (kế toán) | Hiện tại (đếm từ `AccountingWorkspace.tsx`, `BankReconciliation.tsx`) | Thiết kế mới |
|---|---|---|
| Ghi một khoản chi 1 lần đã có sao kê | Tìm hồ sơ → mở → “Ghi tiền” (5 trường + 2 checkbox) → sang tab Ngân hàng → chọn dòng → chọn movement (lọc tay) → 3 xác nhận + ghi chú → ghép. **≈ 8 màn/hộp thoại, 3 lần nhập số/ngày/mã** | Hộp việc → “Ghi nhận từ sao kê” (D-15): chọn hồ sơ gợi ý → xác nhận 1 màn. **≈ 3 thao tác, 0 lần nhập số/ngày/mã** |
| Lập hồ sơ chi mới | Form ~10 trường (3 trường văn bản tự do) + lưu nháp + mở lại để thêm chứng từ + gửi | Wizard 4 bước; đối tượng/nhóm chọn từ danh mục; chứng từ ở bước 2; “nhân bản” cho khoản định kỳ |
| Biết hôm nay phải làm gì | Mở tổng quan, đọc thẻ, bấm lọc từng loại | Một danh sách “Việc cần làm”, mỗi dòng có người phụ trách và nút hành động |
| Người mới hiểu “đã xong chưa” | Một nhãn trạng thái hồ sơ + số còn lại | Bốn trạng thái tách biệt + câu “Bước tiếp theo” |

Chống sai sót (đo bằng kiểm thử tự động, không cần người dùng): bỏ nhập lại số tiền/ngày/mã giao dịch ⇒ bỏ ba nguồn lệch; version bắt buộc ⇒ không còn ghi đè âm thầm; cảnh báo trùng nghiệp vụ ⇒ bắt trùng khác mã. Dễ truy vết: mọi bước có người/giờ/lý do, mọi chứng từ gắn đúng bản ghi (L7). Giữ kiểm soát: duyệt tách chi, người lập ≠ người duyệt (CÓ), D-01 quy định người chi/duyệt. Mở rộng thương mại: danh mục tài khoản/đối tác, quy trình có cấu hình ngưỡng (D-02) và đa tổ chức đã có sẵn (mọi truy vấn theo `organizationId`).

## 8. Điều không làm (giữ ranh giới)

Không kết nối API ngân hàng; không nói “đã kết nối ACB”; không tự chuyển tiền; không đổi công thức lương; không sửa/xóa dữ liệu tài chính hiện có; không gộp hồ sơ cũ; không xây sổ cái/báo cáo thuế khi chưa có D-17.

## 9. Quyết định cần PO phê duyệt (D-xx)

| ID | Câu hỏi | Đề xuất (không bắt buộc) | Chặn phần nào |
|---|---|---|---|
| D-01 | Người ghi tiền có được là người duyệt không? | Chi tiền: người chi ≠ người duyệt; thu: không ràng buộc | `14`, `15` §3 |
| D-02 | Ai duyệt theo loại và hạn mức? | SUPER_ADMIN duyệt mọi hồ sơ chi và duyệt kỳ lương; ngưỡng cho ACCOUNTANT duyệt nếu có | Phase 3 |
| D-03 | Bắt buộc bước “Kế toán kiểm tra” (CHECKED)? | Bắt buộc với hồ sơ do EMPLOYEE lập; tùy chọn với hồ sơ do kế toán lập | Phase 3 |
| D-04 | EMPLOYEE được lập loại hồ sơ nào? | Đề nghị tạm ứng, đề nghị hoàn chi phí; chỉ xem hồ sơ của chính mình | Phase 3 |
| D-05 | Điều chỉnh lương đã trả: dương = chi bổ sung? âm = thu hồi (khấu trừ kỳ sau/thu tiền)? | Dương: hồ sơ chi bổ sung; âm: công nợ phải thu từ nhân viên | Phase 5 |
| D-06 | Khi nào nhân viên thấy điều chỉnh? | Sau duyệt và SUPER_ADMIN bấm “Công bố” | Phase 5 |
| D-07 | Người được ủy quyền duyệt ngoài SUPER_ADMIN? | Chưa cho phép; tổ chức cần ≥ 2 SUPER_ADMIN | `14` |
| D-08 | Phạm vi/thời hạn ủy quyền bảo trì cho IT | Cấp có thời hạn, chỉ đọc hoặc hành động cụ thể, SUPER_ADMIN cấp, audit | Phase 6 |
| D-09 | Danh mục tài khoản ngân hàng/quỹ, chủ tài khoản, số dư đầu kỳ | Bắt đầu với danh mục tài khoản; số dư sau | Phase 4 |
| D-10 | Khóa kỳ kế toán | Cần/không cần; ai khóa; điều chỉnh kỳ cũ | Phase 7 |
| D-11 | Định nghĩa “hoàn tiền thương mại” so với “đảo sửa sai” | Hai loại chứng từ tách biệt | Phase 4 |
| D-12 | Quyết toán tạm ứng có duyệt riêng; chi vượt ứng | Duyệt riêng; bù chi bằng hồ sơ liên kết | Phase 3 |
| D-13 | Tổng lương: cảnh báo hay từ chối khi client gửi khác | Giữ cảnh báo + server là chuẩn (đã áp dụng) | — |
| D-14 | Hai loại đối soát độc lập hay gộp; cho phép bỏ ghép/ghép nhiều–một | Gộp UI, giữ hai dữ liệu; bỏ ghép có lý do; nhiều–một sau | Phase 4 |
| D-15 | Cho phép “Ghi nhận từ sao kê” (tạo Movement từ dòng sao kê nhập tay) | Cho phép, vì sao kê do chính người dùng nhập và vẫn qua duyệt hồ sơ | Phase 4 |
| D-16 | Danh mục đối tác; mức chống trùng hóa đơn | Danh mục + cảnh báo (không chặn) | Phase 2 |
| D-17 | Báo cáo: nội bộ hay sổ cái đầy đủ | Nội bộ trước | Phase 7 |
| D-18 | Cơ chế dữ liệu thực hành tách biệt | Tổ chức sandbox riêng, cờ rõ ràng | Phase 6 |
