# Coverage 07b — Kế toán: Hồ sơ, wizard tạo/sửa, Báo cáo, Thiết lập (KT-HS · KT-BC · KT-TL)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/07-accounting.md` (mọi dòng có "Vị trí" KT-HS / KT-BC / KT-TL, kể cả dòng liên màn nhắc các mã này), `inventory/07-accounting.md` §4.4–4.11, §4.14–4.15, §4.18–4.19, §5.1–5.3, §5.8–5.9, §7, §8.2–8.3, `TARGET-IA.md` §2.3, `financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md`, `parity/00-RBAC-CROSS-CHECK.md` (mục 12 `canApproveNow` stub, mục 5 duyệt độc lập).

Artboard (PAGE 1360×960 gốc fluid; mobile 390×844 gốc fluid):

| Artboard | Route | Nội dung chính |
|---|---|---|
| `Entries.dc.html` (HS) | `/accounting?tab=…` | Rail + header "Kế toán nội bộ" + thanh tab phụ KT (Hồ sơ active); role switcher 5 vai trò; seg 5 trạng thái; một bảng hồ sơ với seg loại (Tất cả / Thu / Chi / Tạm ứng / Công nợ / Lương), Kỳ tra cứu, ô tìm, "Bộ lọc" (chip trạng thái 7 giá trị + chú thích phạm vi), Tải lại, Hướng dẫn (GuidePanel `entry-list` + "Các bước vận hành"), "Thêm" (6 liên kết cũ), "Lập hồ sơ" → `EntryWizard`; khối Phiếu lương đã phát hành (loại Lương); drawer phải 780 px: 4 ô số, FourStatusBar, Bước tiếp theo, 6 tab (Thông tin / Chứng từ / Tiền / Điều chỉnh / Lịch sử / Thao tác tiếp theo), hành động chính ghim chân drawer, bước xác nhận (chế độ `action`) với mọi trường theo loại thao tác + 2 checkbox |
| `EntryWizard.dc.html` (WZ) | `/accounting` (chế độ `form`) | Cùng khung; seg chế độ Tạo / Sửa / Lương (prefill); banner khôi phục nháp; `<ol>` 4 bước (bước qua bấm được); mọi trường bước 1–4 với thông báo lỗi mẫu (trạng thái "Trống"); tìm đối tượng + kết quả + gợi ý + thêm mới + cảnh báo gần trùng + thẻ đối tượng; cảnh báo trùng hồ sơ; chân Hủy / Quay lại / Tiếp / Lưu bản nháp; drawer "Sửa đối tác" ĐỀ XUẤT |
| `EntriesMobile.dc.html` (HSM) | mobile | Header + seg vai trò (ACCOUNTANT / SUPER_ADMIN / Khác) + seg 5 trạng thái; thanh tab phụ KT cuộn ngang; chip loại cuộn ngang; ô tìm + "Bộ lọc" (kỳ, chip trạng thái, Tải lại, Hướng dẫn); thẻ hồ sơ; sheet đáy (sticky trên thanh tab) với 6 tab rút gọn + hành động chính + bước xác nhận; thanh tab dưới toàn cục theo vai trò |
| `AccountingReports.dc.html` (BC) | `/accounting/cofounder` (số), `/accounting/bank` (xuất) | Kỳ tra cứu (ghi sổ) + Khoảng thời gian (tiền cấp) + chip "tự làm mới 30 s"; Số liệu kỳ (Thu / Chi ghi sổ, tách Tiền mặt / Chuyển khoản ĐỀ XUẤT); Tiền cấp (4 ô + 5 gạch giải thích); Chi theo đối tượng / theo mục đích; Giao dịch đang ở bước nào (7); Số dư sổ vs ngân hàng (blockers, giữ kín); trạng thái "Chưa đủ dữ liệu"; Xuất Excel giao dịch (bộ lọc đầy đủ + nút Xuất + tên tệp/8 cột/10.000); Ghi chú |
| `AccountingSettings.dc.html` (TL) | `/accounting/accounts`, `/accounting/guide` | 3 tab: **Tài khoản & quỹ** (thẻ "Đọc trước khi thêm", checkbox ngừng dùng, thẻ tài khoản + "Còn thiếu", Sửa / Ngừng dùng / Bật lại, drawer form 11 trường + cảnh báo trùng + đếm lỗi, `bookTreatment` khóa với ACCOUNTANT), **Kết nối ngân hàng** (thẻ thông tin, banner khóa một lần không in giá trị, thẻ kết nối với ô Mã API / Khóa webhook "đã cấu hình / chưa", 17 mã cảnh báo (mẫu 6), Đồng bộ ngay, SA: Ghi nhận cấp quyền / Tạm dừng / Bật lại / Đổi phạm vi / Ngắt kết nối / Xử lý hàng đợi ĐỀ XUẤT, Lịch sử đồng bộ ĐỀ XUẤT, drawer Thêm kết nối, drawer Kích hoạt, dialog Đổi phạm vi, dialog Ngắt), **Hướng dẫn** (đầu trang, mục lục 10 anchor, 10 chương, GuidePanel + errorCatalog; ĐANG HỎNG thiếu cổng quyền) |

Ký hiệu cột "Artboard": HS = Entries, WZ = EntryWizard, HSM = EntriesMobile, BC = AccountingReports, TL = AccountingSettings. Dòng logic/hạ tầng gom ở mục N.

## A. Khung trang, cổng quyền, khung `/accounting` (§4.1)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-001 | HS, WZ, HSM | Khung rail + header + thanh tab phụ KT; `<main>` cuộn theo trang | `?tab=` ghi trong aria-label seg loại; `?id=` chưa có (C-08) |
| AC-003 | TL | Tab "Tài khoản & quỹ" + tab "Kết nối ngân hàng"; vai trò khác → card "Không có quyền truy cập" | |
| AC-005 | BC | Seg "Không có quyền" / vai trò ADMIN-IT: card từ chối + dòng "Hôm nay trả trang trắng" `ĐANG HỎNG` | |
| AC-007 | TL | Tab "Hướng dẫn" vẫn mở được với mọi vai trò; banner `ĐANG HỎNG` "thiếu cổng quyền client" khi vai trò bị từ chối | Giữ công khai tới C-22 |
| AC-008 | HS, HSM | Seg "Đang tải": dòng `role="status"` "Đang kiểm tra quyền kế toán…" phía trên bảng + khung xương | Component chung; TL/BC dùng khung xương cùng mẫu |
| AC-009 | HS, WZ, HSM, BC, TL | Vai trò ADMIN / IT / IT + developer hoặc seg "Không có quyền": card "Không có quyền truy cập" + câu "Liên hệ IT…" + "Về Bảng điều khiển"; HS ghi rõ lỗi mạng/5xx đi trạng thái "Lỗi" riêng | Nguyên văn câu IT cần lấy từ nguồn khi làm thật (test grep literal) |
| AC-011 | HS | `<h1>` "Hồ sơ" + dòng phụ `typeCaption` đổi theo 6 giá trị lọc (5 mô tả module + Tất cả) | |
| AC-012 | HS, HSM | Ô `type="month"` "Kỳ tra cứu" (min 2000-01, max 2099-12, mặc định 2026-11); chú thích "chỉ chi phối Trong tháng, tổng tiền kỳ, phiếu lương" trong thẻ Bộ lọc | HSM: trong thẻ Bộ lọc |
| AC-013 | HS, HSM, TL | HS › "Thêm" › "Hướng dẫn bằng hình ảnh" → `AccountingSettings.dc.html`; header menu tài khoản › "Hỗ trợ & Tài liệu · Hướng dẫn Kế toán"; TL tab Hướng dẫn | |
| AC-014 | HS, WZ, HSM, BC, TL | Thanh tab phụ › "Đối soát" → `Reconcile.dc.html` (+ HS "Thêm" › "Ngân hàng & Đối soát") | |
| AC-015 | HS, WZ, HSM, BC, TL | Thanh tab phụ › "Thiết lập" → `AccountingSettings.dc.html` (+ HS "Thêm" › "Tài khoản & quỹ") | |
| AC-016 | HS, WZ, HSM, BC, TL | Thanh tab phụ › "Dòng tiền" → `Cashflow.dc.html` (+ HS "Thêm" › "Dòng tiền trực tiếp") | |
| AC-017 | HS, WZ, HSM, BC, TL | Thanh tab phụ › "Cần xử lý (7)" → `Worklist.dc.html` (+ HS "Thêm" › "Việc với sao kê") | |
| AC-018 | HS | "Thêm" › "Theo dõi tiền cấp" → `Main.dc.html` | Đích KT-TQ (07a) |
| AC-019 | HS, HSM | Seg loại = "Tất cả" (module overview): tiêu đề bảng "Hồ sơ cần tra cứu / xử lý", chip SETTLEMENT + OVERDUE hiện | TaskInbox ở KT-TQ (07a) |
| AC-020 | HS, HSM | Seg loại "Thu" / "Chi" (module cash, lọc kind); chú thích module; dải bước → AC-063 | |
| AC-021 | HS, HSM | Seg loại "Tạm ứng": chip "Ứng chưa quyết toán" hiện; "Lập hồ sơ" aria "loại mặc định Tạm ứng" | |
| AC-022 | HS, HSM | Seg loại "Công nợ": chip "Nợ quá hạn (n)" hiện; mặc định PAYABLE trong aria | |
| AC-023 | HS, HSM | Seg loại "Lương": ẩn "Lập hồ sơ"; khối "Phiếu lương đã phát hành" phía trên bảng | |
| AC-024 | HS, HSM | Thanh công cụ › "Tải lại" (aria "khóa khi đang tải"); HSM trong thẻ Bộ lọc | |
| AC-025 | HS, HSM | Seg "Lỗi": banner `role="alert"` trên bảng: chữ server + gợi ý errorCatalog + "Thử lại"; bảng không hiện "Chưa có hồ sơ" | |
| AC-026 | HS, HSM | Banner `role="status"` xanh (mẫu "Đã lưu bản nháp…") + `?` (C-02) + chữ "Không tự ẩn · xóa khi đổi loại"; đổi seg loại xóa banner; sau "Xác nhận" đặt banner mới | |
| AC-030 | HS, HSM | Chân trang khiên (icon + câu nguyên văn) + `?` | |

## B. Số liệu kỳ, tiền cấp, bảng tổng hợp (§4.2, §4.18) — KT-BC

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-040 | BC | "Số liệu kỳ · 11/2026" › ô "Thu ghi sổ trong kỳ" | KT-TQ bản gọn (07a) |
| AC-041 | BC | ô "Chi ghi sổ trong kỳ" (+ ô "Chênh thu − chi") | |
| AC-045 | BC | Chú thích dưới dải số "Số ghi sổ sau điều chỉnh; không phải số dư ngân hàng. Hệ thống không chuyển tiền." | Phải thay bằng nguyên văn hiện tại khi làm thật (test grep) |
| AC-297 | BC | Select "Khoảng thời gian (tiền cấp)" 3 giá trị; đổi làm số tiền cấp đổi (mẫu) | |
| AC-301 | BC | "Tiền cấp" › ô "Tiền cấp còn lại" + chú "= đã cấp − tổng tiền ra. Khác với chưa quyết toán" | |
| AC-302 | BC | ô "Tiền còn chưa quyết toán" + danh sách 5 gạch "Cách tính" | |
| AC-303 | BC | Bảng "Chi theo đối tượng" (Đối tượng / Số khoản / Số tiền, "Chưa gán đối tượng"); rỗng "Chưa có khoản chi nào được phân loại." | |
| AC-304 | BC | Bảng "Chi theo mục đích" (top 30, chú giải mục đích) | |
| AC-308 | BC | "Giao dịch đang ở bước nào (các bước khác nhau, không gộp)" 7 ô số + gợi ý | |
| AC-309 | BC | Bảng "Số dư theo sổ và số dư ngân hàng báo": theo tài khoản COMPANY; "chưa tính được" + chip blockers; "ngân hàng chưa báo" / "không hiển thị (giữ kín)"; chênh lệch chỉ khi cả hai có; rỗng "Chưa có tài khoản nào…"; seg "Trống" = card "Chưa đủ dữ liệu" | `?` C-25 cạnh tiêu đề |
| AC-310 | BC | Card "Ghi chú" (danh sách `notes[]`) | |

## C. Tab Lương: khối phiếu đã phát hành (§4.4)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-056 | HS, HSM | Seg loại "Lương" › card "Phiếu lương đã phát hành · 11/2026" + câu quy trình nguyên văn | Chỉ hiện khi loại = Lương |
| AC-057 | HS, HSM | Card phiếu › "Nhập Excel / phát phiếu →" → `Timesheets.dc.html` / `TimesheetsMobile.dc.html` | |
| AC-058 | HS, HSM | Hàng phiếu: tên, `<MÃ NV> · Kỳ lương 10/2026`, số tiền `.amt` | |
| AC-059 | HS, HSM | Hàng không có hồ sơ › "Lập hồ sơ thanh toán" (pri) → `EntryWizard.dc.html` (chế độ "Lương (prefill)") | |
| AC-060 | HS, HSM | Hàng có `entryId` › "Mở hồ sơ thanh toán" → mở drawer/sheet | |
| AC-061 | HS | Seg "Trống" + loại Lương: "Chưa có phiếu đã phát hành trong kỳ. Hãy hoàn tất Công & Lương trước." | |
| AC-062 | HS, HSM | Chú thích "Hiển thị tối đa 500 phiếu nguồn/kỳ…" + `?` (C-14) | |
| AC-321 | HS, HSM | Liên kết AC-057 giữ route + query; guard payroll không đổi | |

## D. Danh sách hồ sơ (§4.5) + đích "Xem tất cả" từ KT-CXL

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-039 | HS | Chip trạng thái là đích của "Xem tất cả" (REVIEW / PAYMENT / SETTLEMENT / OVERDUE / DRAFT); chip "Nợ quá hạn" mang `?` (C-15) | Logic không đổi |
| AC-050 / AC-055 | HS | Chip "Nháp / bổ sung" (DRAFT + REJECTED) là đích; hồ sơ e8 (REJECTED) và e1/e9/e10 (DRAFT) trong mẫu | Nhóm ở KT-CXL (07a) |
| AC-051 | HS | Chip "Chờ thu / chi (n)" + drawer › tab Tiền | |
| AC-052 | HS | Chip "Nợ quá hạn (n)" (chỉ Tất cả / Công nợ) | |
| AC-053 | HS | Chip "Ứng chưa quyết toán" + drawer e4 › tab Tiền › "Quyết toán / hoàn ứng" | |
| AC-063 | HS | Nút "Hướng dẫn" › card › "Các bước vận hành · <loại>" 5 bước theo loại đang lọc; bước "Người khác duyệt" mang `?` | C-02 |
| AC-064 | HS, HSM | Tiêu đề card bảng "Hồ sơ cần tra cứu / xử lý" (Tất cả) hoặc "Hồ sơ <loại>" | |
| AC-065 | HS, HSM | Thẻ Bộ lọc › chú thích phạm vi "Ngày lập hồ sơ trong kỳ đang chọn" / "Khoản còn mở từ mọi kỳ…" theo chip | |
| AC-066 | HS, HSM | Ô `type="search"` label "Tìm hồ sơ kế toán", placeholder nguyên văn, `maxlength="100"`; HS lọc theo title/party/workplace khi gõ | Debounce 300 ms = logic |
| AC-067 | HS, HSM | Nút chính "Lập hồ sơ" → `EntryWizard.dc.html`; aria nêu kind mặc định theo loại; ẩn khi loại = Lương; cũng ở trạng thái rỗng | |
| AC-068 | HS | Nút "Hướng dẫn" (`aria-expanded`) › card GuidePanel `entry-list` (3 bước, vai trò, Cần nhớ, chân, đóng ×); bước 3 "Mở hồ sơ →" mang `?` | |
| AC-069 | HS, HSM | Chip "Trong tháng" (mặc định) | |
| AC-070 | HS, HSM | Chip "Nháp / bổ sung" | |
| AC-071 | HS, HSM | Chip "Chờ duyệt (n)" n = SUBMITTED + pendingAdj; HS có `?` | C-15 |
| AC-072 | HS, HSM | Chip "Chờ thu / chi (n)" | |
| AC-073 | HS, HSM | Chip "Ứng chưa quyết toán" chỉ khi loại Tất cả / Tạm ứng (đổi loại khác tự về "Trong tháng") | |
| AC-074 | HS, HSM | Chip "Nợ quá hạn (n)" chỉ khi Tất cả / Công nợ | |
| AC-075 | HS, HSM | Chip "Chưa đối chiếu" (APPROVED và reconciledVersion ≠ version; e11 đã đối chiếu không vào) | |
| AC-076 | HS, HSM | Seg "Đang tải": `role="status"` + sr-only "Đang tải hồ sơ…" + khung xương | |
| AC-077 | HS | Bảng 6 cột: Hồ sơ / đối tượng · **Loại** (thêm) · Giá trị / đã thu chi · Trạng thái · Còn lại / hạn · sr-only "Thao tác"; chú "không sắp xếp cột" | Cột Loại là quyết định thiết kế, nhãn đã có trong ô 1 |
| AC-078 | HS, HSM | Ô 1: tiêu đề đậm, đối tượng, `<loại> · dd/mm/yyyy · n chứng từ` | |
| AC-079 | HS, HSM | Ô 2: số tiền + "Đã thu/chi: <paid>" | |
| AC-080 | HS, HSM | Ô 3: 4 chip xếp dọc (compact) | |
| AC-081 | HS, HSM | Ô 4: `balance` (remaining / advanceBalance) + "Hạn: dd/mm/yyyy" hoặc "Ứng đã chi chưa quyết toán" | |
| AC-082 | HS, HSM | Nút hàng "Mở hồ sơ →" + bấm ô 1 (`.rowbtn`) → drawer/sheet | |
| AC-083 | HS, HSM | Seg "Trống" hoặc lọc không ra: icon + "Chưa có hồ sơ phù hợp" + gợi ý + "Lập hồ sơ"; tách khỏi trạng thái Lỗi | |
| AC-084 | HS, HSM | Chân bảng "Trang 1 · 50 hồ sơ/trang" (không tổng) | |
| AC-085 | HS, HSM | "Trước" (disabled) / "Sau" (aria "bật khi có hàng thứ 51") | |
| AC-086 | HS, HSM | Chip "Hồ sơ" 5 nhãn, tone APPROVED ok / REJECTED dng / CANCELLED mute / khác warn (hàm `fourStatus`) | Logic không đổi |
| AC-087 | HS, HSM | Chip "Thanh toán" 7 nhãn theo chiều thu/chi (`paymentLabel`) | |
| AC-088 | HS, HSM | Chip "Ghi sổ" 3 nhãn | |
| AC-089 | HS, HSM | Chip "Đối chiếu hồ sơ" 3 nhãn; drawer có `?` (C-19) | |
| AC-090 | HS, HSM | Bảng: cột dọc compact; drawer: hàng 4 chip đầy đủ có nhãn nhóm | |

## E. Khung drawer hồ sơ (§4.6)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-091 | HS, HSM | `aside.panel.drawer` `role="dialog" aria-modal` 780 px cuộn trong (HSM: `section.sheet` sticky trên thanh tab, max-height 600); mở khi `sel` ≠ null | Esc / focus trap không mô phỏng (xem mục P) |
| AC-092 | HS, HSM | Mở từ nút hàng, bấm hàng, phiếu lương "Mở hồ sơ thanh toán", sau Xác nhận (giữ mở, đổi tab); seg "Đang tải" = khung xương trong drawer | `?id=` đề xuất ở coverage, chưa vẽ |
| AC-093 | HS, HSM | Đầu drawer: eyebrow `<loại> · E1 (mẫu)` / "Kiểm tra trước khi xác nhận"; `<h2 id="dr-title">` tiêu đề hồ sơ hoặc tên thao tác; `aria-labelledby` | Chế độ form = `EntryWizard` (đầu trang "Lập & kiểm tra thông tin") |
| AC-094 | HS, HSM, WZ | Bước xác nhận › nút "←" aria "Quay lại hồ sơ"; WZ chế độ Sửa › "← Quay lại hồ sơ" → `Entries.dc.html` | |
| AC-095 | HS, HSM, WZ | Nút "×" aria "Đóng hồ sơ (không hỏi bỏ thay đổi; nháp tự lưu 400 ms)"; WZ › "× Đóng" | |
| AC-096 | HS | Seg "Lỗi": banner `role="alert"` trong drawer (STALE_VERSION nêu tên người + gợi ý) | |

## F. Wizard tạo/sửa 4 bước (§4.7) + đối tác

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-097 | WZ | Dòng phụ chế độ Tạo: "UUID mới = khóa idempotent · ngày = hôm nay · loại mặc định theo bộ lọc"; HS "Lập hồ sơ" aria nêu kind mặc định | |
| AC-098 | WZ | Banner `role="status"` "Có bản đang nhập dở lúc 03/11/2026 08:41: …" + "Tiếp tục bản đó" / "Bỏ bản đó" + chú "chỉ bản mới, 24 h…"; chỉ ở chế độ Tạo, không ở Trống | `?` C-17 |
| AC-099 | WZ | Dòng chú dưới `<ol>` "Tự lưu nháp cục bộ 400 ms (acct-draft:*, 24 h)" + `?` | Logic — chỉ ghi chú |
| AC-100 | WZ | `<ol class="steps" aria-label="Các bước lập hồ sơ">` 4 bước; bước đã qua là `<button>` (aria "Về bước n"), bước hiện `aria-current="step"`, bước sau chữ thường | |
| AC-101 | WZ | `<h2 tabindex="-1">` "Bước n/4: <tiêu đề>" + đoạn trợ giúp nguyên văn; bước 3, 4 có `?` (C-02) | Focus khi đổi bước = hành vi runtime, không mô phỏng |
| AC-102 | WZ | Bước 1 › select "Đây là nghiệp vụ gì?" 5 lựa chọn + dòng KIND_HELP; khóa (disabled + "Thanh toán lương") ở chế độ Sửa / Lương; đổi loại bỏ `noParty` nếu không phải Thu/Chi | |
| AC-103 | WZ | Ô "Nội dung (ghi ngắn gọn)" `maxlength="200"`; lỗi "Ghi ngắn gọn khoản này là gì…" (Trống); khóa với Lương + chú "máy chủ sinh" | |
| AC-104 | WZ | Chế độ Lương › chữ chỉ đọc "Người nhận lương" + chip `NV002 · Kỳ lương 10/2026` | |
| AC-105 | WZ | Ô tìm "Người / đơn vị liên quan: gõ tên hoặc mã số thuế để tìm" `maxlength="100"` + hint nguyên văn + "(GET /parties?q&limit=8, 200 ms)"; seg "Lỗi" → "Chưa tải được danh mục đối tượng…" | |
| AC-106 | WZ | Kết quả: 2 hàng `<button class="res">` (tên, chip MST, "đã dùng n lần"); rỗng "Danh mục chưa có kết quả…" khi ô tìm trống | |
| AC-107 | WZ | Hàng gợi ý nét đứt 'Thêm "Ha Tien Cement (mẫu)" vào danh mục (đã gõ tay trên 3 hồ sơ cũ)' + chip POST /parties | |
| AC-108 | WZ | Nút '+ Thêm mới "<typed>" vào danh mục' + chú "chỉ gửi tên; 409 PARTY_EXISTS tự chọn, PARTY_SIMILAR sẽ hỏi" → bật cảnh báo AC-110 | MST/điện thoại → AC-324 |
| AC-109 | WZ | Checkbox "Khoản này không có đối tượng cụ thể (ví dụ chi phí nội bộ)" chỉ khi loại Thu / Chi; tick → thẻ "(Không có đối tượng)" | |
| AC-110 | WZ | `role="alert"` 'Đã có tên gần giống "…". Đây có phải cùng một đối tượng?' + 2 nút "Cùng một đối tượng: dùng … (MST …)" / 'Đây là đối tượng khác: thêm mới "…"' | |
| AC-111 | WZ | Thẻ đối tượng đã chọn: tên + "MST … · trong danh mục" / "(Không có đối tượng)" / cam "Tên nhập tay, chưa có trong danh mục" + "Thêm vào danh mục"; nút "Đổi"; nút "Sửa đối tác" `ĐỀ XUẤT` | |
| AC-112 | WZ | Bước 2 › "Số tiền (VND)" hiện "15.000.000", caption live / "Chỉ cần gõ số, dấu chấm tự thêm."; lỗi "Nhập số tiền bằng số…" (Trống); khóa với Lương | |
| AC-113 | WZ | "Ngày phát sinh" `type="date"` 2000–2099 + chú "Cho phép ngày tương lai"; lỗi "Chọn ngày phát sinh." | |
| AC-114 | WZ | "Hạn thanh toán" chỉ khi chọn Phải thu / Phải trả; lỗi "Công nợ cần ngày đến hạn." (Trống); chú quy tắc ≥ ngày phát sinh | Lỗi thứ hai chỉ nêu trong chú thích |
| AC-115 | WZ | "Nhóm thu / chi (tùy chọn)" + `<datalist id="cats">` 5 gợi ý + hint nguyên văn | |
| AC-116 | WZ | "Kho / công trình (tùy chọn)" `maxlength="200"` | |
| AC-117 | WZ | Chế độ Sửa › banner "Sửa hồ sơ sẽ đưa hồ sơ về bản nháp để duyệt lại." + `?` | C-02 |
| AC-118 | WZ | Bước 3 › textarea "Lý do / điều kiện thanh toán (tùy chọn)" `maxlength="2000"` | |
| AC-119 | WZ | textarea "Nếu chưa có chứng từ, ghi lý do (tùy chọn)" `maxlength="500"` + hint "đính kèm ở màn hình hồ sơ ngay sau khi lưu nháp (tối đa 2 MB)" | |
| AC-120 | WZ | Bước 4 › lưới xem lại 7 hàng (Nghiệp vụ, Nội dung, Đối tượng, Số tiền "Chưa hợp lệ", Ngày + hạn, Nhóm / kho "Khác", Ghi chú) mỗi hàng nút "Sửa" về bước; câu kết nguyên văn + `?` | C-02 |
| AC-121 | WZ | `role="alert"` cam "Có thể đã nhập rồi…" + danh sách 1 hồ sơ + "Đây chỉ là cảnh báo…" + chú duplicate-check ±3 ngày (chỉ chế độ Tạo) | |
| AC-122 | WZ | Chân trái: bước 1 `<a>` "Hủy, đóng lại" → `Entries.dc.html`; bước 2–4 "← Quay lại (giữ nguyên dữ liệu)" | |
| AC-123 | WZ | Chân phải: "Tiếp: <bước sau> →" (bước 1–3; ở Trống lần bấm đầu bật lỗi) / `<a>` "Lưu bản nháp" (bước 4) → `Entries.dc.html`; chú "Enter trong ô nhập = cùng hành động" | |
| AC-124 | WZ | Dòng chú cuối "POST /entries (UUID idempotent) hoặc PUT /entries/:id (version, người lập) → luôn Bản nháp; mở drawer tab Thông tin"; aria nút Lưu | Logic |
| AC-125 | WZ | `role="alert"` "Còn n mục cần hoàn thiện ở bước này (xem chữ đỏ bên trên)." sau lần bấm Tiếp đầu (Trống) | |
| AC-324 | WZ, HS, HSM | WZ › drawer `aside.panel` "Sửa đối tác" `ĐỀ XUẤT` (Tên, MST, Điện thoại, Ghi chú, checkbox ngừng dùng, Lưu / Đóng); HS/HSM › tab Thông tin › "Sửa đối tác" `ĐỀ XUẤT` | CHƯA CÓ UI |

## G. Chi tiết hồ sơ — đầu drawer, Thông tin, Chứng từ, Tiền, Điều chỉnh, Lịch sử (§4.8–4.9)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-126 | HS, HSM | 4 ô `tilebox`: Trạng thái hồ sơ (chip), Giá trị hồ sơ, Đã thu / chi, "Còn phải thu / chi" hoặc "Ứng còn phải quyết toán" (ADVANCE) | HSM 3 ô (trạng thái nằm trong hàng chip) |
| AC-127 | HS, HSM | Hàng 4 chip đầy đủ có nhãn nhóm | |
| AC-128 | HS, HSM | Banner xanh "Bước tiếp theo (việc của bạn / người khác làm / không ai): <text>" — 12 câu `nextStep` tính từ status/kind/isMaker/số tiền; lặp lại ở tab Thao tác tiếp theo | |
| AC-129 | HS | Đầu drawer › "Hướng dẫn" (`aria-expanded`) › card `entry-detail` 3 bước + Cần nhớ + đóng | HSM bỏ nút (không gian) |
| AC-130 | HS, HSM | Dòng "Người lập: … · Phiên bản n. Duyệt chỉ cho phép chi/thu; ghi nhận là xác nhận tiền đã chi/thu ngoài hệ thống." | |
| AC-131 | HS, HSM | `role="tablist"` 6 `role="tab"` + `aria-selected`; nhảy tab sau xác nhận (Tiền / Điều chỉnh / Thông tin) | |
| AC-132 | HS, HSM | Tab Thông tin › lưới `dl` 8 ô (Nội dung, Đối tượng, Nhóm, Kho / công trình "Chưa gắn", Ngày lập, Hạn, Ghi chú "—", Chứng từ còn thiếu "Không khai báo thiếu") | |
| AC-133 | HS, HSM | Checklist "Kiểm tra trước khi gửi / duyệt" 4 mục chip Đạt / Chưa; mục 4 `?`; chú "chỉ để thông tin" | C-02 |
| AC-134 | HS, HSM | `role="alert"` đỏ cho REJECTED (hồ sơ e8) nguyên văn | |
| AC-135 | HS, HSM | Tab Chứng từ › tiêu đề + quy tắc nguyên văn | |
| AC-136 | HS, HSM | Hàng tệp: icon, tên, dung lượng, người/giờ, nút "Tải ↓" aria "mỗi lần tải được ghi lịch sử" | |
| AC-137 | HS, HSM | Rỗng "Chưa có chứng từ…" (hồ sơ e2, e4…) | |
| AC-138 | HS, HSM | `<input type="file" accept="image/jpeg,image/png,application/pdf">` "Thêm chứng từ" + `?` (C-18) + chú giới hạn + "trên hồ sơ đã duyệt tăng phiên bản, mất Đối chiếu"; ẩn khi CANCELLED (e7, có chú); "Đã đủ 5" khi 5 tệp | |
| AC-139 | HS, HSM | Tab Tiền › "Từng lần thu / chi tiền" + câu hướng dẫn nguyên văn | |
| AC-140 | HS, HSM | Thẻ dòng tiền: Đã thu / Đã chi / Nhận hoàn ứng / Bút toán điều chỉnh · ±số tiền; ngày · phương thức · mã · người; ghi chú; banner cam "Đã có bút toán đối ứng…" khi đảo; rỗng "Chưa ghi nhận dòng tiền nào." | |
| AC-141 | HS, HSM | Thẻ dòng tiền chưa đảo › "Báo sai sót / đề nghị điều chỉnh →" → bước xác nhận "Đề nghị điều chỉnh dòng tiền" | |
| AC-142 | HS, HSM | Hồ sơ ADVANCE (e4) › 3 ô "Đã chi ứng" / "Chi phí đã quyết toán" / "Tiền đã nhận hoàn" | |
| AC-143 | HS, HSM | "Các khoản quyết toán / hoàn ứng": thẻ "Quyết toán chi phí / Hoàn tiền · số tiền", ngày · ghi chú · chip Đã ghi nhận / Đã điều chỉnh; rỗng | |
| AC-144 | HS, HSM | Thẻ quyết toán EXPENSE đã ghi nhận › "Đề nghị điều chỉnh →" → "Đề nghị điều chỉnh quyết toán" | |
| AC-145 | HS, HSM | Chú thích "Hiển thị tối đa 200 dòng gần nhất mỗi nhóm…" | |
| AC-146 | HS, HSM | Tab "Điều chỉnh (n)" › thẻ yêu cầu: chip trạng thái 3 nhãn, đích · ngày, lý do, "Người đề nghị: … · Kết quả: …"; rỗng nguyên văn | |
| AC-147 | HS, HSM | Thẻ yêu cầu của chính mình: "Bạn là người đề nghị, cần tài khoản khác duyệt (kể cả SUPER_ADMIN)." thay nút | |
| AC-148 | HS, HSM | Thẻ yêu cầu SUBMITTED của người khác (e5) › "Kiểm tra & duyệt" → bước xác nhận "Duyệt điều chỉnh" (ngày + ghi chú) | |
| AC-149 | HS, HSM | › "Từ chối" → "Từ chối điều chỉnh" (help = lý do người đề nghị, ghi chú bắt buộc) | |
| AC-150 | HS, HSM | Tab Lịch sử › tiêu đề nguyên văn; mỗi sự kiện: nhãn + chip mã hành động + giờ vi-VN + người + các trường có nhãn + diff "trước → sau" | 20 mã hành động: mẫu dùng 11 |
| AC-151 | HS, HSM | "Tải lịch sử cũ hơn" khi `hasMore` (e4) + chú "200 mới nhất, thêm 100 mỗi lần" | |
| AC-H05 | HS, HSM, BC | HS/HSM tab Thông tin › ô "Người duyệt" `ĐỀ XUẤT` (`approvedBy`); BC › tách Tiền mặt / Chuyển khoản `ĐỀ XUẤT` (`Summary.cash[].method`) | CHƯA CÓ UI |

## H. "Thao tác tiếp theo" (§4.10)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-152 | HS, HSM | Tab "Thao tác tiếp theo": tiêu đề + chú "Mỗi thao tác kiểm tra lại quyền, tổ chức, trạng thái và phiên bản trên server."; hành động chính ghim `.pin` chân drawer (HSM: hàng cuối sheet + nút "Thêm" → tab Thao tác) | |
| AC-153 | HS, HSM | maker + DRAFT/REJECTED (e1, e8, e9) › `<a>` "Sửa thông tin nháp" → `EntryWizard.dc.html` (chế độ Sửa) | |
| AC-154 | HS, HSM | maker + DRAFT/REJECTED, không PAYROLL (e1, e8) › nút chính "Ghi nhận" + `ĐANG HỎNG`; bước xác nhận "Ghi nhận hồ sơ" có khối đỏ giải thích `AccountingEntry_check` (tài liệu 30) | C-01 |
| AC-155 | HS, HSM | maker + DRAFT/REJECTED + PAYROLL (e9) › nút chính "Kiểm tra & gửi duyệt" → xác nhận (kiểm phiếu nguồn) | AC-M04 không đổi |
| AC-156 | HS, HSM | maker + DRAFT/REJECTED › "Hủy bản nháp" (`.btn.dng`) → xác nhận, ghi chú bắt buộc | |
| AC-157 | HS, HSM | maker của SUBMITTED (e3) › banner "Đang chờ tài khoản khác duyệt. Bạn không được tự duyệt hồ sơ này" (+ ", kể cả SUPER_ADMIN." khi vai trò SA) | |
| AC-158 | HS, HSM | SUBMITTED ≠ maker (e2) › nút chính "Kiểm tra & duyệt" → xác nhận (help "Người lập không được tự duyệt, kể cả SUPER_ADMIN") | |
| AC-159 | HS, HSM | › "Trả lại bổ sung" → xác nhận, ghi chú bắt buộc | |
| AC-160 | HS, HSM | APPROVED remaining > 0 (e5, e6) › nút chính "Ghi nhận đã thu tiền" / "Ghi nhận đã chi tiền" + `?` (C-04); lối tắt cùng nút ở tab Tiền | |
| AC-161 | HS, HSM | APPROVED ADVANCE advanceBalance > 0 (e4) › "Quyết toán / hoàn ứng" (chính khi không có nút thanh toán); lối tắt ở tab Tiền | |
| AC-162 | HS, HSM | APPROVED › "Đối chiếu số còn lại" + `?` (C-19) | |
| AC-163 | HS, HSM | PAYROLL maker ≠ CANCELLED paid = 0 (e3, e9) › "Đọc lại phiếu lương nguồn" → "Đọc lại nguồn lương & gửi duyệt lại" | |
| AC-164 | HS, HSM | CANCELLED (e7) › banner "Hồ sơ đã hủy; giữ để tra cứu, không ghi thêm tiền." + maker › nút chính "Khôi phục bản nháp" | |
| AC-165 | HS, HSM | DRAFT/REJECTED ≠ maker (e10) › banner "Người lập cần hoàn thiện và gửi duyệt trước…" + `?` | C-02 |
| AC-166 | HS, HSM | 3 nút phụ "Kiểm tra chứng từ" (→ tab Chứng từ) / "Xem lịch sử" (→ tab Lịch sử) / "Tải lại hồ sơ" | |

## I. Form xác nhận thao tác (§4.11)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-167 | HS, HSM | Bước xác nhận › khối cam: `action.help` + 3 ô "Đối tượng" / "Giá trị hồ sơ" / "Còn phải thu / chi" (ADVANCE: "Ứng còn phải quyết toán"); dòng "Mặc định: UUID mới mỗi lần mở · phiên bản n · hôm nay · số tiền = còn lại · chuyển khoản" | |
| AC-168 | HS, HSM | Quyết toán › select "Loại xử lý" (Quyết toán chi phí đã sử dụng / Đã nhận hoàn tiền); HS đổi giá trị bật/tắt Phương thức + Lý do thiếu chứng từ | |
| AC-169 | HS, HSM | Thanh toán & quyết toán › "Số tiền thực tế (VND)" `pattern="[1-9][0-9]{0,11}"` + caption "Số tiền sẽ ghi nhận: …" | |
| AC-170 | HS, HSM | Thanh toán, quyết toán, duyệt điều chỉnh › "Ngày ghi nhận / điều chỉnh" `type="date" max=hôm nay` + chú không tương lai | |
| AC-171 | HS, HSM | Thanh toán (và hoàn ứng) › select "Phương thức" (Chuyển khoản thủ công / Tiền mặt) + "Mã giao dịch / số phiếu (không trùng)" `maxlength="100"` + chú gợi ý khớp ở Đối soát / 409 trùng | |
| AC-172 | HS, HSM | Quyết toán chi phí › textarea "Lý do chưa có chứng từ (nếu có)" `maxlength="500"` | |
| AC-173 | HS, HSM | Đối chiếu › "Số còn lại đã đối chiếu (VND)" `pattern="[0-9]{1,12}"` + chú 409 | |
| AC-174 | HS, HSM | textarea nhãn "Lý do sai sót / nội dung cần điều chỉnh" (điều chỉnh) hoặc "Nội dung kiểm tra / lý do / chứng từ liên quan" `maxlength="1000"` + "Bắt buộc với loại thao tác này." theo bảng §5.3 | |
| AC-175 | HS, HSM | `<fieldset>` "Xác nhận kiểm tra" 2 checkbox nguyên văn; nút Xác nhận disabled tới khi tick đủ (hai biến thể nút) | |
| AC-176 | HS, HSM | Chân `.pin`: "Quay lại kiểm tra" + "Xác nhận · <title>"; sau xác nhận: đóng bước, đặt banner trạng thái, nhảy tab Tiền / Điều chỉnh / Thông tin | UUID 1 lần/lần mở = chú ở AC-167 |

## J. Xuất Excel (§4.12 AC-189) — KT-BC

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-189 | BC | Card "Xuất Excel giao dịch ngân hàng": Kỳ sao kê (month → từ/đến), Từ ngày, Đến ngày (≤ 366), Tài khoản (gồm ngừng dùng), Trạng thái đối soát; "Bộ lọc" › ô tìm (≤ 120), Chiều, Loại (7 nhãn), Số tài khoản (sao kê cũ) `?`; nút chính "Xuất Excel · mọi trang"; chú tên tệp `Doi-soat-<from>-<to>.xlsx`, sheet "Doi soat", 8 cột nguyên văn, ≤ 10.000, exceljs; liên kết "Mở Đối soát với bộ lọc này" → `Reconcile.dc.html`; dòng cột Tài khoản in `ID:<uuid>` + `?` (C-10) | Lối tắt ở KT-DS › "Thêm" (07a) |

## K. Tài khoản & quỹ (§4.14) — KT-TL

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-220 | TL | Tab "Tài khoản & quỹ" là đích của liên kết "Mở Tài khoản & quỹ" từ drawer nhập sao kê (07a) | |
| AC-232 | TL | Tab › tiêu đề "Tài khoản & quỹ tiền" + câu "Nơi giữ tiền có thật…" + liên kết "Không gian Kế toán" → `Main.dc.html` | Eyebrow cũ bỏ vào tiêu đề trang |
| AC-233 | TL | Nút chính "+ Thêm tài khoản" → drawer form | |
| AC-234 | TL | Card "Đọc trước khi thêm" 4 gạch | Chữ viết lại theo ý; test `account-catalog.test.ts:72-80` grep nguyên văn → khi làm thật copy đúng chuỗi nguồn |
| AC-235 | TL | Checkbox "Hiện cả tài khoản đã ngừng dùng" (bật → thêm thẻ "Vietcombank cũ (mẫu) (đã ngừng dùng)" mờ) | |
| AC-236 | TL | Seg "Trống": "Chưa có tài khoản nào." + gợi ý nguyên văn | |
| AC-237 | TL | Thẻ tài khoản: tên (+ "(đã ngừng dùng)"), "Quỹ tiền mặt" / "<ngân hàng> · …last4", `dl` Chủ tài khoản (+ ghi chú), Cách tính vào sổ công ty (4 nhãn), Số dư đầu kỳ ("Chưa đặt" / "<money> · từ dd/mm/yyyy"), Mã trên sao kê | |
| AC-238 | TL | Banner cam "Còn thiếu: …" (4 mục ghép) + `?` (C-25) | |
| AC-239 | TL | Thẻ › "Sửa" → drawer "Sửa: <name>" prefill | |
| AC-240 | TL | Thẻ › "Ngừng dùng" / "Bật lại" → banner thông báo nguyên văn; chú PUT {version,isActive} / VERSION_REQUIRED / STALE_VERSION | |
| AC-241 | TL | Drawer `aside.panel` "Thêm tài khoản / quỹ" / "Sửa: <name>"; chú "chỉ đóng sau khi máy chủ trả lời" + 2 thông báo nguyên văn | |
| AC-242 | TL | "Tên gọi dễ nhớ" `maxlength="100"`; lỗi 'Đặt một tên dễ nhớ, ví dụ "ACB doanh nghiệp".' (Trống); chú 409 ACCOUNT_EXISTS | |
| AC-243 | TL | Select "Loại" BANK / CASH; CASH ẩn ô ngân hàng + hint "Quỹ tiền mặt không có ngân hàng hay số tài khoản." | |
| AC-244 | TL | "Ngân hàng (tùy chọn)" `maxlength="60"` (BANK) | |
| AC-245 | TL | "4 số cuối tài khoản (tùy chọn)" `pattern="[0-9]{4}"` + hint nguyên văn | |
| AC-246 | TL | "Mã tài khoản trên sao kê (tùy chọn)" `maxlength="80"` + `?` + chú C-09 + 409 | CẦN LÀM RÕ |
| AC-247 | TL | Select "Chủ tài khoản (theo khai báo)" 3 giá trị + hint nguyên văn | |
| AC-248 | TL | "Ghi chú chủ tài khoản (tùy chọn)" `maxlength="300"` | |
| AC-249 | TL | "Số dư đầu kỳ (VND, tùy chọn)" `pattern="-?[0-9]{1,12}"` + hint | |
| AC-250 | TL | "Ngày bắt đầu theo dõi số dư" + hint "cả hai hoặc không gì cả" | |
| AC-251 | TL | Select "Cách tính vào sổ công ty" 4 giá trị: vai trò SUPER_ADMIN chọn được + chú pipeline; ACCOUNTANT: `disabled` + "Chỉ SUPER_ADMIN quyết định mục này. Mặc định: chưa quyết định." + `THEO QUYỀN · SUPER_ADMIN` | ẨN THEO QUYỀN qua role switcher |
| AC-252 | TL | Chân drawer "Hủy" / "Lưu tài khoản" (chú "Đang lưu…") | |
| AC-253 | TL | Bấm Lưu (thêm mới) → `role="alert"` cam "Đã có tài khoản cùng ngân hàng và 4 số cuối…" + "Quay lại sửa" / "Đây là tài khoản khác: vẫn thêm" | |
| AC-254 | TL | Seg "Trống" + drawer: "Còn 1 mục cần sửa (chữ đỏ ở trên)." | |

## L. Kết nối ngân hàng (§4.15, §4.21, §10) — KT-TL

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-255 | TL | Tab "Kết nối ngân hàng" › tiêu đề + câu nguyên văn; SUPER_ADMIN: "+ Thêm kết nối" (aria "khóa khi không còn tài khoản trống") + `THEO QUYỀN`; ACCOUNTANT: dòng "Chỉ SUPER_ADMIN thêm…" + `THEO QUYỀN` | ẨN THEO QUYỀN |
| AC-256 | TL | Card thông tin 4 gạch + banner cam "Kết nối thật đang tắt trên máy chủ…" | Chữ cần copy nguyên văn khi làm thật (test grep) |
| AC-257 | TL | SA › `role="alert"` "Dán vào cấu hình webhook… (khóa chỉ hiện một lần)": URL `…/api/v1/bank-webhooks/<id>`, ô khóa "hiện một lần · bản mẫu không in giá trị", cảnh báo HTTPS đỏ, "Sao chép" `ĐỀ XUẤT`, "Tôi đã sao chép, đóng" | Không bao giờ in giá trị khóa |
| AC-258 | TL | Seg "Trống": "Chưa có kết nối nào. Giao dịch hiện chỉ đến từ sao kê nhập tay." | |
| AC-259 | TL | Thẻ kết nối (4 mẫu): tài khoản, `environmentText`, chế độ nhận, chip `connectionLabel` (8 nhãn, tone), `dl` Cập nhật gần nhất / Trạng thái đồng bộ (hoặc "Chưa có mã API để đồng bộ bù") / Xác minh / Phạm vi chia sẻ, "Lỗi gần nhất", ô cấu hình Mã API / Khóa webhook (HMAC) "đã cấu hình / chưa / không dùng" + chú `hasApiToken`/`hasSecret` | |
| AC-260 | TL | Hàng chip cảnh báo `<mã> · <chữ>` (mẫu NOT_GRANTED, PAUSED, TEST_EXCLUDED, INBOX_FAILED, POLL_STALE, UNVERIFIABLE; ERROR đỏ) | 17 mã: chỉ vẽ 6 mẫu |
| AC-261 | TL | Thẻ ACTIVE + polling › "Đồng bộ ngay" (aria "cả ACCOUNTANT và SUPER_ADMIN") — hiện với cả hai vai trò | KT-DT cũng có (07a) |
| AC-262 | TL | SA › thẻ PENDING › "Ghi nhận chủ tài khoản đã cấp quyền" → drawer Kích hoạt | ẨN THEO QUYỀN |
| AC-263 | TL | SA › thẻ ACTIVE › "Tạm dừng" → banner "Đã tạm dừng. Giao dịch mới sẽ không được nhận." | |
| AC-264 | TL | SA › thẻ PAUSED › "Bật lại" (aria "không bù kỳ tạm dừng") → "Đã bật lại kết nối." | |
| AC-265 | TL | SA › "Chuyển sang giữ kín" / "Mở chia sẻ toàn bộ" → `.dialog` "Đổi phạm vi chia sẻ: <tài khoản>" (2 câu theo chiều; HELD→ALL: bằng chứng ≥ 10 + checkbox "Chia sẻ cả giao dịch đang giữ kín" `ĐỀ XUẤT`); "Xác nhận" / "Đóng" | |
| AC-266 | TL | SA › drawer "Ghi nhận chủ tài khoản đã cấp quyền: …": checkbox chính chủ, textarea bằng chứng (≥ 10, ≤ 500), `type="password"` "Mã API của nhà cung cấp" + TOKEN_WARNING + "Không nhập mật khẩu Internet Banking hay OTP ở đây.", webhook: "Khóa bí mật webhook (để trống để hệ thống tự tạo)" ≥ 16, polling: câu không cần webhook; "Hủy" / "Kích hoạt"; seg "Lỗi": 4 mã LIVE_DISABLED / SECRETS_UNAVAILABLE / API_TOKEN_REQUIRED / ACCOUNT_NOT_VERIFIED; chú 2 thông báo thành công + HMAC băm số tài khoản | |
| AC-267 | TL | SA › drawer "Thêm kết nối": Tài khoản, Nhà cung cấp (SePay / Mô phỏng nội bộ), Cách nhận (Đồng bộ định kỳ / Webhook — đang tắt), Môi trường (Test / Kết nối thật — đang tắt), 4 số cuối (prefill), Mã SePay UUID, Phạm vi chia sẻ; "Hủy" / "Tạo (chưa kết nối)"; chú 409 một kết nối/tài khoản; thông báo sau tạo | |
| AC-268 | TL | SA › "Ngắt kết nối" (`.btn.dng`) → `.dialog` "Ngắt kết nối: …": cảnh báo, "Lý do" ≤ 300, checkbox nguyên văn, nút bật khi lý do + tick, "Đóng"; thông báo | |
| AC-323 | TL | URL webhook công khai hiện trong banner AC-257; thẻ kết nối webhook (c4) | Không cần UI riêng |
| AC-327 | TL | SA › thẻ kết nối webhook › "Xử lý hàng đợi ngay" `ĐỀ XUẤT` | CHƯA CÓ UI |
| AC-329 | TL | Chú cuối tab: "Lịch polling: tick 10 s, 30–60 s/kết nối, lease 3 phút, backoff…"; cột "Chu kỳ" trên thẻ | KT-DT trạng thái đồng bộ (07a) |
| AC-H06 | TL | Drawer Thêm kết nối › chú "Kiểu xác thực: luôn HMAC; APIKEY chỉ qua API" + `?` | C-13 |
| AC-H07 | TL | Drawer Thêm kết nối › Nhà cung cấp › "Mô phỏng nội bộ (chỉ để thử)" + chú chỉ SA, TEST không tính | Drawer chỉ SA |
| AC-H08 | TL | › "Webhook (dự phòng) — đang tắt trên máy chủ" + chú BANK_WEBHOOKS_ENABLED | |
| AC-H09 | TL | › "Kết nối thật — đang tắt trên máy chủ" + chú BANK_LIVE_ENABLED; banner AC-256 | |
| AC-H10 | TL | Drawer Kích hoạt › seg "Lỗi" › "503 SECRETS_UNAVAILABLE — thiếu BANK_SECRETS_KEY" | Cờ env khác: không vẽ |
| AC-H12 | TL | Dialog Đổi phạm vi › checkbox `releaseExisting` `ĐỀ XUẤT`; các mục còn lại → AC-324/327 (và 325/326/331 của 07a) | |
| AC-R15 | TL | Chip "Đồng bộ trực tiếp" chỉ trên c1 (LIVE + verified + ACTIVE) + chú điều kiện ở cuối tab | Logic |
| AC-R19 | TL | Ràng buộc form kết nối ghi trong hint/pattern (last-4, UUID, ≥ 10, ≥ 16, token bắt buộc) | Logic |

## M. Hướng dẫn và hệ hướng dẫn (§4.19) — KT-TL

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-179 | TL | Chương 9 `id="doi-soat"` là đích của "Hướng dẫn ↗" từ KT-DS (`#doi-soat`) | 07a đặt liên kết |
| AC-311 | TL | Tab Hướng dẫn › "← Quay lại Không gian Kế toán" → `Main.dc.html`, h2 "Hướng dẫn Kế toán bằng hình ảnh", 2 câu nguyên văn, chip "Ảnh chụp 31/10/2026" | |
| AC-312 | TL | `<nav id="muc-luc" aria-label="Mục lục hướng dẫn kế toán">` 10 `<a href="#…">` đúng hash (`#tong-quan` … `#kiem-tra`) | |
| AC-313 | TL | 10 `<section id>` chương: bước, banner "Kết quả & lưu ý", hình placeholder nêu tên ảnh `/accounting-guide/v1/*.png` + `?`, chú thích ảnh, "↑ Về mục lục"; banner đầu tab `?` "nội dung trước M1/M2, phải viết lại + chụp lại" | CẦN LÀM RÕ C-02 |
| AC-314 | TL, HS | TL › card "Hướng dẫn trong ngữ cảnh": 3 topic + cơ chế (fp_guide_v1, Mới, auto-open) + chân nguyên văn + `?` (C-17); HS › nút "Hướng dẫn" (entry-list) và drawer (entry-detail) | |
| AC-315 | TL, HS | TL › bảng "Lỗi máy chủ khớp mẫu → Gợi ý sửa" 8 hàng + chú "chưa dùng ở Đối soát / bộ nhập"; HS › banner lỗi kèm gợi ý | Logic không đổi |
| AC-H17 | TL | Hình placeholder (không nhúng ảnh) + banner "Ảnh PNG public không xác thực (C-22)" | Ảnh phải chụp lại |

## N. Hạ tầng / logic — không vẽ

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-010, AC-027, AC-028, AC-029 | — | hạ tầng — không vẽ (nạp `actor`, reset khi logout, `request()` timeout 20 s / 401, chống phản hồi cũ) | Giữ nguyên |
| AC-099, AC-124 | WZ | hạ tầng — chỉ ghi chú trên WZ (autosave 400 ms; POST/PUT) | |
| AC-R01, AC-R02, AC-R03, AC-R04, AC-R05, AC-R06, AC-R07, AC-R08, AC-R09, AC-R11, AC-R17, AC-R18, AC-R21 | HS, HSM, BC | hạ tầng — không vẽ; thể hiện gián tiếp: `fmt()` 1.250.000 ₫ (R01), `balance` (R03), chữ thu/chi theo chiều (R04), 4 trạng thái độc lập (R05), `isMaker` + điều kiện nút (R06/R07), `nextStep` (R08), đếm REVIEW (R09), banner khôi phục (R11), chữ sổ ≠ ngân hàng ở BC (R17), câu "Hệ thống không chuyển tiền" (R18) | |
| AC-M04, AC-M09, AC-M10, AC-M11, AC-M12, AC-M13, AC-M14 | HS | hạ tầng — không vẽ; M04: loại Lương chỉ có "Kiểm tra & gửi duyệt" / "Kiểm tra & duyệt", không "Ghi nhận"; M09: dòng "phiên bản n" trong mọi form xác nhận; M11: chú ở tab Điều chỉnh | KHÔNG ĐƯỢC ĐỔI |
| AC-H04, AC-H14, AC-H18 | — | hạ tầng — không vẽ (export chỉ test; localStorage; bảng bank ngoài schema.prisma) | H14 có `?` ở WZ/TL |

## O. CẦN LÀM RÕ có vị trí trong KT-HS / KT-BC / KT-TL

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| C-01 | HS, HSM | Nút "Ghi nhận" + bước xác nhận "Ghi nhận hồ sơ" mang `ĐANG HỎNG` + khối giải thích `AccountingEntry_check` | Chặn deploy M2 |
| C-02 | HS, HSM, WZ, TL | `?` tại: banner sau lưu, "Các bước vận hành" bước "Người khác duyệt", câu kết bước 4, trợ giúp bước 3–4, checklist mục 4, chữ non-maker, hướng dẫn `entry-list`, hướng dẫn tĩnh, chân trang khiên | |
| C-03 | HS, HSM | Nút "Kiểm tra & duyệt" / "Trả lại bổ sung" vẫn vẽ cho SUBMITTED ≠ maker; chip "Chờ duyệt (n)" `?` | |
| C-04 | HS, HSM | Nút "Ghi nhận đã thu / chi tiền" mang `?` (canApproveNow stub, không tách quyền thanh toán) | |
| C-06 | HS | Khối phiếu lương + "Đọc lại phiếu lương nguồn" — chưa có cách hiển thị điều chỉnh lương đã duyệt | Không vẽ thêm |
| C-09 | TL | Ô "Mã tài khoản trên sao kê" `?` + chú | |
| C-10 | BC | Dòng "cột Tài khoản in `ID:<uuid>`" `?`; ô "Số tài khoản (sao kê cũ)" `?` | |
| C-12 | BC | Dòng phụ "Chỉ gồm giao dịch thật… giữ kín không có" + `?` (ACCOUNTANT xem được) | |
| C-13 | TL, WZ | `?` tại authMode (TL) ; `ĐỀ XUẤT` tại Sửa đối tác (WZ/HS), releaseExisting, Xử lý hàng đợi (TL) | |
| C-14 | HS, HSM | Chú 500 phiếu `?` | |
| C-15 | HS, HSM | Chip "Chờ duyệt (n)" `?`, chip "Nợ quá hạn (n)" `?` | |
| C-17 | WZ, TL | Banner khôi phục `?`, chú autosave `?` (WZ); GuidePanel localStorage `?` (TL) | |
| C-18 | HS, HSM | Nhãn "Thêm chứng từ" `?` + chú không xóa/thay, cho phép trên APPROVED | |
| C-19 | HS, HSM | Chip "Đối chiếu hồ sơ" `?`, nút "Đối chiếu số còn lại" `?` | |
| C-22 | TL | Banner tab Hướng dẫn (`ĐANG HỎNG` thiếu cổng quyền khi vai trò bị từ chối; `?` ảnh public) | |
| C-25 | TL, BC | "Còn thiếu" `?` (TL); tiêu đề "Số dư theo sổ…" `?` (BC) | |

## P. Quyết định thiết kế / giả định

1. **Thanh tab phụ KT** dùng `<a class="tab">` (CSS `.tabs a` thêm cuối `<style>`), "Cần xử lý (7)" là số mẫu; mobile dùng `.subnav` cuộn ngang cùng 7 mục.
2. **Chip trạng thái** (AC-069…075) nằm trong thẻ "Bộ lọc" nhưng thẻ **mở sẵn** ở desktop (nút "Bộ lọc" đếm số bộ lọc khác mặc định) để đích "Xem tất cả" từ KT-CXL luôn thấy; mobile đóng sẵn.
3. **Cột "Loại"** thêm vào bảng (AC-077) để phân biệt khi lọc "Tất cả"; vẫn không sắp xếp.
4. **Drawer** rộng 780 px (`.drawer`), hành động chính ghim chân (`.pin`); các hành động khác ở tab "Thao tác tiếp theo". "Sửa thông tin nháp" và "Lập hồ sơ" mở artboard `EntryWizard` (trang riêng) thay vì wizard trong drawer — vì wizard là màn PAGE được giao; trong sản phẩm vẫn là chế độ `form` của cùng drawer (AC-093).
5. **Role switcher**: Entries / EntryWizard / Reports mặc định ACCOUNTANT; Settings mặc định SUPER_ADMIN để thấy điều khiển quản trị kết nối; chuyển sang ACCOUNTANT khóa `bookTreatment` và ẩn nút SA (thay bằng dòng `THEO QUYỀN`). ADMIN / IT / IT + developer → trạng thái "Không có quyền" (Settings: trừ tab Hướng dẫn, có `ĐANG HỎNG`).
6. **Danh tính người dùng** cố định `vongoccuong`; `isMaker` tính theo `createdBy`; 11 hồ sơ mẫu phủ mọi tổ hợp trạng thái × maker × loại để mỗi nút của §4.10 xuất hiện ít nhất một lần (e1 DRAFT maker chi; e2 SUBMITTED lương người khác; e3 SUBMITTED lương maker; e4 ADVANCE APPROVED; e5 INCOME APPROVED + điều chỉnh chờ; e6 PAYABLE quá hạn; e7 CANCELLED; e8 REJECTED; e9 DRAFT lương; e10 DRAFT người khác; e11 đã đối chiếu).
7. **Mobile**: thanh tab dưới toàn cục theo ma trận vai trò (ACCOUNTANT 4 tab không "Thêm"; SUPER_ADMIN có "Thêm"); mục "Kế toán" mang `?` (C-28 active exact-match); sheet đáy `position:sticky` phía trên thanh tab, cuộn trong.
8. **Báo cáo**: hai bộ chọn kỳ tách biệt như hôm nay (tháng cho ghi sổ; khoảng cho tiền cấp); tách Tiền mặt / Chuyển khoản là `ĐỀ XUẤT` (AC-H05). "Chưa đủ dữ liệu" = seg "Trống" thay toàn bộ phần số.
9. **Kết nối ngân hàng**: mã API / khóa webhook chỉ hiện "đã cấu hình / chưa / không dùng"; banner khóa một lần không in giá trị (ghi rõ). "Lịch sử đồng bộ" theo kết nối và "Xử lý hàng đợi ngay" là `ĐỀ XUẤT` (backend có pass/inbox, UI chưa).
10. Các `<a href>` sang `Worklist`, `Main`, `Reconcile`, `Cashflow`, `Timesheets*`, `Dashboard*`, `Gallery`, `ShellMobile`, `WorklistMobile`, `CashflowMobile`, `ReconcileMobile`, `OverviewMobile`… là tên đã đăng ký; check hiện tại 0 problems.

## Q. Không thể hiện được và lý do

- **Esc đóng / focus trap / trả focus** (AC-091, AC-101 focus tiêu đề bước): artboard không được cài trình xử lý phím toàn cục; chỉ có `aria-modal`, `tabindex="-1"`.
- **Thời gian** (debounce 300 / 200 ms, autosave 400 ms, tự làm mới 30 s, timeout 20 s — AC-R21, AC-270/298, AC-099): chỉ ghi chú bằng chữ.
- **Tải / nộp tệp thật** (AC-136 tải chứng từ, AC-138 nộp, AC-189 sinh Excel): nút và `<input type="file">` tĩnh.
- **Enter = cùng hành động** (AC-123, AC-176): ghi chú, không có `<form onSubmit>` trong artboard.
- **Nguyên văn bị test grep** (AC-009 câu IT, AC-045 chú thích, AC-234 bốn gạch, AC-256 thông tin kết nối, AC-313 nội dung chương): bản mẫu viết lại gần đúng / theo mô hình M2; khi làm thật phải copy đúng chuỗi từ nguồn hoặc cập nhật test.
- **Ảnh hướng dẫn** (AC-313, AC-H17): không nhúng PNG (không có asset trong design); dùng ô placeholder ghi tên tệp.
- **17 mã cảnh báo sức khỏe** (AC-260): vẽ 6 mã mẫu; danh sách đầy đủ ghi ở ma trận.
- **20 mã hành động lịch sử** (AC-150): vẽ 11 mã trong dữ liệu mẫu.
- **Deep-link `?id=` / `?tab=`** (AC-001, AC-092, C-08): chỉ ghi trong aria-label / chú thích.
- **Giá trị khóa bí mật / mã API** (AC-257, AC-266): cố ý không in, theo yêu cầu "không bao giờ hiện giá trị".
- **Cờ env** (AC-H10 trừ BANK_SECRETS_KEY): không có vị trí UI.
