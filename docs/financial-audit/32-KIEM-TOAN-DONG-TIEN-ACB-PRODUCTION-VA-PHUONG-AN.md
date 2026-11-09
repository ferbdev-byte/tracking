# 32 — Kiểm toán dòng tiền ACB: xác minh production và phương án chuẩn hóa

Ngày 05/11/2026. Báo cáo này nối tiếp báo cáo 31 và dùng L1–L7, R1–R7 của báo cáo đó. Lần này cũng chỉ phân tích: không sửa code, không migration, không ghi database, không đổi quyền, không đụng SePay.

Nhãn dùng cho từng kết luận:

| Nhãn | Nghĩa |
|---|---|
| **[SRC]** | Đã xác minh từ source code hoặc schema trên `main` `018babe0` (đã deploy lên Render lúc 05/11 00:48) |
| **[PROD]** | Đã xác minh từ dữ liệu production. **Lần này chưa có**, xem mục 2 |
| **[NV]** | Chủ doanh nghiệp đã xác nhận về nghiệp vụ |
| **[ĐX]** | Đề xuất, chưa triển khai |
| **[?]** | Chưa thể kết luận |

---

## 1. Executive Summary

1. **Quy trình [NV]:** ACB cá nhân người cấp tiền → ACB cá nhân kế toán → chi phí công ty. Kế toán chi mà không cần duyệt từng khoản. Chủ kiểm soát bằng đối soát. Lương do SUPER_ADMIN duyệt.
2. **Truy cập production chưa an toàn nên chưa chạy truy vấn nào.** Lý do:
   - Chuỗi kết nối trên máy này dùng role `postgres`, là quyền quản trị cao nhất, không phải role chỉ đọc.
   - Mật khẩu của chuỗi này đã bị Supabase từ chối.
   - Trang web quản trị đòi đăng nhập Vercel và SUPER_ADMIN, mà tôi không được tự đăng nhập.

   Bộ truy vấn SELECT đã soạn sẵn để chủ xem trước ở [`32a-production-readonly-queries.sql`](32a-production-readonly-queries.sql). Mọi kết luận về dữ liệu thật trong báo cáo này đều là **[?]**.
3. **Nguyên nhân gốc [SRC]:** hệ thống có hai cơ chế song song.
   - **Cơ chế A, "Sổ quỹ ACB":** một sổ cho cả tổ chức. Tên tài khoản là chữ tự do. Số dư cộng mọi khoản tiền qua ngân hàng, không phân biệt tài khoản.
   - **Cơ chế B:** danh mục tài khoản, sao kê theo từng tài khoản, tiền cấp ghép hai chân, số dư theo sổ của từng tài khoản. Cơ chế này khớp quy trình thật.

   Màn Kế toán nhanh trên mobile đang dùng cơ chế A.
4. **Hướng chuẩn hóa [ĐX]:**
   - Dùng **cơ chế B làm nguồn duy nhất**, đặt phạm vi là **tài khoản kế toán**.
   - Cơ chế A chỉ còn để xem lịch sử.
   - Mọi chỉ tiêu (đã cấp, đã chi, chưa dùng, tạm ứng treo, số dư ngân hàng, chênh lệch) lấy từ **một module công thức duy nhất** cho cả web và mobile.
   - Dữ liệu cũ không tự sửa. Khoản nào thiếu căn cứ thì đưa vào **danh sách cần đối chiếu**.
5. **Việc gấp nhất (P0) mà không đụng dữ liệu:**
   - Đổi nhãn và nguồn số dư trên Kế toán nhanh.
   - Bắt khoản chi nhập tay qua ngân hàng phải chọn tài khoản.
   - Cho cơ chế A ngừng được hiểu là số dư ngân hàng.

---

## 2. Production Data Audit

### 2.1 Kiểm tra phương thức truy cập (bắt buộc trước khi truy vấn)

| Điều kiện | Kết quả | Bằng chứng |
|---|---|---|
| Kết nối đúng production | Chuỗi trong `apps/api-server/.env` trỏ tới `aws-0-ap-northeast-1.pooler.supabase.com`, cổng 6543/5432, database `postgres`. Tôi chỉ đọc tên máy, không đọc mật khẩu. | Kiểm tra cấu trúc chuỗi, không in bí mật |
| Có quyền truy cập hợp lệ | **Không.** Supabase trả "Authentication failed … credentials for `postgres` are not valid". | Lần chạy ngày 05/11 |
| Kết nối thực sự chỉ đọc | **Không bảo đảm.** Role là `postgres` (siêu quản trị). `SET TRANSACTION READ ONLY` chỉ là tự giới hạn trong phiên, không phải giới hạn của role. | — |
| Không có lệnh ghi | Bộ truy vấn chỉ có SELECT, chạy trong `BEGIN TRANSACTION READ ONLY … ROLLBACK`. | `32a-…sql` |
| Không khóa lâu | `statement_timeout 15s`, `lock_timeout 2s`, không dùng `FOR UPDATE`. | `32a-…sql` |

**Kết luận: dừng, không truy vấn.** Để chạy được an toàn, có hai cách, chủ chọn một:

- **Cách 1, khuyến nghị:** chủ tạo role `audit_readonly`. Role này chỉ có quyền SELECT, và mặc định mọi transaction đều chỉ đọc (lệnh tạo nằm ở cuối file 32a). Chủ tự chạy file 32a bằng role đó, hoặc giao role đó cho tôi dùng qua biến môi trường trong terminal của chủ. Tôi không nhìn thấy và không gõ mật khẩu.
- **Cách 2:** chủ dán từng câu SELECT trong 32a vào Supabase › SQL Editor rồi gửi lại kết quả.

**Cập nhật cùng ngày:** chủ chọn tự chạy thủ công. Bộ truy vấn đã được tách lại thành ba file:
- [`32a`](32a-production-readonly-queries.sql): chỉ có SELECT, gồm Q01–Q23.
- [`32b`](32b-optional-readonly-role-DO-NOT-RUN.sql): lệnh tạo role, tách riêng, không chạy.
- [`32c`](32c-HUONG-DAN-CHAY-TRUY-VAN-KIEM-TOAN.md): thứ tự chạy, mỗi câu kiểm tra gì, đánh giá an toàn và khóa, những gì cần gửi lại.

Bảng dưới đối chiếu mục cũ với số câu mới: A0 = Q01–Q02, A1 = Q03–Q06, A2 = Q07, A3 = Q08–Q10, A4 = Q11–Q16, A5 = Q17–Q19, L4/L5 = Q20, L6/L7 = Q21.

### 2.2 Các truy vấn đã soạn (chưa chạy)

| Mã | Trả lời câu hỏi | Kết quả |
|---|---|---|
| A0 | Môi trường, chế độ chỉ đọc, tổ chức nào có dữ liệu | [?] |
| A1, A1b | Sổ quỹ: tên đang lưu (che số), số dư đầu kỳ, ngày bắt đầu. Tính lại số dư theo đúng công thức app và **tách theo tài khoản của từng khoản tiền** (để xem có cộng nhiều tài khoản không) | [?] |
| A2 | Danh mục tài khoản: 4 số cuối, `holderType`, `bookTreatment`, số dư đầu kỳ, ngày bắt đầu, tài khoản nào còn để "chưa xác định" | [?] |
| A3, A3b, A3c | Khoản tiền có hoặc thiếu `accountId`, theo nghiệp vụ, tổng vào và ra. Nghi trùng giữa khoản nhập tay và khoản sinh từ sao kê. Số khoản có ô số dư ACB tự gõ | [?] |
| A4, A4b, A4c, A4d | Sao kê theo tài khoản (nguồn, mức xác minh, chưa phân loại, chưa ghi sổ, khoảng ngày). Số dư ngân hàng gần nhất. Chỗ đứt chuỗi số dư. Dòng nghi trùng. Lịch sử nhập file | [?] |
| A5, A5b, A5c | Tiền cấp: số khoản ghép theo trạng thái, khoản thiếu bằng chứng mạnh, ghép sai chiều, chân tiền cấp đồng thời bị ghi thu chi, dòng FUNDING chưa ghép | [?] |
| L4/L5 | So **hai định nghĩa** "đã cấp" và "đã chi" trên cùng dữ liệu | [?] |
| L6/L7 | Hồ sơ chuyển nội bộ, hồ sơ đang ở luồng gửi duyệt | [?] |

Quy tắc khi có kết quả: **không kết luận dữ liệu sai chỉ vì code có khả năng gây sai.** Mỗi điểm L1–L7 chỉ chuyển sang [PROD] khi truy vấn tương ứng cho thấy có bản ghi thật bị ảnh hưởng.

---

## 3. Đối chiếu bảy điểm lệch L1–L7

Cách đọc các cột:
- **Code / Nguy cơ:** lỗi có sẵn trong code [SRC], hay mới chỉ là khả năng.
- **Production / Số lượng / Giá trị:** có dữ liệu thật bị ảnh hưởng không, bao nhiêu bản ghi, bao nhiêu tiền.
- **Màn hình:** màn bị ảnh hưởng.
- **Mức:** P0, P1 hay P2.
- **Cách xử lý:** sửa logic, hay phải đối chiếu dữ liệu cũ.
- **Ảnh hưởng dữ liệu đã ghi:** có đụng tới dữ liệu kế toán đã ghi không.

| | Code / Nguy cơ | Production / Số lượng / Giá trị | Màn hình | Mức | Cách xử lý | Ảnh hưởng dữ liệu đã ghi |
|---|---|---|---|---|---|---|
| **L1** Một sổ quỹ cộng mọi khoản tiền ngân hàng | **Lỗi thiết kế có trong code** [SRC]: `AccountingCashbook` có khóa chính là `organizationId`, cột `account` là chữ tự do (migration `20261102100000`). `cashbook.ts currentBalance` và truy vấn sổ không lọc theo tài khoản | [?] Có trộn thật hay không tùy A1b: nếu chỉ có một tài khoản xuất hiện (hoặc mọi khoản đều không gắn tài khoản) thì chưa trộn | Web Sổ quỹ ACB, mobile Kế toán nhanh, thông báo biến động cho SUPER_ADMIN | **P0** (số dư dễ hiểu sai) | Sửa logic: phạm vi số dư là một tài khoản trong danh mục. Đối chiếu số dư đầu kỳ cũ là của tài khoản nào | Không: chỉ đổi cách tính khi đọc |
| **L2** Kế toán nhanh gọi số dư theo sổ là "Số dư Sổ quỹ ACB" | **Lỗi hiển thị có trong code** [SRC] `apps/mobile/src/screens/FinanceScreen.tsx`, `api/finance.ts getCashBalance` | Không phụ thuộc dữ liệu: ai mở màn cũng thấy | Mobile | **P0** | Chỉ sửa logic và chữ | Không |
| **L3** Khoản chi nhập tay không có `accountId` | **Có trong code** [SRC] `workflow.ts pay`/`settle` không ghi `accountId`. **Bổ sung so với báo cáo 31:** khi kế toán ghép tay khoản đó với dòng sao kê, `bank.ts matchMovement` (dòng 34–35) tự điền `accountId`. Vậy khoản "thiếu tài khoản" = khoản BANK **chưa được đối soát** | [?] A3: số lượng và tổng tiền có `no_account = true`, `matched_to_bank_line = 0` | Báo cáo chủ (số dư theo sổ bị chặn `MOVEMENTS_WITHOUT_ACCOUNT`), Dòng tiền | **P0** với chỉ tiêu "tiền cấp chưa dùng" | Sửa logic cho khoản mới (bắt chọn tài khoản). Dữ liệu cũ đưa vào danh sách đối chiếu, **không tự gán** | Không, nếu không tự gán |
| **L4** Hai định nghĩa "đã cấp" | **Có trong code** [SRC] `funding.ts flowSummary` (`fundingP`: các khoản `AccountingFundingTransfer` CONFIRMED) khác `cofounder.ts cofounderSummary` (`fundedP`: dòng FUNDING tiền vào trên tài khoản COMPANY) | [?] Truy vấn L4/L5 so trực tiếp hai con số | Web Dòng tiền và Báo cáo chủ | **P1** | Sửa logic: một định nghĩa | Không |
| **L5** Hai định nghĩa "đã chi" | **Có trong code** [SRC] `funding.ts spentP` (EXPENSE hoặc đã đối soát) khác `cofounder.ts spentRowsP` (EXPENSE + PURCHASE + ADVANCE) | [?] L4/L5 | Như L4 | **P1** | Sửa logic | Không |
| **L6** Chuyển nội bộ là hai hồ sơ rời | **Có trong code** [SRC] `TRANSFER_OUT`/`TRANSFER_IN` độc lập (migration `20261109090000`, `rules.ts TRANSFER_KINDS`). **Theo quy trình thật, giữa hai tài khoản đã xác nhận không có "chuyển nội bộ của công ty"**: tiền từ người cấp là tiền cấp, không phải chuyển nội bộ | [?] L6/L7: nếu có hồ sơ TRANSFER_* thì có thể đang dùng **nhầm cho tiền cấp** | Sổ quỹ (cơ chế A), báo cáo thu chi (đã loại TRANSFER) | **P1**; P2 nếu không có hồ sơ nào | Đối chiếu từng hồ sơ cũ. Nếu đúng là tiền cấp thì kế toán phân loại lại dòng sao kê là FUNDING. Không tự đổi | Có thể có (do người sửa, có lịch sử) |
| **L7** SUBMIT→APPROVE song song với POST | **Có trong code** [SRC] `workflow.ts transition`; `routes/accounting.ts:188 canApproveNow = () => true` | [?] L6/L7: số hồ sơ `SUBMITTED` đang treo | Web Hồ sơ, Cần xử lý | **P2** (không làm sai tiền, chỉ gây treo và rối) | Sửa giao diện: ẩn "gửi duyệt" cho khoản thường (chờ chủ quyết, câu Q7) | Không |

**Rủi ro mới phát hiện thêm [SRC]:**
- **G1. Đường nhập sao kê kiểu cũ:** `POST /accounting/bank/import` khi **chưa khai báo tài khoản nào** sẽ nhập với tên tài khoản là chữ tự do, không có `accountId` (`routes/accounting.ts:704-711`, `bank.ts importStatement`). Những dòng này nằm ngoài mọi phép tính theo tài khoản của cơ chế B. A4 có dòng "(không gắn tài khoản)" để đếm.
- **G2. Thiếu nhãn cho khoản riêng của kế toán:** tài khoản kế toán là tài khoản **cá nhân**, nhưng bảng phân loại dòng sao kê **không có nhãn "khoản riêng, không thuộc công ty"**. Các nhãn hiện có: UNCLASSIFIED, FUNDING, REVENUE, EXPENSE, PURCHASE, ADVANCE, INTERNAL_TRANSFER (migration `20261107090000`). Nếu kế toán có giao dịch riêng trên tài khoản này thì không có cách ghi nhận đúng, nên số dư theo sổ sẽ luôn bị chặn ("chưa phân loại") hoặc bị gán sai.
- **G3. Không có nhãn "hoàn trả người cấp":** tiền kế toán trả lại người cấp không phải chi phí. Hiện chỉ có thể ghi nhầm thành EXPENSE hoặc INTERNAL_TRANSFER.

---

## 4. Financial Reconciliation Findings

| Câu hỏi | Trả lời | Nhãn |
|---|---|---|
| Đang đối soát tài khoản nào? | Cơ chế B đối soát **từng tài khoản** (`bankStatements.ts`, `cofounder.ts worklist(accountId)`). Cơ chế A so từng khoản với **số dư ACB kế toán tự gõ** (`bankBalanceAfter`), không gắn tài khoản. Tài khoản nào đang có dữ liệu thì phải chạy A4 mới biết | [SRC] / [?] |
| Đối soát độc lập từng tài khoản? | Có ở cơ chế B: sao kê, số dư ngân hàng, chỗ đứt chuỗi số dư, số dư theo sổ đều tính theo `accountId` | [SRC] |
| Ghép chuyển tiền giữa hai tài khoản thế nào? | `AccountingFundingTransfer` gồm chân tiền ra và chân tiền vào. Hai chân phải thuộc hai tài khoản khác nhau, cùng số tiền, có bằng chứng; bằng chứng yếu phải được xác nhận rõ (`funding.ts confirm`) | [SRC] |
| Ngăn tính trùng tiền vào và tiền ra? | Có: `UNIQUE(outTxId)`, `UNIQUE(inTxId)`. Khoản cấp không tạo bút toán thu chi. Dòng FUNDING bị từ chối khi định ghi sổ (`bankPosting.ts`). A5b kiểm tra dữ liệu thật | [SRC] / [?] |
| Giao dịch chưa khớp có bị tính vào số đã xác minh? | Cơ chế B: **không**. Chỉ dùng dòng VERIFIED/MANUAL, dùng chung, dữ liệu thật; số dư theo sổ bị chặn khi còn dòng chưa ghi sổ. Cơ chế A: **có thể**. Nó cộng mọi khoản đã ghi, không đòi khớp sao kê | [SRC] |

---

## 5. Data Integrity Risks (cập nhật R1–R7)

| | Rủi ro | Mức | Tình trạng |
|---|---|---|---|
| R1 | Số dư cơ chế A bị hiểu là số dư ngân hàng của một người | Cao | [SRC] có. Mức ảnh hưởng thực [?] (A1b) |
| R2 | Không tính được tiền cấp chưa dùng vì khoản chi thiếu tài khoản | Cao | [SRC] có. Số lượng [?] (A3) |
| R3 | Hai màn ra hai số "đã cấp" hoặc "đã chi" | Trung bình | [SRC] có. Chênh thực [?] (L4/L5) |
| R4 | Ghi một khoản chi hai lần (nhập tay rồi lại tạo từ sao kê) | Trung bình | [SRC] có thể xảy ra: `createEntryFromLine` không kiểm tra khoản nhập tay có sẵn; có màn gợi ý ghép (`candidatesFor`) nhưng không bắt buộc. Thực tế [?] (A3b) |
| R5 | Tiền cá nhân bị tính thành thu chi công ty | Thấp | [SRC] có chặn: chỉ ghi được trên tài khoản `bookTreatment='COMPANY'` |
| R6 | Bản chất khoản cấp chưa quyết định | Trung bình | [NV] chưa quyết |
| R7 | Số chưa khớp lọt vào số đã xác minh | Cơ chế A: có; cơ chế B: không | [SRC] |
| R8 (mới) | Giao dịch riêng trên tài khoản kế toán không có nhãn (G2) | Cao nếu có giao dịch riêng | [SRC] thiếu nhãn. Có hay không [?] (Q5) |
| R9 (mới) | Dòng sao kê kiểu cũ không gắn tài khoản (G1) | Trung bình | [SRC] có thể có. [?] (A4) |

---

## 6. Unified Accounting Rules [ĐX]

**Phạm vi chung của mọi chỉ tiêu:** **một tài khoản** trong danh mục do SUPER_ADMIN chỉ định là "tài khoản kế toán" (`bookTreatment='COMPANY'`), trong một **khoảng ngày** [từ, đến]. Mọi màn web và mobile gọi chung **một module** (đề xuất `services/accounting/metrics.ts`).

### A. Tiền đã cấp
- **Định nghĩa:** tiền người cấp chuyển sang tài khoản kế toán đã được xác minh. Mỗi lần chuyển chỉ tính một lần, ở **chân tiền vào**.
- **Công thức:** Σ `AccountingFundingTransfer.amount` có `status='CONFIRMED'`, chân vào thuộc tài khoản kế toán, và ngày của chân vào nằm trong kỳ.
- **Nguồn:** `AccountingFundingTransfer` và `AccountingBankTransaction` (chân vào).
- **Được tính khi:** chân vào là dòng VERIFIED hoặc MANUAL, dùng chung, dữ liệu thật.
- **Chặn hoặc cảnh báo:**
  - Khoản `PENDING_VERIFICATION` (mới có một chân) **không cộng vào A**, hiện riêng là "chờ xác minh".
  - Dòng FUNDING chưa thuộc khoản cấp nào hiện là "tiền cấp chưa ghép".
- **Thiếu dữ liệu:** nếu chủ không nhập sao kê tài khoản người cấp thì không bao giờ có chân ra, nên A luôn bằng 0. Phải chọn một trong hai (câu Q2): cho phép xác nhận **một chân** với bằng chứng khác (ảnh chuyển khoản, nội dung chuyển), hoặc nhập thêm sao kê người cấp.
- **Kiểm thử:**
  - Cấp 50tr, ghép đủ hai chân thì A = 50tr.
  - Thêm 20tr mới có chân vào: A vẫn 50tr, "chờ xác minh" = 20tr.
  - Một dòng ghép hai lần thì bị từ chối (409).

### B. Tiền đã chi (tách nhóm, không gộp mù)
- **Định nghĩa:** tiền ra khỏi tài khoản kế toán để phục vụ công ty.
- **Công thức theo nhóm:** mỗi nhóm là Σ số tiền ra trên tài khoản kế toán trong kỳ, gồm cả dòng sao kê đã ghi sổ lẫn khoản đã gắn tài khoản:

  | Nhóm | Gồm |
  |---|---|
  | B1 Chi phí | EXPENSE |
  | B2 Mua hàng | PURCHASE |
  | B3 Thanh toán công nợ | thanh toán PAYABLE |
  | B4 Lương | thanh toán PAYROLL |
  | B5 Tạm ứng đã đưa | ADVANCE |
  | B6 Hoàn trả người cấp | nhãn mới G3, chờ quyết |
  | B7 Khoản riêng | nhãn mới G2, chờ quyết; **không tính** vào chi công ty |

  Chi hoạt động = B1 + B2 + B3 + B4 + phần tạm ứng đã quyết toán thành chi phí.
- **Nguồn:** `AccountingMovement` (`accountId` = tài khoản kế toán), `AccountingSettlement` (EXPENSE), và `AccountingBankTransaction.classification` cho dòng đã phân loại.
- **Được tính khi:** khoản tiền có `accountId` và hồ sơ đã ghi nhận (APPROVED).
- **Chặn hoặc cảnh báo:**
  - Khoản BANK thiếu `accountId` thì **không cộng**; hiện "N khoản chưa biết thuộc tài khoản nào, tổng X".
  - Dòng sao kê chưa phân loại hiện riêng.
- **Thiếu dữ liệu:** hiện con số kèm cảnh báo "chưa đủ", không gán là 0.
- **Kiểm thử:**
  - Chi 3tr EXPENSE và mua hàng 2tr thì B1 = 3tr, B2 = 2tr, chi hoạt động = 5tr.
  - Tạm ứng 4tr, sau đó quyết toán 3tr chi phí và hoàn lại 1tr: B5 = 4tr, chi hoạt động tăng thêm 3tr.

### C. Tiền cấp chưa sử dụng (theo sổ quản trị)
- **Định nghĩa:** phần tiền thuộc nguồn được cấp còn lại trong tay kế toán.
- **Công thức:** C = số dư đầu kỳ được tính là tiền công ty (do chủ xác nhận) + A + hoàn tạm ứng + tiền vào hợp lệ khác của công ty − (B1 + B2 + B3 + B4 + B5 + B6).
- **Lưu ý:** **không** lấy toàn bộ số dư ACB của tài khoản kế toán, vì đó là tài khoản cá nhân và B7 bị loại ra.
- **Được tính khi:** có số dư đầu kỳ và ngày bắt đầu; không còn khoản BANK thiếu tài khoản; không còn dòng sao kê chưa phân loại trong kỳ. Đây chính là các điều kiện chặn `bookBalances` đang dùng.
- **Chặn:** khi điều kiện chưa đủ thì **không hiện số**; hiện danh sách lý do (giữ nguyên nguyên tắc "không bịa số" của `cofounder.ts`).
- **Kiểm thử:**
  - Đầu kỳ 0, cấp 50tr, chi hoạt động 30tr, tạm ứng đang treo 4tr thì C = 16tr.
  - Thêm một dòng chưa phân loại thì C bị chặn, lý do LINES_NOT_BOOKED.

### D. Tạm ứng chưa quyết toán
- **Công thức:** Σ theo từng hồ sơ ADVANCE của (đã chi − đã hoàn − đã quyết toán thành chi phí). Công thức này đã có trong `overview` SQL (`paid`, `returned`, `expensed`) và `/summary.advanceBalance` [SRC].
- **Cảnh báo:** khoản treo quá N ngày (chủ chọn N). Tách theo người nhận.
- **Kiểm thử:** tạm ứng 4tr, quyết toán 3tr, hoàn 0 thì treo 1tr.

### E. Số dư ngân hàng
- **Định nghĩa:** số dư **do ngân hàng báo** trên tài khoản kế toán, kèm thời điểm.
- **Công thức:** `balanceAfter` của dòng sao kê mới nhất (VERIFIED hoặc MANUAL) của tài khoản đó.
- **Nhãn bắt buộc:**
  - Nguồn: "Theo sao kê nhập tay, ngày …" hoặc "Theo ngân hàng (tự động), lúc …".
  - Trạng thái: nếu `flowSummary.gapsP` thấy chuỗi số dư bị đứt thì gắn "Có dấu hiệu sót giao dịch".
- **Không có dữ liệu:** hiện "Chưa có sao kê". **Không bao giờ** lấy số theo sổ để thay vào.
- **Kiểm thử:**
  - Dòng cuối có `balanceAfter` = 12,5tr thì E = 12,5tr, ghi ngày của dòng đó.
  - Chuỗi bị đứt thì hiện cảnh báo.

### F. Chênh lệch đối soát
- **Công thức:** F = số dư theo sổ của tài khoản kế toán tại thời điểm T − E tại cùng thời điểm T.
- **Được tính khi:** cả hai cùng tài khoản và cùng thời điểm chốt (T = ngày của dòng sao kê mới nhất), và số dư theo sổ không bị chặn.
- **Không được:** so số dư theo sổ của sổ chung (cơ chế A) với số dư ngân hàng của một tài khoản.
- **Kiểm thử:**
  - Sổ 12,5tr, ngân hàng 12,5tr thì F = 0.
  - Ngân hàng có phí 11.000 mà sổ chưa ghi thì F = −11.000, hiện kèm dòng phí chưa phân loại.

---

## 7. Proposed Architecture [ĐX]

| Thành phần | Đề xuất | DB | Dữ liệu cũ |
|---|---|---|---|
| Nguồn chính | **Cơ chế B**: `AccountingAccount`, `AccountingBankTransaction`, `AccountingFundingTransfer`, `AccountingMovement.accountId`, `bookBalances` | Không đổi | Giữ nguyên |
| Một module công thức | `services/accounting/metrics.ts` tính A–F như mục 6. `/summary`, `flowSummary`, `cofounderSummary` và mobile cùng gọi | Không | Không |
| Vai trò tài khoản | SUPER_ADMIN chỉ định **tài khoản kế toán** (COMPANY) và **tài khoản người cấp** (FUNDING_SOURCE). Hai cờ `bookTreatment` này đã có, không thêm bảng | Không | Chủ khai báo, không suy từ tên |
| Sổ quỹ ACB cũ (cơ chế A) | **Chỉ đọc**, đổi tên thành "Sổ quỹ cũ (trước ngày …)". Màn "Sổ quỹ" mới là sổ của tài khoản kế toán, tính từ cơ chế B. Không xóa `AccountingCashbook` | Không | Giữ để tra cứu |
| Khoản chi nhập tay mới | Thanh toán BANK **bắt buộc chọn tài khoản** (mặc định là tài khoản kế toán). Cột `accountId` đã có, nên chỉ cần thêm tham số cho `pay`/`settle` | **Không migration** | — |
| Khoản cũ thiếu `accountId` | Danh sách **"Cần đối chiếu"**: mỗi khoản hiện các dòng sao kê có thể khớp (`candidatesFor` đã có). Kế toán bấm ghép, khi đó `matchMovement` tự gắn tài khoản, có lịch sử. **Không tự gán hàng loạt** | Không | Sửa từng khoản, do người làm |
| Hai công thức tiền cấp / tiền chi | Thay bằng A và B của mục 6 | Không | — |
| Chuyển nội bộ | Giữ nguyên kiểu hồ sơ. Các hồ sơ TRANSFER_* cũ vào danh sách đối chiếu (có thể là tiền cấp bị ghi nhầm). Chưa cần ghép cặp vì quy trình thật không có chuyển nội bộ | Không | Đối chiếu |
| Nhãn mới G2, G3 | Thêm "Khoản riêng (không thuộc công ty)" và "Hoàn trả người cấp" vào danh sách phân loại | **Cần migration** (nới CHECK `classification`) | Không |
| Kế toán nhanh (mobile) | Gọi `metrics`. Hiện A, B, C, D, E, F với đúng tên, nguồn, trạng thái xác minh và thời điểm | Không | — |
| SUBMIT/APPROVE | Ẩn "Gửi duyệt" cho khoản thường trên giao diện. API giữ nguyên cho lương và cho các hồ sơ đang SUBMITTED cũ | Không | Hồ sơ SUBMITTED cũ: kế toán chọn ghi nhận hoặc hủy |

---

## 8. Web & Mobile UX Proposal [ĐX]

**Kế toán, một màn "Tiền của tôi"** (không có bước xin duyệt):
1. **Tiền được cấp:** danh sách các lần cấp (đã xác minh, chờ xác minh) và nút "ghép" cho dòng FUNDING chưa ghép.
2. **Ghi chi:** từ dòng sao kê là một chạm (đã có `createEntryFromLine`). Nhập tay thì tài khoản đã chọn sẵn, đính chứng từ bằng ảnh.
3. **Sao kê:** nhập file theo tài khoản (đã có), xem chỗ đứt chuỗi số dư.
4. **Việc còn lại:** chưa phân loại, chưa ghi sổ, khoản nhập tay chưa thấy trên sao kê, tạm ứng treo, khoản thiếu chứng từ.

**Chủ, một màn "Kiểm soát dòng tiền":**
- A (đã cấp), B theo nhóm, C (chưa dùng), D (tạm ứng treo), E (số dư ngân hàng, có thời điểm), F (chênh lệch).
- Mỗi số có chữ "vì sao chưa tính" khi bị chặn.
- Ngoại lệ: thiếu chứng từ, khoản lớn (chỉ cảnh báo), chưa phân loại quá 3 ngày, chuỗi số dư bị đứt, khoản cũ cần đối chiếu.
- Nhật ký thao tác: `AccountingHistory`, `AccountingBankHistory`, `AuditLog` đều đã có.

**Mobile Kế toán nhanh:**
- **Đổi ngay:** con số hiện tại phải mang nhãn "Số dư theo sổ (sổ chung, chưa đối chiếu ngân hàng)".
- **Sau khi có `metrics`:** hiện riêng "Số dư ngân hàng · theo sao kê ngày …" và "Tiền cấp chưa dùng (theo sổ)". Thiếu dữ liệu thì hiện lý do, không hiện số.

IT không thấy mục nào trong các màn trên (giữ nguyên `ACCOUNTING_ROLES`).

---

## 9. Implementation Roadmap [ĐX]

Mỗi hạng mục: nguyên nhân → file → cách sửa → DB → dữ liệu cũ → rủi ro → test → nghiệm thu → rollback.

### P0: Tính đúng và không gây hiểu nhầm về tiền

**P0-1. Nhãn và nguồn số dư trên Kế toán nhanh (L2)**
- **File:** `apps/mobile/src/screens/FinanceScreen.tsx`, `api/finance.ts`.
- **Sửa:** đổi nhãn như mục 8; ghi rõ là sổ chung.
- **DB:** không. **Dữ liệu cũ:** không.
- **Rủi ro:** thấp.
- **Test:** render đúng nhãn.
- **Nghiệm thu:** không còn chữ nào ngụ ý đây là số dư ngân hàng.
- **Rollback:** OTA bản trước.

**P0-2. Thanh toán BANK nhập tay phải có tài khoản (L3, khoản mới)**
- **File:** `workflow.ts pay`/`settle`, `routes/accounting.ts`, form web.
- **Sửa:** thêm `accountId` (bắt buộc khi `method='BANK'`), mặc định là tài khoản kế toán.
- **DB:** không (cột đã có). **Dữ liệu cũ:** không đổi.
- **Rủi ro:** form cũ thiếu tham số sẽ bị từ chối, nên phải phát hành API và web cùng lúc.
- **Test:** BANK thiếu tài khoản trả 400; có tài khoản thì ghi đúng `accountId`; CASH không đòi tài khoản.
- **Nghiệm thu:** từ ngày triển khai, mọi khoản BANK mới đều có `accountId`.
- **Rollback:** deploy commit trước. Dữ liệu ghi thêm vẫn hợp lệ.

**P0-3. Sổ quỹ cũ ngừng giả làm số dư ngân hàng (L1)**
- **File:** `web Cashbook.tsx`, `cashbook.ts`.
- **Sửa:** đổi tiêu đề và nhãn thành "sổ chung (trước khi tách tài khoản)"; bỏ chữ điền sẵn "ACB LÊ THANH DUY"; thêm cảnh báo khi A1b thấy nhiều tài khoản.
- **DB:** không. **Dữ liệu cũ:** giữ nguyên.
- **Test:** hiển thị.
- **Nghiệm thu:** chủ đọc là hiểu đây không phải số dư ngân hàng.
- **Rollback:** promote bản Vercel trước.

**P0-4. Danh sách "Cần đối chiếu" cho khoản cũ thiếu tài khoản (L3, dữ liệu cũ)**
- **File:** `cofounder.ts worklist` (đã có `recordsMissingOnBank`), web Cần xử lý.
- **Sửa:** thêm nhóm "khoản BANK chưa gắn tài khoản" kèm gợi ý ghép.
- **DB:** không. **Dữ liệu cũ:** chỉ thay đổi khi người bấm ghép, có lịch sử.
- **Test:** khoản thiếu tài khoản xuất hiện; ghép xong thì biến mất và có `accountId`.
- **Nghiệm thu:** số khoản thiếu tài khoản giảm dần về 0, do người làm.
- **Rollback:** tắt nhóm này. Các lần ghép đã làm gỡ được bằng `unmatchMovement`.

### P1: Đồng nhất nghiệp vụ

**P1-1. Module `metrics.ts` với A–F, dùng cho `/summary`, `flowSummary`, `cofounderSummary` (L4, L5)**
- **DB:** không.
- **Rủi ro:** con số trên các màn thay đổi so với trước, cần ghi chú cho chủ.
- **Test:** toàn bộ ví dụ ở mục 6, chạy trên Postgres dựng từ migration (theo bài học ở báo cáo 30).
- **Nghiệm thu:** web và mobile hiện cùng một số A, B, C cho cùng kỳ.
- **Rollback:** deploy bản trước.

**P1-2. Chủ khai báo vai trò hai tài khoản (COMPANY, FUNDING_SOURCE) và số dư đầu kỳ từ sao kê**
- Không đổi code. Đây là thao tác của chủ trên màn đã có.

**P1-3. Nhãn phân loại G2 "Khoản riêng" và G3 "Hoàn trả người cấp"**
- **DB:** migration nới CHECK, chỉ thêm giá trị.
- **Dữ liệu cũ:** không.
- **Test:** phân loại, ghi sổ bị từ chối với nhãn G2, chỉ tiêu C loại B7.
- **Rollback:** CHECK cũ vẫn chấp nhận dữ liệu cũ.

**P1-4. Đối chiếu các hồ sơ TRANSFER_* cũ (L6)**
- Danh sách, kế toán xử lý. Không đổi code tính.

### P2: Trải nghiệm và tự động hóa

- **P2-1.** Ẩn "Gửi duyệt" cho khoản thường (L7), sau khi chủ trả lời Q7.
- **P2-2.** Màn "Tiền của tôi" cho kế toán và "Kiểm soát dòng tiền" cho chủ (mục 8).
- **P2-3.** Khóa đường nhập sao kê kiểu cũ (G1) khi đã có tài khoản trong danh mục. Hiện code đã chặn khi có ít nhất một tài khoản; cần thêm bước chuyển các dòng cũ không gắn tài khoản sang danh sách đối chiếu.
- **P2-4.** Chuẩn bị SePay cho **tài khoản kế toán** (code có sẵn, không bật ở đây).

---

## 10. Open Questions — quyết định cần chủ xác nhận

1. **Q1. Truy cập dữ liệu:** chủ chọn Cách 1 (role `audit_readonly`) hay Cách 2 (tự chạy SELECT rồi gửi kết quả)?
2. **Q2. Khai báo hai tài khoản:** 4 số cuối của tài khoản người cấp và tài khoản kế toán. Có nhập sao kê tài khoản người cấp không? Nếu không, có chấp nhận xác minh tiền cấp **một chân** bằng ảnh hoặc nội dung chuyển khoản không?
3. **Q3. Mốc bắt đầu:** ngày bắt đầu theo dõi và số dư đầu kỳ của tài khoản kế toán (theo sao kê). Trong số dư đó, bao nhiêu là tiền công ty?
4. **Q4. Bản chất khoản cấp:** góp vốn, cho công ty mượn, hay tiền của chủ giao kế toán quản lý? Cần chủ và kế toán hoặc tư vấn thuế chốt. Hệ thống sẽ ghi đúng nhãn đã chốt, không tự gán.
5. **Q5. Giao dịch riêng:** kế toán có giao dịch riêng trên tài khoản nhận tiền không? Nếu có thì cần nhãn G2.
6. **Q6. Tiền mặt:** có chi tiền mặt không? Có hoàn trả lại người cấp không (nhãn G3)?
7. **Q7. Luồng duyệt cũ:** ẩn luồng "gửi duyệt" cho khoản thường (chỉ giữ cho lương) được không?
8. **Q8. Sổ quỹ cũ:** đổi thành sổ chỉ đọc "trước ngày …" được không, và ngày đó là ngày nào?

**Bước tiếp theo:** chủ trả lời Q1, rồi chạy 32a. Tôi cập nhật mục 2 và mục 3 bằng dữ liệu [PROD]. Sau khi chủ duyệt các quyết định Q2–Q8 mới bắt đầu P0.
