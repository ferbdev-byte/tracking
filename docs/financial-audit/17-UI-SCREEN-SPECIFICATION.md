# 17 — Đặc tả màn hình (Financial Workspace)

Ngày 02/11/2026. Đặc tả; **chưa tạo giao diện** (theo yêu cầu: quy trình được định nghĩa trước). Mỗi màn hình chỉ rõ: mục đích, route, vai trò, endpoint (CÓ/MỚI), dữ liệu hiển thị, hành động, trạng thái giao diện (loading/rỗng/lỗi), thông báo. Quy trình và trạng thái tham chiếu `13` và `15`; vai trò `14`; hướng dẫn `16`.

## 1. Cấu trúc thông tin

Một không gian duy nhất **“Không gian Tài chính”** tại `/finance` (thay thế dần `/accounting`; route cũ chuyển hướng, không xóa). Menu trái (rút từ `14` §5):

```
Việc của tôi        /finance                  (SUPER_ADMIN: "Chờ tôi duyệt" ở đầu)
Thu                 /finance/income
Chi                 /finance/expense
Tạm ứng             /finance/advances
Công nợ             /finance/debts
Lương               /finance/payroll          (liên kết sang /timesheets cho nhập công)
Ngân hàng & Đối soát /finance/bank
Báo cáo nội bộ      /finance/reports
Trợ giúp            (ngăn bên phải, không phải route)
```

Hiện có (CÓ): `/accounting` với 5 module `overview|cash|advances|debts|payroll` (`types.ts`) và tab Ngân hàng; `/timesheets` (Công & Lương). Việc **không** làm: xây lại từ đầu — chuyển từng màn sang cấu trúc mới theo `18`, giữ API hiện có.

## 2. Design system thống nhất

Kế thừa token hiện có (`globals.css` `--fp-*`, `components/accounting/DESIGN.md`): nền tối `--fp-bg-base #09090b/#0c1016`, bề mặt `--fp-surface`, nhấn cam `--fp-accent #fa5d19` chỉ cho hành động chính và mục đang chọn; trạng thái giữ màu có nghĩa (xanh = hoàn tất, vàng = chờ, đỏ = lỗi/quá hạn, xanh dương = thông tin). Chữ: Geist; bảng 13px; tiêu đề 28–36px; số **tabular**. Bo: panel 16px, ô nhập 9px. Không blur, không hoạt động liên tục; tôn trọng `prefers-reduced-motion`.

### 2.1 Thành phần dùng chung (tạo một lần, dùng mọi màn)

| Thành phần | Quy tắc |
|---|---|
| `StatusChip` | `{dimension:'record'|'payment'|'ledger'|'recon', value}` ⇒ nhãn tiếng Việt + màu + **biểu tượng** (không chỉ màu). Bảng nhãn ở §2.2 |
| `FourStatusBar` | Bốn `StatusChip` cạnh nhau, có tooltip từ điển (`16` §5) |
| `NextActionBar` | Một dòng: “Bước tiếp theo: …” + tối đa **một** nút chính; nếu không phải người phụ trách: “Đang chờ {vai trò/tên}” (không nút) |
| `MoneyInput` | Gõ số, tự định dạng `1.234.567`, đơn vị ₫ cố định, chặn số âm/thập phân; giá trị gửi server là chuỗi số nguyên; hiển thị “còn lại” và nút “Điền số còn lại” |
| `PartyPicker` | Tìm trong danh mục (D-16), tạo nhanh nếu chưa có; không gõ tự do khi đã bật danh mục |
| `Stepper` | Tối đa 4 bước, cho phép quay lại; mỗi bước có trạng thái hợp lệ/không |
| `Timeline` | Lịch sử: giờ, người, hành động, lý do, trước → sau (từ `AccountingHistory` / `AuditLog`); phân trang như hiện tại (CÓ) |
| `DocumentList` | Chứng từ gắn đúng bản ghi (L7); xem trước qua URL ký có thời hạn (CÓ) |
| `ConfirmSummary` | Màn xác nhận tóm tắt thay cho 2 checkbox: liệt kê số tiền, đối tượng, phương thức, ngày; dòng cố định “Hệ thống chỉ ghi nhận, không chuyển tiền.” |
| `TaskRow` | `{đối tượng · số tiền · lý do · người phụ trách · hạn}` + 1 nút |
| `EmptyState` | Nói rõ **vì sao trống** và việc nên làm; không minh họa trang trí |
| `HelpButton` | Mở ngăn trợ giúp theo `route` + `area` (`16` §8) |

### 2.2 Nhãn trạng thái (nguồn duy nhất, tiếng Việt)

| Chiều | Giá trị → nhãn |
|---|---|
| Hồ sơ | DRAFT “Bản nháp” · SUBMITTED “Chờ kiểm tra” · CHECKED “Đã kiểm tra, chờ duyệt” · APPROVED “Đã duyệt” · REJECTED “Bị trả lại” · CANCELLED “Đã hủy” |
| Thanh toán | UNPAID “Chưa {thu/chi}” · PARTIAL “Đã {thu/chi} một phần” · PAID “Đã {thu/chi} đủ” |
| Ghi sổ | RECORDED “Đã ghi nhận” · REVERSED “Đã đảo” · ADJUSTMENT_PENDING “Chờ duyệt điều chỉnh” |
| Đối soát | UNMATCHED “Chưa khớp sao kê” · MATCHED “Đã khớp” · DISCREPANCY “Lệch, cần xem” · (CASH) “Không cần khớp sao kê” |
| Bảng công | “Bản nháp” · “Đã chốt công” · “Đã thu hồi” |
| Phiếu lương | “Bản nháp” · “Đã phát hành phiếu lương” · “Đã thu hồi” |
| Điều chỉnh lương | “Chờ duyệt” · “Đã duyệt” · “Bị từ chối” · “Đã hủy” · “Đã công bố cho nhân viên” (D-06) |

Quy tắc chữ: “Đã duyệt” **không** đi kèm chữ “đã chi”; “Đã phát hành phiếu lương” **không** viết “Lương đã về”.

### 2.3 Quy tắc nội dung giao diện

Cấm: “đồng bộ ngân hàng”, “kết nối ACB”, “tự động chuyển”, số liệu giả/placeholder trông như thật. Bắt buộc ở tab Ngân hàng: dòng cố định **“Sao kê do bạn nhập thủ công. Hệ thống không kết nối ngân hàng và không hiển thị số dư ngân hàng.”** Kiểm tra bằng test nội dung (`19` AC-UI-02).

## 3. Màn hình

### S01 — Việc của tôi (trang chủ)

| Mục | Nội dung |
|---|---|
| Route / vai trò | `/finance`; ACCOUNTANT, SUPER_ADMIN |
| Endpoint | `GET /accounting/tasks` (MỚI): trả danh sách việc theo vai trò (nhóm, điều kiện ở `14` §4) — **chỉ đọc, tính từ dữ liệu hiện có, không cần migration** |
| Bố cục | Cột trái: các nhóm việc (mỗi nhóm có tiêu đề + số lượng + tối đa 5 dòng + “Xem tất cả”); cột phải hẹp: “Tác vụ nhanh” (Lập hồ sơ chi, Nhập sao kê, Công & Lương) |
| Dòng việc | `TaskRow`; nút dẫn thẳng đến hành động (mở chi tiết ở đúng bước) |
| Rỗng | “Không có việc cần xử lý. Lần kiểm tra cuối: {giờ}.” + gợi ý “Xem hồ sơ gần đây” |
| Lỗi | “Không tải được danh sách việc. Thử lại.” + mã tham chiếu |
| Tải | Khung xương đúng số dòng; không nhảy bố cục |
| Không có | KPI, biểu đồ, chọn kỳ (kỳ chỉ ở Báo cáo) |

Wireframe (đơn giản):

```
┌ Việc của tôi ───────────────────────────────────┬ Tác vụ nhanh ───────┐
│ Cần kiểm tra (3)                                 │ [Lập hồ sơ chi]     │
│  Công ty ABC · 12.000.000 ₫ · Chờ kiểm tra [Kiểm tra] │ [Nhập sao kê]       │
│ Chờ ghi nhận chi (2)                             │ [Công & Lương]      │
│  NCC Hòa Phát · 6.000.000 ₫ · hạn 05/11 [Ghi nhận]│                     │
│ Sao kê chưa khớp (5)  [Khớp]                     │                     │
│ Ứng cần quyết toán (1) · Nợ đến hạn (2) …        │                     │
└──────────────────────────────────────────────────┴─────────────────────┘
```

### S01b — Chờ tôi duyệt (SUPER_ADMIN)

Nhóm: hồ sơ chờ duyệt, điều chỉnh sổ, **điều chỉnh lương** (`GET /admin/payroll/adjustments?status=PENDING` — CÓ), kỳ lương chờ duyệt phát hành (D-02), yêu cầu bảo trì (D-08). Thẻ duyệt hiển thị **danh sách kiểm tra** (đủ chứng từ, so sánh số tiền, trùng) và nút **Duyệt / Trả lại**. Duyệt điều chỉnh lương: bảng *Khoản · Trước · Sau* + chênh lệch net + lý do; nút Duyệt, Từ chối (bắt buộc ghi chú ≥ 5 ký tự — CÓ). Nếu người xem là người lập: hiện “Bạn là người lập” và không có nút.

### S02 — Danh sách hồ sơ (Thu / Chi / Tạm ứng / Công nợ)

| Mục | Nội dung |
|---|---|
| Endpoint | `GET /accounting/entries?module=…&status=…&q=…&page=…` (CÓ) |
| Cột | Nội dung · Đối tượng · Số tiền · Hạn · `FourStatusBar` thu gọn · Người phụ trách · Hành động tiếp theo |
| Lọc nhanh | “Của tôi”, “Chờ tôi”, “Quá hạn”, “Chưa khớp sao kê”; tìm theo nội dung/đối tượng/mã giao dịch |
| Hành động hàng | Mở chi tiết (một nút theo `NextActionBar`) |
| Rỗng | Theo bộ lọc: “Không có hồ sơ khớp bộ lọc. [Xóa bộ lọc]” hoặc “Chưa có hồ sơ chi. [Lập hồ sơ chi]” |
| Giới hạn | Trang có phân trang rõ (CÓ 50 dòng); báo “Hiển thị 50/212” |

### S03 — Biểu mẫu lập hồ sơ (4 bước)

Route `/finance/{income|expense|advances|debts}/new` và `…/:id/edit`. Endpoint: `POST /accounting/entries`, `PUT /accounting/entries/:id`, `POST /accounting/entries/:id/documents`, `POST …/transition {SUBMIT}` (CÓ). Mỗi bước có ngăn trợ giúp (`16` §6) và **lưu nháp tự động 30 giây**.

| Bước | Trường (nhập) | Tự điền | Kiểm tra tức thì |
|---|---|---|---|
| 1. Thông tin | Loại (cố định theo menu), nội dung, đối tượng (`PartyPicker`), nhóm, kho/công trình (nếu có), số tiền (`MoneyInput`), ngày lập, hạn (bắt buộc với công nợ) | Ngày = hôm nay; nhóm/đối tượng gần đây; hạn mặc định theo đối tác; “Nhân bản hồ sơ” điền sẵn từ hồ sơ trước | Bắt buộc, độ dài, số > 0 ≤ 999.999.999.999, ngày hợp lệ, hạn ≥ ngày lập (cảnh báo) |
| 2. Chứng từ | Tải tệp (jpg/png/pdf, kiểm tra chữ ký tệp như hiện có) hoặc **lý do chưa có chứng từ** | — | Với EXPENSE/PAYABLE: cần ≥ 1 chứng từ **hoặc** lý do (quy tắc CÓ) — báo ngay, không đợi bấm Gửi |
| 3. Kiểm tra | **Tóm tắt toàn bộ** + danh sách kiểm tra tự động (đủ chứng từ, trùng ±3 ngày, đối tượng mới) | — | Cảnh báo không chặn; lỗi chặn hiện đỏ kèm cách khắc phục |
| 4. Gửi xử lý | Xác nhận gửi; hiển thị “Sẽ chuyển cho: {người kiểm tra/duyệt}” | Người phụ trách theo cấu hình | — |

Thoát khi chưa lưu ⇒ hỏi; sau khi gửi ⇒ trang chi tiết (S04) với dòng “Đã gửi. Đang chờ {…}.”

### S04 — Chi tiết hồ sơ

| Khu vực | Nội dung |
|---|---|
| Đầu | Tiêu đề, `FourStatusBar`, `NextActionBar` |
| Thân (tab) | **Tổng quan** (thông tin, số đã chi/còn lại, người lập/kiểm tra/duyệt) · **Chứng từ** · **Tiền** (danh sách ghi nhận, nút Ghi nhận / Điều chỉnh) · **Lịch sử** (`Timeline`) |
| Hành động theo trạng thái & vai trò | Theo `15` §2–§4 (một nút chính tại `NextActionBar`; hành động phụ trong menu “Khác”) |
| Hồ sơ PAYROLL | Hiển thị phiếu nguồn (tên nhân viên, kỳ, net) và trạng thái lương; **không có ô nhập số tiền** (CÓ) |
| Lỗi đồng thời | Banner “Hồ sơ vừa được {người} cập nhật. [Tải lại]” (giữ nội dung đang nhập) |

### S05 — Hộp thoại Ghi nhận thu/chi (2 bước)

Endpoint `POST /accounting/entries/:id/payments` (CÓ). Bước 1: *Số tiền thực* (`MoneyInput`, điền sẵn “còn lại”), *ngày thực* (hôm nay), *phương thức* (CASH/BANK), *mã giao dịch* (BANK bắt buộc; kiểm tra trùng khi blur bằng `GET /accounting/payments/check-reference?…` MỚI), *bằng chứng* (tùy chọn nhưng khuyến nghị), ghi chú. Bước 2: `ConfirmSummary`. UUID thao tác sinh **một lần khi mở hộp thoại và giữ nguyên khi mở lại** (sửa F13). Sau timeout: nút “Kiểm tra trạng thái” gọi lại cùng UUID (CÓ ở server).

### S06 — Quyết toán tạm ứng

Endpoint `POST /accounting/entries/:id/settlements` (CÓ). Đầu màn: ba số tự tính **Đã chi · Đã giải trình · Còn phải giải trình** (CÓ công thức). Biểu mẫu: *Loại* (Chi phí/Hoàn tiền), *số tiền* (≤ còn phải giải trình), *ngày*, *chứng từ gắn khoản này* (L7) hoặc lý do thiếu, (Hoàn: phương thức + mã). Nếu D-12: khoản chi phí vào “Chờ duyệt quyết toán”.

### S07 — Ngân hàng & Đối soát

Tab 1 **Sao kê**: danh sách `GET /accounting/bank` (CÓ), lọc ngày/tài khoản/chưa ghép; dòng cố định §2.3. Tab 2 **Nhập sao kê** (3 bước): (1) chọn tài khoản từ danh mục (D-09) + tải file mẫu; (2) **xem trước theo dòng** với lỗi tiếng Việt (“Dòng 7: ngày 31/02/2026 không hợp lệ”) — `POST /accounting/bank/import?dryRun=1` (MỚI, dùng lại validator); (3) xác nhận nhập (CÓ: mọi dòng hợp lệ hoặc rollback). Tab 3 **Đối soát**: bàn làm việc hai cột — trái dòng sao kê chưa ghép, phải **ứng viên do server trả** (`GET /accounting/bank/:id/candidates`, MỚI) với chấm điểm và độ lệch ngày; nút **Khớp** (`POST /bank/:id/match`, CÓ) và **Ghi nhận từ sao kê** (`POST /bank/:id/record`, MỚI/D-15); với dòng đã ghép: **Bỏ ghép** (lý do bắt buộc, MỚI/D-14). Không hiển thị số dư; không có nút “đồng bộ”.

### S08 — Công nợ

Danh sách nhóm theo đối tác (khi D-16) với tuổi nợ (chưa đến hạn / ≤ 7 ngày / quá hạn); từng khoản mở S04; nút “Ghi thu/trả từng phần” = S05. Cột “Hạn”, “Còn lại”, “Đã thu/trả”.

### S09 — Lương (kỳ và phiếu)

Mở rộng `WorkPayWorkspace`: mỗi dòng nhân viên có **bốn chip**: *Công* (đã chốt/ nháp), *Phiếu* (đã phát hành), *Điều chỉnh* (có/không/chờ duyệt), *Thanh toán* (chưa/một phần/đủ, lấy từ hồ sơ PAYROLL). Hành động theo vai trò: ACCOUNTANT — Lập phiếu, Phát hành, Tạo đề nghị chi lương, **Tạo yêu cầu điều chỉnh**; SUPER_ADMIN — thêm Duyệt kỳ, Duyệt điều chỉnh. Phiếu đã phát hành: mọi ô chỉnh sửa bị thay bằng nút **Tạo yêu cầu điều chỉnh** (409 → giải thích, CÓ ở API).

### S10 — Yêu cầu điều chỉnh lương

Endpoint CÓ: `POST /admin/payroll/slips/:slipId/adjustments`, `GET …/adjustments`, `POST /admin/payroll/adjustments/:id/(approve|reject|cancel)`. Biểu mẫu 3 bước: (1) chọn khoản mục cần đổi hoặc thêm khoản mới (*Trước* là số **đọc từ phiếu**, chỉ đọc; *Sau* là ô nhập); (2) lý do (5–500 ký tự, bắt buộc); (3) xem chênh lệch net do **server tính** và gửi. Chi tiết: bảng Trước/Sau, người lập/người duyệt, lịch sử. Sau khi duyệt, hiển thị “Chưa có tác động tới thanh toán — chờ quyết định chi bổ sung/thu hồi” cho tới khi D-05 được triển khai (không hứa điều chưa có).

### S11 — Báo cáo nội bộ

**BLOCKED bởi D-09, D-10, D-17.** Chỉ đặc tả phần không phụ thuộc: *Thu/chi ghi sổ theo kỳ* (CÓ `GET /accounting/summary`) với nhãn “Tổng ghi nhận, **không phải số dư ngân hàng**”; *Công nợ theo tuổi*; *Ứng chưa giải trình*; *Sao kê chưa khớp*. Mọi số có dòng “Tính từ các bản ghi đã ghi nhận đến {giờ}”. Chưa có số dư, chưa có khóa kỳ.

### S12 — Trung tâm trợ giúp / Chế độ thực hành

Ngăn bên phải theo `16` §8; công tắc thực hành theo `16` §9 (dải đầu trang cố định).

### S13 — Cổng nhân viên (D-04)

Danh sách “Đề nghị của tôi”, wizard 3 bước (tạm ứng/hoàn chi phí), chi tiết với chuỗi trạng thái 4 mốc; chỉ dữ liệu của chính mình (`requesterId`). Không dùng web-admin.

## 4. Trạng thái giao diện chung

| Tình huống | Quy tắc |
|---|---|
| Đang tải | Khung xương cùng bố cục; không quay vòng toàn trang |
| Rỗng | `EmptyState` giải thích nguyên nhân và hành động |
| Lỗi mạng | “Không kết nối được máy chủ. Dữ liệu bạn nhập vẫn còn. [Thử lại]”; không mất nội dung biểu mẫu |
| 403 | Thông báo theo `14` §7 |
| 409 phiên bản | Banner tải lại, giữ nội dung |
| Offline giữa lúc gửi | “Chưa biết đã ghi chưa” + Kiểm tra trạng thái (cùng UUID) |
| Truy cập | Mọi nút có nhãn chữ (không chỉ biểu tượng), vùng chạm ≥ 44px (đã áp dụng ở giai đoạn UI), focus rõ, tương phản ≥ 4.5:1, thông báo trạng thái bằng `aria-live` |
| Phản hồi | Màn hẹp: cột đơn, hành động chính cố định đáy; bảng cuộn ngang có cột đầu cố định (đã có) |

## 5. Phạm vi **không** làm trong đặc tả này

Không có biểu đồ/KPI trang trí; không tích hợp ngân hàng; không đổi công thức lương; không chỉnh sửa trực tiếp phiếu đã phát hành; không xây giao diện trước khi D-xx liên quan được chốt (xem “Chặn bởi” trong `18`).
