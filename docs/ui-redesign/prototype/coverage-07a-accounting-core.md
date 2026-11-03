# Coverage 07a — Kế toán: Tổng quan, Cần xử lý, Dòng tiền, Đối soát ngân hàng (KT-TQ · KT-CXL · KT-DT · KT-DS)

Ngày: 2026-11-03. Nguồn: `docs/ui-redesign/parity/07-accounting.md` (415 dòng), `docs/ui-redesign/inventory/07-accounting.md`, `docs/ui-redesign/TARGET-IA.md` §2.3, `docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md`.

Artboard (viết tắt): **TQ** = `Main.dc.html` (KT-TQ, `/accounting` tab Tổng quan + `/accounting/cofounder`), **TQM** = `OverviewMobile.dc.html`, **CXL** = `Worklist.dc.html` (KT-CXL, `/accounting/worklist`), **CXLM** = `WorklistMobile.dc.html`, **DT** = `Cashflow.dc.html` (KT-DT, `/accounting/cashflow`), **DTM** = `CashflowMobile.dc.html`, **DS** = `Reconcile.dc.html` (KT-DS, `/accounting/bank`), **DSM** = `ReconcileMobile.dc.html`.

Mảng này phủ mọi ID có "Vị trí" là KT-TQ / KT-CXL / KT-DT / KT-DS (kể cả bộ nhập sao kê) và các dòng hạ tầng riêng của bốn màn. ID có vị trí KT-HS / KT-BC / KT-TL (AC-001, 003, 007, 011, 013, 020–023, 025–026, 056–176, 189 phần KT-BC, 232–258, 260, 262–268, 297/303/304/308/310 phần KT-BC, 311–313, 320–324, 327, 332, AC-H03–H10, H12, H15, H17, H18, R01/R02/R04–R09/R11/R19, M04/M09–M14, C-02/03/04/06/09/13/14/18/19/20/21/22/24/25/27/29) → `coverage-07b-accounting-entries.md`. Hạ tầng dùng chung AC-010/027/028/029 cũng đã gom ở 07b §N; ở đây chỉ nhắc chỗ hiện trên bốn màn.

Ký hiệu: `ĐANG HỎNG` = `.mk.broken`, `ĐỀ XUẤT` = `.mk.new`, `?` = `.mk.ask`, `THEO QUYỀN` = `.mk.role`. Mọi artboard có: rail toàn cục (`cur:'page'` trên "Kế toán") + header `<h1>` "Kế toán nội bộ" + eyebrow "Kế toán › <màn>" + thanh tab phụ 7 mục; role switcher 5 vai trò; seg "Trạng thái (bản mẫu)" Bình thường · Đang tải · Trống · Lỗi · Không có quyền; mobile: thanh tab dưới toàn cục (4 mục đầu theo vai trò + "Thêm" sheet có Đăng xuất) + thanh chip phụ Kế toán cuộn ngang; sheet đáy thay drawer.

## A. Khung trang, cổng quyền, điều hướng phụ (§4.1, §4.20)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-002 | DS, DSM | Seg "Không có quyền" hoặc vai trò ADMIN / IT / IT+dev → card "Không có quyền truy cập" (câu AC-009) + chú "hôm nay không có cổng quyền client: khung + chữ đỏ 403" `?` | CẦN LÀM RÕ; đề xuất dùng trạng thái chung |
| AC-004 | DT, DTM | Card từ chối với câu riêng của màn "Chỉ Kế toán và SUPER_ADMIN được xem dòng tiền." + câu IT | |
| AC-005 | TQ, TQM | Card từ chối + dòng "Hôm nay `/accounting/cofounder` trả trang trắng (null)" `ĐANG HỎNG` | Route cofounder mở KT-TQ |
| AC-006 | CXL, CXLM | Card từ chối + dòng "Hôm nay `/accounting/worklist` trả trang trắng" `ĐANG HỎNG`; kèm câu riêng hộp việc khi phiên hết hạn (AC-034) | |
| AC-008 | TQ, TQM, CXL, CXLM, DT, DTM, DS, DSM | Seg "Đang tải": `role="status"` "Đang kiểm tra quyền kế toán…" (TQ/TQM) / "Đang tải…" + khung xương | Component dùng chung |
| AC-009 | TQ, TQM, CXL, CXLM, DT, DTM, DS, DSM | Card "Không có quyền truy cập" + "Chỉ Kế toán và SUPER_ADMIN được truy cập. IT là vai trò hỗ trợ kỹ thuật, không có quyền tài chính." + "Về Bảng điều khiển"; TQ ghi rõ lỗi mạng/5xx đi trạng thái "Lỗi" | Nguyên văn giữ |
| AC-012 | TQ, TQM | Ô `type="month"` "Kỳ tra cứu" (min 2000-01, max 2099-12, mặc định 2026-11) trên thanh công cụ; chi phối dải "Số liệu tổng hợp" (nhãn kỳ đổi theo) | Cùng giá trị với KT-HS |
| AC-014 | tất cả 8 | Thanh tab phụ › "Đối soát" → `Reconcile.dc.html` / `ReconcileMobile.dc.html`; CXL "Thêm" › "Ngân hàng & Đối soát" | |
| AC-015 | tất cả 8 | Thanh tab phụ › "Thiết lập" → `AccountingSettings.dc.html` | |
| AC-016 | tất cả 8 | Thanh tab phụ › "Dòng tiền" → `Cashflow.dc.html` / `CashflowMobile.dc.html` | |
| AC-017 | tất cả 8 | Thanh tab phụ › "Cần xử lý (n)" → `Worklist.dc.html` / `WorklistMobile.dc.html`; n tính từ dữ liệu mẫu (12 với SUPER_ADMIN) | |
| AC-018 | TQ, TQM | Tab "Tổng quan" là đích; khối "Tiền cấp" + chế độ "Co-founder" trong Tổng quan; CXL "Thêm" › "Theo dõi tiền cấp (Tổng quan)" | GỘP |
| AC-019 | TQ, TQM | Khối "Cần xử lý hôm nay" (TaskInbox) + "Số liệu tổng hợp"; "Thêm" › "Lập hồ sơ (mặc định Chi)" → `EntryWizard.dc.html`; "Thêm" › "Hồ sơ cần tra cứu / xử lý" → `Entries.dc.html` | Danh sách overview ở KT-HS (07b) |
| AC-024 | TQ, TQM, CXL, CXLM, DT, DTM, DS, DSM | Nút "Tải lại" riêng mỗi màn (TQ: `disabled` khi đang tải) | |
| AC-030 | TQ, TQM | Chân trang khiên (icon SVG + câu nguyên văn) + `?` C-02 | |
| AC-316 | TQ, CXL, DT, DS | Rail toàn cục: mục "Kế toán" `aria-current="page"` chỉ với ACCOUNTANT/SUPER_ADMIN (ẩn với ADMIN/IT) | SH-RAIL (01) |
| AC-317 | TQ, CXL, DT, DS | Header › nút "Tìm kiếm nhanh... Ctrl K" | SH-CMD (01) |
| AC-318 | TQM, CXLM, DTM, DSM | Thanh tab dưới: "Kế toán" `aria-current="page"` trên cả 4 màn con (khác exact-match hôm nay) `?` C-28 ghi ở phần Q | SH-TAB (01) |
| AC-319 | TQ, CXL, DT, DS | Header: eyebrow "Kế toán › Tổng quan / Cần xử lý / Dòng tiền / Đối soát · route", `<h1>` "Kế toán nội bộ" | |
| AC-010, AC-027, AC-028, AC-029 | — | hạ tầng — không vẽ (đã gom ở 07b §N); hiện gián tiếp: seg "Lỗi" của DT ghi 409/502, DS ghi 400 "Chọn khoảng ngày tối đa 366 ngày." | |

## B. Tổng quan: "Cần xử lý hôm nay" và "Số liệu tổng hợp" (§4.2) — KT-TQ / KT-CXL

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-031 | TQ, TQM, CXL, CXLM | TQ: `<h2>` "Cần xử lý hôm nay" + chip tổng + câu "Danh sách việc đang chờ bạn. Duyệt chỉ cho phép chi/thu; ghi nhận là xác nhận tiền đã chi/thu ngoài hệ thống. Hệ thống không chuyển tiền." + chú "tối đa 5 việc/nhóm, tổng chính xác, chỉ đọc, không tự làm mới"; CXL: các section nhóm với `.grpH` | GỘP: tóm tắt ở TQ, hàng đợi ở CXL |
| AC-032 | TQ, TQM | Nút "Hướng dẫn" (+ chip "Mới") → drawer/sheet "Hướng dẫn · Tổng quan tài chính" (`finance-home`): 3 bước, "Ghi chú cho vai trò" đổi theo switcher (câu ACCOUNTANT / SUPER_ADMIN), "Cần nhớ", chú khóa `fp_guide_v1:<username>:finance-home` + "không tự mở khi chặn localStorage" | |
| AC-033 | TQ, TQM, CXL, CXLM | Nút "Tải lại" (aria "Tải lại danh sách việc…") | |
| AC-034 | TQ, TQM, CXL, CXLM | Seg Đang tải: "Đang tải danh sách việc…"; seg Lỗi: banner `role="alert"` "Không tải được danh sách việc: … Các chức năng khác vẫn dùng được. Bấm “Tải lại” để thử lần nữa."; vai trò bị từ chối: câu "Bạn không có quyền xem danh sách việc tài chính, hoặc phiên đăng nhập đã hết hiệu lực…" (CXL); seg Trống: "Không có việc cần xử lý. Kiểm tra lúc 09:42." | 4 câu giữ |
| AC-035 | TQ, TQM, CXL, CXLM | Hàng nhóm: tiêu đề + chip tổng + "Bước tiếp theo do: <owner>" + nút "Xem tất cả (n)" → `Entries.dc.html` chỉ với nhóm `seeAll` (PAYMENT, SETTLEMENT, DEBT_DUE, REVIEW, RETURNED, DRAFT) | |
| AC-036 | TQ, TQM, CXL, CXLM | Dòng gợi ý nhóm (server text) sau owner | |
| AC-037 | CXL, CXLM | Hàng việc: tiêu đề + chip loại, đối tượng, số tiền ("Còn …" / "Còn giải trình …"), hạn ("Quá hạn dd/mm/yyyy" đỏ / "Hạn dd/mm/yyyy"), "Người lập: …" / "Người yêu cầu: …", "Mã: …", ngày, trạng thái, "Đang chờ …", thời gian tương đối, "Lý do: …" | TQ chỉ tóm tắt |
| AC-038 | TQ, TQM, CXL, CXLM | Nút theo nhãn server: ENTRY → `Entries.dc.html` ("Xem và duyệt", "Xem yêu cầu", "Sửa và gửi lại", "Ghi nhận", "Mở khoản nợ", "Quyết toán", "Tiếp tục"); BANK → `Reconcile.dc.html` "Khớp" + `?` "chưa deep-link dòng" (C-08); PAYROLL_ADJUSTMENT → nhóm không có nút `ĐANG HỎNG` + link "Xem điều chỉnh" → `PayrollAdjust.dc.html` `ĐỀ XUẤT` | CẦN LÀM RÕ |
| AC-039 | TQ, CXL | "Xem tất cả" → `Entries.dc.html` (chip tương ứng ở KT-HS); nhóm DEBT_DUE mang `?` C-15 | Logic không đổi |
| AC-040 | TQ, TQM | Dải "Số liệu tổng hợp" › "Thu ghi sổ trong kỳ" + chú "Tiền mặt + chuyển khoản"; "—" ở trạng thái Trống | |
| AC-041 | TQ, TQM | › "Chi ghi sổ trong kỳ" + chú "Đảo bút toán trừ vào chiều gốc" | |
| AC-042 | TQ, TQM | › "Phải thu đã duyệt · mọi kỳ" | |
| AC-043 | TQ, TQM | › "Phải trả đã duyệt · mọi kỳ" | |
| AC-044 | TQ, TQM | › "Ứng chưa quyết toán · mọi kỳ" | |
| AC-045 | TQ, TQM | Chú thích dưới dải, nguyên văn "Số ghi sổ sau điều chỉnh; không phải số dư ngân hàng, lợi nhuận hoặc báo cáo thuế. Quyết toán chi phí từ tiền ứng không tạo thêm một lần chi." | Bắt buộc giữ |

## C. Loại việc từ `GET /accounting/tasks` (§4.3) — KT-CXL (+ đếm ở KT-TQ)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-046 | TQ, TQM, CXL, CXLM | Nhóm "Hồ sơ chờ duyệt (do người khác lập)" · owner "Người duyệt (khác người lập)" · hint nguyên văn · "Xem và duyệt" → `Entries.dc.html`; TQ chế độ Co-founder: "Cần bạn duyệt" › "Bảng lương tháng 10 chờ duyệt" (giữ nội dung cũ) | |
| AC-047 | TQ, TQM, CXL, CXLM | Nhóm "Điều chỉnh sổ chờ duyệt" · owner "Người duyệt (khác người yêu cầu)" · hint · hàng có "Lý do:" · "Xem yêu cầu" | |
| AC-048 | TQ, TQM, CXL, CXLM | Nhóm "Điều chỉnh lương chờ duyệt" chỉ hiện khi switcher = SUPER_ADMIN (`roles:['SUPER_ADMIN']`); TQ › "Cần bạn duyệt" `THEO QUYỀN · SUPER_ADMIN` + hàng "Điều chỉnh phiếu lương · Trần Thị B (mẫu)"; nút "Xem điều chỉnh" → `PayrollAdjust.dc.html` `ĐỀ XUẤT`; chú "hôm nay không có nút" `?` C-05; vai trò ACCOUNTANT thấy card "không nhận nhóm này" | CẦN LÀM RÕ |
| AC-049 | TQ, TQM, CXL, CXLM | Nhóm "Điều chỉnh lương bạn đã gửi" · "Đang chờ SUPER_ADMIN" · không có nút → chữ "Không có nút · chỉ thông tin" `ĐANG HỎNG` (task không bấm được) | |
| AC-050 | CXL, CXLM | Nhóm "Bị trả lại, cần sửa" · "Sửa và gửi lại" · "Xem tất cả" → Entries (chip Nháp / bổ sung) · chỉ hiện khi "Chỉ việc của tôi" hoặc Tất cả | |
| AC-051 | TQ, TQM, CXL, CXLM | Nhóm "Chờ ghi nhận thu/chi" · owner "Người ghi nhận thu/chi" · "Ghi nhận" → Entries · "Xem tất cả" | |
| AC-052 | TQ, TQM, CXL, CXLM | Nhóm "Công nợ đến hạn hoặc quá hạn" · hàng "Quá hạn 30/10/2026" đỏ · "Mở khoản nợ" · "Xem tất cả" → chip Nợ quá hạn `?` C-15 | |
| AC-053 | TQ, TQM, CXL, CXLM | Nhóm "Tạm ứng tới hạn / cần giải trình" · "Còn giải trình 3.000.000 ₫" · "Quyết toán" · "Xem tất cả" | |
| AC-054 | TQ, TQM, CXL, CXLM | Nhóm "3. Sao kê chưa khớp (n)" · owner "Người đối soát" · hint nguyên văn "Dòng sao kê do bạn nhập chưa được ghép… Hệ thống không kết nối ngân hàng." + `?` C-08 · "Khớp" → `Reconcile.dc.html` `?` "chưa deep-link dòng" · chú "5 dòng mới nhất · không Xem tất cả · HELD/thử nghiệm không hiện · chưa lọc scope/verification" `?` C-30 | CẦN LÀM RÕ |
| AC-055 | TQ, TQM, CXL, CXLM | Nhóm "Bản nháp chưa gửi" · "Tiếp tục" → Entries · "Xem tất cả" | |

## D. Đối soát `/accounting/bank` (§4.12) — KT-DS

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-177 | DS, DSM | `<h1>` "Đối soát" + phụ đề "Tập trung khoản chưa khớp. Kiểm tra và hoàn tất ngay trên từng giao dịch. Ghép từng giao dịch…" | |
| AC-178 | DS, DSM | Ô `type="month"` "Kỳ sao kê" (mặc định 2026-11); đổi → thông báo "đặt from/to = đầu/cuối tháng; giá trị rỗng bị bỏ qua; trang về 1" | |
| AC-179 | DS, DSM | Popover/sheet "Bộ lọc nâng cao" có tiêu đề "Tìm đúng giao dịch" + liên kết "Hướng dẫn ↗" → `AccountingSettings.dc.html` (tab Hướng dẫn `#doi-soat`); DS "Thêm" cũng có liên kết | |
| AC-180 | DS, DSM | Bộ lọc nâng cao › "Từ ngày" (`type="date"`) + chú "from ≤ to, tối đa 366 ngày (400 nếu sai)" | |
| AC-181 | DS, DSM | › "Đến ngày (mặc định hôm nay)" | |
| AC-182 | DS, DSM | Nút "Hôm nay · Chưa khớp" → đặt tab Chưa khớp + thông báo "from = to = 03/11, các bộ lọc khác giữ nguyên" | |
| AC-183 | DS, DSM | Ô `type="search"` aria "Tìm mã, người nhận, nội dung hoặc số tiền", placeholder "Mã, người nhận, nội dung, số tiền"; lọc dữ liệu mẫu theo chuỗi; chú "300 ms, ≤ 120, chuỗi con hoặc đúng số tiền" | |
| AC-184 | DS, DSM | Bộ lọc nâng cao › "Số tài khoản (sao kê cũ)" aria "Lọc tài khoản ngân hàng" + `?` C-10 | CẦN LÀM RÕ |
| AC-185 | DS, DSM | Gộp thành dải tab trạng thái `.st-tab` (Chưa khớp mặc định / Đã khớp / Cần kiểm tra · đã đảo / Tất cả) — lọc dữ liệu mẫu; select "Trạng thái đối soát" còn giữ trong bộ lọc nâng cao | GỘP |
| AC-186 | DS, DSM | Select "Tài khoản" aria "Lọc theo tài khoản đã khai báo": Mọi tài khoản · ACB · VCB · "Quỹ tiền mặt (mẫu) · ngừng dùng"; lọc dữ liệu mẫu; chú "lỗi tải danh mục nên hiện thay vì nuốt im" | |
| AC-187 | DS, DSM | Bộ lọc nâng cao › "Chiều" (Tiền vào và ra / Chỉ tiền vào / Chỉ tiền ra) | |
| AC-188 | DS, DSM | › "Loại" ("Mọi loại" + 7 nhãn) | Cùng 7 nhãn với DT |
| AC-189 | DS, DSM | "Thêm" › "Xuất Excel · mọi trang (theo bộ lọc đang chọn, ≤ 10.000)" → `AccountingReports.dc.html` | Chính thức ở KT-BC (07b) |
| AC-190 | DS, DSM | Tab trạng thái "Tất cả" + số đếm | 5 số không đổi khi đổi tab (chú) |
| AC-191 | DS, DSM | Tab "Đã khớp" + số | |
| AC-192 | DS, DSM | Tab "Chưa khớp" + số (mặc định) | |
| AC-193 | DS, DSM | Tab "Cần kiểm tra · đã đảo" + số + `?` C-07; drawer dòng này có "Gỡ khớp" / "Khớp lại" `ĐỀ XUẤT` | CẦN LÀM RÕ |
| AC-194 | DS, DSM | Tab "Chưa phân loại" + số + liên kết "Cần xử lý" → `Worklist.dc.html` (đặt loại = UNCLASSIFIED + chưa khớp) | |
| AC-195 | DS, DSM | Dòng "Tổng theo bộ lọc · mọi trang: Thu … · Chi …. Đây là dữ liệu sao kê đã nhập." + `?` C-08 | |
| AC-196 | DS, DSM | Dòng "Nguồn dữ liệu: …" lấy theo trạng thái kết nối mẫu (SePay ACB đang hoạt động, VCB tạm dừng, ACB tính vào sổ công ty) + `?` C-08 ghi chữ cố định hôm nay | CẦN LÀM RÕ |
| AC-197 | DS, DSM | Seg "Lỗi": banner `role="alert"` chữ server "Chọn khoảng ngày tối đa 366 ngày." + gợi ý errorCatalog + chú "hôm nay in chữ thô"; banner `role="status"` xanh cho thông điệp trạng thái (phân loại, khớp, nhập) | AC-315 mở rộng |
| AC-198 | DS, DSM | Nút chính "Nhập sao kê" (header + trạng thái Trống) → drawer rộng / sheet "Nhập sao kê mới — Chọn tài khoản · Xem trước · Xác nhận" chứa AC-219…231; sau "Xác nhận nhập" đóng drawer + thông báo (reset trang + tải lại ghi ở chú) | |
| AC-199 | DS, DSM | Section "Giao dịch cần xử lý" + "50 dòng / trang" | |
| AC-200 | DS, DSM | "<n> giao dịch · Trang 1" | |
| AC-201 | DS, DSM | Nút "Trước" (disabled trang 1) | |
| AC-202 | DS, DSM | Nút "Sau" (disabled vì `hasMore=false` trong mẫu) | |
| AC-203 | DS, DSM | Thanh chọn nhiều hiện khi ≥ 1 checkbox: "Đã chọn n giao dịch" + select aria "Loại áp dụng cho các giao dịch đã chọn" (đủ 7 nhãn) + "Áp dụng" (khóa khi chưa chọn loại) + "Bỏ chọn"; thông báo "Đã phân loại n giao dịch là “…”… (hoặc "Không có thay đổi.")"; chú "≤ 100 id, tất cả hoặc không; đề xuất chỉ nhãn hợp chiều, xóa chọn khi đổi trang/bộ lọc" | |
| AC-204 | DS, DSM | DS: "Thêm" › "Phân loại là gì?" bật card chú giải nguyên văn; DSM: chữ trong sheet "Thêm" | |
| AC-205 | DS | Bảng 9 cột: checkbox (sr-only "Chọn"), Ngày · Tài khoản, Nội dung · Mã tham chiếu, Tiền vào, Tiền ra, [Số dư sau GD — bật ở "Thêm" › checkbox "Hiện cột Số dư sau GD"], Phân loại, Trạng thái đối soát, Thao tác (sr-only); "(tự sinh)" trên mã AUTO-…; không sort (chú). DSM: thẻ dòng | |
| AC-206 | DS, DSM | Checkbox hàng aria "Chọn giao dịch <ref>" chỉ trên dòng chưa khớp | |
| AC-207 | DS, DSM | Select hàng aria "Phân loại giao dịch <ref>" với "Chưa phân loại" + nhãn hợp chiều; `onChange` áp dụng ngay + thông báo; dòng đã khớp hiện chữ "Theo hồ sơ thu/chi" | GỘP với DT drawer |
| AC-208 | DS, DSM | Ô/chip trạng thái: "Cần kiểm tra: khoản đã đảo" (đỏ) / "Đã khớp · <title>" (xanh) / "Chưa khớp" (vàng) | |
| AC-209 | DS, DSM | Nút hàng "Khớp" (chỉ chưa khớp) → drawer "Ghép giao dịch <ref>"; dòng đã khớp có "Xem" | |
| AC-210 | DS, DSM | Seg "Trống": "Chưa có sao kê trong kỳ. Chọn file để bắt đầu." + nút "Nhập sao kê" / "Đồng bộ ngay" — tách khỏi trạng thái Lỗi | |
| AC-211 | DS, DSM | Drawer `role="dialog" aria-modal` "Ghép giao dịch <ref>" (gộp với dialog worklist AC-290): mô tả · số tiền · câu quy tắc nguyên văn "Chỉ hiện khoản chuyển khoản đã duyệt… số tiền giống nhau chưa đủ để khớp."; mục "Hồ sơ gợi ý" + mục "Tìm hồ sơ khác (mọi ngày)"; chú Esc/focus trap/trả focus | GỘP |
| AC-212 | DS, DSM | Mục "Tìm hồ sơ khác (mọi ngày)" › select aria "Khoản thu chi", option đầu "Chọn khoản đã ghi nhận · trang n", các option "<title> · <party> · <reference>" (client giữ cùng tiền + chiều) | GỘP |
| AC-213 | DS, DSM | Nút "Khoản chi trước" (khóa ở trang 1) / "Khoản chi sau" đổi `candPage` | GỘP |
| AC-214 | DS, DSM | Ô aria "Căn cứ đối soát", placeholder "Căn cứ: người nhận, mã lệnh chi, ngày..." (bắt buộc) | GỘP |
| AC-215 | DS, DSM | Checkbox nguyên văn "Tôi đã đối chiếu người nhận, tài khoản, nội dung, ngày và số tiền với sao kê ngân hàng." | GỘP |
| AC-216 | DS, DSM | Nút chính "Khớp" (DSM "Khớp với hồ sơ này") — bật khi tick + chọn ứng viên + có căn cứ; thành công: chuyển dòng sang Đã khớp, tự nhảy dòng chưa khớp tiếp theo, thông báo "Đã khớp; lịch sử được lưu. Không phát sinh thêm dòng tiền."; chú điều kiện server (SHARED, movement BANK, ACCOUNT_MISMATCH); "Gỡ khớp" `ĐỀ XUẤT` trong drawer dòng đã khớp + `?` C-07 | GỘP |
| AC-217 | DS, DSM | Nút "Đóng" (DS) / × (DSM); thêm "Để sau" (giữ từ bản cũ) | |
| AC-218 | DS | Drawer nhập › nút "Tải mẫu" `ĐANG HỎNG · mã chết template()` (ý định tải mẫu, không hoạt động) | AC-H01 |

## E. Bộ nhập sao kê (§4.13, trong drawer AC-198) — KT-DS

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-219 | DS, DSM | Chữ giới thiệu nguyên văn "Sao kê do bạn nhập, hệ thống không kết nối ngân hàng. Nhập sao kê chỉ lưu các dòng giao dịch…" + `?` C-08 | |
| AC-220 | DS, DSM | Seg "Trống": khối "Chưa có tài khoản ngân hàng nào được khai báo." + liên kết "Mở “Tài khoản & quỹ”" → `AccountingSettings.dc.html`; chú "hôm nay trả null khi đang tải" `ĐANG HỎNG` → đề xuất trạng thái "Đang tải danh mục…" | |
| AC-221 | DS, DSM | Select "Tài khoản của sao kê" ("Chọn tài khoản…", "<name> · …<last4>"), ACB chọn sẵn (mô phỏng tự chọn khi chỉ có 1); đổi → bỏ lưới/xem trước (state); hint nguyên văn | |
| AC-222 | DS, DSM | `<input type="file" accept=".xlsx,.csv">` aria "Chọn tệp sao kê", khóa khi chưa chọn tài khoản; chú mọi quy tắc (≤ 5 MB, SHA-256 `crypto.subtle` cần HTTPS `?` C-16, sheet đầu, cấm công thức/liên kết, không .xls, chọn lại cùng tệp); nút "Giả lập chọn tệp" để bản mẫu đi tiếp | |
| AC-223 | DS, DSM | Fieldset "Bước 1 · Kiểm tra cột đã nhận": select "Hàng tiêu đề" + 8 select cột (Ngày giao dịch, Nội dung, Mã tham chiếu, Tiền ra (ghi nợ), Tiền vào (ghi có), Số tiền (một cột), Chiều (vào/ra), Số dư sau giao dịch; mỗi cái có "— không có —"); câu "Đã tự nhận các cột theo tên tiêu đề…" + "Định dạng sao kê ACB thật chưa được xác minh…"; cảnh báo "Cần ít nhất cột ngày và cột tiền…" + câu số tiền âm/dương | |
| AC-224 | DS, DSM | Chú "ánh xạ nhớ theo tài khoản `acct-stmt-map:<accountId>` (theo text tiêu đề, khôi phục khi ≥ 2 cột)" + `?` C-17 | Logic không đổi |
| AC-225 | DS, DSM | Fieldset "Bước 2 · Xem trước và kiểm tra lỗi": dòng `role="status" aria-live="polite"` "8 dòng giao dịch · bỏ qua 2 dòng trống/tổng · 1 dòng có lỗi · mới 3 · đã có 2 · xung đột 1"; "Tệp này đã được nhập lúc … (6 dòng mới). Nhập lại không tạo trùng."; cảnh báo "Số dư sau giao dịch không liền mạch ở 1 chỗ (ví dụ dòng 7)…" | |
| AC-226 | DS, DSM | Bảng xem trước 8 cột (Dòng, Ngày, Nội dung, Tiền vào, Tiền ra, Số dư sau GD, Mã tham chiếu, Kết quả), lỗi lên đầu, kết quả "Sẽ nhập / Đã có · bỏ qua / Xung đột / Lỗi / …" + thông điệp; chú "Chỉ hiện 300 dòng đầu (lỗi hiện trước)…" | DSM: thẻ dòng |
| AC-227 | DS, DSM | Chú "Dry-run tự động sau 250 ms, chunk 500 dòng, không ghi gì" | Logic không đổi |
| AC-228 | DS, DSM | Nút chính "Xác nhận nhập 3 dòng mới" — khóa trong mẫu vì có dòng xung đột/lỗi (điều kiện bật giữ); khi bật → thông báo "Đã nhập n dòng mới, bỏ qua k dòng đã có. Chưa tạo khoản thu/chi nào và chưa đối soát dòng nào."; chú all-or-nothing/chunk, STATEMENT_INVALID, "Nhập lại cùng tệp là an toàn…" | |
| AC-229 | DS, DSM | Nút "Hủy" → bỏ lưới và xem trước (state `impFile=false`) | |
| AC-230 | DS, DSM | Chữ cạnh nút: "Có dòng xung đột/lỗi, chưa nhập được." (+ liệt kê 2 câu còn lại ở DS) | |
| AC-231 | DS, DSM | `<details>` "Các lần nhập gần đây của tài khoản này (2)" với dòng `<datetime> · <file hoặc (không tên)> · <n> mới / <k> bỏ qua · <người>`; chú "tối đa 20, ẩn khi trống" | |

## F. Dòng tiền `/accounting/cashflow` (§4.16, §4.15 phần KT-DT, §4.21) — KT-DT

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-259 | DT, DTM | Khối "Trạng thái đồng bộ ngân hàng": thẻ rút gọn mỗi kết nối (tên · môi trường Thật/Thử nghiệm · chip trạng thái · "Nhà cung cấp: … · Cập nhật gần nhất: … · Trạng thái đồng bộ: …" · " · Giao dịch riêng tư được giữ kín" · cảnh báo TOKEN_WARNING) + liên kết quản trị → `AccountingSettings.dc.html` | GỘP; đầy đủ ở KT-TL (07b) |
| AC-261 | DT, DTM | Nút "Đồng bộ ngay" ở header (aria "ACB kế toán (polling, đang hoạt động)") + trên thẻ kết nối đủ điều kiện; bấm → chip "Đang đồng bộ ngân hàng…" + thông báo 409/502; VCB (PAUSED) không có nút + chú "không bù kỳ tạm dừng" `THEO QUYỀN · SUPER_ADMIN bật lại ở Thiết lập` | Cả hai vai trò |
| AC-269 | DT, DTM | `<h1>` "Dòng tiền" + phụ đề theo `anyLive` ("Có ít nhất một tài khoản đồng bộ trực tiếp đã được xác minh." / seg Trống: "Chưa có kết nối ngân hàng nào được xác minh. Số liệu bên dưới chỉ gồm giao dịch bạn nhập từ sao kê.") + liên kết "Ngân hàng & Đối soát", "Tài khoản & quỹ" | |
| AC-270 | DT, DTM | Chú "Tự làm mới 30 s khi tab hiện (4 lời gọi)"; chip "Đã đồng bộ 09:42 · tự làm mới 30 s" | Logic không đổi; C-23 |
| AC-271 | DT, DTM | Khối "Trạng thái đồng bộ ngân hàng" (chỉ đọc) + câu rỗng "Chưa có kết nối nào. Giao dịch hiện chỉ đến từ sao kê nhập tay." (seg Trống) | GỘP với AC-307 |
| AC-272 | DT, DTM | "Thêm" › checkbox "Xem dữ liệu thử nghiệm / chưa xác minh (không phải dữ liệu thật)" → banner vàng `role="status"` nguyên văn "Đang xem dữ liệu THỬ NGHIỆM hoặc chưa xác minh…"; bảng đổi sang dòng TEST-0001, số liệu đổi | AC-H11 |
| AC-273 | DT, DTM | Dải "Số liệu kỳ này" › "Tiền vào trong kỳ" + chú "Kỳ luôn là tháng hiện tại (UTC+7) — không có bộ chọn kỳ" `?` C-11 | |
| AC-274 | DT, DTM | › "Tiền ra trong kỳ" | |
| AC-275 | DT, DTM | › "Tiền đã cấp cho kế toán (đã xác nhận)" + "1 khoản còn chờ xác minh (2.000.000 ₫)" | GỘP với TQ "Đã cấp" |
| AC-276 | DT, DTM | › "Các khoản chi đã xác minh" + "3 giao dịch đã phân loại chi phí hoặc đã đối soát"; seg Trống: "Chưa tính" + "Chưa có tài khoản nào được khai báo tính vào sổ công ty" | GỘP với TQ "Đã chi" |
| AC-277 | DT, DTM | › "Còn chưa quyết toán" + chú "= đã cấp − đã chi, chỉ khi có tài khoản tính vào sổ công ty; khác 'Chưa quyết toán' ở Tổng quan" | |
| AC-278 | DT, DTM | › thẻ liên kết "Giao dịch chưa phân loại" → `Worklist.dc.html`, "Giao dịch chưa khớp" → `Reconcile.dc.html` (+ chú không đếm tiền cấp/tạm ứng/mua hàng) | |
| AC-279 | DT, DTM | Khối "Số dư: ngân hàng và sổ là hai việc khác nhau": amber `bookBalance.reason` ("Số dư theo sổ không tính ở đây…" → Báo cáo); bảng Tài khoản / Số dư ngân hàng (theo giao dịch mới nhất có báo số dư) / Tiền vào / Tiền ra với ô "Ngân hàng chưa báo số dư", "Không hiển thị: tài khoản giữ kín giao dịch riêng tư", "<money> · <ago> · dữ liệu thử nghiệm"; seg Trống: "Chưa có giao dịch nào trong kỳ." | AC-R17 |
| AC-280 | DT, DTM | Khối "Chênh lệch và giao dịch thiếu": amber `difference.reason` + 4 gạch (đứt chuỗi số dư, dòng chưa xác minh, sự kiện thử nghiệm bị loại, "n giao dịch chưa khớp, m chưa phân loại: đây là việc duy nhất cần kế toán xử lý…") | |
| AC-281 | DT, DTM | Khối "Đề xuất ghép tiền cấp (cần bạn xác nhận)" + checkbox "Hiện cả gợi ý yếu (chỉ trùng số tiền và thời gian)" (cũng trong "Thêm") + thẻ cặp (số tiền · chip "Bằng chứng chắc chắn" / "Gợi ý yếu: cần tự kiểm chứng" · "Chuyển đi: <acct> (nội dung được giữ kín) · Nhận: …" · "Bằng chứng: …") + câu "1 giao dịch tiền ra đã gắn nhãn tiền cấp nhưng chưa có chân nhận." + rỗng "Chưa có cặp giao dịch nào để đề xuất."; CXL › Sai lệch › hàng "Tiền cấp cần xác nhận" → DT | GỘP |
| AC-282 | DT, DTM | Nút "Xem và xác nhận" → drawer/sheet "Xác nhận đây là cùng một lần chuyển tiền cấp": "<money>: <out> → <in>", checkbox ack yếu (chỉ cặp WEAK) nguyên văn, ô "Ghi căn cứ" aria "Căn cứ" placeholder "Ví dụ: co-founder xác nhận đã chuyển cấp quỹ", checkbox nguyên văn "Tôi đã kiểm tra hai giao dịch là cùng một lần chuyển…", "Xác nhận" (bật khi tick + căn cứ + (yếu ⇒ ack)) / "Đóng"; thành công → thông báo "Đã xác nhận tiền cấp. Đây không phải doanh thu hay chi phí, và chưa tạo khoản thu/chi nào." | |
| AC-283 | DT, DTM | Khối "Tiền cấp đã ghi nhận": hàng "10.000.000 ₫ · Quỹ co-founder → ACB · đã xác nhận 01/11/2026" và "2.000.000 ₫ · chưa có chân chuyển đi → VCB · chờ xác minh chân còn lại"; rỗng "Chưa có khoản tiền cấp nào."; seg lọc bảng "Tiền cấp" / "Chuyển nội bộ" | |
| AC-325 | DT, DTM | Hàng tiền cấp chờ xác minh + drawer dòng FUNDING › nút "Gắn chân còn lại" `ĐỀ XUẤT` → drawer "Gắn chân còn lại cho chuyển tiền cấp" (select giao dịch tiền ra cùng số tiền + lý do) | CHƯA CÓ UI; CXL/CXLM cũng có nút trong drawer tiền cấp |
| AC-326 | DT, DTM | Nút "Gỡ ghép tiền cấp" `ĐỀ XUẤT` trên hàng "Tiền cấp đã ghi nhận" và trong drawer dòng FUNDING → drawer "Gỡ ghép tiền cấp" (lý do bắt buộc; chú audit BANK_FUNDING_REJECT, nhãn giữ, cả ACCOUNTANT) | CHƯA CÓ UI; CXL/CXLM cũng có |
| AC-331 | DT, DTM, CXL, CXLM | Drawer giao dịch › Phân loại › ô "Ghi chú phân loại (tùy chọn, ≤ 500)" `ĐỀ XUẤT` | CHƯA CÓ UI |
| AC-329, AC-330 | DT, DTM | Chú trong khối Trạng thái đồng bộ "polling 30–60 s/kết nối, worker inbox mỗi phút"; dòng "Lần cập nhật thành công gần nhất của kết nối cũ nhất: 1 ngày trước" | Nền — không vẽ thêm |
| AC-328 | DS | Chú cuối drawer nhập "Đường nhập legacy 5 cột (không accountId) chỉ còn ở server" | Không có UI (AC-H02) |

## G. Việc với sao kê `/accounting/worklist` (§4.17) — KT-CXL (+ KT-DT drawer)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-284 | CXL, CXLM | `<h1>` "Cần xử lý" + câu nguyên văn "Chỉ hiện giao dịch thật, đã xác minh và được chủ tài khoản cho phép chia sẻ. Hệ thống không tự tạo hồ sơ: bạn chọn loại rồi bấm tạo hoặc khớp." + "Tải lại"; "Thêm" › "Ngân hàng & Đối soát", "Theo dõi tiền cấp (Tổng quan)"; chú HELD/thử nghiệm/chưa xác minh không có | AC-M05 |
| AC-285 | CXL, CXLM | Section "1. Giao dịch ngân hàng chưa phân loại (n)" + hint nguyên văn + rỗng "Không còn giao dịch chưa phân loại." + chân "Hiện n giao dịch cũ nhất; còn 0 giao dịch nữa."; thẻ dòng: ±tiền (xanh/đỏ), ngày, tài khoản, mã (+ "(tự sinh)"), nội dung, chữ 4 bước, cảnh báo vàng | |
| AC-286 | CXL, CXLM, DT, DTM | Drawer/sheet "Giao dịch <ref>" › fieldset "Loại giao dịch": nút nhãn hợp chiều (IN: Tiền co-founder cấp / Doanh thu / Chuyển nội bộ; OUT: Chi phí / Mua hàng / Tạm ứng / Chuyển nội bộ; không có "Chưa phân loại") + dòng ý nghĩa + nút "Phân loại" (khóa khi chưa đổi) → thông báo "Đã phân loại “<label>”…"; dòng chuyển sang nhóm 2 / thẻ Tiền cấp / Chuyển nội bộ | GỘP: cùng API ở DS/DT |
| AC-287 | CXL, CXLM | Section "2. Đã phân loại, chưa ghi sổ (n)" + hint nguyên văn "Tạo hồ sơ thu/chi ngay từ giao dịch này (một bước, không cần người duyệt)…" + rỗng "Không còn giao dịch nào chờ ghi sổ." + chữ `actionFor().text` trên hàng | |
| AC-288 | CXL, CXLM, DT, DTM | Hàng nhóm 2 › "Ghi nhận" `ĐANG HỎNG`; drawer › fieldset "Ghi sổ" › "Tạo hồ sơ từ giao dịch" (DT: "Ghi nhận thành hồ sơ") `ĐANG HỎNG`, `disabled` khi tài khoản không COMPANY; chú tài liệu 30 (`approvedBy = createdBy` vi phạm `AccountingEntry_check`) | ĐANG HỎNG (C-01) |
| AC-289 | CXL, CXLM, DT, DTM | `<form aria-label="Tạo hồ sơ từ giao dịch">` "Tạo hồ sơ <label>: ±<money> (<ref>)": Nội dung (≤ 200, prefill), Mục đích / nhóm, select Đối tượng (Không có đối tượng / 50 đối tác / Nhập tên khác…), Tên đối tượng (tạm ứng bắt buộc), Ghi chú (≤ 2000), OUT: Lý do chưa có chứng từ (≤ 500, mặc định server), `<details>` mã từ chối (ALREADY_RECONCILED … ACCOUNT_MISMATCH, replay), "Hủy" / "Tạo hồ sơ và ghi sổ" `ĐANG HỎNG`; submit → dòng rời hàng đợi + thông báo "Đã tạo hồ sơ và ghi sổ. Giao dịch đã được đối soát với hồ sơ này." | ĐANG HỎNG |
| AC-290 | CXL, CXLM, DT, DTM, DS, DSM | Nút "Khớp với hồ sơ có sẵn" (hàng + drawer) → `Reconcile.dc.html` / `ReconcileMobile.dc.html` — drawer "Khớp" gộp (mục "Hồ sơ gợi ý" ±10 ngày có lý do ≤ 10 + rỗng nguyên văn "Chưa có hồ sơ nào cùng số tiền, cùng chiều… trong ±10 ngày…") | GỘP; `?` C-07 |
| AC-291 | CXL, CXLM, DT, DTM | Drawer › "Phân loại lại (về chưa phân loại)" (DT: "Đưa về chưa phân loại") → thông báo "Đã đưa về chưa phân loại." | |
| AC-292 | CXL, CXLM, DT, DTM | CXL: thẻ "Tiền co-founder cấp (n)" ("Không phải thu, không phải chi phí. Tổng đã cấp: 10.000.000 ₫.") và "Chuyển nội bộ (n)" ("Giữa các nơi giữ tiền của công ty, không vào thu/chi.") liệt kê `+<money> · date · account`, chỉ đọc, nút "Mở" `ĐỀ XUẤT` (C-26) mở drawer chỉ đọc "không tạo hồ sơ (NOT_POSTABLE)"; DT: seg lọc "Tiền cấp" / "Chuyển nội bộ", drawer chỉ đọc | AC-M02 |
| AC-293 | CXL, CXLM, DT, DTM | Chữ 4 bước "<Đã xác minh với nhà cung cấp \| Nhập từ sao kê \| Chưa xác minh> · <loại> · <Chưa đối soát \| Đã đối soát với hồ sơ> · <Chưa ghi sổ \| Đã ghi sổ \| Hồ sơ đã bị đảo \| Không ghi sổ>" — DT cột "Bước" tính từ trạng thái thật của dòng (đề xuất truyền `movementId`) | |
| AC-294 | CXL, CXLM, DT, DTM | Cảnh báo vàng nguyên văn "Tài khoản này chưa được SUPER_ADMIN xác định là tính vào sổ công ty…" trên hàng/drawer dòng VCB dự án (mẫu); nút tạo hồ sơ `disabled` | |
| AC-295 | CXL, CXLM | Section "Hồ sơ chuyển khoản chưa thấy trên ngân hàng (1)" + câu "…quá 3 ngày…" + hàng "<title> · <party> · ±<money> · <date>" + chú "hàng không bấm được" `?` C-26 + "Mở hồ sơ" `ĐỀ XUẤT` → `Entries.dc.html`; TQ đếm trong "Cần xử lý hôm nay" | |

## H. Tiền cấp / co-founder (§4.18) — phần KT-TQ / KT-DT

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-296 | TQ, TQM | Dòng phụ dưới `<h1>` "Chỉ gồm giao dịch thật, đã xác minh và được chủ tài khoản cho phép chia sẻ. Giao dịch giữ kín và dữ liệu thử nghiệm không có trong đây." + `?` C-12; "Thêm" / liên kết → Worklist, Cashflow; ACCOUNTANT vẫn xem khối "Tiền cấp" | |
| AC-297 | TQ, TQM | Chú "Khoảng: Từ trước đến nay (mặc định) · đổi khoảng và xem bảng số ở Báo cáo" → `AccountingReports.dc.html`; "Thêm" › "Đổi khoảng thời gian tiền cấp" | Select ở KT-BC (07b) |
| AC-298 | TQ, TQM | Chú "tự làm mới 30 s khi tab hiện" + chip "Đã đồng bộ 09:42 · tự làm mới 30 s" | Logic không đổi |
| AC-299 | TQ, TQM | Ô "Đã cấp" 10.000.000 ₫ + "1 khoản tiền vào được xác nhận là tiền co-founder cấp. Không phải doanh thu." + amber "Đang chờ xác minh thêm: 2.000.000 ₫" | |
| AC-300 | TQ, TQM | Ô "Đã chi" 4.600.000 ₫ "Chi phí và mua hàng đã giải trình (3 khoản)" + 3 dòng phụ "Tạm ứng, chưa là chi phí", "Tiền ra chưa phân loại", "Tổng tiền ra khỏi tài khoản công ty"; seg Trống: amber "Chưa tính được: chưa có tài khoản nào được SUPER_ADMIN xác định là tính vào sổ công ty." | |
| AC-301 | TQ, TQM | Ô "Đã cấp" › dòng phụ "Còn lại trong tài khoản: 1.170.000 ₫ — đã cấp trừ mọi khoản tiền ra; khác với 'chưa quyết toán'" (TQM: hàng riêng) | GỘP |
| AC-302 | TQ, TQM | Ô "Chưa quyết toán" 5.400.000 ₫ + chữ; chế độ Co-founder: bảng "Vì sao chưa quyết toán là 5.400.000 ₫" (Còn lại / Tạm ứng (trong đó chưa ghi sổ) / Tiền ra chưa phân loại / Khác (ví dụ tiền hoàn ứng)) | Gạch giải thích cũng ở KT-BC |
| AC-305 | TQ, TQM | "Cần xử lý hôm nay" › hàng "Giao dịch ngân hàng chưa phân loại (2)" + nút chính "Phân loại" → `Worklist.dc.html` / `WorklistMobile.dc.html` | GỘP |
| AC-306 | TQ, TQM, CXL, CXLM | Card "Sai lệch cần xử lý": hàng `<chip mã tông màu> <count (money)>: <message>` + liên kết; CXL liệt kê đủ 7 mã (OUT_UNCLASSIFIED_OLD, RECORD_NOT_ON_BANK, CLASSIFIED_NOT_BOOKED, FUNDING_PENDING, BALANCE_GAP, PROVIDER_CONFLICT, UNVERIFIED_LINES); tông đỏ cho 5 mã lỗi | GỘP |
| AC-307 | DT, DTM | Khối "Trạng thái đồng bộ ngân hàng": câu tươi mới theo kết nối cũ nhất ("Lần cập nhật thành công gần nhất của kết nối cũ nhất: 1 ngày trước (VCB tạm dừng kéo cả bức tranh thành cũ)"), seg Trống: "Chưa có kết nối ngân hàng nào đang chạy: số liệu chỉ từ sao kê bạn nhập."; hàng/kết nối "<account> (Thật\|Thử nghiệm): cập nhật <ago> · <status>" | GỘP; AC-R16 |
| AC-309 | TQ, TQM | Khối "Số dư theo sổ và số dư ngân hàng báo" (chỉ khi đủ dữ liệu): bảng tài khoản COMPANY với "Số dư theo sổ" (số hoặc amber "Chưa tính được: NO_OPENING · LINES_NOT_BOOKED"), "Số dư ngân hàng báo" ("Ngân hàng chưa báo số dư" / "Không hiển thị (tài khoản giữ kín giao dịch riêng tư)"), "Chênh lệch chỉ tính khi cả hai số có"; seg Trống: "Chưa có tài khoản nào được xác định là tính vào sổ công ty."; liên kết chi tiết → Báo cáo | Chính thức ở KT-BC (07b) |

## I. Hệ hướng dẫn, điều hướng (§4.19)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-314 | TQ, TQM | Nút "Hướng dẫn" + chip "Mới" → GuidePanel topic `finance-home` (AC-032); chú "cùng cơ chế cho `entry-list` / `entry-detail` ở Hồ sơ" | KT-HS ở 07b |
| AC-315 | DS, DSM, DT, DTM | Banner lỗi có "Gợi ý sửa (errorCatalog)" trên DS (hôm nay in chữ thô — chú) và DT | Mở rộng sang KT-DS |

## J. Quy tắc, bất biến, mục ẩn — hạ tầng của bốn màn (§11, §10)

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| AC-R03, AC-R20 | CXL, CXLM | hạ tầng — không vẽ; hiện gián tiếp: số tiền hàng việc "Còn 1.200.000 ₫" (APPROVED thường) / "Còn giải trình 3.000.000 ₫" (tạm ứng) | |
| AC-R10 | TQ, TQM, CXL, CXLM | hạ tầng — không vẽ; "Xem tất cả" chỉ ở nhóm có ánh xạ (REVIEW/PAYMENT/SETTLEMENT/DEBT_DUE/RETURNED/DRAFT) | |
| AC-R12 | DS, DSM | hạ tầng — không vẽ; chú chunk 500 / xem trước 300 / dấu âm-dương trong drawer nhập | |
| AC-R13 | CXL, CXLM, DT, DTM, DS, DSM | hạ tầng — không vẽ; nhãn theo chiều (`LABELS.IN` / `LABELS.OUT`) ở mọi select/nút phân loại; chỉ 4 loại postable vào nhóm "Đã phân loại, chưa ghi sổ" | |
| AC-R14 | DS, DSM | hạ tầng — không vẽ; chú "client chỉ giữ cùng số tiền + chiều" ở mục "Tìm hồ sơ khác" | |
| AC-R15 | DT, DTM | hạ tầng — không vẽ; chip "Đồng bộ trực tiếp (đã xác minh, đã cấp quyền, LIVE, không lỗi)" chỉ trên ACB | KT-TL ở 07b |
| AC-R16 | DT, DTM | hạ tầng — không vẽ; câu "kết nối cũ nhất" (AC-307) + "Cập nhật gần nhất" = lần pass thành công | |
| AC-R17 | DT, DTM, TQ, TQM | hạ tầng — không vẽ; tiêu đề "Số dư: ngân hàng và sổ là hai việc khác nhau", "Chênh lệch chỉ khi cả hai số có" | |
| AC-R18 | tất cả 8 | hạ tầng — không vẽ; câu "Hệ thống không chuyển tiền", "Không phát sinh thêm dòng tiền", phụ đề `anyLive` | |
| AC-R21 | tất cả 8 | hạ tầng — không vẽ; hằng số ghi bằng chữ (300 ms tìm, 30 s làm mới, 250 ms dry-run) | |
| AC-M01 | DT, DTM, CXL, CXLM | hạ tầng — không vẽ; chú "Một hồ sơ cho mỗi dòng sao kê, mãi mãi… `replay:true`" trong fieldset Ghi sổ / form | |
| AC-M02 | DT, DTM, CXL, CXLM, DS, DSM | hạ tầng — không vẽ; drawer dòng FUNDING/INTERNAL_TRANSFER "Chỉ đọc… NOT_POSTABLE, không có nút tạo"; DS drawer amber cho dòng tiền cấp | |
| AC-M03 | tất cả 8 | hạ tầng — không vẽ; chú "dòng giữ kín (HELD) vô hình", ô "Dòng giữ kín — không hiển thị" (DT), "Không hiển thị: tài khoản giữ kín…" (số dư), cặp tiền cấp "nội dung được giữ kín" chỉ khi STRONG | |
| AC-M05 | DT, DTM, CXL, CXLM | hạ tầng — không vẽ; nút tạo hồ sơ `disabled` khi tài khoản không COMPANY + cảnh báo AC-294 + chú điều kiện SHARED/REAL/VERIFIED | |
| AC-M06 | DT, DTM | hạ tầng — không vẽ; công tắc thử nghiệm tách dữ liệu (dòng TEST-0001, kết nối "Mô phỏng (mẫu) · Thử nghiệm", banner) | |
| AC-M07 | DT, DTM | hạ tầng — không vẽ; chú trạng thái Trống "sự kiện ngân hàng không bao giờ tự ghi sổ" | |
| AC-M08 | DS, DSM | hạ tầng — không vẽ; chú dưới nút "Khớp": không tạo dòng tiền, ACCOUNT_MISMATCH | |
| AC-H01 | DS | Nút "Tải mẫu" `ĐANG HỎNG · mã chết template()` trong drawer nhập (xem AC-218) | ĐANG HỎNG |
| AC-H02 | DS | hạ tầng — không vẽ; chú "đường nhập legacy chỉ còn ở server" (AC-328) | |
| AC-H11 | DT, DTM | "Thêm" › công tắc "Xem dữ liệu thử nghiệm / chưa xác minh…" + banner (AC-272) | |
| AC-H13 | CXL, CXLM | hạ tầng — không vẽ; hai nhóm điều chỉnh lương chỉ hiện khi có dữ liệu (bỏ qua im lặng khi thiếu bảng) | |
| AC-H16 | tất cả 8 | Bố cục khung chung: drawer `aside.panel` (desktop) / `section.sheet` (mobile), rail + thanh tab phụ; bảng rộng trong hộp `overflow-x:auto` | ĐỔI CHỖ |

## K. CẦN LÀM RÕ có vị trí trong KT-TQ / KT-CXL / KT-DT / KT-DS

| ID | Artboard | Vị trí / điều khiển trong artboard | Ghi chú |
|---|---|---|---|
| C-01 | CXL, CXLM, DT, DTM, DS, DSM | "Tạo hồ sơ từ giao dịch" / "Ghi nhận thành hồ sơ" / "Tạo hồ sơ và ghi sổ" / "Tạo hồ sơ mới" (DS) mang `ĐANG HỎNG` + khối giải thích `AccountingEntry_check` (tài liệu 30) | Chặn deploy M2; KT-HS ở 07b |
| C-05 | TQ, TQM, CXL, CXLM | Nhóm điều chỉnh lương: `ĐANG HỎNG` (không bấm được hôm nay) + "Xem điều chỉnh" → `PayrollAdjust.dc.html` `ĐỀ XUẤT` + `?` C-05 | |
| C-07 | DS, DSM, DT, DTM, CXL, CXLM | `?` tại tab "Cần kiểm tra · đã đảo", mục "Tìm hồ sơ khác (mọi ngày)", chú dòng đã khớp; "Gỡ khớp" / "Khớp lại" `ĐỀ XUẤT` trong drawer dòng đã khớp (DS, DT) | Hai luật gợi ý vẽ cạnh nhau trong một drawer |
| C-08 | TQ, TQM, CXL, CXLM, DS, DSM | `?` tại nút "Khớp" của nhóm Sao kê chưa khớp (không deep-link dòng), dòng nguồn dữ liệu DS (AC-196), câu "đã nhập" (AC-195), câu "không kết nối ngân hàng" (AC-054, AC-219) | |
| C-10 | DS, DSM | `?` tại ô "Số tài khoản (sao kê cũ)" | Excel ở KT-BC (07b) |
| C-11 | DT, DTM | `?` tại chú "không có bộ chọn kỳ dù API hỗ trợ" trên dải số | |
| C-12 | TQ, TQM | `?` tại dòng phụ "Chỉ gồm giao dịch thật…" (ACCOUNTANT xem được khối Tiền cấp) | KT-BC ở 07b |
| C-15 | TQ, TQM, CXL, CXLM | `?` tại nhóm "Công nợ đến hạn hoặc quá hạn" (→ chip Nợ quá hạn định nghĩa khác) | |
| C-16 | DS, DSM | `?` tại chú `crypto.subtle` cần HTTPS cạnh ô tệp | |
| C-17 | DS, DSM | `?` tại chú ánh xạ cột nhớ theo máy | TQ GuidePanel: chú localStorage không gắn `?` (07b đã gắn ở TL) |
| C-23 | DT, DTM, TQ, TQM | Chú "tự làm mới 30 s (4 lời gọi)" — không có limiter, ghi ở phần P | |
| C-26 | CXL, CXLM, DT, DTM | `?` tại hàng "Hồ sơ chuyển khoản chưa thấy trên ngân hàng" + "Mở hồ sơ" `ĐỀ XUẤT`; nút "Mở" `ĐỀ XUẤT` trên thẻ Tiền cấp / Chuyển nội bộ mở drawer chỉ đọc | |
| C-28 | TQM, CXLM, DTM, DSM | Thanh tab dưới: "Kế toán" active trên mọi màn con (quy tắc prefix như rail) — khác exact-match hôm nay; ghi ở phần P | SH-TAB (01) |
| C-30 | CXL, CXLM | `?` tại chú nhóm "Sao kê chưa khớp" ("chưa lọc scope/verification như hàng đợi giao dịch") | |

## P. Quyết định thiết kế / giả định

- **Bộ dữ liệu mẫu thống nhất** cho 8 artboard (kỳ 11/2026, tài khoản "ACB kế toán (mẫu) · …1234" tính vào sổ công ty, "VCB dự án (mẫu) · …5678" chưa xác định cách tính vào sổ + kết nối tạm dừng + giữ kín, "Quỹ tiền mặt (mẫu)" ngừng dùng, kết nối "Mô phỏng (mẫu)" thử nghiệm): 9 dòng sao kê MAU-0001…0008/0101 + AUTO-5f2a (tự sinh) + MAU-0010 (chuyển nội bộ 25/10) + TEST-0001 (thử nghiệm). Tiền vào 17.600.000 ₫ (ACB 15.600.000 + VCB 2.000.000), tiền ra 8.830.000 ₫; đã cấp 10.000.000 (chờ xác minh 2.000.000), đã chi 4.600.000 (3 khoản), tạm ứng 3.000.000, chưa phân loại 1.230.000 (2 dòng), còn lại 1.170.000, chưa quyết toán 5.400.000. Số cũ của `Main.dc.html` (2.070.000 / 5.850.000) đổi để bảng "Vì sao" cộng đúng.
- **KT-TQ giữ nguyên nội dung cũ** (seg "Kế toán / Co-founder", "Cần xử lý hôm nay", 3 ô tiền cấp, bảng "Vì sao"), bổ sung: dải "Số liệu tổng hợp" + chú thích AC-045, khối "Số dư theo sổ…" (AC-309, chỉ khi đủ dữ liệu), "Sai lệch", GuidePanel, Kỳ tra cứu, chân trang khiên, trạng thái. "Cần bạn duyệt" chỉ với SUPER_ADMIN (role switcher) và ở chế độ Co-founder; ACCOUNTANT ở chế độ Co-founder thấy card giải thích.
- **KT-CXL** gộp 3 nguồn: hàng đợi giao dịch (BankWorklist: nhóm 1/2, Tiền cấp, Chuyển nội bộ, Hồ sơ chưa thấy trên ngân hàng), nhóm việc từ `/accounting/tasks` (TaskInbox, 10 nhóm; nhóm lương chỉ SUPER_ADMIN; "Chỉ việc của tôi" lọc nhóm người lập/người yêu cầu), "Sai lệch" (co-founder). Lọc nhanh Tất cả / Giao dịch ngân hàng / Hồ sơ / Lương + popover "Bộ lọc" (tài khoản, chiều, loại, hạn). Drawer xử lý tại chỗ: phân loại (nhãn theo chiều) → tạo hồ sơ (form AC-289) / khớp (→ KT-DS) / phân loại lại; dòng tiền cấp: chỉ đọc + "Gắn chân còn lại" / "Gỡ ghép tiền cấp" `ĐỀ XUẤT`.
- **KT-DT**: một bảng giao dịch (cột Bước 4 đoạn) với seg Tất cả / Cần xử lý / Đã khớp / Tiền cấp / Chuyển nội bộ + popover Bộ lọc (từ/đến ngày, tài khoản, chiều, loại, trạng thái); dải số theo tháng hiện tại; khối Trạng thái đồng bộ (chỉ đọc, "Đồng bộ ngay" cả hai vai trò, quản trị ở KT-TL); công tắc thử nghiệm và gợi ý yếu trong "Thêm". Drawer giao dịch = Phân loại + Ghi nhận + Khớp (cùng cấu trúc với KT-CXL). Nút "Ghi nhận" trực tiếp của bản cũ nay là "Ghi nhận thành hồ sơ" `ĐANG HỎNG`.
- **KT-DS**: 5 nút số cũ + select trạng thái gộp thành dải tab `.st-tab` (năm số không đổi khi đổi tab); bộ lọc nâng cao trong popover "Tìm đúng giao dịch"; bảng 9 cột ("Số dư sau GD" là tùy chọn cột ở "Thêm"); drawer "Khớp" gộp hai luồng (gợi ý server ±10 ngày có lý do + "Tìm hồ sơ khác (mọi ngày)" 50/trang) dùng chung căn cứ + checkbox + nút "Khớp"; "Tạo hồ sơ mới" trỏ sang Worklist (nơi có form AC-289) `ĐANG HỎNG`; "Để sau" giữ (nhảy dòng kế). Drawer nhập sao kê đủ 2 bước với dữ liệu xem trước mẫu (1 lỗi, 1 xung đột ⇒ nút xác nhận khóa, đúng điều kiện bật hôm nay).
- **Trạng thái "Không có quyền"** trên cả 4 màn dùng câu AC-009 chung; câu riêng của từng màn hôm nay (AC-004 "được xem dòng tiền") giữ nguyên văn; AC-002/005/006 ghi rõ hành vi hôm nay (403 đỏ / trang trắng) với `?` / `ĐANG HỎNG`.
- **Mobile**: thanh tab dưới toàn cục = 4 mục đầu theo vai trò + "Thêm" (sheet có các mục còn lại + Đăng xuất); "Kế toán" active trên mọi màn con (quy tắc prefix — C-28); thanh chip phụ Kế toán cuộn ngang; drawer → `section.sheet` dính đáy trên thanh tab; mọi điều khiển chạm ≥ 44 px.
- Thanh tab phụ dùng `<a class="tab">` + CSS `.tabs a` thêm ở cuối `<style>`; số "Cần xử lý (n)" là số mẫu (TQ/CXL tính từ dữ liệu theo vai trò, DT/DS ghi 12).

## Q. Không thể hiện được và lý do

- **Phím / focus** (Esc đóng trừ khi busy, focus trap, trả focus — AC-211, AC-091): artboard không cài trình xử lý phím; chỉ `role="dialog" aria-modal` + chú bằng chữ.
- **Thời gian** (30 s tự làm mới AC-270/298, 300 ms tìm AC-183, 250 ms dry-run AC-227, polling AC-329/330): chỉ chú bằng chữ; nút "Đồng bộ ngay" đổi chip sang "Đang đồng bộ…" tới khi tắt thông báo.
- **Tệp thật** (AC-222 đọc/hash tệp, AC-226/227 xem trước từ nội dung tệp, AC-189 sinh Excel): `<input type="file">` tĩnh + nút "Giả lập chọn tệp" để đi tiếp bằng dữ liệu xem trước mẫu; Excel là liên kết sang KT-BC.
- **Deep-link** (`?line=` cho dòng sao kê, `?id=` hồ sơ — AC-038, AC-054, C-08): chỉ `?` và chú; liên kết chỉ tới artboard, không tới dòng.
- **Nguyên văn bị test grep** (AC-045, AC-215, AC-219, AC-282 câu checkbox, AC-284, AC-294): bản mẫu chép đúng theo kiểm kê; khi làm thật phải copy từ nguồn.
- **Đủ 20 giao dịch/nhóm, 50/trang, 300 dòng xem trước, 100 cặp, ≤ 10 ứng viên**: vẽ 1–9 bản ghi mẫu, giới hạn ghi bằng chữ; nút "Trước/Sau" khóa vì mẫu một trang.
- **17 mã cảnh báo sức khỏe kết nối (AC-260)**: KT-DT chỉ vẽ TOKEN_WARNING rút gọn; đầy đủ ở KT-TL (07b).
- **Bộ lọc nâng cao** (ngày, chiều, loại, hạn, số tài khoản cũ) chỉ là điều khiển tĩnh — không lọc dữ liệu mẫu (riêng ô tìm, select tài khoản, tab trạng thái, seg lọc có lọc thật).
- **`hint "Hệ thống không kết nối ngân hàng"` (AC-054) và dải nguồn (AC-196)**: vẽ theo đề xuất (lấy từ trạng thái kết nối) kèm `?`; hành vi hôm nay ghi trong chú, không vẽ song song.
- **Phím Enter trong form tạo hồ sơ** (AC-289): `<form onSubmit>` có, nhưng không kiểm tra bắt buộc trường (tạm ứng cần người nhận) — chỉ chú.
