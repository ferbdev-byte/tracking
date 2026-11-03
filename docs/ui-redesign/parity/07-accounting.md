# Ma trận bảo toàn chức năng — 07 Kế toán (`/accounting/*`)

- Khu vực: Kế toán nội bộ web-admin (`/accounting`, `/accounting/{bank,accounts,cashflow,worklist,cofounder,guide}`) → thiết kế mới `KT-TQ` / `KT-CXL` / `KT-DT` / `KT-HS` / `KT-DS` / `KT-BC` / `KT-TL` (TARGET-IA §2.3), khung chung `SH-*`, hand-off `PY-*`.
- Nguồn: `docs/ui-redesign/inventory/07-accounting.md` (bảng chức năng §4, quy tắc §11, mục ẩn §10, CẦN LÀM RÕ §12, test §13) + `docs/financial-audit/30-M2-SELF-APPROVE-CHECK-BLOCKER.md` (chặn ghi nhận trực tiếp).
- Số dòng nguồn (bảng chức năng §4): **332** (AC-001…AC-332).
- Số dòng ma trận: **415** = 332 dòng chức năng + 21 quy tắc §11.1 (`AC-R01…R21`) + 14 bất biến M2 §11.2 (`AC-M01…M14`) + 18 mục ẩn/legacy §10 (`AC-H01…H18`) + 30 mục CẦN LÀM RÕ §12 (`C-01…C-30`).
- Theo trạng thái: GIỮ NGUYÊN 125 · ĐỔI CHỖ 180 · GỘP 39 · ẨN THEO QUYỀN 11 · ĐANG HỎNG 10 · CHƯA CÓ UI 7 · CẦN LÀM RÕ 43 (tổng 415).

## 0. Quy ước

- Cột đúng TARGET-IA §4: `ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test`. Cột trạng thái chỉ chứa 1 trong 7 giá trị; ghi chú nằm ở cột "Vị trí" sau dấu " — ".
- Vai trò: `ACC+SA` = ACCOUNTANT hoặc SUPER_ADMIN (FE đọc JWT); `SA` = chỉ SUPER_ADMIN; `none` = không có cổng FE. BE: `G-ACC` (`requireAccounting`, 120 req/phút), `G-BI` (bank-integration, cả hai vai trò), `G-BI-SA` (chỉ SUPER_ADMIN); quy tắc dịch vụ ghi `WF:`/`BK:`/`BP:`… như nguồn.
- Vị trí: mã màn + vùng, ví dụ `KT-HS › bộ lọc loại = "Tạm ứng" › drawer › tab Tiền › nút "Quyết toán / hoàn ứng"`. "drawer" = drawer phải (desktop) / bottom sheet (mobile) theo nguyên tắc 3.
- Nguyên tắc ánh xạ: 5 tab cũ (Tổng quan / Thu & Chi / Tạm ứng / Công nợ / Lương) → `KT-HS` một bảng + bộ lọc loại (giá trị "Tất cả" = module `overview`); tab Tổng quan (TaskInbox + Số liệu) → `KT-TQ`; dialog chi tiết → drawer `KT-HS` 6 tab; `BankReconciliation` + `StatementImportPanel` → `KT-DS`; `BankWorklist` → `KT-CXL` (hàng đợi) + `KT-DT` (bảng giao dịch + drawer phân loại/ghi nhận); `CashflowLive` → `KT-DT`; `CofounderDashboard` → `KT-TQ` (3 số tiền cấp, "Cần bạn duyệt") + `KT-BC` (bảng số, số dư sổ); `AccountCatalog` + `BankConnectionsPanel` + guide → `KT-TL`.
- Hai màn khớp sao kê: drawer "Xác nhận đối soát" của `/accounting/bank` (AC-211…217) và dialog "Khớp với hồ sơ có sẵn" của `/accounting/worklist` (AC-290) **gộp thành một drawer "Khớp" trong `KT-DS`**: mục trên "Hồ sơ gợi ý" = `GET /bank/:id/candidates` (±10 ngày, có lý do), mục dưới "Tìm hồ sơ khác (mọi ngày)" = danh sách ứng viên của `GET /bank` (cùng số tiền + chiều, 50/trang, nút "Khoản chi trước/sau"); ô căn cứ + checkbox + nút "Khớp" dùng chung. Không mất control nào; khác biệt quy tắc → C-07.
- Test: `WT` = `apps/web-admin/tests/`, `AT` = `apps/api-server/tests/`. "(grep nguồn)" = *test grep nguồn — sẽ vỡ khi đổi markup* (test đọc file nguồn bằng regex). Không có test → `CHƯA CÓ → <loại test đề xuất>`.
- Mọi dòng là **working tree** (chưa có trong HEAD) như nguồn §1.1; không dòng nào mang nghĩa "bỏ".

## 1. §4.1 Khung trang, cổng quyền và khung `/accounting` (AC-001…AC-030)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-001 | `/accounting` | Khung trang `AccountingWorkspace` (region "Không gian Kế toán", cuộn riêng) | ACC+SA / G-ACC | `KT-HS` (route `/accounting` giữ; tab Tổng quan tách sang `KT-TQ`); khung chung 7 màn KT dùng `SH-RAIL`/`SH-TAB`/`SH-HEAD` — tab, kỳ, bộ lọc, hồ sơ đang mở hiện chỉ là state, chưa có `?tab=`/`?id=` → đề xuất thêm để deep-link (C-08) | ĐỔI CHỖ | WT `financial-role-gating.test.ts` (grep nguồn) |
| AC-002 | `/accounting/bank` | Khung trang `BankReconciliation` — không cổng FE; vai trò khác thấy khung + chữ đỏ 403 từ fetch đầu | none / G-ACC | `KT-DS` (route giữ) — giữ hành vi hiện tại theo nguyên tắc 5; đề xuất dùng trạng thái "không có quyền" chung của KT (AC-009) | CẦN LÀM RÕ | CHƯA CÓ → e2e render KT-DS theo vai trò |
| AC-003 | `/accounting/accounts` | Khung trang `AccountCatalog` + `BankConnectionsPanel` (chữ từ chối cho vai trò khác) | ACC+SA / — | `KT-TL` (route giữ) › mục "Tài khoản & quỹ" + mục "Kết nối ngân hàng" | ĐỔI CHỖ | WT `account-catalog.test.ts`, `bank-connections.test.ts` (grep nguồn) |
| AC-004 | `/accounting/cashflow` | Khung trang `CashflowLive` (chữ từ chối) | ACC+SA / — | `KT-DT` (route giữ) | ĐỔI CHỖ | WT `cashflow-live.test.ts` (grep nguồn) |
| AC-005 | `/accounting/cofounder` | Khung trang `CofounderDashboard` — trả `null` (trang trắng) cho vai trò khác | ACC+SA / — | `KT-TQ` (3 số tiền cấp) + `KT-BC` (bảng số); route giữ và mở `KT-TQ` — trang trắng phải thành trạng thái "không có quyền" chung (nguyên tắc 6) | ĐANG HỎNG | CHƯA CÓ → e2e render theo vai trò |
| AC-006 | `/accounting/worklist` | Khung trang `BankWorklist` — trả `null` cho vai trò khác | ACC+SA / — | `KT-CXL` (route giữ) — trang trắng phải thành trạng thái "không có quyền" chung | ĐANG HỎNG | CHƯA CÓ → e2e render theo vai trò |
| AC-007 | `/accounting/guide` | Khung trang hướng dẫn tĩnh — không cổng quyền, không dữ liệu, ảnh public | none / — | `KT-TL` › "Hướng dẫn" (route giữ) — giữ công khai như hôm nay cho tới khi trả lời C-22 | CẦN LÀM RÕ | CHƯA CÓ → e2e mở trang |
| AC-008 | `/accounting` | Chữ chờ "Đang kiểm tra quyền kế toán…" cho tới khi `/context` trả lời | ACC+SA / G-ACC | Mọi màn KT › trạng thái loading quyền (một component dùng chung) | GỘP | AT `accounting.test.cjs` (`/context`) |
| AC-009 | `/accounting` | Màn từ chối "Không có quyền truy cập" + câu IT — cũng hiện khi `/context` lỗi mạng/5xx | ACC+SA / G-ACC 403 | Mọi màn KT › trạng thái "không có quyền" dùng chung (giữ nguyên văn) — tách riêng trạng thái lỗi mạng/5xx khỏi "không có quyền" (nguyên tắc 6) | GỘP | WT `financial-role-gating.test.ts` (grep literal); AT `accounting.test.cjs` (403) |
| AC-010 | `/accounting` | Nạp danh tính `actor` từ `GET /accounting/context` (maker/checker, tự kiểm điều chỉnh, khóa nháp cục bộ) | ACC+SA / G-ACC | Logic dùng chung mọi màn KT — không đổi | GIỮ NGUYÊN | AT `accounting.test.cjs` |
| AC-011 | `/accounting` | Khối tiêu đề: eyebrow, h1 theo tab, 5 mô tả module | ACC+SA / — | `KT-HS` › tiêu đề "Hồ sơ" + chú thích theo bộ lọc loại (5 mô tả module → chú thích 5 giá trị lọc); h1 Tổng quan → `KT-TQ` | GỘP | CHƯA CÓ → snapshot RTL |
| AC-012 | `/accounting` | Ô tháng "Kỳ tra cứu" (2000-01…2099-12, mặc định tháng UTC+7; chỉ chi phối chip "Trong tháng", tổng tiền kỳ, phiếu lương) | ACC+SA / G-ACC (regex tháng, 400) | `KT-HS` › thanh lọc › "Kỳ tra cứu" (IA KT-HS); cùng giá trị cho `KT-TQ` dải số liệu kỳ — giữ phạm vi kỳ y nguyên; chặn giá trị rỗng ở client để không 400 | ĐỔI CHỖ | AT `accounting.test.cjs` (400 tháng sai) |
| AC-013 | `/accounting` | Nút liên kết "Hướng dẫn bằng hình ảnh" → `/accounting/guide` | ACC+SA / — | `KT-TL` › "Hướng dẫn" (+ `SH-HEAD` › menu tài khoản › Hỗ trợ) | ĐỔI CHỖ | CHƯA CÓ → e2e điều hướng |
| AC-014 | `/accounting` | Liên kết "Ngân hàng & Đối soát" → `/accounting/bank` | ACC+SA / — | `KT` › thanh điều hướng phụ › "Đối soát" (`KT-DS`) | ĐỔI CHỖ | CHƯA CÓ → e2e điều hướng |
| AC-015 | `/accounting` | Liên kết "Tài khoản & quỹ" → `/accounting/accounts` | ACC+SA / — | `KT` › thanh điều hướng phụ › "Thiết lập" (`KT-TL`) | ĐỔI CHỖ | CHƯA CÓ → e2e điều hướng |
| AC-016 | `/accounting` | Liên kết "Dòng tiền trực tiếp" → `/accounting/cashflow` | ACC+SA / — | `KT` › thanh điều hướng phụ › "Dòng tiền" (`KT-DT`) | ĐỔI CHỖ | CHƯA CÓ → e2e điều hướng |
| AC-017 | `/accounting` | Liên kết "Việc với sao kê" → `/accounting/worklist` | ACC+SA / — | `KT` › thanh điều hướng phụ › "Cần xử lý" (`KT-CXL`) | ĐỔI CHỖ | CHƯA CÓ → e2e điều hướng |
| AC-018 | `/accounting` | Liên kết "Theo dõi tiền cấp" → `/accounting/cofounder` | ACC+SA / — | `KT-TQ` (tiền cấp gộp vào Tổng quan; route `/accounting/cofounder` giữ, mở `KT-TQ`) | GỘP | CHƯA CÓ → e2e điều hướng |
| AC-019 | `/accounting` | Tab "Tổng quan" (`module=overview`): TaskInbox + Số liệu, danh sách "Hồ sơ cần tra cứu / xử lý", "Lập hồ sơ" mặc định EXPENSE | ACC+SA / G-ACC | `KT-TQ` (TaskInbox + số liệu) + `KT-HS` › bộ lọc loại = "Tất cả" (danh sách overview, `module=overview`) | GỘP | AT `accounting.test.cjs` (module scope) |
| AC-020 | `/accounting` | Tab "Thu & Chi" (`module=cash`: INCOME + EXPENSE), dải 5 bước | ACC+SA / G-ACC | `KT-HS` › bộ lọc loại = "Thu" / "Chi" (gửi `module=cash`; chọn cả hai = Thu & Chi như hôm nay); dải bước → AC-063; chữ bước "Người khác duyệt" cũ → C-02 | GỘP | AT `accounting.test.cjs` (module scope) |
| AC-021 | `/accounting` | Tab "Tạm ứng" (`module=advances`), "Lập hồ sơ" mặc định ADVANCE, chip "Ứng chưa quyết toán" | ACC+SA / G-ACC | `KT-HS` › bộ lọc loại = "Tạm ứng" (`module=advances`; chip SETTLEMENT hiện; nút "Lập hồ sơ" mặc định ADVANCE) | GỘP | AT `accounting.test.cjs` |
| AC-022 | `/accounting` | Tab "Công nợ" (`module=debts`), mặc định PAYABLE, chip "Nợ quá hạn" | ACC+SA / G-ACC | `KT-HS` › bộ lọc loại = "Công nợ" (`module=debts`; chip OVERDUE hiện; mặc định PAYABLE) | GỘP | AT `accounting.test.cjs` |
| AC-023 | `/accounting` | Tab "Lương" (`module=payroll` + `payroll-sources`), không có "Lập hồ sơ" | ACC+SA / G-ACC | `KT-HS` › bộ lọc loại = "Lương" (`module=payroll`; ẩn "Lập hồ sơ"; khối phiếu đã phát hành AC-056 phía trên bảng) | GỘP | AT `accounting.test.cjs` (payroll sources) |
| AC-024 | `/accounting` | Nút "Tải lại" (khóa khi busy/loading) | ACC+SA / G-ACC | `KT-HS` › thanh công cụ › "Tải lại" (mỗi màn KT có nút riêng, cùng quy tắc khóa) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-025 | `/accounting` | Banner lỗi trang (`role="alert"`, server text + gợi ý sửa từ errorCatalog) | ACC+SA / — | `KT-HS` › banner lỗi trên bảng (khi drawer đóng); trong drawer → AC-096 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-026 | `/accounting` | Banner thành công (`role="status"`): sau lưu nháp / sau thao tác; chỉ xóa khi đổi tab | ACC+SA / — | `KT-HS` › banner trạng thái (giữ không tự ẩn; nếu dùng toast `SH-SUP` phải giữ nguyên nội dung) — câu "gửi người khác duyệt" sai với hồ sơ thường → C-02 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-027 | `/accounting` | Tự reset khi `auth-logout` / `auth-account-changed` (xóa nháp cục bộ, bump generation, `allowed=false`) | ACC+SA / — | Logic dùng chung mọi màn KT — không đổi | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (purge drafts, grep nguồn) |
| AC-028 | `/accounting` | Bọc `request()` (timeout 20 s, phát hiện đổi phiên, gắn `code/existing/similar`, 401 → `/login`) | ACC+SA / G-ACC | Logic dùng chung mọi màn KT — không đổi | GIỮ NGUYÊN | CHƯA CÓ → unit timeout/đổi phiên |
| AC-029 | `/accounting` | Chống phản hồi cũ (`listSequence`, `detailSequence`) | ACC+SA / — | Logic — không đổi (áp cho bảng + drawer `KT-HS`) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| AC-030 | `/accounting` | Chân trang an toàn (khiên): "Người lập không tự duyệt…Chuyển tiền vẫn thực hiện thủ công…" | ACC+SA / — | `KT-HS` › chân trang (và `KT-TQ`) — câu "Người lập không tự duyệt" lệch mô hình ghi nhận trực tiếp → C-02 | ĐỔI CHỖ | CHƯA CÓ → snapshot |

## 2. §4.2 Tổng quan: "Việc của tôi" và "Số liệu tổng hợp" (AC-031…AC-045)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-031 | `/accounting` (Tổng quan) | Mục "Việc của tôi" + đếm + chú thích; `GET /accounting/tasks` (5/nhóm, `total` chính xác, không tự làm mới, chỉ đọc) | ACC+SA / G-ACC | `KT-TQ` › "Cần xử lý hôm nay" (tóm tắt số theo nhóm) + `KT-CXL` › hàng đợi (5/nhóm + "Xem tất cả") — cùng một API, chỉ đọc | GỘP | WT `task-inbox-readonly.test.ts` (grep nguồn); AT `accounting-tasks-http.test.ts` |
| AC-032 | Tổng quan | Hướng dẫn `finance-home` — tự mở một lần/người (localStorage), ghi chú vai trò | ACC+SA / — | `KT-TQ` › nút "Hướng dẫn" (GuidePanel, khóa `fp_guide_v1` giữ) | ĐỔI CHỖ | WT `guide-foundation.test.ts` |
| AC-033 | Tổng quan | Nút "Tải lại danh sách việc" | ACC+SA / G-ACC | `KT-CXL` › "Tải lại" (và `KT-TQ`) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-034 | Tổng quan | 4 trạng thái hộp việc (đang tải / lỗi "Các chức năng khác vẫn dùng được" / không quyền / rỗng "Kiểm tra lúc HH:mm") | ACC+SA / — | `KT-CXL` + `KT-TQ` › trạng thái hàng đợi (giữ 4 câu) | ĐỔI CHỖ | WT `task-inbox-readonly.test.ts` (grep câu); CHƯA CÓ → RTL |
| AC-035 | Tổng quan | Tiêu đề nhóm, pill tổng, "Bước tiếp theo do: <owner>", "Xem tất cả (n)" (chỉ nhóm trong `SEE_ALL_FILTER`) | ACC+SA / — | `KT-CXL` › nhóm › tiêu đề; "Xem tất cả" → `KT-HS` › bộ lọc trạng thái tương ứng (AC-039) | ĐỔI CHỖ | WT `task-inbox-readonly.test.ts` |
| AC-036 | Tổng quan | Dòng gợi ý nhóm (server) | ACC+SA / — | `KT-CXL` › nhóm › dòng gợi ý (server text) | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |
| AC-037 | Tổng quan | Hàng việc: tiêu đề, loại, đối tượng, số tiền (Còn / Còn giải trình), hạn, người lập/yêu cầu, mã, ngày, trạng thái, "Đang chờ…", thời gian tương đối, "Lý do" | ACC+SA / — | `KT-CXL` › hàng việc (giữ đủ trường; quy tắc số tiền AC-R20) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-038 | Tổng quan | Nút hành động hàng (nhãn server): ENTRY → mở chi tiết; BANK → `/accounting/bank` **không chọn dòng**; PAYROLL_ADJUSTMENT → **không có nút** | ACC+SA / — | `KT-CXL` › hàng › nút: ENTRY → `KT-HS` drawer theo id (cần `?id=`); BANK → `KT-DS` nhưng chưa deep-link tới dòng (C-08); PAYROLL_ADJUSTMENT → đích là `PY-ADJ` (CHƯA CÓ UI) (C-05) | CẦN LÀM RÕ | CHƯA CÓ → e2e điều hướng |
| AC-039 | Tổng quan | Ánh xạ "Xem tất cả" → bộ lọc danh sách (REVIEW/PAYMENT/SETTLEMENT/DEBT_DUE→OVERDUE/RETURNED→DRAFT/DRAFT) | ACC+SA / RA:136-144 | Logic — không đổi; đích là `KT-HS` › bộ lọc trạng thái — lệch đếm DEBT_DUE (≤ 7 ngày) ↔ OVERDUE (< hôm nay) → C-15 | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-040 | Tổng quan | Số "Thu ghi sổ trong kỳ" (`summary.cash` IN, cả CASH+BANK) | ACC+SA / G-ACC | `KT-TQ` › dải số liệu (kỳ = Kỳ tra cứu) + `KT-BC` › "Số liệu kỳ" | GỘP | AT `accounting.test.cjs` (summary không đếm đôi) |
| AC-041 | Tổng quan | Số "Chi ghi sổ trong kỳ" (OUT) | ACC+SA / G-ACC | `KT-TQ` › dải số liệu + `KT-BC` › "Số liệu kỳ" | GỘP | AT `accounting.test.cjs` |
| AC-042 | Tổng quan | Số "Phải thu đã duyệt · mọi kỳ" (`open.receivable`) | ACC+SA / G-ACC | `KT-TQ` › dải số liệu (không theo kỳ — giữ chữ "mọi kỳ") | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-043 | Tổng quan | Số "Phải trả đã duyệt · mọi kỳ" (`open.payable`) | ACC+SA / G-ACC | `KT-TQ` › dải số liệu | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-044 | Tổng quan | Số "Ứng chưa quyết toán · mọi kỳ" (`open.advanceBalance`) | ACC+SA / G-ACC | `KT-TQ` › dải số liệu | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-045 | Tổng quan | Chú thích "Số ghi sổ sau điều chỉnh; không phải số dư ngân hàng…" (quy tắc trung thực) | ACC+SA / — | `KT-TQ` › chú thích dưới dải số liệu + `KT-BC` — bắt buộc giữ nguyên văn | ĐỔI CHỖ | WT `task-inbox-readonly.test.ts` (câu "không chuyển tiền") |

## 3. §4.3 Loại việc từ `GET /accounting/tasks` — màn mới liệt kê và ai thấy (AC-046…AC-055)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-046 | Tổng quan › tasks | Nhóm `REVIEW` "Chờ duyệt": SUBMITTED do người khác lập; "Xem và duyệt" → ENTRY | ACC+SA (`canApproveNow`=true) / RA:253 | `KT-CXL` › nhóm "Hồ sơ chờ duyệt" (ACC+SA, chỉ hồ sơ người khác lập) · tóm tắt ở `KT-TQ` › "Cần xử lý hôm nay"; nút → `KT-HS` drawer › tab "Thao tác tiếp theo" (thực tế = thanh toán lương chờ duyệt) | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` (nhóm theo vai trò) |
| AC-047 | Tổng quan › tasks | Nhóm `ENTRY_ADJUSTMENT` "Điều chỉnh sổ chờ duyệt": SUBMITTED, ≠ người yêu cầu; "Xem yêu cầu" → ENTRY | ACC+SA / RA:259 | `KT-CXL` › nhóm "Điều chỉnh sổ chờ duyệt" (ACC+SA, ≠ người yêu cầu); nút mở thẳng `KT-HS` drawer › tab Điều chỉnh (hôm nay phải tự chuyển tab) | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |
| AC-048 | Tổng quan › tasks | Nhóm `PAYROLL_ADJUSTMENT_REVIEW` "Điều chỉnh lương chờ duyệt" — chỉ SUPER_ADMIN; **không có nút** | SA (`canReviewPayrollAdjustment`) / RA:270; quyết định ở PY:143-144 (SA) | `KT-TQ` › "Cần bạn duyệt" (chỉ SUPER_ADMIN) + `KT-CXL` › nhóm "Điều chỉnh lương chờ duyệt" (SA) — đích quyết định là `PY-ADJ` (CHƯA CÓ UI, TARGET-IA §2.2); hôm nay không bấm được → C-05 | CẦN LÀM RÕ | AT `accounting-tasks-http.test.ts`, `payroll-adjustments-http.test.ts`, `financial-rbac-p0.test.ts` (SA-only) |
| AC-049 | Tổng quan › tasks | Nhóm `PAYROLL_ADJUSTMENT_WAITING` "Điều chỉnh lương bạn đã gửi" (người yêu cầu; "Đang chờ SUPER_ADMIN"; không nút) | ACC+SA (người yêu cầu) / RA:286 | `KT-CXL` › nhóm "Điều chỉnh lương bạn đã gửi" (chỉ người yêu cầu, thông tin) · đếm ở `KT-TQ` | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` (requester) |
| AC-050 | Tổng quan › tasks | Nhóm `RETURNED` "Bị trả lại, cần sửa" (REJECTED, của tôi); "Sửa và gửi lại"; Xem tất cả → DRAFT | ACC+SA (người lập) / RA:298 | `KT-CXL` › nhóm "Bị trả lại, cần sửa" (người lập) → `KT-HS` drawer; "Xem tất cả" → `KT-HS` chip "Nháp / bổ sung" | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |
| AC-051 | Tổng quan › tasks | Nhóm `PAYMENT` "Chờ ghi nhận thu/chi" (APPROVED, amount>paid, không gồm công nợ; toàn tổ chức) | ACC+SA / RA:301 | `KT-CXL` › nhóm "Chờ ghi nhận thu/chi" (ACC+SA, mọi hồ sơ) → `KT-HS` drawer › tab Tiền; "Xem tất cả" → chip "Chờ thu / chi" | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |
| AC-052 | Tổng quan › tasks | Nhóm `DEBT_DUE` "Công nợ đến hạn hoặc quá hạn" (due ≤ hôm nay+7, cờ overdue) | ACC+SA / RA:304 | `KT-CXL` › nhóm "Công nợ đến hạn / quá hạn" (ACC+SA) → `KT-HS` drawer; "Xem tất cả" → chip "Nợ quá hạn" (định nghĩa khác → C-15) | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |
| AC-053 | Tổng quan › tasks | Nhóm `SETTLEMENT` "Tạm ứng cần giải trình" | ACC+SA / RA:307 | `KT-CXL` › nhóm "Tạm ứng tới hạn / cần giải trình" (ACC+SA) → `KT-HS` drawer › tab Tiền › "Quyết toán / hoàn ứng"; "Xem tất cả" → chip "Ứng chưa quyết toán" | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |
| AC-054 | Tổng quan › tasks | Nhóm `BANK_UNMATCHED` "Sao kê chưa khớp" (SHARED, không sandbox; HELD không hiện); "Khớp" → `/accounting/bank` không chọn dòng; hint "Hệ thống không kết nối ngân hàng" | ACC+SA / RA:311 | `KT-CXL` › nhóm "Sao kê chưa khớp" (ACC+SA; HELD/sandbox không hiện — AC-M03) → `KT-DS` — chưa deep-link tới dòng, hint sai khi có SePay → C-08 | CẦN LÀM RÕ | AT `accounting-m2-http.test.ts` (:362 task privacy) |
| AC-055 | Tổng quan › tasks | Nhóm `DRAFT` "Bản nháp chưa gửi" (của tôi); "Tiếp tục" | ACC+SA (người lập) / RA:323 | `KT-CXL` › nhóm "Bản nháp chưa gửi" (người lập) → `KT-HS` drawer; "Xem tất cả" → chip "Nháp / bổ sung" | ĐỔI CHỖ | AT `accounting-tasks-http.test.ts` |

## 4. §4.4 Tab Lương: khối phiếu đã phát hành (AC-056…AC-062)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-056 | `/accounting` (Lương) | Khối "Phiếu lương đã phát hành · MM/YYYY" + câu "Lập hồ sơ → gửi người khác duyệt → chuyển tiền bên ngoài → ghi nhận tại đây" (`GET /payroll-sources`, ≤ 500) | ACC+SA / G-ACC | `KT-HS` › bộ lọc loại = "Lương" › khối "Phiếu lương đã phát hành" phía trên bảng (chỉ tải khi loại = Lương; câu quy trình đúng cho lương — giữ) | ĐỔI CHỖ | AT `accounting.test.cjs` (payroll sources) |
| AC-057 | Lương | Nút liên kết "Nhập Excel / phát phiếu →" → `/timesheets?month=<m>&tab=payroll` | ACC+SA / — | `KT-HS` › loại "Lương" › khối phiếu › liên kết sang `PY-WS` tab "Lập & gửi lương" (route + query giữ) | ĐỔI CHỖ | WT `financial-role-gating.test.ts` (tab ẩn theo vai trò) |
| AC-058 | Lương | Hàng phiếu nguồn: tên, `<MÃ NV> · <kỳ>`, số tiền | ACC+SA / — | `KT-HS` › loại "Lương" › khối phiếu › hàng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-059 | Lương | Nút "Lập hồ sơ thanh toán" → wizard prefill PAYROLL (1 phiếu = 1 hồ sơ) | ACC+SA / WF:131-169 | `KT-HS` › loại "Lương" › khối phiếu › hàng › nút → wizard (prefill tiêu đề/đối tượng/số tiền/`payrollSlipId` giữ) | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (payroll slip create/duplicate) |
| AC-060 | Lương | Nút "Mở hồ sơ thanh toán" (hàng đã có `entryId`) | ACC+SA / G-ACC | `KT-HS` › loại "Lương" › khối phiếu › hàng › nút → drawer | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-061 | Lương | Rỗng "Chưa có phiếu đã phát hành trong kỳ. Hãy hoàn tất Công & Lương trước." | ACC+SA / — | `KT-HS` › loại "Lương" › khối phiếu › trạng thái rỗng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-062 | Lương | Chú thích "Hiển thị tối đa 500 phiếu nguồn/kỳ…" — không phân trang, >500 bị cắt im lặng | ACC+SA / RA:398-408 | `KT-HS` › loại "Lương" › khối phiếu › chú thích — giới hạn 500 không phân trang → C-14 | CẦN LÀM RÕ | CHƯA CÓ → test API > 500 phiếu |

## 5. §4.5 Danh sách hồ sơ (mọi module) (AC-063…AC-090)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-063 | `/accounting` (ngoài Tổng quan) | Dải "Các bước vận hành" (5 chú thích/module, tĩnh) | ACC+SA / — | `KT-HS` › nút "Hướng dẫn" › "Các bước vận hành" theo loại đang lọc (nguyên tắc 4) — nội dung "người khác duyệt" cũ → C-02 | ĐỔI CHỖ | CHƯA CÓ → snapshot |
| AC-064 | danh sách | Tiêu đề bảng "Hồ sơ cần tra cứu / xử lý" hoặc "Hồ sơ <module>" | ACC+SA / — | `KT-HS` › tiêu đề bảng = "Hồ sơ" + tên loại đang lọc | GỘP | CHƯA CÓ → snapshot |
| AC-065 | danh sách | Chú thích phạm vi "Ngày lập hồ sơ trong kỳ đang chọn" / "Khoản còn mở từ mọi kỳ…" (`scope`) | ACC+SA / RA:160 | `KT-HS` › chú thích phạm vi dưới bộ lọc trạng thái | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-066 | danh sách | Ô tìm "Tìm hồ sơ kế toán" (≤ 100, debounce 300 ms; ILIKE title/party/workplace) | ACC+SA / RA:150-153 | `KT-HS` › ô tìm (cùng tham số, kết hợp loại + trạng thái) | ĐỔI CHỖ | AT `accounting.test.cjs` (search) |
| AC-067 | danh sách | Nút "Lập hồ sơ" (ẩn trên Lương; kind mặc định theo module) | ACC+SA / — | `KT-HS` › nút chính "Lập hồ sơ" (kind mặc định theo loại đang lọc: Tạm ứng→ADVANCE, Công nợ→PAYABLE, khác→EXPENSE; ẩn khi loại = Lương) | ĐỔI CHỖ | WT `entry-wizard.test.ts` (grep workspace dùng wizard) |
| AC-068 | danh sách | Hướng dẫn `entry-list` (không tự mở); chữ "Bấm Xem" ≠ nút "Mở hồ sơ →" | ACC+SA / — | `KT-HS` › nút "Hướng dẫn" (GuidePanel) — sửa lệch chữ → C-02 | ĐỔI CHỖ | WT `guide-foundation.test.ts` |
| AC-069 | danh sách | Chip "Trong tháng" (`ALL`, mặc định; `date` ∈ kỳ) | ACC+SA / RA:137 | `KT-HS` › bộ lọc trạng thái › chip "Trong tháng" (mặc định) | ĐỔI CHỖ | AT `accounting.test.cjs` (filter scope) |
| AC-070 | danh sách | Chip "Nháp / bổ sung" (`DRAFT`: DRAFT+REJECTED, mọi kỳ) | ACC+SA / RA:138 | `KT-HS` › bộ lọc trạng thái › chip | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-071 | danh sách | Chip "Chờ duyệt (n)" (`REVIEW`; n = review + adjustments) | ACC+SA / RA:139 | `KT-HS` › bộ lọc trạng thái › chip — n có thể lớn hơn số hàng → C-15 | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-072 | danh sách | Chip "Chờ thu / chi (n)" (`PAYMENT`) | ACC+SA / RA:140 | `KT-HS` › bộ lọc trạng thái › chip | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-073 | danh sách | Chip "Ứng chưa quyết toán" (`SETTLEMENT`; chỉ Tổng quan + Tạm ứng) | ACC+SA / RA:141 | `KT-HS` › bộ lọc trạng thái › chip (chỉ khi loại = Tất cả hoặc Tạm ứng) | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-074 | danh sách | Chip "Nợ quá hạn (n)" (`OVERDUE`; chỉ Tổng quan + Công nợ) | ACC+SA / RA:142 | `KT-HS` › bộ lọc trạng thái › chip (chỉ khi loại = Tất cả hoặc Công nợ) | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-075 | danh sách | Chip "Chưa đối chiếu" (`RECONCILE`; version thay đổi ⇒ quay lại danh sách) | ACC+SA / RA:143 | `KT-HS` › bộ lọc trạng thái › chip | ĐỔI CHỖ | AT `accounting.test.cjs` |
| AC-076 | danh sách | Chữ "Đang tải hồ sơ…" (`role="status"`) | ACC+SA / — | `KT-HS` › bảng › trạng thái loading | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-077 | danh sách | Tiêu đề 4 cột (+ sr-only "Thao tác"); không sort; thứ tự server `updatedAt DESC, id` | ACC+SA / RA:153 | `KT-HS` › bảng (giữ 4 cột; thêm cột "Loại" để phân biệt khi lọc "Tất cả" — nhãn đã có trong ô 1; vẫn không sort) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-078 | danh sách | Ô 1: tiêu đề, đối tượng, `<loại> · dd/mm/yyyy · n chứng từ` | ACC+SA / — | `KT-HS` › bảng › ô 1 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-079 | danh sách | Ô 2: số tiền + "Đã thu/chi: <paid>" | ACC+SA / RA:112 | `KT-HS` › bảng › ô 2 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-080 | danh sách | Ô 3: 4 chip trạng thái rút gọn | ACC+SA / — | `KT-HS` › bảng › ô 3 (FourStatusBar compact) | ĐỔI CHỖ | WT `task-inbox-readonly.test.ts` |
| AC-081 | danh sách | Ô 4: còn lại (`remaining` / `advanceBalance`) + "Hạn:" hoặc "Ứng đã chi chưa quyết toán" | ACC+SA / RA:101-104 | `KT-HS` › bảng › ô 4 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-082 | danh sách | Nút hàng "Mở hồ sơ →" (`GET /entries/:id`) | ACC+SA / G-ACC | `KT-HS` › hàng › nút "Mở" (hoặc bấm hàng) → drawer | ĐỔI CHỖ | AT `accounting.test.cjs` (cross-tenant 404) |
| AC-083 | danh sách | Rỗng "Chưa có hồ sơ phù hợp" + gợi ý (cũng hiện sau lỗi) | ACC+SA / — | `KT-HS` › bảng › trạng thái rỗng (tách rỗng khỏi lỗi — nguyên tắc 6) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-084 | danh sách | "Trang N · 50 hồ sơ/trang" (không tổng) | ACC+SA / RA:127-128 | `KT-HS` › bảng › chân phân trang | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-085 | danh sách | Nút "Trước" / "Sau" (`hasMore` theo hàng 51) | ACC+SA / RA:126-128 | `KT-HS` › bảng › chân phân trang | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-086 | danh sách/chi tiết | Chip "Hồ sơ" (Bản nháp / Chờ duyệt / Đã duyệt / Bị trả lại / Đã hủy) | ACC+SA / — | Logic FourStatusBar — không đổi (dùng ở `KT-HS` bảng + drawer) | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` (4 nhãn chip, grep nguồn) |
| AC-087 | danh sách/chi tiết | Chip "Thanh toán" (`paymentLabel` theo chiều/đã trả) | ACC+SA / — | Logic — không đổi | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-088 | danh sách/chi tiết | Chip "Ghi sổ" (Chờ duyệt điều chỉnh / Đã ghi nhận tiền / Chưa có bản ghi tiền) | ACC+SA / — | Logic — không đổi | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-089 | danh sách/chi tiết | Chip "Đối chiếu hồ sơ" (`reconciledVersion === version`; không phải khớp ngân hàng) | ACC+SA / — | Logic — không đổi (giữ tách biệt với đối soát ngân hàng; tên trùng → C-19) | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-090 | danh sách | Bố cục chip compact (bảng) / đầy đủ (chi tiết) | ACC+SA / — | `KT-HS` › bảng (compact) / drawer › đầu drawer (đầy đủ) | ĐỔI CHỖ | CHƯA CÓ → snapshot |

## 6. §4.6 Khung dialog hồ sơ (`<dialog>` ba chế độ detail / form / action) (AC-091…AC-096)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-091 | `/accounting` | Vỏ dialog modal (`showModal`, rộng min(1150px,96vw), cuộn trong; Esc đóng trừ khi busy) | ACC+SA / — | `KT-HS` › drawer phải (desktop) / bottom sheet (mobile) — giữ: mở khi `mode !== closed`, Esc đóng trừ khi busy, cuộn trong drawer | ĐỔI CHỖ | CHƯA CÓ → e2e drawer (Esc, focus) |
| AC-092 | `/accounting` | Mở hồ sơ `openDetail(id, tab)` (`GET /entries/:id`, tenant-scoped, 404) | ACC+SA / G-ACC | `KT-HS` › drawer (mở từ hàng, việc `KT-CXL`, phiếu lương, sau lưu/thao tác) — đề xuất `?id=` để deep-link và mở lại sau reload | ĐỔI CHỖ | AT `accounting.test.cjs` (cross-tenant 404) |
| AC-093 | dialog | Khối đầu: eyebrow/tiêu đề theo chế độ (form / action / detail), `aria-labelledby` | ACC+SA / — | `KT-HS` › drawer › đầu drawer (3 chế độ giữ) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-094 | dialog | Nút "Quay lại hồ sơ" (form/action khi đã nạp hồ sơ) | ACC+SA / — | `KT-HS` › drawer › nút quay lại (từ wizard/form xác nhận về chi tiết, không mất hồ sơ) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-095 | dialog | Nút "Đóng hồ sơ" (×) — không hỏi "bỏ thay đổi?", bảo vệ = autosave 400 ms | ACC+SA / — | `KT-HS` › drawer › nút đóng (giữ không hỏi; bảo vệ AC-099) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-096 | dialog | Banner lỗi trong dialog (`role="alert"` + gợi ý errorCatalog) | ACC+SA / — | `KT-HS` › drawer › banner lỗi | ĐỔI CHỖ | CHƯA CÓ → RTL |

## 7. §4.7 Wizard tạo/sửa hồ sơ 4 bước (`EntryWizard`) (AC-097…AC-125)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-097 | wizard | `startForm`: UUID mới (= khóa idempotent create), `date=today`, kind theo module | ACC+SA / WF:131-166 | `KT-HS` › wizard tạo/sửa 4 bước (mở trong drawer); kind mặc định theo bộ lọc loại; UUID vẫn là khóa idempotent | ĐỔI CHỖ | WT `entry-wizard.test.ts`; AT `accounting-workflow.test.cjs` (create luôn DRAFT) |
| AC-098 | wizard | Banner khôi phục "Có bản đang nhập dở lúc…" + "Tiếp tục bản đó" / "Bỏ bản đó" | ACC+SA / — | `KT-HS` › wizard › banner khôi phục (chỉ bản mới, 24 h) | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (drafts) |
| AC-099 | wizard | Tự lưu nháp cục bộ 400 ms (`acct-draft:*`, TTL 24 h, xóa khi logout/lưu) | ACC+SA / — | Logic — không đổi (C-17 về máy dùng chung) | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (save/restore/TTL/purge/per-user) |
| AC-100 | wizard | Danh sách bước `<ol>` "1. Loại và đối tượng" … "4. Kiểm tra và lưu nháp" (bước đã qua bấm được) | ACC+SA / — | `KT-HS` › wizard › danh sách bước | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (4 bước) |
| AC-101 | wizard | Tiêu đề "Bước n/4" (focus khi đổi bước) + đoạn trợ giúp | ACC+SA / — | `KT-HS` › wizard › tiêu đề bước — câu trợ giúp "người duyệt"/"chưa duyệt" lệch mô hình hồ sơ thường → C-02 | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (focus, grep nguồn) |
| AC-102 | wizard bước 1 | Select "Đây là nghiệp vụ gì?" (5 loại; Thanh toán lương chỉ khi prefill lương; khóa khi sửa) | ACC+SA / RU:3-10, WF:112-114 | `KT-HS` › wizard › bước 1 › select loại | GIỮ NGUYÊN | WT `entry-wizard.test.ts`; AT `accounting-workflow.test.cjs` |
| AC-103 | wizard bước 1 | Ô "Nội dung (ghi ngắn gọn)" (≤ 200, bắt buộc; khóa với lương) | ACC+SA / WF:120 | `KT-HS` › wizard › bước 1 › ô nội dung | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-104 | wizard bước 1 | Chữ chỉ đọc "Người nhận lương" (lương) | ACC+SA / WF:131-142 | `KT-HS` › wizard › bước 1 (lương) | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (payroll) |
| AC-105 | wizard bước 1 | Ô tìm đối tượng (≤ 100, 200 ms; `GET /parties?q&limit=8`) + câu lỗi tải | ACC+SA / G-ACC, PS:136-154 | `KT-HS` › wizard › bước 1 › tìm đối tượng | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` (search/similarity) |
| AC-106 | wizard bước 1 | Hàng kết quả đối tượng (tên, MST, "đã dùng n lần"); rỗng "Danh mục chưa có kết quả…" | ACC+SA / — | `KT-HS` › wizard › bước 1 › kết quả | GIỮ NGUYÊN | CHƯA CÓ → RTL |
| AC-107 | wizard bước 1 | Hàng gợi ý "Thêm “<name>” vào danh mục (đã gõ tay trên n hồ sơ cũ)" (`POST /parties`) | ACC+SA / PS:106-114 | `KT-HS` › wizard › bước 1 › gợi ý | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` |
| AC-108 | wizard bước 1 | Nút "+ Thêm mới “<typed>” vào danh mục" (chỉ gửi `name`; 409 PARTY_EXISTS tự chọn, PARTY_SIMILAR hỏi) | ACC+SA / PS:77-96 | `KT-HS` › wizard › bước 1 › nút thêm — MST/điện thoại/ghi chú chưa nhập được → drawer đối tác AC-324 | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` (PARTY_EXISTS/SIMILAR/tax code) |
| AC-109 | wizard bước 1 | Checkbox "Khoản này không có đối tượng cụ thể…" (chỉ Thu/Chi) | ACC+SA / PS:164-168 | `KT-HS` › wizard › bước 1 › checkbox | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-110 | wizard bước 1 | Cảnh báo gần trùng "Đã có tên gần giống…" + 2 nút (dùng cũ / thêm mới `confirmDistinct`) | ACC+SA / PS:87-95 | `KT-HS` › wizard › bước 1 › cảnh báo gần trùng | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` (similarity) |
| AC-111 | wizard bước 1 | Thẻ đối tượng đã chọn (tên / "(Không có đối tượng)" / "Tên nhập tay…" + "Thêm vào danh mục" + "Đổi") | ACC+SA / PS:169 | `KT-HS` › wizard › bước 1 › thẻ đối tượng (thêm lối "Sửa đối tác" → AC-324) | GIỮ NGUYÊN | CHƯA CÓ → RTL |
| AC-112 | wizard bước 2 | Ô "Số tiền (VND)" (chỉ số, hiện nhóm "1.500.000", ≤ 12 chữ số; khóa với lương) | ACC+SA / RU:21-28 | `KT-HS` › wizard › bước 2 › ô số tiền | GIỮ NGUYÊN | WT `entry-wizard.test.ts`; AT `accounting-workflow.test.cjs` (amount) |
| AC-113 | wizard bước 2 | Ô "Ngày phát sinh" (bắt buộc; cho phép tương lai) | ACC+SA / RU:46-55 | `KT-HS` › wizard › bước 2 › ô ngày | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-114 | wizard bước 2 | Ô "Hạn thanh toán" (chỉ Phải thu/Phải trả; ≥ ngày phát sinh — quy tắc client) | ACC+SA / WF:115-117 | `KT-HS` › wizard › bước 2 › ô hạn | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-115 | wizard bước 2 | Ô + datalist "Nhóm thu / chi (tùy chọn)" (`GET /categories` top 30; trống ⇒ "Khác") | ACC+SA / PS:186-188 | `KT-HS` › wizard › bước 2 › ô nhóm | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` (categories) |
| AC-116 | wizard bước 2 | Ô "Kho / công trình (tùy chọn)" (≤ 200) | ACC+SA / WF:123 | `KT-HS` › wizard › bước 2 › ô kho | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-117 | wizard bước 2 | Thông báo khi sửa "Sửa hồ sơ sẽ đưa hồ sơ về bản nháp để duyệt lại." | ACC+SA / WF:190 | `KT-HS` › wizard › bước 2 › thông báo sửa | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (edit) |
| AC-118 | wizard bước 3 | Textarea "Lý do / điều kiện thanh toán (tùy chọn)" (≤ 2000) | ACC+SA / WF:127 | `KT-HS` › wizard › bước 3 | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-119 | wizard bước 3 | Textarea "Nếu chưa có chứng từ, ghi lý do (tùy chọn)" (≤ 500) + hint đính kèm sau khi lưu | ACC+SA / WF:128 | `KT-HS` › wizard › bước 3 (chứng từ vẫn chỉ thêm được sau lần lưu đầu) | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-120 | wizard bước 4 | Bảng xem lại (7 hàng + "Sửa") + câu "Sau khi lưu… gửi người khác duyệt…" | ACC+SA / — | `KT-HS` › wizard › bước 4 › bảng xem lại — câu kết sai với hồ sơ thường (ghi nhận trực tiếp) → C-02 | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-121 | wizard bước 4 | Cảnh báo trùng "Có thể đã nhập rồi…" (`GET /entries/duplicate-check`, ±3 ngày) | ACC+SA / PS:173-183 | `KT-HS` › wizard › bước 4 › cảnh báo trùng | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` (duplicate warning) |
| AC-122 | wizard chân | Nút trái "Hủy, đóng lại" / "← Quay lại (giữ nguyên dữ liệu)" | ACC+SA / — | `KT-HS` › wizard › chân | GIỮ NGUYÊN | WT `entry-wizard.test.ts:137-143` |
| AC-123 | wizard chân | Nút phải "Tiếp: <bước> →" / "Lưu bản nháp" (Enter = cùng hành động) | ACC+SA / — | `KT-HS` › wizard › chân | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-124 | wizard | Lưu nháp `POST /entries` (mới) / `PUT /entries/:id` (sửa, cần `version`; maker only) → luôn DRAFT; mở drawer tab Thông tin | ACC+SA / WF:131-192 | Logic — không đổi; sau lưu mở `KT-HS` › drawer › tab Thông tin | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (body, `version`); AT `accounting-workflow.test.cjs`, `accounting-parties-http.test.ts` (version/stale) |
| AC-125 | wizard | Tóm tắt lỗi "Còn n mục cần hoàn thiện ở bước này…" (hiện sau lần bấm đầu) | ACC+SA / — | `KT-HS` › wizard › tóm tắt lỗi | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (validations) |

## 8. §4.8 Chi tiết hồ sơ — đầu drawer, tab Thông tin, tab Chứng từ (AC-126…AC-138)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-126 | chi tiết | 4 ô số "Trạng thái hồ sơ", "Giá trị hồ sơ", "Đã thu / chi", "Còn phải thu / chi" (ADVANCE: "Ứng còn phải quyết toán") | ACC+SA / — | `KT-HS` › drawer › đầu drawer › 4 ô số | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-127 | chi tiết | Dải 4 chip trạng thái đầy đủ | ACC+SA / — | `KT-HS` › drawer › đầu drawer › FourStatusBar | ĐỔI CHỖ | WT `task-inbox-readonly.test.ts` |
| AC-128 | chi tiết | "Bước tiếp theo (việc của bạn / người khác làm): <text>" (`nextStep.ts`) | ACC+SA / — | `KT-HS` › drawer › đầu drawer + tab "Thao tác tiếp theo" › dòng đầu — logic NS không đổi | ĐỔI CHỖ | WT `guide-foundation.test.ts` (nextStep outcomes) |
| AC-129 | chi tiết | Hướng dẫn `entry-detail` (không tự mở) | ACC+SA / — | `KT-HS` › drawer › nút "Hướng dẫn" | ĐỔI CHỖ | WT `guide-foundation.test.ts` |
| AC-130 | chi tiết | Dòng "Người lập: … · Phiên bản n. Duyệt chỉ cho phép chi/thu…" | ACC+SA / — | `KT-HS` › drawer › tab Thông tin (và đầu drawer) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-131 | chi tiết | Thanh 5 tab (nút thường, không `tablist`) | ACC+SA / — | `KT-HS` › drawer › thanh 6 tab (Thông tin / Chứng từ / Tiền / Điều chỉnh / Lịch sử / Thao tác tiếp theo) — dùng `tablist`/`aria-selected`; nhảy tab sau thao tác giữ (AC-176) | ĐỔI CHỖ | CHƯA CÓ → RTL a11y |
| AC-132 | chi tiết › Thông tin & kiểm tra | 8 ô: Nội dung, Đối tượng, Nhóm, Kho, Ngày lập, Hạn, Ghi chú, Chứng từ còn thiếu | ACC+SA / — | `KT-HS` › drawer › tab Thông tin › 8 ô | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-133 | chi tiết › Thông tin & kiểm tra | Checklist 4 mục "Kiểm tra trước khi gửi / duyệt" (thông tin, không chặn) | ACC+SA / — | `KT-HS` › drawer › tab Thông tin › checklist — mục 4 "Có người khác duyệt" sai với hồ sơ ghi nhận trực tiếp → C-02 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-134 | chi tiết › Thông tin & kiểm tra | Ghi chú đỏ cho REJECTED "Hồ sơ đã được trả lại…" | ACC+SA / — | `KT-HS` › drawer › tab Thông tin | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-135 | chi tiết › Chứng từ | Tiêu đề "Chứng từ của hồ sơ" + quy tắc 5 tệp / 2 MB | ACC+SA / — | `KT-HS` › drawer › tab Chứng từ | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-136 | chi tiết › Chứng từ | Nút tải "Tải ↓" mỗi tệp (`GET /documents/:id`, ghi `DOCUMENT_VIEW`, attachment, nosniff) | ACC+SA / G-ACC | `KT-HS` › drawer › tab Chứng từ › "Tải ↓" (vẫn ghi lịch sử mỗi lần) | ĐỔI CHỖ | AT `accounting.test.cjs` (download/signature/nosniff) |
| AC-137 | chi tiết › Chứng từ | Rỗng "Chưa có chứng từ…" | ACC+SA / — | `KT-HS` › drawer › tab Chứng từ › rỗng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-138 | chi tiết › Chứng từ | Ô tệp "Thêm chứng từ" (jpeg/png/pdf, ≤ 2 MB, ≤ 5, 10/phút; ẩn khi CANCELLED; cho phép trên APPROVED → bump version) | ACC+SA / G-ACC + limiter | `KT-HS` › drawer › tab Chứng từ › nút thêm (giữ mọi giới hạn; không xóa/thay → C-18) | ĐỔI CHỖ | AT `accounting.test.cjs` (upload/signature) |

## 9. §4.9 Chi tiết hồ sơ — tab Tiền, tab Điều chỉnh, tab Lịch sử (AC-139…AC-151)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-139 | chi tiết › Thanh toán / quyết toán | Tiêu đề "Từng lần thu / chi tiền" + câu hướng dẫn | ACC+SA / — | `KT-HS` › drawer › tab "Tiền" › tiêu đề | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-140 | chi tiết › Thanh toán / quyết toán | Thẻ dòng tiền (Bút toán điều chỉnh / Nhận hoàn ứng / Đã thu / Đã chi; ngày, phương thức, mã, người; cảnh báo đã đảo); rỗng | ACC+SA / RA:421-423 | `KT-HS` › drawer › tab Tiền › danh sách dòng tiền (≤ 200) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-141 | chi tiết › Thanh toán / quyết toán | Nút "Báo sai sót / đề nghị điều chỉnh →" trên dòng tiền chưa đảo (`adjustments` MOVEMENT) | ACC+SA / WF:434-461 | `KT-HS` › drawer › tab Tiền › dòng tiền › nút → form xác nhận "Đề nghị điều chỉnh dòng tiền" | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (adjustment) |
| AC-142 | chi tiết › Thanh toán / quyết toán | 3 ô tạm ứng "Đã chi ứng", "Chi phí đã quyết toán", "Tiền đã nhận hoàn" | ACC+SA / RA:112-113 | `KT-HS` › bộ lọc loại = "Tạm ứng" › drawer › tab Tiền › 3 ô tạm ứng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-143 | chi tiết › Thanh toán / quyết toán | "Các khoản quyết toán / hoàn ứng" (thẻ, trạng thái Đã ghi nhận / Đã điều chỉnh) | ACC+SA / RA:424-426 | `KT-HS` › loại "Tạm ứng" › drawer › tab Tiền › danh sách quyết toán | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-144 | chi tiết › Thanh toán / quyết toán | Nút "Đề nghị điều chỉnh →" trên quyết toán EXPENSE (`adjustments` SETTLEMENT) | ACC+SA / WF:443-452 | `KT-HS` › loại "Tạm ứng" › drawer › tab Tiền › khoản quyết toán › nút → form xác nhận | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` |
| AC-145 | chi tiết › Thanh toán / quyết toán | Chú thích "Hiển thị tối đa 200 dòng gần nhất mỗi nhóm…" | ACC+SA / — | `KT-HS` › drawer › tab Tiền › chú thích | ĐỔI CHỖ | CHƯA CÓ → snapshot |
| AC-146 | chi tiết › Điều chỉnh (n) | Danh sách yêu cầu điều chỉnh (trạng thái, lý do, người đề nghị, kết quả); rỗng | ACC+SA / RA:433-435 | `KT-HS` › drawer › tab Điều chỉnh › danh sách | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-147 | chi tiết › Điều chỉnh | Ghi chú "Bạn là người đề nghị, cần tài khoản khác duyệt." (thay nút; kể cả SA) | ACC+SA / WF:476 | `KT-HS` › drawer › tab Điều chỉnh › ghi chú (requireOtherActor giữ) | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (adjustment other actor) |
| AC-148 | chi tiết › Điều chỉnh | Nút "Kiểm tra & duyệt" điều chỉnh (`adjustment-decision` APPROVE: đảo dòng tiền `DC-<id>` / void quyết toán) | ACC+SA (≠ người yêu cầu) / WF:462-518 | `KT-HS` › drawer › tab Điều chỉnh › nút → form xác nhận (ngày + ghi chú) | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (adjustment approve) |
| AC-149 | chi tiết › Điều chỉnh | Nút "Từ chối" (`decision:"REJECT"`, ghi chú bắt buộc) | ACC+SA (≠ người yêu cầu) / WF:462-518 | `KT-HS` › drawer › tab Điều chỉnh › nút → form xác nhận | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (adjustment reject) |
| AC-150 | chi tiết › Lịch sử | Vệt lịch sử (`HistoryTrail`: nhãn hành động, giờ vi-VN, người, trường, diff trước→sau; 200 mới nhất) | ACC+SA / RA:430-432 | `KT-HS` › drawer › tab Lịch sử (HistoryTrail giữ nguyên nhãn/mã hành động) | ĐỔI CHỖ | AT `accounting.test.cjs` (history) |
| AC-151 | chi tiết › Lịch sử | Nút "Tải lịch sử cũ hơn" (`GET /entries/:id/history?offset`, 100/lần, khử trùng id) | ACC+SA / G-ACC | `KT-HS` › drawer › tab Lịch sử › nút | ĐỔI CHỖ | AT `accounting.test.cjs` (history paging) |

## 10. §4.10 Chi tiết hồ sơ — "Thao tác tiếp theo" (hành động quy trình) (AC-152…AC-166)

Mọi nút dưới đây: điều kiện hiện tính ở client từ `status`/`kind`/`isMaker`/số tiền; server kiểm lại (version, trạng thái, maker/checker). Đích chung: `KT-HS › drawer › tab "Thao tác tiếp theo"` (nút chính ghim ở chân drawer), mỗi nút mở form xác nhận §11.

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-152 | chi tiết aside | Tiêu đề "Thao tác tiếp theo" + chú thích "Mỗi thao tác kiểm tra lại quyền, tổ chức, trạng thái và phiên bản trên server." | ACC+SA / — | `KT-HS` › drawer › tab "Thao tác tiếp theo" (cột phải ≥ lg hôm nay → tab; nút chính ghim chân drawer) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-153 | chi tiết aside | Nút "Sửa thông tin nháp" — maker + DRAFT/REJECTED → wizard sửa (`PUT`, kind/slip khóa) | ACC+SA (+maker) / WF:170-192 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút → wizard sửa | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (edit maker only) |
| AC-154 | chi tiết aside | Nút chính "Ghi nhận" — maker + DRAFT/REJECTED, không PAYROLL: `transition {action:"POST"}` → APPROVED, `approvedBy=actor`, `postedDirectly` | ACC+SA (+maker) / WF:221-237 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút chính "Ghi nhận" (hồ sơ thường) → form xác nhận "Ghi nhận hồ sơ" — **chặn bởi AccountingEntry_check trên DB dựng từ migration — xem tài liệu 30** (`approvedBy = createdBy` vi phạm CHECK; test HTTP chạy trên DB `db push` nên không phát hiện; production `migrate deploy` sẽ lỗi 500) | ĐANG HỎNG | WT `m2-worklist-cofounder.test.ts` (grep `{ action: "POST" }`, không trong npm test); AT `accounting-m2-http.test.ts` (:143,:227 trên DB `db push`); CHƯA CÓ → ca PGlite dựng từ migration |
| AC-155 | chi tiết aside | Nút chính "Kiểm tra & gửi duyệt" — maker + DRAFT/REJECTED, **chỉ PAYROLL** (`SUBMIT`; kiểm phiếu nguồn) | ACC+SA (+maker) / WF:198-220 | `KT-HS` › bộ lọc loại = "Lương" › drawer › tab Thao tác tiếp theo › nút chính (chỉ lương) — lương luôn cần người duyệt riêng: **KHÔNG ĐƯỢC ĐỔI** (AC-M04); BE vẫn nhận SUBMIT mọi loại → C-03 | ĐỔI CHỖ | WT `m2-worklist-cofounder.test.ts` (grep payroll keeps send-for-approval); AT `accounting-workflow.test.cjs` (submit) |
| AC-156 | chi tiết aside | Nút "Hủy bản nháp" — maker + DRAFT/REJECTED (`CANCEL`, lý do bắt buộc) | ACC+SA (+maker) / WF:251-258 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút (đỏ) | ĐỔI CHỖ | CHƯA CÓ → test API CANCEL cần lý do |
| AC-157 | chi tiết aside | Chữ cho maker của SUBMITTED "Đang chờ tài khoản khác duyệt…" | ACC+SA / — | `KT-HS` › drawer › tab Thao tác tiếp theo › chữ trạng thái | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-158 | chi tiết aside | Nút chính "Kiểm tra & duyệt" — SUBMITTED, ≠ maker (`APPROVE`; kể cả SA không tự duyệt; lương kiểm lại phiếu) | ACC+SA (+≠ maker) / WF:238-250 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút chính — maker ≠ approver với lương **KHÔNG ĐƯỢC ĐỔI** (AC-M04); duyệt ≠ chi | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (self-approve refusal) |
| AC-159 | chi tiết aside | Nút "Trả lại bổ sung" — SUBMITTED, ≠ maker (`REJECT`, lý do) | ACC+SA (+≠ maker) / WF:248-249 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (reject needs reason) |
| AC-160 | chi tiết aside | Nút "Ghi nhận đã thu tiền" / "Ghi nhận đã chi tiền" — APPROVED, remaining > 0 (`payments`: UUID yêu cầu, ≤ còn lại, không ngày tương lai, mã duy nhất) | ACC+SA / WF:319-361 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút (lối tắt cùng nút ở tab Tiền) → form xác nhận; không maker/checker trên thanh toán (C-04) | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (payments: over-limit, idempotent retry, duplicate reference, concurrent) |
| AC-161 | chi tiết aside | Nút "Quyết toán / hoàn ứng" — APPROVED ADVANCE, advanceBalance > 0 (`settlements` EXPENSE / CASH_RETURN) | ACC+SA / WF:362-419 | `KT-HS` › bộ lọc loại = "Tạm ứng" › drawer › tab Thao tác tiếp theo › nút "Quyết toán / hoàn ứng" (lối tắt ở tab Tiền) | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (settlement không thêm chi, cash return) |
| AC-162 | chi tiết aside | Nút "Đối chiếu số còn lại" — APPROVED (`reconcile`: balance phải khớp server) | ACC+SA / WF:420-433 | `KT-HS` › drawer › tab Thao tác tiếp theo › nút (đối chiếu hồ sơ ≠ khớp ngân hàng — C-19) | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (reconcile) |
| AC-163 | chi tiết aside | Nút "Đọc lại phiếu lương nguồn" — PAYROLL, maker, ≠ CANCELLED, paid = 0 (`REFRESH_PAYROLL` → DRAFT) | ACC+SA (+maker) / WF:259-283 | `KT-HS` › loại "Lương" › drawer › tab Thao tác tiếp theo › nút | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (refresh) |
| AC-164 | chi tiết aside | Trạng thái đã hủy: chữ "Hồ sơ đã hủy; giữ để tra cứu…" + nút "Khôi phục bản nháp" (maker, `RESTORE`, lý do) | ACC+SA (+maker) / WF:284-293 | `KT-HS` › drawer › tab Thao tác tiếp theo › chữ + nút | ĐỔI CHỖ | CHƯA CÓ → test API RESTORE |
| AC-165 | chi tiết aside | Chữ cho người không phải maker trên DRAFT/REJECTED "Người lập cần hoàn thiện và gửi duyệt trước…" | ACC+SA / — | `KT-HS` › drawer › tab Thao tác tiếp theo › chữ — sai với hồ sơ thường (không ai khác cần làm) → C-02 | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-166 | chi tiết aside | Nút "Kiểm tra chứng từ" (→ tab Chứng từ), "Xem lịch sử" (→ tab Lịch sử), "Tải lại hồ sơ" | ACC+SA / G-ACC | `KT-HS` › drawer › tab Thao tác tiếp theo › 3 nút phụ (chuyển tab / tải lại) | ĐỔI CHỖ | CHƯA CÓ → RTL |

## 11. §4.11 Form xác nhận thao tác (chế độ `action`) (AC-167…AC-176)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-167 | form xác nhận | Khối giới thiệu (cam): `action.help` + ô "Đối tượng", "Giá trị hồ sơ", "Còn phải thu / chi"; defaults `startAction` (UUID, version, today, remaining, BANK) | ACC+SA / — | `KT-HS` › drawer › bước xác nhận (thay chế độ `action`) › khối tóm tắt — defaults giữ | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-168 | form xác nhận | Select "Loại xử lý" (Quyết toán chi phí / Đã nhận hoàn tiền) — chỉ quyết toán | ACC+SA / WF:368-369 | `KT-HS` › drawer › bước xác nhận › trường (quyết toán) | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` |
| AC-169 | form xác nhận | Ô "Số tiền thực tế (VND)" (số thuần, caption live) — thanh toán & quyết toán | ACC+SA / RU:21-28 | `KT-HS` › drawer › bước xác nhận › trường | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (over-limit) |
| AC-170 | form xác nhận | Ô "Ngày ghi nhận / điều chỉnh" (không tương lai) — thanh toán, quyết toán, duyệt điều chỉnh | ACC+SA / RU:61-70 | `KT-HS` › drawer › bước xác nhận › trường | GIỮ NGUYÊN | CHƯA CÓ → test API ngày tương lai |
| AC-171 | form xác nhận | "Phương thức" (Chuyển khoản thủ công / Tiền mặt) + "Mã giao dịch / số phiếu (không trùng)" — thanh toán, hoàn ứng | ACC+SA / RU:71-75 | `KT-HS` › drawer › bước xác nhận › trường (mã BANK dùng làm gợi ý khớp ở `KT-DS`) | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (duplicate reference) |
| AC-172 | form xác nhận | Textarea "Lý do chưa có chứng từ (nếu có)" — quyết toán chi phí | ACC+SA / WF:372,396-404 | `KT-HS` › drawer › bước xác nhận › trường | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` |
| AC-173 | form xác nhận | Ô "Số còn lại đã đối chiếu (VND)" — đối chiếu | ACC+SA / WF:424-429 | `KT-HS` › drawer › bước xác nhận › trường | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (reconcile) |
| AC-174 | form xác nhận | Textarea "Lý do sai sót…" (`reason`) / "Nội dung kiểm tra…" (`note`), ≤ 1000; bắt buộc theo loại | ACC+SA / `text(…,1000)` | `KT-HS` › drawer › bước xác nhận › trường (quy tắc bắt buộc theo §5.3 giữ) | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` |
| AC-175 | form xác nhận | Fieldset "Xác nhận kiểm tra" — 2 checkbox bắt buộc cho mọi loại thao tác | ACC+SA / — | `KT-HS` › drawer › bước xác nhận › 2 checkbox (nút khóa khi chưa tick) | GIỮ NGUYÊN | CHƯA CÓ → RTL (khóa nút) |
| AC-176 | form xác nhận | Chân "Quay lại kiểm tra" + "Xác nhận · <title>"; sau thành công mở lại chi tiết đúng tab (Tiền / Điều chỉnh / Thông tin), UUID yêu cầu 1 lần/lần mở | ACC+SA / G-ACC + WF | `KT-HS` › drawer › bước xác nhận › chân; sau thành công nhảy tab tương ứng trong drawer | ĐỔI CHỖ | AT `accounting-workflow.test.cjs` (idempotent retry) |

## 12. §4.12 `/accounting/bank` — "Ngân hàng & Đối soát" (`BankReconciliation`) (AC-177…AC-218)

Màn này trở thành `KT-DS`. Bộ lọc nâng cao vào popover "Bộ lọc nâng cao" (nguyên tắc 4); select trạng thái + 4 nút số gộp thành tab trạng thái; drawer khớp gộp với dialog khớp của worklist (xem §0).

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-177 | `/accounting/bank` | Tiêu đề: eyebrow "ĐỐI SOÁT GIAO DỊCH", h1 "Ngân hàng & Đối soát", phụ đề | none / — | `KT-DS` › tiêu đề "Đối soát" + phụ đề | ĐỔI CHỖ | CHƯA CÓ → e2e KT-DS |
| AC-178 | bank | Ô tháng "Kỳ sao kê" (đặt from/to = đầu/cuối tháng; rỗng bị bỏ qua) | none / RA:604-628 | `KT-DS` › thanh lọc › "Kỳ" | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (date) |
| AC-179 | bank | Tiêu đề bộ lọc "Tìm đúng giao dịch" + "Hướng dẫn ↗" → `/accounting/guide#doi-soat` | none / — | `KT-DS` › "Bộ lọc nâng cao" › liên kết Hướng dẫn (→ `KT-TL` › Hướng dẫn `#doi-soat`) | ĐỔI CHỖ | CHƯA CÓ → e2e |
| AC-180 | bank | Ô "Từ ngày" (from ≤ to, ≤ 366 ngày) | none / RA:607-608 | `KT-DS` › bộ lọc nâng cao › "Từ ngày" | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (date) |
| AC-181 | bank | Ô "Đến ngày" (mặc định hôm nay ⇒ lần đầu chỉ xem hôm nay) | none / RA:607-608 | `KT-DS` › bộ lọc nâng cao › "Đến ngày" | ĐỔI CHỖ | AT `accounting-bank.test.cjs` |
| AC-182 | bank | Nút "Hôm nay · Chưa đối soát" (from=to=hôm nay, UNMATCHED; không reset bộ lọc khác) | none / — | `KT-DS` › chip nhanh "Hôm nay · Chưa khớp" (giữ: không reset bộ lọc khác) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-183 | bank | Ô tìm "Mã, người nhận, nội dung, số tiền" (300 ms; ≤ 120; substring hoặc đúng số tiền) | none / RA:610-615 | `KT-DS` › ô tìm | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (search) |
| AC-184 | bank | Ô "Lọc đúng số tài khoản ngân hàng" (`b.account` đúng chuỗi; chỉ khớp sao kê legacy vì dòng mới lưu `ID:<uuid>`) | none / RA:615 | `KT-DS` › bộ lọc nâng cao › "Số tài khoản (sao kê cũ)" — giữ, ẩn hay thay bằng tên tài khoản → C-10 | CẦN LÀM RÕ | CHƯA CÓ → test API filter account |
| AC-185 | bank | Select "Trạng thái đối soát" (Tất cả / Chưa đối soát / Đã khớp / Cần kiểm tra · đã đảo; mặc định UNMATCHED) | none / RA:609,616 | `KT-DS` › tab trạng thái (Chưa khớp mặc định / Đã khớp / Cần kiểm tra / Tất cả) — gộp với 4 nút số AC-190…193 | GỘP | AT `accounting-bank.test.cjs` (invalid state) |
| AC-186 | bank | Select "Lọc theo tài khoản đã khai báo" (cả tài khoản ngừng dùng; `accounts?all=1`) | none / RA:611,615 | `KT-DS` › bộ lọc "Tài khoản" (gồm ngừng dùng; lỗi tải danh mục nuốt im như hôm nay → nên hiện) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-187 | bank | Select "Lọc theo chiều giao dịch" (vào và ra / vào / ra) | none / RA:612 | `KT-DS` › bộ lọc nâng cao › "Chiều" | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-188 | bank | Select "Lọc theo loại giao dịch" ("Mọi loại" + 7 nhãn) | none / RA:613 | `KT-DS` › bộ lọc nâng cao › "Loại" (cùng 7 nhãn với `KT-DT`) | ĐỔI CHỖ | WT `statement-import.test.ts` (nhãn phân loại) |
| AC-189 | bank | Nút "Xuất Excel · mọi trang" (`export=1`, ≤ 10.000, `exceljs`, file `Doi-soat-<from>-<to>.xlsx`, 8 cột; cột Tài khoản in `ID:<uuid>`) | none / RA:621 | `KT-BC` › "Xuất Excel giao dịch" (giữ bộ lọc đang chọn, cùng tên file/cột; lối tắt ở `KT-DS` › "Thêm") — cột Tài khoản in chuỗi thô → C-10 | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (export) |
| AC-190 | bank | Nút số "Tất cả: n" (đếm không theo trạng thái) | none / RA:619 | `KT-DS` › tab trạng thái "Tất cả (n)" | GỘP | AT `accounting-bank.test.cjs` (summary) |
| AC-191 | bank | Nút số "Đã khớp: n" | none / RA:619 | `KT-DS` › tab trạng thái "Đã khớp (n)" | GỘP | AT `accounting-bank.test.cjs` |
| AC-192 | bank | Nút số "Chưa khớp: n" | none / RA:619 | `KT-DS` › tab trạng thái "Chưa khớp (n)" | GỘP | AT `accounting-bank.test.cjs` |
| AC-193 | bank | Nút số "Cần kiểm tra: n" (dòng có movement đã đảo; **không có gỡ khớp**) | none / RA:619 | `KT-DS` › tab trạng thái "Cần kiểm tra (n)" — dòng ở đây không có hành động giải quyết (không gỡ khớp/khớp lại) → C-07 | CẦN LÀM RÕ | AT `accounting-bank.test.cjs` |
| AC-194 | bank | Nút số "Chưa phân loại: n" (đặt loại = UNCLASSIFIED + UNMATCHED) | none / RA:619 | `KT-DS` › chip "Chưa phân loại (n)" (+ liên kết sang `KT-CXL` nhóm chưa phân loại) | GỘP | AT `accounting-bank.test.cjs` |
| AC-195 | bank | Dòng tổng "Tổng theo bộ lọc · mọi trang: Thu … · Chi …. Đây là dữ liệu sao kê đã nhập." | none / RA:619 | `KT-DS` › dòng tổng dưới tab trạng thái — chữ "đã nhập" sai với dòng SePay → C-08 | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (summary) |
| AC-196 | bank | Dải nguồn cố định "Sao kê nhập thủ công • Chưa kết nối ngân hàng tự động • Chưa xác định loại tài khoản" (vẫn hiện khi SePay đang chạy) | none / — | `KT-DS` › dải nguồn dữ liệu lấy từ `GET /bank-integration/connections` (như `KT-DT`) thay chữ cố định → C-08 | CẦN LÀM RÕ | CHƯA CÓ → RTL |
| AC-197 | bank | Chữ lỗi đỏ (server text thô) + thông điệp trạng thái | none / — | `KT-DS` › banner lỗi/trạng thái (gắn errorCatalog AC-315, hôm nay chưa) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-198 | bank | Panel gập "＋ Nhập sao kê mới — Chọn tài khoản · Xem trước · Xác nhận" (đóng mặc định); sau nhập reset trang + tải lại | none / — | `KT-DS` › nút "Nhập sao kê" › drawer nhập (chứa AC-219…231); sau nhập reset trang + tải lại | ĐỔI CHỖ | CHƯA CÓ → e2e nhập sao kê |
| AC-199 | bank | Mục "Giao dịch cần xử lý" + "50 dòng / trang" | none / RA:622 | `KT-DS` › bảng hàng đợi (50/trang) | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (paging) |
| AC-200 | bank | Đếm "<total> giao dịch · Trang n" | none / RA:620 | `KT-DS` › bảng › đếm | ĐỔI CHỖ | AT `accounting-bank.test.cjs` |
| AC-201 | bank | Nút "Trước" | none / — | `KT-DS` › bảng › phân trang | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-202 | bank | Nút "Sau" (`hasMore`) | none / RA:623 | `KT-DS` › bảng › phân trang | ĐỔI CHỖ | AT `accounting-bank.test.cjs` (paging) |
| AC-203 | bank | Thanh chọn nhiều "Đã chọn n giao dịch" + select loại + "Áp dụng" / "Bỏ chọn" (`classify` ≤ 100 id, all-or-nothing; id chọn không xóa khi đổi trang; select đủ 7 nhãn bất kể chiều) | none / BS:193-216 | `KT-DS` › bảng › chọn nhiều › thanh hành động (giữ ≤ 100, all-or-nothing, thông điệp; đề xuất xóa chọn khi đổi trang/bộ lọc và chỉ đưa nhãn hợp chiều) | ĐỔI CHỖ | AT `accounting-bank-m1-http.test.ts` (bulk, classification rules) |
| AC-204 | bank | Đoạn giải thích "Phân loại … chỉ là ghi nhận bản chất giao dịch…" | none / — | `KT-DS` › chú giải "Phân loại là gì" (tooltip / "Thêm"; nguyên văn giữ) | ĐỔI CHỖ | CHƯA CÓ → snapshot |
| AC-205 | bank | Tiêu đề bảng 9 cột (checkbox, Ngày · Tài khoản, Nội dung · Mã, Tiền vào, Tiền ra, Số dư sau GD, Phân loại, Trạng thái, Thao tác); "(tự sinh)"; không sort | none / RA:622 | `KT-DS` › bảng (cột "Số dư sau GD" vào tùy chọn cột; "(tự sinh)" giữ; vẫn không sort) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-206 | bank | Checkbox hàng "Chọn giao dịch <reference>" (chỉ dòng chưa khớp) | none / — | `KT-DS` › bảng › checkbox hàng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-207 | bank | Select phân loại từng hàng (nhãn hợp chiều; áp dụng ngay; hàng đã khớp hiện "Theo hồ sơ thu/chi") | none / BS:193-216 | `KT-DS` › bảng › cột Phân loại (inline) + `KT-DT` › drawer giao dịch › tab Phân loại — cùng API | GỘP | AT `accounting-bank-m1-http.test.ts` |
| AC-208 | bank | Ô trạng thái "Cần kiểm tra: khoản đã đảo" / "Đã khớp · <title>" / "Chưa khớp" | none / — | `KT-DS` › bảng › cột Trạng thái | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-209 | bank | Nút hàng "Đối soát" (chỉ chưa khớp) → mở drawer khớp | none / — | `KT-DS` › hàng › nút "Khớp" → drawer "Khớp" (AC-211) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-210 | bank | Rỗng "Chưa có sao kê trong kỳ. Chọn file để bắt đầu." (cũng sau lỗi) | none / — | `KT-DS` › trạng thái rỗng (tách rỗng khỏi lỗi — nguyên tắc 6) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-211 | bank | Drawer khớp `role="dialog"` "Xác nhận đối soát" / "Ghép giao dịch <reference>" + câu quy tắc; focus trap, Esc, trả focus | none / — | `KT-DS` › drawer "Khớp giao dịch <reference>" — gộp với dialog worklist AC-290: mục "Hồ sơ gợi ý" (`GET /bank/:id/candidates`) + mục "Tìm hồ sơ khác (mọi ngày)" (ứng viên `GET /bank`); focus trap/Esc/trả focus giữ | GỘP | CHƯA CÓ → e2e drawer khớp (focus trap, Esc) |
| AC-212 | bank | Select "Khoản thu chi" (ứng viên từ `GET /bank` `candidates[≤50]`, client giữ cùng số tiền + chiều; "trang n") | none / RA:626 | `KT-DS` › drawer "Khớp" › mục "Tìm hồ sơ khác (mọi ngày)" › chọn hồ sơ (giữ lọc client cùng tiền + chiều — AC-R14) | GỘP | CHƯA CÓ → test API `candidates` shape |
| AC-213 | bank | Nút "Khoản chi trước" / "Khoản chi sau" (`candidatePage`, tải lại cả danh sách) | none / RA:625-627 | `KT-DS` › drawer "Khớp" › mục "Tìm hồ sơ khác" › phân trang ứng viên | GỘP | CHƯA CÓ → RTL |
| AC-214 | bank | Ô "Căn cứ đối soát" (bắt buộc) | none / BK:31 | `KT-DS` › drawer "Khớp" › ô căn cứ (dùng chung cho hai nguồn gợi ý) | GỘP | CHƯA CÓ → RTL |
| AC-215 | bank | Checkbox "Tôi đã đối chiếu người nhận, tài khoản, nội dung, ngày và số tiền với sao kê ngân hàng." | none / BK:30 | `KT-DS` › drawer "Khớp" › checkbox (nguyên văn giữ) | GỘP | CHƯA CÓ → RTL |
| AC-216 | bank | Nút chính "Xác nhận khớp" (`POST /bank/:id/match`: SHARED, chưa khớp, movement BANK đúng tiền + chiều, ACCOUNT_MISMATCH; không tạo dòng tiền; **không có gỡ khớp**) | none / BK:21-37 | `KT-DS` › drawer "Khớp" › nút chính "Khớp" — không có "gỡ khớp" ở bất kỳ đâu → C-07 | GỘP | AT `accounting-bank.test.cjs` (explicit match), `accounting-bank-m1-http.test.ts` (match still works), `accounting-m2-http.test.ts` (reconcile with existing record) |
| AC-217 | bank | Nút "Đóng" | none / — | `KT-DS` › drawer "Khớp" › "Đóng" | GỘP | CHƯA CÓ → RTL |
| AC-218 | bank | Mã chết: `file()` (parser 5 cột cũ, 2 MB/100 dòng), `template()` ("Mau-nhap-sao-ke-ACB.xlsx"), state `preview` — không được gọi | none / — | Không có vị trí (mã chết) — ý định "tải mẫu" chỉ đưa vào `KT-DS` › drawer nhập › "Tải mẫu" nếu chủ SP muốn (hướng dẫn cũ còn mô tả — C-02); xem AC-H01 | ĐANG HỎNG | CHƯA CÓ → lint mã chết |

## 13. §4.13 Bộ nhập sao kê (`StatementImportPanel`, trong AC-198) (AC-219…AC-231)

Cả khối giữ nguyên luồng 2 bước; chỉ đổi vỏ (panel gập → drawer nhập của `KT-DS`).

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-219 | bộ nhập | Chữ giới thiệu "Sao kê do bạn nhập, hệ thống không kết nối ngân hàng…" | none / — | `KT-DS` › drawer nhập › chữ giới thiệu — câu "không kết nối ngân hàng" sai khi có SePay → C-08 | GIỮ NGUYÊN | CHƯA CÓ → snapshot |
| AC-220 | bộ nhập | Khối "Chưa có tài khoản ngân hàng nào được khai báo." + "Mở “Tài khoản & quỹ”" (`null` khi đang tải) | none / RA:335-340 | `KT-DS` › drawer nhập › rỗng danh mục › liên kết → `KT-TL` › Tài khoản & quỹ (thêm trạng thái loading thay `null`) | GIỮ NGUYÊN | CHƯA CÓ → RTL |
| AC-221 | bộ nhập | Select "Tài khoản của sao kê" (tự chọn khi chỉ có 1; đổi ⇒ bỏ lưới) | none / — | `KT-DS` › drawer nhập › select tài khoản | GIỮ NGUYÊN | WT `statement-import.test.ts` (server payload) |
| AC-222 | bộ nhập | Ô tệp "Tệp sao kê (.xlsx hoặc .csv)" (≤ 5 MB, SHA-256 `crypto.subtle`, sheet đầu, cấm công thức/liên kết, không `.xls`) | none / — | `KT-DS` › drawer nhập › ô tệp (mọi quy tắc giữ; `crypto.subtle` cần HTTPS → C-16) | GIỮ NGUYÊN | WT `statement-import.test.ts` (CSV, rows, bad lines) |
| AC-223 | bộ nhập | "Bước 1 · Kiểm tra cột đã nhận": select hàng tiêu đề + 8 select cột; tự nhận 40 hàng đầu; cảnh báo thiếu cột | none / — | `KT-DS` › drawer nhập › Bước 1 (giữ tự nhận cột + thông điệp) | GIỮ NGUYÊN | WT `statement-import.test.ts` (header detection) |
| AC-224 | bộ nhập | Nhớ ánh xạ cột theo tài khoản (`acct-stmt-map:<accountId>`, theo text tiêu đề) | none / — | Logic — không đổi (C-17 máy dùng chung) | GIỮ NGUYÊN | WT `statement-import.test.ts` (mapping memory) |
| AC-225 | bộ nhập | "Bước 2 · Xem trước và kiểm tra lỗi": dòng live (`aria-live`), ghi chú parser, "Tệp này đã được nhập lúc…", cảnh báo chuỗi số dư | none / — | `KT-DS` › drawer nhập › Bước 2 › dòng tóm tắt | GIỮ NGUYÊN | WT `statement-import.test.ts` (balance check, single amount column) |
| AC-226 | bộ nhập | Bảng xem trước (8 cột, lỗi lên đầu, 300 dòng đầu; kết quả server từng dòng) | none / BS:93-124 | `KT-DS` › drawer nhập › Bước 2 › bảng xem trước | GIỮ NGUYÊN | WT `statement-import.test.ts` |
| AC-227 | bộ nhập | Dry-run server tự động (250 ms, chunk 500; `POST /bank/import/preview`; không ghi) | none / BS:141-154 | Logic — không đổi | GIỮ NGUYÊN | AT `accounting-bank-m1-http.test.ts` (preview) |
| AC-228 | bộ nhập | Nút chính "Xác nhận nhập <n> dòng mới" (`POST /bank/import` mỗi chunk; all-or-nothing/chunk; thông điệp thành công/thất bại) | none / BS:157-182 | `KT-DS` › drawer nhập › nút chính (điều kiện bật và thông điệp giữ) | GIỮ NGUYÊN | AT `accounting-bank-m1-http.test.ts` (all-or-nothing, dedupe, conflict, concurrency, generated references) |
| AC-229 | bộ nhập | Nút "Hủy" (bỏ lưới và xem trước) | none / — | `KT-DS` › drawer nhập › "Hủy" | GIỮ NGUYÊN | CHƯA CÓ → RTL |
| AC-230 | bộ nhập | Gợi ý lý do khóa nút ("Sửa hoặc chọn lại cột…" / "Không có dòng mới…" / "Có dòng xung đột/lỗi…") | none / — | `KT-DS` › drawer nhập › gợi ý cạnh nút | GIỮ NGUYÊN | CHƯA CÓ → RTL |
| AC-231 | bộ nhập | `<details>` "Các lần nhập gần đây của tài khoản này (n)" (`GET /bank/imports?accountId`, 20) | none / BS:184-187 | `KT-DS` › drawer nhập › mục gập "Các lần nhập gần đây" | GIỮ NGUYÊN | CHƯA CÓ → test API imports |

## 14. §4.14 `/accounting/accounts` — "Tài khoản & quỹ tiền" (`AccountCatalog`) (AC-232…AC-254)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-232 | `/accounting/accounts` | Tiêu đề "Tài khoản & quỹ tiền" + câu "Nơi giữ tiền có thật…" + liên kết "Không gian Kế toán" | ACC+SA / — | `KT-TL` › mục "Tài khoản & quỹ" › tiêu đề (liên kết → `KT-TQ`) | ĐỔI CHỖ | WT `account-catalog.test.ts` (grep nguồn) |
| AC-233 | accounts | Nút "+ Thêm tài khoản" → form | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › nút → drawer form (AC-241) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-234 | accounts | Thẻ "Đọc trước khi thêm" (4 gạch đầu dòng) | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › thẻ "Đọc trước khi thêm" (nguyên văn giữ — test grep) | ĐỔI CHỖ | WT `account-catalog.test.ts:72-80` (grep nguồn) |
| AC-235 | accounts | Checkbox "Hiện cả tài khoản đã ngừng dùng" (`accounts?all=`) | ACC+SA / AS:122-127 | `KT-TL` › Tài khoản & quỹ › công tắc | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-236 | accounts | Rỗng "Chưa có tài khoản nào." + gợi ý | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › rỗng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-237 | accounts | Thẻ tài khoản (tên, loại, …<last4>, Chủ tài khoản, Cách tính vào sổ, Số dư đầu kỳ) | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › thẻ tài khoản (nhãn `treatment` giữ) | ĐỔI CHỖ | WT `account-catalog.test.ts` (round-trip) |
| AC-238 | accounts | Checklist vàng "Còn thiếu: …" (4 mục) | ACC+SA / ACL:93-100 | `KT-TL` › Tài khoản & quỹ › thẻ › "Còn thiếu" (C-25 về luồng hoàn tất thiết lập) | ĐỔI CHỖ | WT `account-catalog.test.ts` (missing-setup) |
| AC-239 | accounts | Nút thẻ "Sửa" → form prefill | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › thẻ › "Sửa" | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-240 | accounts | Nút "Ngừng dùng" / "Bật lại" (`PUT` `{version,isActive}`; VERSION_REQUIRED/STALE_VERSION) | ACC+SA / AS:141-163 | `KT-TL` › Tài khoản & quỹ › thẻ › nút (thông điệp giữ) | ĐỔI CHỖ | AT `accounting-accounts-http.test.ts` (deactivate, versioning) |
| AC-241 | accounts | Form "Thêm tài khoản / quỹ" / "Sửa: <name>" (`POST`/`PUT`; đóng sau khi server trả lời) | ACC+SA / AS:129-163 | `KT-TL` › Tài khoản & quỹ › drawer form (chứa AC-242…254; đóng sau phản hồi — test grep) | ĐỔI CHỖ | WT `account-catalog.test.ts` (notice after server answer, grep nguồn) |
| AC-242 | accounts › form | Ô "Tên gọi dễ nhớ" (≤ 100; 409 ACCOUNT_EXISTS) | ACC+SA / AS:52-56 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts`; AT `accounting-accounts-http.test.ts` (duplicates) |
| AC-243 | accounts › form | Select "Loại" (BANK / CASH) | ACC+SA / AS:17,56 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts` |
| AC-244 | accounts › form | Ô "Ngân hàng (tùy chọn)" (BANK) | ACC+SA / AS:57 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts` (validation) |
| AC-245 | accounts › form | Ô "4 số cuối tài khoản (tùy chọn)" (`^\d{4}$`) | ACC+SA / AS:58-60 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts` |
| AC-246 | accounts › form | Ô "Mã tài khoản trên sao kê (tùy chọn)" (≤ 80, duy nhất) — hint hứa tự chọn tài khoản khi nhập sao kê, **bộ nhập không dùng** | ACC+SA / AS:63 | `KT-TL` › Tài khoản & quỹ › form › trường — thực hiện tự chọn hay bỏ lời hứa → C-09 | CẦN LÀM RÕ | AT `accounting-accounts-http.test.ts` |
| AC-247 | accounts › form | Select "Chủ tài khoản (theo khai báo)" (mô tả, không cấp quyền) | ACC+SA / AS:19,76 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts` |
| AC-248 | accounts › form | Ô "Ghi chú chủ tài khoản (tùy chọn)" (≤ 300) | ACC+SA / AS:77 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts` |
| AC-249 | accounts › form | Ô "Số dư đầu kỳ (VND, tùy chọn)" (số nguyên có âm, ≤ 12 chữ số) | ACC+SA / AS:36-43 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts`; AT `accounting-accounts-http.test.ts` (opening balance audit) |
| AC-250 | accounts › form | Ô "Ngày bắt đầu theo dõi số dư" (đi cùng số dư) | ACC+SA / AS:65-67 | `KT-TL` › Tài khoản & quỹ › form › trường | GIỮ NGUYÊN | WT `account-catalog.test.ts` |
| AC-251 | accounts › form | Select "Cách tính vào sổ công ty" (4 giá trị) — **khóa với ACCOUNTANT**, chỉ SA gửi `bookTreatment`; quyết định này mở toàn bộ pipeline ghi sổ từ ngân hàng | SA (ACC khóa) / AS:117-120,131,152 (403) | `KT-TL` › Tài khoản & quỹ › form › trường (khóa + hint cho ACCOUNTANT như hôm nay) | ẨN THEO QUYỀN | WT `account-catalog.test.ts` (treatment select disabled, grep nguồn); AT `accounting-accounts-http.test.ts` (SUPER_ADMIN-only treatment) |
| AC-252 | accounts › form | Nút "Hủy" / "Lưu tài khoản" ("Đang lưu…") | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › form › chân | GIỮ NGUYÊN | CHƯA CÓ → RTL |
| AC-253 | accounts › form | Cảnh báo có thể trùng "Đã có tài khoản cùng ngân hàng và 4 số cuối…" + "Quay lại sửa" / "Đây là tài khoản khác: vẫn thêm" (`confirmDistinct`) | ACC+SA / AS:105-113 | `KT-TL` › Tài khoản & quỹ › form › cảnh báo trùng | GIỮ NGUYÊN | WT `account-catalog.test.ts` (duplicate confirm); AT `accounting-accounts-http.test.ts` |
| AC-254 | accounts › form | Đếm lỗi "Còn n mục cần sửa (chữ đỏ ở trên)." | ACC+SA / — | `KT-TL` › Tài khoản & quỹ › form › đếm lỗi | GIỮ NGUYÊN | WT `account-catalog.test.ts` (validation) |

## 15. §4.15 `/accounting/accounts` — "Kết nối ngân hàng tự động" (`BankConnectionsPanel`) (AC-255…AC-268)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-255 | accounts | Tiêu đề "Kết nối ngân hàng tự động" + câu + nút "+ Thêm kết nối" (khóa khi không còn tài khoản trống); danh sách ACC+SA, quản trị SA | ACC+SA xem; SA quản trị / G-BI, G-BI-SA | `KT-TL` › mục "Kết nối ngân hàng" › tiêu đề + nút (chỉ SA như hôm nay) | ẨN THEO QUYỀN | WT `bank-connections.test.ts` (SUPER_ADMIN gating markers, grep nguồn); AT `bank-provider-http.test.ts` (roles) |
| AC-256 | accounts | Thẻ thông tin (không lưu mật khẩu/OTP; bằng chứng cấp quyền; thử nghiệm tách; dữ liệu đồng bộ; "Kết nối thật đang tắt trên máy chủ…") | ACC+SA / CN:18 | `KT-TL` › Kết nối ngân hàng › thẻ thông tin (nguyên văn giữ — test grep) | ĐỔI CHỖ | WT `bank-connections.test.ts` (strings) |
| AC-257 | accounts | Banner khóa một lần (`role="alert"`): URL webhook, secret, cảnh báo HTTPS, "Tôi đã sao chép, đóng" — không có nút sao chép | SA / CN:187 | `KT-TL` › Kết nối ngân hàng › banner khóa một lần (SA) — đề xuất thêm nút sao chép (không đổi API) | ẨN THEO QUYỀN | WT `bank-connections.test.ts` (webhook URL) |
| AC-258 | accounts | Rỗng "Chưa có kết nối nào. Giao dịch hiện chỉ đến từ sao kê nhập tay." | ACC+SA / — | `KT-TL` › Kết nối ngân hàng › rỗng | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-259 | accounts | Thẻ kết nối (tài khoản, môi trường, `connectionLabel`, câu chế độ đồng bộ, 3 ô Cập nhật/Trạng thái/Xác minh, phạm vi chia sẻ, lỗi gần nhất, cảnh báo) | ACC+SA / CN:88-101 | `KT-TL` › Kết nối ngân hàng › thẻ kết nối (nhãn giữ); bản rút gọn ở `KT-DT` › "Trạng thái đồng bộ" (AC-271/307) | GỘP | WT `cashflow-live.test.ts` (connectionLabel), `sync-summary.test.ts` (không trong npm test) |
| AC-260 | accounts | Cảnh báo sức khỏe (17 mã NOT_GRANTED … UNVERIFIABLE; ERROR đỏ) | ACC+SA / CN:29-86 | `KT-TL` › Kết nối ngân hàng › thẻ › cảnh báo (mã giữ) | ĐỔI CHỖ | WT `sync-summary.test.ts` (không trong npm test) |
| AC-261 | accounts | Nút "Đồng bộ ngay" (ACTIVE + POLLING; **cả hai vai trò**; 409 đang chạy / 502) | ACC+SA / G-BI RB:44-62 | `KT-DT` › tiêu đề › "Đồng bộ ngay" (IA) + `KT-TL` › thẻ kết nối › nút — cùng API, cùng điều kiện (chỉ polling ACTIVE) | GỘP | AT `bank-polling-http.test.ts` (RBAC "sync now" for accountant) |
| AC-262 | accounts | Nút "Ghi nhận chủ tài khoản đã cấp quyền" (PENDING) → form kích hoạt | SA / G-BI-SA | `KT-TL` › Kết nối ngân hàng › thẻ › nút (SA) → drawer kích hoạt (AC-266) | ẨN THEO QUYỀN | AT `bank-provider-http.test.ts` (activate) |
| AC-263 | accounts | Nút "Tạm dừng" (ACTIVE → PAUSED) | SA / CN:190-206 | `KT-TL` › Kết nối ngân hàng › thẻ › nút (SA) | ẨN THEO QUYỀN | AT `bank-polling-http.test.ts` (pause/resume) |
| AC-264 | accounts | Nút "Bật lại" (PAUSED → ACTIVE; không bù kỳ tạm dừng) | SA / CN:195-203 | `KT-TL` › Kết nối ngân hàng › thẻ › nút (SA; ghi rõ không bù kỳ tạm dừng) | ẨN THEO QUYỀN | AT `bank-polling-http.test.ts` |
| AC-265 | accounts | Nút "Chuyển sang giữ kín" / "Mở chia sẻ toàn bộ" → dialog "Đổi phạm vi chia sẻ" (bằng chứng ≥ 10 khi HELD→ALL; luôn gửi `releaseExisting:false`) | SA / CN:209-223 | `KT-TL` › Kết nối ngân hàng › dialog "Đổi phạm vi chia sẻ" (SA) — tùy chọn mở cả giao dịch đang giữ kín chưa có UI → AC-H12 | ẨN THEO QUYỀN | AT `bank-provider-http.test.ts` (sharing scope) |
| AC-266 | accounts | Form "Kích hoạt kết nối" (tick chính chủ, bằng chứng ≥ 10, mã API + cảnh báo TOKEN_WARNING, khóa webhook ≥ 16; LIVE cần cờ server + BANK_SECRETS_KEY; verifyAccount 422) | SA / CN:144-188 | `KT-TL` › Kết nối ngân hàng › drawer "Kích hoạt kết nối" (SA; trường + cảnh báo nguyên văn) | ẨN THEO QUYỀN | WT `bank-connections.test.ts` (activation, token mandatory, warnings); AT `bank-provider-http.test.ts`, `bank-security.test.ts` |
| AC-267 | accounts | Form "Thêm kết nối" (tài khoản, nhà cung cấp SePay / Mô phỏng, cách nhận, môi trường, 4 số cuối, UUID SePay, phạm vi chia sẻ; `authMode` luôn HMAC) | SA / CN:103-130 | `KT-TL` › Kết nối ngân hàng › drawer "Thêm kết nối" (SA; tùy chọn khóa theo cờ server giữ; `authMode` → AC-H06) | ẨN THEO QUYỀN | WT `bank-connections.test.ts` (blank form); AT `bank-provider-http.test.ts` (create) |
| AC-268 | accounts | Nút "Ngắt kết nối" → dialog (lý do ≤ 300 + tick; REVOKED không hoàn tác, xóa khóa) | SA / CN:190-206 | `KT-TL` › Kết nối ngân hàng › dialog "Ngắt kết nối" (SA; lý do + tick giữ — test grep) | ẨN THEO QUYỀN | WT `bank-connections.test.ts` (disconnect needs reason+tick, grep nguồn); AT `bank-provider-http.test.ts` (revoke) |

## 16. §4.16 `/accounting/cashflow` — "Dòng tiền trực tiếp" (`CashflowLive`) (AC-269…AC-283)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-269 | `/accounting/cashflow` | Tiêu đề "Dòng tiền trực tiếp" + phụ đề theo `anyLive()` + liên kết "Ngân hàng & Đối soát", "Tài khoản & quỹ" | ACC+SA / G-BI | `KT-DT` › tiêu đề "Dòng tiền" + phụ đề trạng thái đồng bộ (quy tắc `anyLive` giữ — AC-R15); liên kết → `KT-DS`, `KT-TL` | ĐỔI CHỖ | WT `cashflow-live.test.ts` (anyLive) |
| AC-270 | cashflow | Tự làm mới 30 s khi tab hiện (4 lời gọi) | ACC+SA / G-BI | Logic — không đổi (C-23 về limiter) | GIỮ NGUYÊN | CHƯA CÓ → unit timer |
| AC-271 | cashflow | Panel "Kết nối ngân hàng" (thẻ chỉ đọc, "Giao dịch riêng tư được giữ kín", rỗng) | ACC+SA / G-BI | `KT-DT` › khối "Trạng thái đồng bộ" (gộp với AC-307; quản trị vẫn ở `KT-TL`) | GỘP | WT `cashflow-live.test.ts` |
| AC-272 | cashflow | Checkbox "Xem dữ liệu thử nghiệm / chưa xác minh…" + banner vàng (`sandbox=1`) | ACC+SA / RB:70,79-80 | `KT-DT` › "Thêm" › công tắc dữ liệu thử nghiệm + banner vàng (nguyên văn giữ) | ĐỔI CHỖ | WT `cashflow-live.test.ts` |
| AC-273 | cashflow | Ô "Tiền vào trong kỳ" (`flow/summary`; **không chọn kỳ** — luôn tháng hiện tại) | ACC+SA / FU:184-251 | `KT-DT` › dải số › "Tiền vào trong kỳ" — không có bộ chọn kỳ dù API hỗ trợ → C-11 | ĐỔI CHỖ | AT `bank-provider-http.test.ts` (flow summary) |
| AC-274 | cashflow | Ô "Tiền ra trong kỳ" | ACC+SA / FU | `KT-DT` › dải số | ĐỔI CHỖ | AT `bank-provider-http.test.ts` |
| AC-275 | cashflow | Ô "Tiền đã cấp cho kế toán (đã xác nhận)" + "<n> khoản còn chờ xác minh" | ACC+SA / FU:218-222 | `KT-DT` › dải số + `KT-TQ` › 3 số tiền cấp › "Đã cấp" (cùng nguồn funding) | GỘP | AT `bank-provider-http.test.ts` |
| AC-276 | cashflow | Ô "Các khoản chi đã xác minh" (OUT trên COMPANY, EXPENSE hoặc đã đối soát; "Chưa tính" khi chưa có COMPANY) | ACC+SA / FU:223-227 | `KT-DT` › dải số + `KT-TQ` › "Đã chi" | GỘP | AT `bank-provider-http.test.ts` |
| AC-277 | cashflow | Ô "Còn chưa quyết toán" (= funded − spent; khác số co-founder AC-302) | ACC+SA / FU:241-244 | `KT-DT` › dải số (ghi rõ khác "Chưa quyết toán" của `KT-TQ`) | ĐỔI CHỖ | AT `bank-provider-http.test.ts` |
| AC-278 | cashflow | Ô "Giao dịch chưa phân loại" / "Giao dịch chưa khớp" | ACC+SA / FU:189-191 | `KT-DT` › dải số (bấm → `KT-CXL` / `KT-DS`) | ĐỔI CHỖ | AT `bank-provider-http.test.ts` |
| AC-279 | cashflow | Panel "Số dư: ngân hàng và sổ là hai việc khác nhau" (bảng tài khoản; giữ kín / chưa báo; `bookBalance.available` luôn false) | ACC+SA / FU:196-204 | `KT-DT` › bảng "Số dư theo tài khoản" (chữ ngân hàng ≠ sổ giữ — AC-R17; số dư sổ ở `KT-BC` AC-309) | ĐỔI CHỖ | WT `cashflow-live.test.ts` (bank vs book wording, grep nguồn); AT `bank-provider-http.test.ts` (privacy of balances) |
| AC-280 | cashflow | Panel "Chênh lệch và giao dịch thiếu" (`quality`, `difference`) | ACC+SA / FU:205-217 | `KT-DT` › khối "Chênh lệch và giao dịch thiếu" | ĐỔI CHỖ | AT `bank-provider-http.test.ts` |
| AC-281 | cashflow | Panel "Đề xuất ghép tiền cấp (cần bạn xác nhận)" + checkbox gợi ý yếu + thẻ cặp (bằng chứng; HELD chỉ lộ khi STRONG) + rỗng | ACC+SA / FU:43-72 | `KT-DT` › khối "Đề xuất ghép tiền cấp" (+ checkbox); cũng liệt kê ở `KT-CXL` › nhóm "Tiền cấp cần xác nhận" | GỘP | AT `bank-provider-http.test.ts` (funding suggestions/weak) |
| AC-282 | cashflow | Nút "Xem và xác nhận" → dialog "Xác nhận đây là cùng một lần chuyển tiền cấp" (tick, căn cứ, ack yếu; `funding/confirm`; HELD → SHARED) | ACC+SA / FU:97-131 | `KT-DT` › drawer "Xác nhận tiền cấp" (tick + căn cứ + ack yếu giữ) | ĐỔI CHỖ | WT `cashflow-live.test.ts` (confirm needs note+tick, grep nguồn); AT `bank-provider-http.test.ts` (confirm) |
| AC-283 | cashflow | Panel "Tiền cấp đã ghi nhận" (`funding/transfers`; chờ xác minh chân còn lại; rỗng) | ACC+SA / FU:168-178 | `KT-DT` › bộ lọc loại = "Tiền cấp" › danh sách "Tiền cấp đã ghi nhận" — hoàn tất/gỡ → AC-325/AC-326 | ĐỔI CHỖ | AT `bank-provider-http.test.ts` |

## 17. §4.17 `/accounting/worklist` — "Việc cần làm với giao dịch ngân hàng" (`BankWorklist`) (AC-284…AC-295)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-284 | `/accounting/worklist` | Tiêu đề + câu "Chỉ hiện giao dịch thật, đã xác minh…" + liên kết + "Tải lại" (`bank/worklist`, `parties?limit=50`; chỉ SHARED/REAL/VERIFIED hoặc MANUAL) | ACC+SA / CF:15-45 | `KT-CXL` › tiêu đề "Cần xử lý" + "Tải lại"; liên kết → `KT-DS`, `KT-TQ`; điều kiện lọc server giữ (AC-M05) | ĐỔI CHỖ | WT `m2-worklist-cofounder.test.ts` (grep nguồn, không trong npm test); AT `accounting-m2-http.test.ts` (work lists + HELD privacy) |
| AC-285 | worklist | Mục "1. Chưa phân loại (n)" + gợi ý + rỗng + "Hiện n giao dịch cũ nhất; còn m…"; thẻ dòng (±tiền, ngày, tài khoản, mã, nội dung, 4 bước, cảnh báo) | ACC+SA / CF:29 | `KT-CXL` › nhóm "Giao dịch ngân hàng chưa phân loại (n)" (20 cũ nhất + "còn m"); thẻ dòng = hàng của `KT-DT` bảng giao dịch | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-286 | worklist | Mỗi dòng: select "Loại giao dịch" (nhãn hợp chiều, không UNCLASSIFIED) + ý nghĩa + nút "Phân loại" (`classify` 1 id) | ACC+SA / BS:193-216 | `KT-CXL` › hàng › select + "Phân loại" và `KT-DT` › drawer giao dịch › tab Phân loại — cùng API, cùng nhãn theo chiều (AC-R13) | GỘP | AT `accounting-m2-http.test.ts` (classification), `accounting-bank-m1-http.test.ts` |
| AC-287 | worklist | Mục "2. Đã phân loại, chưa ghi sổ (n)" + gợi ý "một bước, không cần người duyệt" + rỗng + `actionFor().text` | ACC+SA / CF:30 | `KT-CXL` › nhóm "Đã phân loại, chưa ghi sổ (n)" | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-288 | worklist | Nút "Tạo hồ sơ từ giao dịch" (khóa khi `bookTreatment ≠ COMPANY`; UUID yêu cầu tạo lúc bấm) → form AC-289 | ACC+SA / — | `KT-DT` › drawer giao dịch › nút "Ghi nhận thành hồ sơ" (lối tắt từ `KT-CXL` hàng và `KT-DS` › "Tạo mới") — chặn bởi AccountingEntry_check trên DB dựng từ migration — xem tài liệu 30 | ĐANG HỎNG | WT `m2-worklist-cofounder.test.ts` (record id once per dialog, grep nguồn) |
| AC-289 | worklist | Form "Tạo hồ sơ <label>: ±<money> (<reference>)" (Nội dung, Mục đích, Đối tượng/Tên, Ghi chú, Lý do thiếu chứng từ) → `POST /bank/:id/create-entry` (`createEntryFromLine`: 1 hồ sơ APPROVED `postedDirectly` + 1 movement + link, một giao dịch; mã từ chối) | ACC+SA / BP:29-83 | `KT-DT` › drawer giao dịch › form "Tạo hồ sơ <label>" (trường, mặc định `noParty`, mã lỗi `postErrors`, `replay` giữ) — chặn bởi AccountingEntry_check trên DB dựng từ migration — xem tài liệu 30 (`bankPosting.ts:63-64` INSERT `approvedBy = createdBy`) | ĐANG HỎNG | AT `accounting-m2-http.test.ts` (create-entry, parallel clicks — trên DB `db push`, không phát hiện); CHƯA CÓ → ca PGlite dựng từ migration |
| AC-290 | worklist | Nút "Khớp với hồ sơ có sẵn" → dialog (ứng viên server ±10 ngày với lý do, ≤ 10; căn cứ; tick; "Khớp") (`candidates` + `match`) | ACC+SA / BP:87-111, BK:21-37 | `KT-DS` › drawer "Khớp" › mục "Hồ sơ gợi ý" (gộp với AC-211; lối tắt từ `KT-CXL` hàng / `KT-DT` drawer) — hai luật ứng viên khác nhau → C-07 | GỘP | AT `accounting-m2-http.test.ts` (reconcile with existing record) |
| AC-291 | worklist | Nút "Phân loại lại" (→ UNCLASSIFIED) | ACC+SA / BS:193-216 | `KT-DT` › drawer giao dịch › "Đưa về chưa phân loại" (và `KT-CXL` hàng) | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-292 | worklist | Thẻ "Tiền co-founder cấp (n)" và "Chuyển nội bộ (n)" (chỉ đọc; **không tạo hồ sơ**) | ACC+SA / CF:31-32 | `KT-DT` › bộ lọc loại = "Tiền cấp" / "Chuyển nội bộ" (chỉ đọc, không nút tạo — AC-M02) + tổng "Đã cấp" ở `KT-TQ` | GỘP | AT `accounting-m2-http.test.ts` (:175 NOT_POSTABLE) |
| AC-293 | worklist | Chữ 4 bước "<xác minh> · <loại> · <đối soát> · <ghi sổ>" (`movementId` null ⇒ luôn "Chưa đối soát/Chưa ghi sổ") | ACC+SA / BWL:77-84 | `KT-DT` › bảng giao dịch › cột "Bước" (4 đoạn) — nên truyền `movementId` thật | ĐỔI CHỖ | WT `m2-worklist-cofounder.test.ts` (worklistLogic) |
| AC-294 | worklist | Cảnh báo vàng tài khoản không COMPANY "Tài khoản này chưa được SUPER_ADMIN xác định…" | ACC+SA / — | `KT-DT` › drawer giao dịch › cảnh báo (và `KT-CXL` hàng) | ĐỔI CHỖ | CHƯA CÓ → RTL |
| AC-295 | worklist | Thẻ "Hồ sơ chuyển khoản chưa thấy trên ngân hàng (n)" (`recordsMissingOnBank`, 3 ngày; hàng không bấm được) | ACC+SA / CF:33-44 | `KT-CXL` › nhóm cùng tên — hàng chưa mở được hồ sơ (cần liên kết `KT-HS` drawer) → C-26 | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |

## 18. §4.18 `/accounting/cofounder` — "Tiền đã cấp, đã chi và chưa quyết toán" (`CofounderDashboard`) (AC-296…AC-310)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-296 | `/accounting/cofounder` | Tiêu đề + câu "Chỉ gồm giao dịch thật…" + liên kết "Việc với sao kê", "Dòng tiền trực tiếp"; ACCOUNTANT cũng xem được | ACC+SA / — | `KT-TQ` › khối "Tiền cấp" (ACC+SA như hôm nay; đối tượng xem → C-12); liên kết → `KT-CXL`, `KT-DT` | ĐỔI CHỖ | WT `m2-worklist-cofounder.test.ts` (cofounder screen items, grep nguồn) |
| AC-297 | cofounder | Select "Khoảng thời gian" (Từ trước đến nay / Tháng này / 30 ngày gần nhất; `cofounder/summary?from&to`) | ACC+SA / RB:72-78 | `KT-BC` › "Số liệu kỳ" › chọn khoảng; `KT-TQ` dùng mặc định "Từ trước đến nay" | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` (co-founder summary) |
| AC-298 | cofounder | Tự làm mới 30 s khi tab hiện | ACC+SA / G-BI | Logic — không đổi | GIỮ NGUYÊN | WT `m2-worklist-cofounder.test.ts` (30 s refresh) |
| AC-299 | cofounder | Thẻ "1. Tổng tiền đã cấp cho kế toán" (`funded`, chờ xác minh) | ACC+SA / CF:102 | `KT-TQ` › 3 số tiền cấp › "Đã cấp" (+ "Đang chờ xác minh thêm") | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-300 | cofounder | Thẻ "2. Tiền kế toán đã chi" (EXPENSE + PURCHASE; 3 gạch phụ; "Chưa tính được…" khi chưa có COMPANY) | ACC+SA / CF:103-107 | `KT-TQ` › 3 số tiền cấp › "Đã chi" (+ 3 dòng phụ; chữ "Chưa tính được" giữ) | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-301 | cofounder | Thẻ "Tiền cấp còn lại" (= funded − total out) | ACC+SA / CF:176-180 | `KT-TQ` › ô "Đã cấp" › dòng phụ "Còn lại"; chi tiết ở `KT-BC` | GỘP | AT `accounting-m2-http.test.ts` |
| AC-302 | cofounder | Thẻ "5. Tiền còn chưa quyết toán" (+ 5 gạch giải thích) | ACC+SA / CF:117-131 | `KT-TQ` › 3 số tiền cấp › "Chưa quyết toán" (gạch giải thích ở `KT-BC`) | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-303 | cofounder | Thẻ "3a. Chi theo đối tượng" (top 20; rỗng) | ACC+SA / CF:110-112 | `KT-BC` › bảng "Chi theo đối tượng" | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-304 | cofounder | Thẻ "3b. Chi theo mục đích" (top 30) | ACC+SA / CF:113-115 | `KT-BC` › bảng "Chi theo mục đích" | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-305 | cofounder | Thẻ "4. Khoản chưa phân loại" + "Phân loại ngay" → `/accounting/worklist` | ACC+SA / CF:106-107 | `KT-TQ` › "Cần xử lý hôm nay" › dòng "Chưa phân loại (n)" → `KT-CXL` | GỘP | AT `accounting-m2-http.test.ts` |
| AC-306 | cofounder | Thẻ "6. Sai lệch cần xử lý" (7 mã, tone; rỗng) | ACC+SA / CF:144-158 | `KT-TQ` › "Cần xử lý hôm nay" › "Sai lệch" (mã/tone giữ) + `KT-CXL` › nhóm "Sai lệch" | GỘP | AT `accounting-m2-http.test.ts` |
| AC-307 | cofounder | Thẻ "7. Trạng thái đồng bộ ngân hàng" (câu tươi mới theo kết nối cũ nhất + hàng/kết nối) | ACC+SA / CF:160-163 | `KT-DT` › khối "Trạng thái đồng bộ" (quy tắc "kết nối cũ nhất" giữ — AC-R16) | GỘP | WT `sync-summary.test.ts` (không trong npm test) |
| AC-308 | cofounder | Thẻ "Giao dịch đang ở bước nào" (7 bước, không gộp) | ACC+SA / CF:135-142 | `KT-BC` › "Giao dịch đang ở bước nào" | ĐỔI CHỖ | AT `accounting-m2-http.test.ts` |
| AC-309 | cofounder | Thẻ "Số dư theo sổ và số dư ngân hàng báo" (theo tài khoản COMPANY; blockers; giữ kín không đếm; chênh lệch) | ACC+SA / CF:51-88 | `KT-BC` › "Số dư sổ" (chỉ khi đủ dữ liệu; blockers + "chưa tính được" giữ; private không đếm — AC-M03) | ĐỔI CHỖ | WT `m2-worklist-cofounder.test.ts` (grep `Số dư theo sổ:`); AT `accounting-m2-http.test.ts` (book balance) |
| AC-310 | cofounder | Ghi chú chân (`data.notes`) | ACC+SA / CF:197-200 | `KT-BC` › ghi chú | ĐỔI CHỖ | CHƯA CÓ → RTL |

## 19. §4.19 `/accounting/guide` và hệ hướng dẫn trong ngữ cảnh (AC-311…AC-315)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-311 | `/accounting/guide` | Đầu trang: "← Quay lại Không gian Kế toán", h1, 2 câu chú thích (ảnh 31/10/2026) | none / — | `KT-TL` › "Hướng dẫn" › tiêu đề (liên kết quay lại → `KT-TQ`) | ĐỔI CHỖ | CHƯA CÓ → e2e |
| AC-312 | guide | Mục lục 10 anchor (`#tong-quan` … `#kiem-tra`) | none / — | `KT-TL` › Hướng dẫn › mục lục (hash giữ nguyên) | ĐỔI CHỖ | CHƯA CÓ → e2e anchor |
| AC-313 | guide | 10 chương (bước, "Kết quả & lưu ý", ảnh `/accounting-guide/v1/*.png`, "↑ Về mục lục") — **nội dung trước M1/M2** (mẫu 5 cột, 100 dòng/2 MB, ACB, "người khác duyệt", tên tab cũ) | none / — | `KT-TL` › Hướng dẫn › chương — phải viết lại + chụp lại theo mô hình ghi nhận trực tiếp và bộ nhập mới → C-02 | CẦN LÀM RÕ | CHƯA CÓ → e2e |
| AC-314 | mọi màn | `GuidePanel` (nút "Hướng dẫn" + "Mới", panel bước/ghi chú vai trò/"Cần nhớ"; auto-open 1 lần theo `fp_guide_v1`) | ACC+SA (topic roles) / — | Mọi màn KT › nút "Hướng dẫn" (topic `finance-home` → `KT-TQ`, `entry-list` → `KT-HS`, `entry-detail` → `KT-HS` drawer); cơ chế giữ | GIỮ NGUYÊN | WT `guide-foundation.test.ts` (guideState) |
| AC-315 | mọi màn | errorCatalog `errorWithFix` (regex → gợi ý sửa; chưa dùng ở BR/SP) | ACC+SA / — | Logic — không đổi; mở rộng sang `KT-DS` (bank + bộ nhập hôm nay in chữ thô) | GIỮ NGUYÊN | WT `guide-foundation.test.ts` (errorCatalog) |

## 20. §4.20 Điều hướng toàn cục và hand-off (AC-316…AC-322)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-316 | shell | Mục rail "Không gian Kế toán" (prefix `/accounting/*` active) | ACC+SA / — | `SH-RAIL` › "Kế toán" (prefix active giữ; cùng `NAV_ITEMS`) | ĐỔI CHỖ | WT `financial-role-gating.test.ts` (grep nav lines) |
| AC-317 | shell | Lệnh palette "Không gian Kế toán — Thu chi, tạm ứng…" (chỉ `/accounting`) | ACC+SA / — | `SH-CMD` › "Kế toán" (giữ; đề xuất thêm 6 lệnh con KT-CXL/DT/HS/DS/BC/TL) | GIỮ NGUYÊN | WT `financial-role-gating.test.ts` (grep) |
| AC-318 | shell | Tab dưới mobile "Không gian Kế toán" (active chỉ khi đúng `/accounting`) | ACC+SA / — | `SH-TAB` › "Kế toán" — active exact-match ≠ rail prefix → C-28 | GIỮ NGUYÊN | WT `financial-role-gating.test.ts` |
| AC-319 | shell | Tiêu đề header "Kế toán nội bộ" cho mọi `/accounting/*` | — / — | `SH-HEAD` › "Kế toán › <tên màn KT>" | ĐỔI CHỖ | CHƯA CÓ → e2e |
| AC-320 | shell | Mục `Sidebar` cũ "Kế toán nội bộ" — component không được import ở đâu, test vẫn grep | ACC+SA / — | Không render (mã chết); ý định = `SH-RAIL`; test còn grep → AC-H03 | ĐANG HỎNG | WT `financial-role-gating.test.ts:26-31` (grep nguồn) |
| AC-321 | Lương → payroll | Hand-off "Nhập Excel / phát phiếu →" → `/timesheets?month&tab=payroll`; guard payroll `requirePayrollOrAccountant` (ACC+SA) / `requirePayrollAdmin` (SA: tạo/xóa/phát hành kỳ, **duyệt/từ chối điều chỉnh phiếu**) | ACC+SA / PY:53-86,105-151 | `KT-HS` › loại "Lương" › liên kết → `PY-WS` tab "Lập & gửi lương" (route + guard giữ); duyệt điều chỉnh lương chỉ SUPER_ADMIN **KHÔNG ĐƯỢC ĐỔI** | GIỮ NGUYÊN | WT `financial-role-gating.test.ts`, `payroll-authority.test.ts` (stale — C-27); AT `accounting-payroll-authority.test.cjs`, `financial-rbac-p0.test.ts` |
| AC-322 | `/reconciliation` | Route cũ (`WorkPayWorkspace initialTab="review"`), không liên kết từ kế toán; trùng chữ "Đối soát" | theo WorkPayWorkspace / — | `PY-DR` (route giữ); trùng tên với `KT-DS`/"Đối chiếu hồ sơ" → C-19 | GIỮ NGUYÊN | CHƯA CÓ → e2e |

## 21. §4.21 Khả năng chỉ có backend (chưa có UI) và tác vụ nền (AC-323…AC-332)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-323 | API | Webhook công khai `POST /bank-webhooks/:connectionId` (tắt mặc định; HMAC/Apikey; 300/phút; inbox) | n/a / theo kết nối | Không cần UI (nhà cung cấp gọi); URL/trạng thái hiện ở `KT-TL` › Kết nối (AC-257) | GIỮ NGUYÊN | AT `bank-provider-http.test.ts` (webhook auth/dedupe/retry) |
| AC-324 | API | `PUT /accounting/parties/:id` (đổi tên / MST / điện thoại / ghi chú / ngừng dùng đối tác) — **không có màn đối tác** | none / G-ACC | `KT-HS` › drawer đối tác (mở từ wizard bước 1 › thẻ đối tác › "Sửa đối tác": tên, MST, điện thoại, ghi chú, ngừng dùng) | CHƯA CÓ UI | AT `accounting-parties-http.test.ts` |
| AC-325 | API | `POST /bank-integration/funding/:id/complete` (gắn chân còn thiếu cho chuyển tiền PENDING_VERIFICATION) | none / G-BI | `KT-DT` › drawer giao dịch (chân tiền cấp chờ xác minh) › "Gắn chân còn lại" | CHƯA CÓ UI | AT `bank-provider-http.test.ts` (missing leg) |
| AC-326 | API | `POST /bank-integration/funding/:id/dissolve` (gỡ ghép tiền cấp; audit BANK_FUNDING_REJECT; nhãn FUNDING giữ) | none / G-BI (cả ACC) | `KT-DT` › drawer giao dịch (tiền cấp đã ghi nhận) › "Gỡ ghép tiền cấp" (lý do) | CHƯA CÓ UI | CHƯA CÓ → test HTTP dissolve |
| AC-327 | API | `POST /bank-integration/inbox/process` (xử lý hàng đợi ngay) | none / G-BI-SA | `KT-TL` › Kết nối ngân hàng › thẻ kết nối webhook › "Xử lý hàng đợi ngay" (SA) | CHƯA CÓ UI | CHƯA CÓ → test HTTP |
| AC-328 | API | Đường nhập sao kê legacy (không `accountId`, 5 cột, ≤ 100 dòng) — chỉ khi tổ chức chưa có tài khoản BANK; UI không gọi được | none / G-ACC | Không có vị trí UI (server, giữ nguyên; không đề xuất UI) | GIỮ NGUYÊN | AT `accounting-bank.test.cjs`, `accounting-bank-m1-http.test.ts` (legacy compat) |
| AC-329 | nền | Lịch polling SePay (tick 10 s, 30–60 s/kết nối, lease 3 phút, backoff) — GET-only | n/a / env | Nền — không đổi; trạng thái hiện ở `KT-DT` › "Trạng thái đồng bộ" và `KT-TL` | GIỮ NGUYÊN | AT `bank-polling-http.test.ts` |
| AC-330 | nền | Worker inbox mỗi phút + `verifyAllPending` + bù lịch sử hàng giờ (TEST/REAL không trộn) | n/a / env | Nền — không đổi | GIỮ NGUYÊN | AT `bank-provider-http.test.ts` (verification) |
| AC-331 | API | `classify` nhận `note` tùy chọn (≤ 500, `classificationNote`) — không có ô nhập | none / G-ACC | `KT-DT` › drawer giao dịch › tab Phân loại › ô "Ghi chú phân loại" | CHƯA CÓ UI | CHƯA CÓ → test API note |
| AC-332 | audit | Các action audit kế toán (`ACCOUNTING_*`, `BANK_CONNECTION_*`, `BANK_FUNDING_*`); hành động cấp hồ sơ ghi `AccountingHistory` | — / — | `SYS-AUD` (hiện như hôm nay) — `ACCOUNTING_BANK_CREATE_ENTRY` thiếu nhãn → C-24 | GIỮ NGUYÊN | AT `financial-rbac-p0.test.ts` (F06 audit visibility) |

## 22. §11.1 Quy tắc nghiệp vụ gắn trong UI — không đổi (AC-R01…AC-R21)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-R01 | logic | Định dạng/phân tích tiền: `BigInt`, hiển thị `1.234.567 đ`, wizard gộp chữ số, form xác nhận số thuần, regex `^[1-9]\d{0,11}$` | — / RU:21-28 | logic — không đổi (`KT-HS` wizard + bước xác nhận) | GIỮ NGUYÊN | WT `entry-wizard.test.ts`; AT `accounting-workflow.test.cjs` |
| AC-R02 | logic | Ngày VN: "hôm nay" = `Date.now()+7h`; client + server chặn ngày tiền trong tương lai | — / RU:61-70 | logic — không đổi | GIỮ NGUYÊN | CHƯA CÓ → unit `today()` |
| AC-R03 | logic | `remaining = amount − paid`; `advanceBalance = paid − returned − expensed`; `balance(e)` | — / RA:101-104 | logic — không đổi (`KT-HS` bảng + drawer, `KT-CXL` hàng việc) | GIỮ NGUYÊN | AT `accounting.test.cjs` (summary) |
| AC-R04 | logic | Chữ thanh toán theo chiều: INCOME & RECEIVABLE = "thu", còn lại = "chi" | — / TY:209-217 | logic — không đổi | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-R05 | logic | Bốn trạng thái độc lập (Hồ sơ / Thanh toán / Ghi sổ / Đối chiếu hồ sơ); "Đã duyệt" ≠ "đã chi"; đối chiếu hồ sơ ≠ khớp ngân hàng | — / FS, NS, GC | logic — không đổi | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-R06 | logic | Maker/checker UI: `isMaker = createdBy === actor`; sửa chỉ DRAFT/REJECTED bởi maker; duyệt/trả lại chỉ SUBMITTED bởi ≠ maker; quyết định điều chỉnh bởi ≠ người yêu cầu | — / AW:477-478 | logic — không đổi (`KT-HS` drawer › tab Thao tác tiếp theo / Điều chỉnh) | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (self-approve refusal) |
| AC-R07 | logic | Hiện nút theo trạng thái (§4.10): thanh toán cần `remaining > 0`, quyết toán cần `advanceBalance > 0`, đọc lại lương cần `paid = 0` | — / AW:1311-1544 | logic — không đổi | GIỮ NGUYÊN | CHƯA CÓ → unit bảng điều kiện nút |
| AC-R08 | logic | Chữ "Bước tiếp theo" một nguồn (`nextStep.ts`) | — / NS:30-72 | logic — không đổi | GIỮ NGUYÊN | WT `guide-foundation.test.ts` (nextStep) |
| AC-R09 | logic | Đếm chip REVIEW = `open.review + open.adjustments` | — / AW:479-488 | logic — không đổi (C-15 nếu chủ SP muốn đổi) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| AC-R10 | logic | Ánh xạ "Xem tất cả" của task → bộ lọc (AC-039) | — / TI:51-58 | logic — không đổi | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts` |
| AC-R11 | logic | Khôi phục nháp: theo người dùng, 24 h, chỉ hồ sơ mới, xóa khi logout | — / EF:84-157 | logic — không đổi | GIỮ NGUYÊN | WT `entry-wizard.test.ts` (drafts) |
| AC-R12 | logic | Phân tích + chunk sao kê: chunk 500, xem trước 300, từ vựng chiều, quy tắc dấu | — / SI, SP:77-176 | logic — không đổi (`KT-DS` drawer nhập) | GIỮ NGUYÊN | WT `statement-import.test.ts` |
| AC-R13 | logic | Từ vựng phân loại + ràng buộc chiều: FUNDING/REVENUE chỉ IN; EXPENSE/PURCHASE/ADVANCE chỉ OUT; chỉ 4 loại "postable" | — / SI:276-287, BWL:5-21 | logic — không đổi (`KT-DS`, `KT-DT`, `KT-CXL`) | GIỮ NGUYÊN | WT `statement-import.test.ts`, `m2-worklist-cofounder.test.ts` |
| AC-R14 | logic | Ứng viên khớp trên trang bank: client giữ cùng `amount` + `direction` | — / BR:37 | logic — không đổi (`KT-DS` drawer "Khớp" › mục "Tìm hồ sơ khác") | GIỮ NGUYÊN | CHƯA CÓ → unit |
| AC-R15 | logic | "Đồng bộ trực tiếp" chỉ khi verified + granted + ACTIVE + không lỗi + LIVE | — / CLL:33-46 | logic — không đổi (`KT-DT`, `KT-TL`) | GIỮ NGUYÊN | WT `cashflow-live.test.ts` |
| AC-R16 | logic | Tươi mới đồng bộ: lần pass **thành công** gần nhất; co-founder dùng kết nối **cũ nhất** | — / CLL:18-31, CDL:24-31 | logic — không đổi (`KT-DT` › "Trạng thái đồng bộ") | GIỮ NGUYÊN | WT `sync-summary.test.ts` (không trong npm test) |
| AC-R17 | logic | Chữ số dư sổ ≠ số dư ngân hàng; chênh lệch chỉ khi cả hai có | — / CDL:49-60, CL:153-170 | logic — không đổi (`KT-DT`, `KT-BC`) | GIỮ NGUYÊN | WT `cashflow-live.test.ts`, `m2-worklist-cofounder.test.ts` (grep nguồn) |
| AC-R18 | logic | Câu trung thực ("Hệ thống không chuyển tiền"; không nhận kết nối ngân hàng trừ khi live) | — / nhiều | logic — không đổi (mọi màn KT) | GIỮ NGUYÊN | WT `task-inbox-readonly.test.ts`, `guide-foundation.test.ts:45`, `account-catalog.test.ts` (cấm cụm từ) |
| AC-R19 | logic | Ràng buộc form kết nối: last-4, UUID, bằng chứng ≥ 10, secret ≥ 16, token bắt buộc polling/LIVE | — / CNL:16-37 | logic — không đổi (`KT-TL` › Kết nối) | GIỮ NGUYÊN | WT `bank-connections.test.ts` |
| AC-R20 | logic | Số tiền trên task: `remaining` cho APPROVED thường, `advanceBalance` cho APPROVED tạm ứng | — / TI:178-184 | logic — không đổi (`KT-CXL`) | GIỮ NGUYÊN | CHƯA CÓ → unit |
| AC-R21 | logic | Hằng thời gian: 300 ms tìm, 20 s timeout, 30 s làm mới, 400 ms autosave, 200 ms tìm đối tác, 250 ms xem trước nhập | — / AW, CL, CD, EW, SP | logic — không đổi | GIỮ NGUYÊN | CHƯA CÓ → unit |

## 23. §11.2 Bất biến M2 (backend bắt buộc) — không đổi (AC-M01…AC-M14)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-M01 | logic | Một hồ sơ cho mỗi dòng sao kê, mãi mãi (FOR UPDATE, `movementId` UNIQUE, `createdFromBankTxId` UNIQUE, request id = entry id, `replay:true`, 409 ALREADY_RECONCILED) | — / BP:31-65 | logic — không đổi (`KT-DT` drawer "Ghi nhận thành hồ sơ") | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts:190` |
| AC-M02 | logic | FUNDING và INTERNAL_TRANSFER không bao giờ tạo hồ sơ/dòng tiền (NOT_POSTABLE; không nút) | — / BP:19-46, FU | logic — không đổi (`KT-DT` loại "Tiền cấp"/"Chuyển nội bộ" chỉ đọc) | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts:175` |
| AC-M03 | logic | Dòng HELD (riêng tư) vô hình với mọi danh sách/phân loại/khớp/task/worklist/co-founder/dòng tiền; số dư ngân hàng bị giữ cho tài khoản có dòng riêng tư; chỉ STRONG funding mới lộ (che mô tả) và xác nhận mới flip SHARED | — / RA, BS, BK, BP, CF, FU | logic — không đổi (mọi màn KT) | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts:362`, `bank-provider-http.test.ts:512` |
| AC-M04 | logic | **Lương giữ người duyệt riêng**: POST trực tiếp trên PAYROLL ⇒ 403 `PAYROLL_NEEDS_APPROVER`; DB CHECK `AccountingEntry_direct_not_payroll_chk`; ghi sổ từ ngân hàng chỉ INCOME/EXPENSE/ADVANCE; APPROVE cần người khác (kể cả SUPER_ADMIN); phiếu lương kiểm lại khi gửi/duyệt/trả | — / WF:213-247,344-350; m2 migration L27-28 | logic — **KHÔNG ĐƯỢC ĐỔI** (`KT-HS` loại "Lương": chỉ "Kiểm tra & gửi duyệt" + "Kiểm tra & duyệt" bởi người khác; không nút "Ghi nhận") | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts:250` (403 + DB check) |
| AC-M05 | logic | Chỉ dòng thật đã chứng minh mới tạo hồ sơ: SHARED, không sandbox, REAL, VERIFIED/MANUAL; tài khoản đã khai báo và `bookTreatment='COMPANY'` (quyết định SUPER_ADMIN) | — / BP:27,48-52 | logic — không đổi (`KT-DT` nút "Ghi nhận thành hồ sơ" khóa khi không COMPANY) | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts` (refusals) |
| AC-M06 | logic | Test và Live không trộn: `scope` TEST/REAL, `isSandbox`, `verification` ràng buộc DB; dòng webhook LIVE giữ UNVERIFIED cho tới khi API xác nhận | — / migration 20261105 | logic — không đổi (`KT-DT` công tắc dữ liệu thử nghiệm) | GIỮ NGUYÊN | AT `bank-provider-http.test.ts` (LIVE/TEST separation) |
| AC-M07 | logic | Sự kiện ngân hàng không bao giờ ghi sổ cái: polling/webhook/import chỉ tạo `AccountingBankTransaction` (+ history) | — / IN, PO, BS | logic — không đổi | GIỮ NGUYÊN | AT `bank-polling-http.test.ts:447` |
| AC-M08 | logic | Khớp hồ sơ có sẵn không tạo dòng tiền; không cho lệch tài khoản; dòng cho mượn tài khoản cho movement chưa có | — / BK:21-37 | logic — không đổi (`KT-DS` drawer "Khớp") | GIỮ NGUYÊN | AT `accounting-bank-m1-http.test.ts`, `accounting-m2-http.test.ts` |
| AC-M09 | logic | Đồng thời lạc quan: sửa/chuyển trạng thái/đối chiếu/điều chỉnh/quyết định/tải chứng từ cần `version` (400 VERSION_REQUIRED, 409 STALE_VERSION nêu tên người); thanh toán/quyết toán dùng UUID + hash nội dung | — / WF:42-75,319-392 | logic — không đổi (mọi form xác nhận `KT-HS`) | GIỮ NGUYÊN | AT `accounting-parties-http.test.ts` (version/stale/concurrency), `accounting-workflow.test.cjs` |
| AC-M10 | logic | Tiền là VND nguyên, `BigInt`, 1…999.999.999.999; không float | — / RU:21-28,106-112 | logic — không đổi | GIỮ NGUYÊN | AT `accounting-tasks-http.test.ts` (string money) |
| AC-M11 | logic | Sửa sai không sửa/xóa: đảo = movement mới `DC-<id>`, quyết toán bị void, bản gốc giữ; tối đa 1 yêu cầu chờ/đích | — / WF:462-518; migration 20261030 L80 | logic — không đổi (`KT-HS` drawer tab Điều chỉnh) | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (adjustment approve/reject) |
| AC-M12 | logic | Mọi ghi đều mang history/audit trong **cùng giao dịch** | — / WF:89-97 | logic — không đổi | GIỮ NGUYÊN | AT `accounting.test.cjs` (rollback on history failure) |
| AC-M13 | logic | Cách ly tenant: `organizationId` mọi truy vấn; RLS trên mọi bảng kế toán (7 bảng) | — / AT | logic — không đổi | GIỮ NGUYÊN | AT `accounting-workflow.test.cjs` (RLS 7 bảng), `accounting.test.cjs` (cross-tenant) |
| AC-M14 | logic | Mã giao dịch duy nhất theo (tổ chức, phương thức); ghi sổ từ ngân hàng thêm `~<accountId8>` khi trùng | — / migration 20261030 L46; BP:69-73 | logic — không đổi | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts` (same bank reference on two accounts) |

## 24. §10 Mục ẩn / có điều kiện / legacy (AC-H01…AC-H18)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| AC-H01 | `/accounting/bank` | `BankReconciliation.file()` / `template()` / state `preview` (bộ nhập 5 cột cũ) — mã chết | none / — | Không có vị trí (mã chết) — xem AC-218 | ĐANG HỎNG | CHƯA CÓ → lint |
| AC-H02 | API | Đường nhập free-text legacy (`POST /bank/import` không `accountId`) — chỉ server, UI không gọi được | none / G-ACC | Không có vị trí UI — giữ server (AC-328) | GIỮ NGUYÊN | AT `accounting-bank.test.cjs` |
| AC-H03 | shell | `components/Sidebar.tsx` (sidebar cũ có mục kế toán) — không import ở đâu; test vẫn grep | ACC+SA / — | Không render — xem AC-320; nếu gỡ phải sửa `financial-role-gating.test.ts:26-31` | ĐANG HỎNG | WT `financial-role-gating.test.ts` (grep nguồn) |
| AC-H04 | mã | `EntryWizard.clearDraftAfterSave`, `entryForm.filledFields` — export, không file nguồn nào dùng (chỉ test) | — / — | Không thuộc UI — giữ vì test wizard tham chiếu | GIỮ NGUYÊN | WT `entry-wizard.test.ts` |
| AC-H05 | API → UI | Trường API bị UI bỏ qua: `Summary.cash[].method` (CASH/BANK), `/entries` `scope`, `/context.selfApproval`, `Entry.approvedBy`, `historyLimit` | — / RA | `KT-BC` › "Số liệu kỳ" › tách Tiền mặt / Chuyển khoản (`method`); `KT-HS` › drawer › tab Thông tin › "Người duyệt" (`approvedBy`) — các trường còn lại chỉ nội bộ | CHƯA CÓ UI | CHƯA CÓ → RTL |
| AC-H06 | API | `authMode` HMAC / APIKEY của kết nối — form luôn gửi HMAC; APIKEY chỉ qua API | SA / CN:112 | `KT-TL` › Kết nối › drawer "Thêm kết nối" (nếu muốn chọn) — cố ý ẩn hay thiếu → C-13 | CẦN LÀM RÕ | AT `bank-provider-http.test.ts` |
| AC-H07 | accounts | Nhà cung cấp "Mô phỏng nội bộ (chỉ để thử)" (`SANDBOX`) — SA thấy; dữ liệu TEST không tính | SA / PV:247 | `KT-TL` › Kết nối › drawer "Thêm kết nối" › Nhà cung cấp (SA, như hôm nay) | ẨN THEO QUYỀN | AT `bank-provider-http.test.ts` |
| AC-H08 | accounts | Chế độ nhận Webhook — khóa trong UI và endpoint 404 trừ khi `BANK_WEBHOOKS_ENABLED=true` | SA / RW:13 | `KT-TL` › Kết nối › drawer "Thêm kết nối" › "Cách nhận giao dịch" (khóa theo cờ server như hôm nay) | GIỮ NGUYÊN | WT `bank-connections.test.ts` |
| AC-H09 | accounts | Môi trường LIVE — khóa trừ khi `BANK_LIVE_ENABLED=true` | SA / CN | `KT-TL` › Kết nối › drawer "Thêm kết nối" › "Môi trường" (khóa theo cờ server) | GIỮ NGUYÊN | WT `bank-connections.test.ts` (live/webhook "đang tắt") |
| AC-H10 | env | Cờ `BANK_WORKER_ENABLED`, `BANK_POLLING_ENABLED`, `BANK_POLL_SECONDS`, `BANK_SECRETS_KEY` (+`_PREVIOUS`), `BANK_PREFLIGHT_PRODUCTION_HOSTS` | n/a / env | Không thuộc UI — không đổi; thiếu `BANK_SECRETS_KEY` ⇒ kích hoạt 503 (hiện ở `KT-TL`) | GIỮ NGUYÊN | AT `bank-security.test.ts`, `bank-preflight.test.ts` |
| AC-H11 | cashflow | Công tắc "Sandbox" trên trang dòng tiền (có banner) | ACC+SA / — | `KT-DT` › "Thêm" › công tắc dữ liệu thử nghiệm — xem AC-272 | ĐỔI CHỖ | WT `cashflow-live.test.ts` |
| AC-H12 | API | Khả năng chỉ có API: `note` phân loại, `releaseExisting`, `funding/complete`, `funding/dissolve`, `inbox/process`, `PUT /parties/:id` | ACC/SA theo endpoint / G-ACC, G-BI, G-BI-SA | `releaseExisting` → `KT-TL` › Kết nối › dialog "Đổi phạm vi chia sẻ" › checkbox "Chia sẻ cả giao dịch đang giữ kín" (SA); các mục còn lại → AC-324…327, AC-331 | CHƯA CÓ UI | AT `bank-provider-http.test.ts` (sharing scope) |
| AC-H13 | API | `optionalGroup`: thiếu bảng `PayrollAdjustment` ⇒ nhóm task lương bị bỏ qua im lặng | — / RA:221-228 | logic — không đổi (`KT-CXL`) | GIỮ NGUYÊN | AT `accounting-tasks-http.test.ts` |
| AC-H14 | trình duyệt | Khôi phục nháp, nhớ ánh xạ cột, nhớ hướng dẫn (localStorage, không bản server) | — / — | logic — không đổi (`KT-HS` wizard, `KT-DS` drawer nhập, GuidePanel) — máy dùng chung → C-17 | GIỮ NGUYÊN | WT `entry-wizard.test.ts`, `statement-import.test.ts`, `guide-foundation.test.ts` |
| AC-H15 | CSS | Skin sáng "Design C" (`design-c.css`) đè lớp tối, scoped `.fp-accounting`; `DESIGN.md` mô tả bản tối/cam; BC/SP không import | — / — | Mọi màn KT theo skin Calm Enterprise — chọn baseline → C-20 | CẦN LÀM RÕ | CHƯA CÓ → snapshot |
| AC-H16 | CSS | Bố cục chỉ theo breakpoint (bộ lọc bank 6/2/1 cột; metrics 4→2; drawer khớp 560 px → 100 %; `md:grid-cols-5`, `lg:grid-cols-[1fr_270px]`) | — / — | Mọi màn KT dùng khung chung: drawer (desktop) / bottom sheet (mobile), `SH-TAB` cho điều hướng | ĐỔI CHỖ | CHƯA CÓ → e2e responsive |
| AC-H17 | public | Ảnh hướng dẫn tĩnh `public/accounting-guide/v1/*.png` (8 ảnh, không có `08-*`) — URL công khai, không xác thực | none / — | `KT-TL` › Hướng dẫn (ảnh phải chụp lại — AC-313); công khai hay không → C-22 | CẦN LÀM RÕ | CHƯA CÓ → e2e |
| AC-H18 | DB | Bảng ngân hàng/tích hợp chỉ có trong SQL migration, không có trong `schema.prisma` (Prisma Client không type được) | — / — | Không thuộc UI — không đổi; nguồn sự thật schema → C-23 | GIỮ NGUYÊN | AT `accounting-m2-http.test.ts` |

## 25. §12 Danh sách CẦN LÀM RÕ (C-01…C-30)

| ID | Route hiện tại | Chức năng | Vai trò được phép (FE / BE) | Vị trí trong thiết kế mới | Trạng thái bảo toàn | Test |
|---|---|---|---|---|---|---|
| C-01 | `/accounting`, `/accounting/worklist` | **Chặn production**: `AccountingEntry_check` (`approvedBy IS NULL OR approvedBy <> createdBy`, migration 20261030 L16) vs ghi nhận trực tiếp (WF:295-297) và ghi sổ từ ngân hàng (BP:63) đặt `approvedBy = createdBy` — tài liệu 30 đã chứng minh trên PGlite dựng từ migration | ACC+SA / G-ACC | `KT-HS` › drawer › "Ghi nhận" (AC-154) và `KT-DT` › drawer giao dịch › "Ghi nhận thành hồ sơ" (AC-288/289) — chặn bởi AccountingEntry_check trên DB dựng từ migration — xem tài liệu 30; phương án: migration nới CHECK (`postedDirectly AND kind<>'PAYROLL'`) + ca PGlite | ĐANG HỎNG | AT `accounting-m2-http.test.ts` (DB `db push` — không phát hiện); CHƯA CÓ → ca PGlite dựng từ migration |
| C-02 | `/accounting`, `/accounting/guide` | Chữ UI còn mô tả luồng lập→duyệt cũ cho hồ sơ thường: dải bước (AC-020…022), banner sau lưu (AC-026), câu review wizard (AC-120), checklist mục 4 (AC-133), chữ non-maker (AC-165), guide `entry-list` ("Xem"), hướng dẫn tĩnh (AC-313), `docs/accounting/SPEC.md` | ACC+SA / — | `KT-HS` (wizard, drawer, banner, Hướng dẫn) + `KT-TL` › Hướng dẫn — cần một bộ chữ chuẩn | CẦN LÀM RÕ | WT `guide-foundation.test.ts`, `entry-wizard.test.ts` (grep câu) |
| C-03 | `/accounting` | BE vẫn nhận SUBMIT/APPROVE/REJECT mọi loại; UI giữ nút duyệt/trả lại, chip "Chờ duyệt", task REVIEW cho SUBMITTED | ACC+SA / WF:198-250 | `KT-HS` › drawer › tab Thao tác tiếp theo; `KT-CXL` › "Hồ sơ chờ duyệt" — giữ như hôm nay tới khi quyết | CẦN LÀM RÕ | AT `accounting-workflow.test.cjs` |
| C-04 | `/accounting` | `canApproveNow` stub `true`; D-01…D-04 (tài liệu 20) còn treo; thanh toán không có tách quyền | ACC+SA / RA:184 | `KT-HS` › drawer › "Ghi nhận đã thu/chi" (AC-160); `KT-CXL` nhóm REVIEW — chừa chỗ cho ngưỡng/người chi ≠ người duyệt nếu quyết | CẦN LÀM RÕ | AT `accounting-tasks-http.test.ts` |
| C-05 | Tổng quan › tasks | Task `PAYROLL_ADJUSTMENT_REVIEW/WAITING` không có nút; SA phải quyết ở nơi khác | SA / PY:143-144 | `KT-TQ` › "Cần bạn duyệt" + `KT-CXL` › "Điều chỉnh lương" → đích `PY-ADJ` (CHƯA CÓ UI) | CẦN LÀM RÕ | AT `payroll-adjustments-http.test.ts` |
| C-06 | Lương | Điều chỉnh lương đã duyệt không đổi phiếu/thanh toán; kế toán so với `PayrollSlip.netSalary` | ACC+SA / PSV:2204 | `KT-HS` › loại "Lương" › khối phiếu + drawer (REFRESH_PAYROLL) — cách hiển thị điều chỉnh đã duyệt | CẦN LÀM RÕ | CHƯA CÓ → test tích hợp lương↔kế toán |
| C-07 | `/accounting/bank`, `/accounting/worklist` | Hai UI khớp khác nhau (client cùng tiền, 50/trang, mọi ngày vs server ±10 ngày, lý do, 10); không có gỡ khớp | ACC+SA / BK, BP | `KT-DS` › drawer "Khớp" (gộp hai nguồn gợi ý — §0); "gỡ khớp" không có ở đâu (AC-193, AC-216) | CẦN LÀM RÕ | AT `accounting-bank.test.cjs`, `accounting-m2-http.test.ts` |
| C-08 | Tổng quan › tasks, `/accounting/bank` | Task `BANK_UNMATCHED` mở bank không chọn dòng; hint "không kết nối ngân hàng" và dải nguồn cố định sai khi SePay chạy; không có URL cho dòng/hồ sơ/tab | ACC+SA / — | `KT-CXL` → `KT-DS` (cần `?line=`), `KT-HS` (cần `?tab=`/`?id=`), `KT-DS` dải nguồn (AC-196), chữ AC-195/AC-219 | CẦN LÀM RÕ | CHƯA CÓ → e2e deep link |
| C-09 | accounts › form | "Mã tài khoản trên sao kê" hứa tự chọn tài khoản khi nhập — bộ nhập không dùng | ACC+SA / AS:63 | `KT-TL` › Tài khoản & quỹ › form (AC-246); `KT-DS` › drawer nhập › select tài khoản | CẦN LÀM RÕ | AT `accounting-accounts-http.test.ts` |
| C-10 | `/accounting/bank` | Bộ lọc "Lọc đúng số tài khoản" khớp `b.account` thô (`ID:<uuid>`); Excel in chuỗi thô ở cột "Tài khoản" | none / RA:615,621 | `KT-DS` › bộ lọc nâng cao (AC-184); `KT-BC` › Xuất Excel (AC-189) | CẦN LÀM RÕ | AT `accounting-bank.test.cjs` (export) |
| C-11 | `/accounting/cashflow` | Số "trong kỳ" nhưng không có bộ chọn kỳ (API hỗ trợ `from/to`) | ACC+SA / RB:66-68 | `KT-DT` › dải số (AC-273…277) — thêm bộ chọn kỳ? | CẦN LÀM RÕ | AT `bank-provider-http.test.ts` (flow summary) |
| C-12 | `/accounting/cofounder` | ACCOUNTANT xem được; chữ gợi ý màn SUPER_ADMIN; SA cũng không thấy HELD | ACC+SA / — | `KT-TQ` › khối "Tiền cấp" + `KT-BC` (AC-296…310) — đối tượng xem và chính sách riêng tư | CẦN LÀM RÕ | AT `bank-provider-http.test.ts:512` |
| C-13 | API | Khả năng chỉ API: sửa/ngừng đối tác, MST/điện thoại/ghi chú đối tác, funding complete/dissolve, `releaseExisting`, note phân loại, `authMode=APIKEY`, inbox process, chế độ webhook | theo endpoint | Đề xuất chỗ ở AC-324…327, AC-331, AC-H05, AC-H06, AC-H12 — cố ý ẩn hay thiếu | CẦN LÀM RÕ | AT `accounting-parties-http.test.ts`, `bank-provider-http.test.ts` |
| C-14 | Lương | Khối phiếu lương cắt 500 không phân trang; lọc theo năm/tháng kỳ lương | ACC+SA / RA:398-408 | `KT-HS` › loại "Lương" › khối phiếu (AC-062) | CẦN LÀM RÕ | CHƯA CÓ → test API > 500 |
| C-15 | `/accounting` | Chip REVIEW đếm hàng gộp ≠ số hồ sơ; `DEBT_DUE` (≤ hôm nay+7) → chip OVERDUE (< hôm nay) | ACC+SA / RA:174 | `KT-HS` › chip "Chờ duyệt (n)" (AC-071); `KT-CXL` › "Công nợ đến hạn" → chip "Nợ quá hạn" (AC-039/052) | CẦN LÀM RÕ | AT `accounting.test.cjs` (summary) |
| C-16 | bộ nhập | `crypto.subtle` (hash tệp) cần secure context; HTTP nội bộ sẽ lỗi chung chung | none / — | `KT-DS` › drawer nhập › ô tệp (AC-222) | CẦN LÀM RÕ | CHƯA CÓ → e2e HTTP |
| C-17 | trình duyệt | Nháp tài chính trong localStorage 24 h; ánh xạ cột và hướng dẫn cũng theo máy | ACC+SA / — | `KT-HS` wizard (AC-099), `KT-DS` drawer nhập (AC-224), GuidePanel (AC-314) | CẦN LÀM RÕ | WT `entry-wizard.test.ts` (TTL/purge) |
| C-18 | chi tiết › Chứng từ | Không xóa/thay chứng từ; lưu DB; cho phép trên APPROVED (bump version, mất đối chiếu); mỗi lần tải ghi lịch sử | ACC+SA / RA:524-603 | `KT-HS` › drawer › tab Chứng từ (AC-136, AC-138) | CẦN LÀM RÕ | AT `accounting.test.cjs` (documents) |
| C-19 | nhiều | Trùng tên "Đối soát / Đối chiếu": `/reconciliation` (chấm công), "Ngân hàng & Đối soát", "Đối chiếu số còn lại", chip "Đối chiếu hồ sơ"; header gọi `/reconciliation` là "Đối soát" | — / — | `PY-DR` (AC-322), `KT-DS`, `KT-HS` › "Đối chiếu số còn lại" (AC-162), chip AC-089, `SH-HEAD` | CẦN LÀM RÕ | CHƯA CÓ → snapshot tiêu đề |
| C-20 | CSS | `DESIGN.md` (tối #0c1016 + cam) vs `design-c.css` (sáng indigo) đang đè | — / — | Mọi màn KT (AC-H15) — baseline cho Calm Enterprise | CẦN LÀM RÕ | CHƯA CÓ → snapshot |
| C-21 | shell / mobile | Không có thông báo (chuông/push) cho việc kế toán; mobile không có kế toán | ACC+SA / — | `SH-NOTI` (nếu muốn) — ngoài phạm vi hay cần? | CẦN LÀM RÕ | CHƯA CÓ → test thông báo |
| C-22 | `/accounting/guide` | Trang hướng dẫn + PNG công khai, không xác thực, chứa ảnh giao diện (dữ liệu mẫu) | none / — | `KT-TL` › Hướng dẫn (AC-007, AC-313, AC-H17) | CẦN LÀM RÕ | CHƯA CÓ → e2e |
| C-23 | API/DB | Bảng bank không trong `schema.prisma`; `bank-integration` không có limiter trong khi 4 endpoint được poll 30 s/tab | — / — | `KT-DT`, `KT-TQ` tự làm mới (AC-270, AC-298); AC-H18 | CẦN LÀM RÕ | CHƯA CÓ → test limiter |
| C-24 | audit | `ACCOUNTING_BANK_CREATE_ENTRY` không có nhãn trong `audit.ts`; hành động cấp hồ sơ ở `AccountingHistory`, không ở `AuditLog` | — / — | `SYS-AUD` (AC-332) — có hiện hành động hồ sơ không? | CẦN LÀM RÕ | AT `financial-rbac-p0.test.ts` (F06) |
| C-25 | accounts | Thẻ nói số dư đầu kỳ có thể để trống, nhưng số dư sổ cần nó (`NO_OPENING`) | ACC+SA / CF:51-88 | `KT-TL` › Tài khoản & quỹ › "Còn thiếu" (AC-238) + `KT-BC` › Số dư sổ (AC-309) — luồng "hoàn tất thiết lập"? | CẦN LÀM RÕ | WT `account-catalog.test.ts` (missing-setup) |
| C-26 | `/accounting/worklist` | Hàng `recordsMissingOnBank`, `funding`, `internal` không bấm được | ACC+SA / — | `KT-CXL` › nhóm "Hồ sơ chuyển khoản chưa thấy…" (AC-295) → `KT-HS` drawer; `KT-DT` loại Tiền cấp/Chuyển nội bộ (AC-292) → drawer giao dịch | CẦN LÀM RÕ | CHƯA CÓ → RTL |
| C-27 | test | `payroll-authority.test.ts` kỳ vọng IT xem/lập lương — trái `lib/auth.ts` và `financial-role-gating.test.ts`; không trong `npm test` | IT / — | `PY-WS` hand-off (AC-321) — sửa hay xóa test | CẦN LÀM RÕ | WT `payroll-authority.test.ts` (stale) |
| C-28 | shell | Tab dưới mobile active chỉ exact-match `/accounting`; rail desktop prefix | ACC+SA / — | `SH-TAB` › "Kế toán" (AC-318) | CẦN LÀM RÕ | CHƯA CÓ → unit active state |
| C-29 | shell | `MANAGER` có trong nav module khác nhưng `isAuthenticated()` chỉ nhận ADMIN/IT/SUPER_ADMIN/ACCOUNTANT | MANAGER / 403 | `SH-LOGIN` — xác nhận MANAGER không dùng web admin (ảnh hưởng ma trận vai trò) | CẦN LÀM RÕ | WT `financial-role-gating.test.ts` |
| C-30 | Tổng quan › tasks | Task `BANK_UNMATCHED` bỏ qua `scope`/`verification` (chỉ `isSandbox`) trong khi worklist cần REAL + VERIFIED/MANUAL; hiện dựa vào ràng buộc DB | ACC+SA / RA:311 vs CF:15 | `KT-CXL` › "Sao kê chưa khớp" (AC-054) vs các nhóm giao dịch | CẦN LÀM RÕ | AT `accounting-m2-http.test.ts:362` |

## 26. Câu hỏi cần chủ sản phẩm trả lời

Quyết định kèm (không phải CẦN LÀM RÕ nhưng chặn deploy): **C-01 / AC-154 / AC-288 / AC-289 (ĐANG HỎNG)** — có nới `AccountingEntry_check` bằng migration mới (giữ nguyên cho hồ sơ không `postedDirectly` và cho lương) và thêm ca PGlite dựng từ migration trước khi deploy M2 không?

| Dòng | Câu hỏi |
|---|---|
| AC-002 | Màn Đối soát (`KT-DS`) có nên dùng cổng quyền FE chung của KT như các màn khác, thay vì để vai trò khác thấy khung + chữ 403? |
| AC-007 / AC-H17 / C-22 | Trang hướng dẫn và ảnh PNG có được phép công khai, không xác thực (ảnh giao diện, dữ liệu mẫu) không? |
| AC-038 / AC-054 / C-08 | Có thêm URL deep-link (`?tab=`, `?id=` cho hồ sơ; `?line=` cho dòng sao kê) để task mở đúng hồ sơ/dòng không? Dải nguồn và hint "không kết nối ngân hàng" có phải phản ánh kết nối thật không? |
| AC-048 / C-05 | SUPER_ADMIN quyết định điều chỉnh lương ở màn/route nào (`PY-ADJ`?), và task ở `KT-TQ`/`KT-CXL` có liên kết tới đó không? |
| AC-062 / C-14 | Giới hạn 500 phiếu lương/kỳ có đủ không? Có cần tra cứu thanh toán lương kỳ khác không? |
| AC-184 / AC-189 / C-10 | Bộ lọc "Lọc đúng số tài khoản ngân hàng" giữ, ẩn hay thay bằng tên tài khoản? Cột "Tài khoản" trong Excel có in tên thay cho `ID:<uuid>` không? |
| AC-193 / AC-216 / C-07 | Luồng khớp nào là chuẩn (ứng viên ±10 ngày có lý do, hay mọi ngày cùng số tiền)? Có cần hành động "gỡ khớp / khớp lại" cho dòng "Cần kiểm tra" không? |
| AC-196 | Dải nguồn dữ liệu trên màn Đối soát có lấy từ trạng thái kết nối thật thay cho chữ cố định "Chưa kết nối ngân hàng tự động" không? |
| AC-246 / C-09 | Thực hiện tự chọn tài khoản theo "Mã tài khoản trên sao kê" khi nhập, hay bỏ lời hứa trong hint? |
| AC-313 / C-02 | Chữ chuẩn cho thiết kế mới là mô hình ghi nhận trực tiếp (M2) hay lập→duyệt? Ai viết lại hướng dẫn tĩnh và chụp lại ảnh (31/10/2026)? |
| AC-H06 / C-13 | Trong các khả năng chỉ có API (sửa/ngừng đối tác, MST/điện thoại/ghi chú, funding complete/dissolve, `releaseExisting`, note phân loại, `authMode=APIKEY`, inbox process, webhook), mục nào cố ý ẩn, mục nào cần UI? |
| AC-H15 / C-20 | Baseline hình ảnh cho bản Calm Enterprise: `DESIGN.md` (tối/cam) hay `design-c.css` (sáng indigo)? |
| C-03 | Đường submit/approve cho hồ sơ không phải lương: bỏ, giữ cho trường hợp hiếm, hay chỉ giữ cho lương? |
| C-04 | D-01…D-04 đã quyết chưa? Thiết kế mới có cần chỗ cho "kiểm tra", ngưỡng duyệt hoặc người chi ≠ người duyệt không? |
| C-06 | Điều chỉnh lương đã duyệt hiện ra sao ở kế toán (hồ sơ mới? bổ sung? chặn đọc lại phiếu)? |
| C-11 | Màn Dòng tiền có thêm bộ chọn kỳ (API đã hỗ trợ `from/to`) không? |
| C-12 | Ai là đối tượng xem khối "Tiền cấp" (ACCOUNTANT có xem không) và chính sách riêng tư (HELD) cho SUPER_ADMIN? |
| C-15 | Có đồng bộ cách đếm chip "Chờ duyệt" (hàng gộp vs hồ sơ) và định nghĩa "Công nợ đến hạn" (≤ 7 ngày) vs "Nợ quá hạn" (< hôm nay) không? |
| C-16 | Web admin có luôn chạy qua HTTPS/localhost (cần cho `crypto.subtle` khi nhập sao kê) không? |
| C-17 | Lưu nháp tài chính/ánh xạ cột/hướng dẫn trong localStorage (24 h, xóa khi logout) có chấp nhận được trên máy kế toán dùng chung không? |
| C-18 | Chứng từ có cần xóa/thay, giới hạn lưu trữ, và có nên cho thêm tệp trên hồ sơ đã duyệt (làm mất đối chiếu) không? |
| C-19 | Có đổi tên để hết trùng "Đối soát / Đối chiếu" giữa `/reconciliation` (chấm công), Đối soát ngân hàng và Đối chiếu hồ sơ không? |
| C-21 | Thông báo (chuông/push) cho việc kế toán và kế toán trên mobile: ngoài phạm vi hay cần? |
| C-23 | Nguồn sự thật schema (bảng bank chỉ trong SQL) và chính sách limiter cho `bank-integration` (poll 30 s/tab)? |
| C-24 | Nhật ký hệ thống (`SYS-AUD`) có cần hiện hành động cấp hồ sơ (thanh toán, điều chỉnh…) và nhãn cho `ACCOUNTING_BANK_CREATE_ENTRY` không? |
| C-25 | Có cần luồng "hoàn tất thiết lập" dẫn người dùng đặt số dư đầu kỳ/chủ tài khoản/cách tính vào sổ không? |
| C-26 | Hàng "Hồ sơ chuyển khoản chưa thấy trên ngân hàng", "Tiền cấp", "Chuyển nội bộ" có cần mở được hồ sơ/dòng tương ứng không? |
| C-27 | `payroll-authority.test.ts` (IT được lập lương) đúng hay sai — xóa hay sửa test? |
| C-28 | Tab dưới mobile chỉ active khi đúng `/accounting` (không active ở màn con) là cố ý không? |
| C-29 | Xác nhận MANAGER không dùng được web admin (ảnh hưởng ma trận vai trò chung)? |
| C-30 | Task "Sao kê chưa khớp" có nên lọc thêm `scope=REAL` + `verification` như worklist, hay tiếp tục dựa vào ràng buộc DB? |

