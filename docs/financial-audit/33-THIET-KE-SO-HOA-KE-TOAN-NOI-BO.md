# 33 — Thiết kế số hóa kế toán nội bộ Bảo Long Scrap (TO-BE)

Ngày 05/11/2026. Đây là bản thiết kế, **chỉ phân tích và đề xuất**: không sửa code, không migration, không đụng production, không đổi quyền, không bật SePay, không thêm bước duyệt chi.

Báo cáo 31 và 32 là phần đánh giá kiến trúc. Bản này dùng kết luận của hai báo cáo đó, **không** tiếp tục kiểm toán production vì chưa có dữ liệu kế toán thật trong phần mềm.

> **Sửa ngày 05/11/2026, theo góp ý của Kế toán trưởng.** Ba điểm nghiệp vụ đã được sửa. Chi tiết và lý do nằm ở tài liệu 34, mục 1.
> 1. **Tiền cấp không phải số dư ngân hàng.** Tài khoản kế toán là tài khoản cá nhân và có thể có tiền riêng. Số "Tiền công ty đang quản lý" luôn tách khỏi "Số dư ngân hàng" (mục 8 và test 6, 11, 12 đã sửa).
> 2. **Tạm ứng:** khi quyết toán **không** sinh thêm khoản tiền ra. Dòng tiền thật chỉ gồm khoản chi 4 triệu và khoản nhận lại 1 triệu. Chi phí cuối cùng là 3 triệu (mục 3.5 và test 6 đã sửa).
> 3. **Lương chỉ duyệt một lần**, ở kỳ lương. Câu "mỗi khoản vẫn cần người duyệt riêng" ở mục 3.4 và T10 đã bỏ. Đề xuất cụ thể nằm ở tài liệu 34, mục 1.3, và cần chủ xác nhận.
> 4. **Không ẩn màn Dòng tiền.** Màn này được nâng thành "Tiền & đối soát", giữ đủ thông tin: tiền đã cấp, đang quản lý, đã chi và lịch sử đối soát (mục 4 đã sửa).
>
> Tài liệu 34 là đặc tả triển khai P0 cùng trang "Việc của tôi". Khi hai tài liệu khác nhau, **theo tài liệu 34**.

Mỗi đề xuất được gắn một trong bốn nhãn:

| Nhãn | Nghĩa |
|---|---|
| **[CÓ]** | Đã có trong hệ thống, dùng được |
| **[MỘT PHẦN]** | Có nhưng chưa đủ, hoặc chưa nối với phần khác |
| **[CHƯA]** | Chưa triển khai |
| **[XÁC NHẬN]** | Cần chủ xác nhận nghiệp vụ trước khi làm |

---

## Nguyên tắc chung (áp dụng cho mọi phần bên dưới)

1. **Đúng dòng tiền thật** [NV]: ACB cá nhân người cấp → ACB cá nhân kế toán → chi cho công ty. Không thêm tài khoản, không thêm tầng trung gian.
2. **Một nghiệp vụ, một nguồn dữ liệu**:

   | Nghiệp vụ | Nguồn duy nhất |
   |---|---|
   | Tiền cấp | `AccountingFundingTransfer` |
   | Chi, thu, công nợ, tạm ứng, lương phải trả | `AccountingEntry` |
   | Tiền thực sự đi qua tài khoản | `AccountingMovement` có `accountId` |
   | Sự thật từ ngân hàng | `AccountingBankTransaction` |
   | Chứng từ | `AccountingDocument` |

3. **Chỉ một nơi tính chỉ tiêu**: module `metrics` dùng công thức A–F của báo cáo 32 (mục 6). Web, mobile và thông báo đều đọc từ đó.
4. **Kế toán không xin duyệt khoản chi thường**: dùng hành động "Ghi nhận". Lương và điều chỉnh lương giữ nguyên quyền duyệt của chủ.
5. **Tự động mọi phần tính toán, nhắc việc và liên kết**. Phần tiền thật (chuyển khoản, xóa, đổi hạch toán) **luôn do người bấm**.
6. **Người mới dùng được**: tiếng Việt thường ngày, mỗi màn chỉ một việc chính, hướng dẫn ngay tại chỗ thao tác.

---

## 1. Quy trình thủ công hiện tại (AS-IS)

| Việc | Đang làm thế nào | Vấn đề |
|---|---|---|
| Nhận tiền sếp cấp | Xem tin nhắn biến động ACB, ghi vào Excel | Dễ quên ghi; không biết lần cấp nào đã dùng hết |
| Chi tiền | Chuyển khoản ACB hoặc tiền mặt, ghi Excel, giữ chứng từ giấy | Ghi trễ; thiếu chứng từ; mỗi người một cách phân loại |
| Mua hàng | Phiếu hoặc hóa đơn giấy, nợ nhà cung cấp ghi Excel | Nợ trả từng phần khó theo dõi; trùng tên nhà cung cấp |
| Lương | Chấm công trong app, tính lương bằng Excel hoặc phần lương, chuyển khoản | Có thể ghi chi lương hai lần, hoặc chưa trả mà không biết |
| Tạm ứng | Ghi giấy hoặc Excel; quyết toán khi nhớ | Khoản treo lâu; lẫn với chi phí |
| Chứng từ | Giấy, ảnh chụp trong điện thoại | Thất lạc; không gắn được với khoản chi |
| Đối chiếu ACB | So sao kê với Excel bằng mắt, cuối tháng | Tốn thời gian; sai lệch phát hiện muộn |
| Báo cáo cho sếp | Tổng hợp tay từ Excel | Chậm; phụ thuộc người làm; sếp phải hỏi |
| Bàn giao khi đổi người | Truyền miệng, file rời | Mất kiến thức; người mới không biết bắt đầu từ đâu |

Những điều cần kế toán hiện tại xác nhận **[XÁC NHẬN]**:
- Danh sách thật các file Excel đang dùng.
- Mẫu sổ giấy.
- Có chi tiền mặt không.
- Có quỹ tiền mặt không.
- Có hoàn tiền về người cấp không.
- Kế toán có giao dịch riêng trên tài khoản nhận tiền không.

---

## 2. Bản đồ nghiệp vụ kế toán

```
                ┌──────────── NGUỒN TIỀN ────────────┐
 Người cấp ─▶ Tiền cấp ─▶ Tài khoản kế toán ─▶ Số dư / Tiền chưa dùng
                                   │
        ┌───────────────┬──────────┼───────────┬───────────────┐
     THU CHI        MUA HÀNG &   LƯƠNG       TẠM ỨNG &       (tiền mặt
   (phiếu chi/thu)   CÔNG NỢ    (kỳ lương)   QUYẾT TOÁN      nếu có [XÁC NHẬN])
        └───────────────┴──────────┼───────────┴───────────────┘
                                   │  mỗi khoản tiền ─▶ CHỨNG TỪ
                                   ▼
                         ĐỐI SOÁT NGÂN HÀNG (sao kê ACB)
                                   ▼
                    BÁO CÁO CHỦ · VIỆC CỦA TÔI · NHẬT KÝ
```

| Nghiệp vụ | Đối tượng chính | Trạng thái hiện tại |
|---|---|---|
| Nguồn tiền | Tài khoản, tiền cấp | [MỘT PHẦN] có tài khoản và ghép tiền cấp; chưa có chỉ tiêu thống nhất |
| Thu chi | Hồ sơ INCOME/EXPENSE, đối tác, danh mục | [CÓ] form 4 bước, ghi trực tiếp, kiểm tra trùng |
| Mua hàng & công nợ | Hồ sơ PAYABLE/EXPENSE "Mua hàng", nhà cung cấp | [MỘT PHẦN] có công nợ, trả từng phần; **chưa** có dòng hàng hóa (số lượng, đơn giá) |
| Lương | Kỳ lương, phiếu lương, hồ sơ PAYROLL | [MỘT PHẦN] tính và phát hành lương đã có; ghi chi lương làm tay từng phiếu |
| Tạm ứng | Hồ sơ ADVANCE, quyết toán (EXPENSE / CASH_RETURN) | [CÓ] có số dư treo; [CHƯA] có cảnh báo quá hạn |
| Chứng từ | Ảnh hoặc PDF gắn với hồ sơ, đọc bằng AI | [MỘT PHẦN] chỉ đọc ảnh chuyển khoản và tin nhắn số dư, chưa đọc hóa đơn; chưa phát hiện chứng từ dùng cho hai hồ sơ |
| Đối soát | Sao kê theo tài khoản, phân loại, ghép, gợi ý | [CÓ] đã có ở cơ chế B; [MỘT PHẦN] khoản nhập tay chưa gắn tài khoản (L3) |
| Báo cáo | Báo cáo chủ, dòng tiền, sổ quỹ | [MỘT PHẦN] có nhưng hai công thức và hai sổ (L1, L4, L5) |

---

## 3. Quy trình TO-BE

### 3.1 Sếp chuyển tiền cho kế toán
1. **Kế toán:** nhập sao kê ACB của tài khoản kế toán. Đến khi có SePay, bước này làm tay: tải file Excel từ ACB rồi kéo vào màn Sao kê. [CÓ] (`StatementImportPanel`)
2. **Hệ thống:** dòng tiền vào được **gợi ý là tiền cấp** khi trùng số tiền và thời gian với chân ra của người cấp, hoặc khi nội dung chuyển có từ khóa do chủ đặt. [MỘT PHẦN] (`funding.ts suggestions`)
3. **Kế toán:** bấm "Đúng là tiền cấp". Khoản này được ghi vào tiền đã cấp, **không** thành doanh thu. [CÓ] (`funding.ts confirm`)
4. **Hệ thống:** cập nhật ngay "Tiền đã cấp" và "Tiền cấp chưa dùng". [CHƯA] (module `metrics`)

### 3.2 Chi một khoản thông thường
1. **Kế toán:** bấm "Ghi chi", chọn mục đích (mua hàng, vận hành, lương, tạm ứng, khác), người nhận, số tiền, ngày, chụp chứng từ. [CÓ] (`EntryWizard`, nhóm mục đích)
2. **Hệ thống:** cảnh báo khi có khoản trùng (cùng người nhận, số tiền, ngày gần nhau). [CÓ] (`/entries/duplicate-check`) Cảnh báo khi thiếu chứng từ. [CÓ] Có thể ghi lý do chưa có chứng từ.
3. **Kế toán:** bấm "Ghi nhận". Hồ sơ được ghi trực tiếp, không chờ duyệt. [CÓ] (POST) Tài khoản chi là tài khoản kế toán, mặc định sẵn. [CHƯA] (báo cáo 32, P0-2)
4. **Hệ thống:** khi dòng sao kê tương ứng về, tự gợi ý ghép. Kế toán bấm xác nhận, khoản đó thành "đã đối soát". [CÓ] (`candidatesFor`, `matchMovement`)

### 3.3 Mua hàng và trả nợ nhà cung cấp
1. Ghi "Mua hàng" kèm nhà cung cấp và hóa đơn. Trả ngay thì ghi chi luôn; mua nợ thì tạo **công nợ phải trả** có hạn trả. [CÓ] (PAYABLE, `dueDate`)
2. Trả từng phần, mỗi lần một khoản thanh toán; hệ thống tự tính phần còn nợ. [CÓ] (`pay` + `totals`)
3. Dòng hàng (tên hàng, số lượng, đơn giá) **[XÁC NHẬN]**: chỉ làm nếu chủ cần báo cáo theo mặt hàng. Nếu chỉ cần tổng tiền theo nhà cung cấp thì phần hiện có đã đủ.
4. Phiếu đề nghị mua hàng: **không làm**, trừ khi chủ xác nhận có nhu cầu thật. Theo nguyên tắc, không thêm bước duyệt chi.

### 3.4 Lương
1. Chấm công, rồi lập kỳ lương, tính lương theo hồ sơ lương. [CÓ] (`PayrollService`, `import-timesheet`, `salary-profiles`)
2. **Chủ duyệt và phát hành kỳ lương**, giữ nguyên quy trình hiện tại. [CÓ]
3. **Tự động:** sau khi phát hành, hệ thống tạo **danh sách lương phải trả** từ các phiếu lương. Mỗi phiếu chỉ ứng với một khoản (`payrollSlipId` UNIQUE). Hiện việc này còn làm tay qua `/payroll-sources` [MỘT PHẦN], nên chuyển thành nút "Tạo khoản lương phải trả cho cả kỳ" [CHƯA]. ~~Mỗi khoản vẫn cần người duyệt riêng như hiện nay~~ **(đã sửa)** Số tiền đã được chủ duyệt khi phát hành kỳ lương, nên khoản lương phải trả **không** duyệt lần hai. Xem tài liệu 34, mục 1.3 [XÁC NHẬN].
4. Ghi "đã trả" khi chuyển khoản; tự ghép với dòng sao kê; báo người chưa được trả.

### 3.5 Tạm ứng
1. Ghi "Tạm ứng" cho nhân viên X kèm số tiền. [CÓ] (ADVANCE)
2. Quyết toán bằng chi phí (kèm chứng từ) hoặc hoàn tiền. [CÓ] (`settle` EXPENSE / CASH_RETURN)
   **(đã sửa)** Quyết toán bằng chi phí chỉ **đổi bản chất** của tiền đã đưa, từ "đang tạm ứng" sang "chi phí". Bước này **không** tạo thêm khoản tiền ra khỏi ngân hàng; code hiện tại đã đúng, vì `settle` EXPENSE không tạo `AccountingMovement`. Chỉ khoản hoàn tiền mới là tiền vào thật. Xem tài liệu 34, mục 1.2.
3. **Tự động:** khoản treo quá N ngày được nhắc trong "Việc của tôi" và báo cho chủ. [CHƯA]; số ngày N cần chủ chọn [XÁC NHẬN].

### 3.6 Chứng từ giấy
1. Chụp ảnh ngay trên form, hoặc tải ảnh/PDF lên sau. [CÓ] (JPG, PNG, PDF)
2. **AI đọc** số tiền, ngày, mã giao dịch từ ảnh chuyển khoản. [CÓ] (`receiptScan.ts`, bật khi có `GEMINI_API_KEY`) Đọc thêm hóa đơn mua hàng [CHƯA]. **Luôn hiện để người xác nhận**, ô nào AI không chắc thì tô vàng.
3. **Phát hiện chứng từ dùng cho hai hồ sơ** bằng cùng mã băm: hiện mới chặn trùng trong một hồ sơ (`UNIQUE(entryId, sha256)`), chưa chặn giữa các hồ sơ. [MỘT PHẦN]
4. Không nhận Excel làm chứng từ [CÓ] (giữ nguyên). Excel dùng cho phần nhập dữ liệu ở mục 9.

### 3.7 Đối soát cuối ngày và cuối tháng
1. **Cuối ngày (5 phút):** nhập sao kê, phân loại dòng mới, ghép gợi ý, xem "Việc còn lại" (chưa phân loại, chưa ghi sổ, khoản nhập tay chưa thấy trên sao kê, thiếu chứng từ). [CÓ] (`worklist`)
2. **Cuối tháng:** chạy danh sách kiểm tra chốt tháng: (a) không còn dòng chưa phân loại; (b) số dư theo sổ khớp số dư ngân hàng (F = 0); (c) tạm ứng treo đã giải thích; (d) công nợ đến hạn; (e) đủ chứng từ hoặc có lý do. Bấm "Chốt tháng", số liệu tháng đó bị khóa, muốn sửa thì phải làm điều chỉnh. [CHƯA]; khóa kỳ cần chủ xác nhận [XÁC NHẬN].

### 3.8 Phát hiện sai sót
- **Ghi sai trước khi đối soát:** sửa trên hồ sơ, có lịch sử thay đổi. [CÓ] (`AccountingHistory`)
- **Ghi sai sau khi đã ghi nhận:** dùng "Điều chỉnh", tức là bút toán đảo có lý do, **không xóa**. [CÓ] (`AccountingAdjustment`, REVERSAL) Ghép nhầm thì "Gỡ khớp", có lý do. [CÓ] (`unmatchMovement`)

---

## 4. Kiến trúc module đề xuất

Mỗi module dưới đây là **một màn chính** trên web, dựng lại từ thành phần đang có:

| # | Module (tên trên menu) | Dùng lại | Việc cần làm |
|---|---|---|---|
| M1 | **Việc của tôi** (trang đầu) | `TaskInbox`, `/accounting/tasks`, `worklist` | Gộp hai danh sách việc làm một; thêm checklist ngày và tháng |
| M2 | **Tiền cấp & số dư** | `AccountCatalog`, `CashflowLive`, `funding.ts`, `bookBalances` | Thay Sổ quỹ ACB cũ; chỉ tiêu A, C, E, F lấy từ `metrics` |
| M3 | **Thu chi** | `EntryWizard`, `AccountingWorkspace`, `parties.ts` | Tài khoản mặc định cho khoản chi BANK; ẩn "gửi duyệt" cho khoản thường |
| M4 | **Mua hàng & công nợ** | Hồ sơ PAYABLE/EXPENSE + đối tác | Màn lọc theo nhà cung cấp, nợ đến hạn; dòng hàng [XÁC NHẬN] |
| M5 | **Lương** | `/payroll`, `PayrollService`, `/payroll-sources` | Nút tạo khoản lương phải trả cho cả kỳ; trạng thái đã trả hay chưa |
| M6 | **Tạm ứng** | ADVANCE + `settle` | Danh sách theo người, tuổi khoản, nhắc |
| M7 | **Sao kê & đối soát** | `StatementImportPanel`, `BankWorklist`, `BankReconciliation` | Gộp các màn đối soát hiện có thành một |
| M8 | **Báo cáo** | `CofounderDashboard`, `/summary` | Mọi số lấy từ `metrics` |
| M9 | **Thiết lập** | Tài khoản, danh mục, đối tác, `guide` | Thêm mục nhập dữ liệu ban đầu (mục 9) |

**Ngừng dùng sau khi thay thế an toàn**: chỉ ẩn khỏi menu, **không xóa dữ liệu**.
- Sổ quỹ ACB (cơ chế A), giữ lại để tra cứu.
- Đường nhập sao kê kiểu cũ (gõ tên tài khoản tự do).
- ~~Màn Dòng tiền riêng, gộp vào M2.~~ **(đã sửa)** Màn Dòng tiền **không bị ẩn**. Nó được nâng thành M2 "Tiền & đối soát", giữ nguyên đường dẫn `/accounting/cashflow` và mọi thông tin hiện có: sơ đồ dòng tiền, cặp tiền cấp, lịch sử tiền cấp, trạng thái đồng bộ. Thêm vào đó các số tiền đã cấp, đang quản lý, đã chi và lịch sử đối soát. Xem tài liệu 34, mục 8.

---

## 5. Data Flow và mô hình dữ liệu

```
Sao kê ACB (Excel/SePay) ──▶ AccountingBankTransaction (accountId, balanceAfter, classification)
        │ ghép tiền cấp                      │ ghép / tạo hồ sơ
        ▼                                    ▼
AccountingFundingTransfer          AccountingEntry ──▶ AccountingMovement (accountId)
 (chân ra + chân vào)               │  │  │              │
                                    │  │  └── AccountingSettlement (quyết toán tạm ứng)
                                    │  └───── AccountingDocument (ảnh/PDF, sha256)
                                    └──────── AccountingParty (người nhận / NCC)
PayrollSlip (đã phát hành) ──payrollSlipId UNIQUE──▶ AccountingEntry(PAYROLL)

metrics(tài khoản kế toán, kỳ) ◀── đọc tất cả bảng trên ──▶ Web · Mobile · Thông báo
Nhật ký: AccountingHistory · AccountingBankHistory · AuditLog
```

**Thay đổi dữ liệu đề xuất (chưa làm; mỗi thay đổi cần duyệt riêng khi tới lượt):**

| Thay đổi | Lý do | Kiểu | Nhãn |
|---|---|---|---|
| Thêm nhãn sao kê "Khoản riêng" và "Hoàn trả người cấp" | Tài khoản kế toán là tài khoản cá nhân (báo cáo 32, G2/G3) | Nới CHECK, chỉ thêm giá trị | [XÁC NHẬN] |
| Chỉ mục `sha256` theo tổ chức trên `AccountingDocument` | Phát hiện chứng từ dùng cho hai hồ sơ | Thêm chỉ mục, chỉ để cảnh báo, không chặn | [CHƯA] |
| Bảng `AccountingImportBatch` và `AccountingImportRow` | Nhập Excel cũ: xem trước, xác nhận, hoàn tác theo lô | Bảng mới | [CHƯA] |
| `AccountingPeriodClose` (tháng, người chốt, lúc chốt) | Chốt tháng | Bảng mới | [XÁC NHẬN] |
| `AccountingPurchaseLine` (tên hàng, số lượng, đơn giá) | Chỉ khi cần báo cáo theo mặt hàng | Bảng mới | [XÁC NHẬN] |
| **Không đổi** | Tiền cấp, hồ sơ, khoản tiền, sao kê, tài khoản, lương | — | [CÓ] |

---

## 6. Danh sách automation

**Quy tắc chung cho mọi automation:**
- Không tự chuyển tiền, không tự xóa, không tự đổi hạch toán.
- Mọi việc ghi dữ liệu đều do người bấm. Automation chỉ **gợi ý, tính, nhắc, liên kết**.
- **Chống chạy trùng:** dùng khóa duy nhất có sẵn (`movementId`, `createdFromBankTxId`, `payrollSlipId`, `outTxId/inTxId`) và mã yêu cầu (request id).

| # | Nghiệp vụ | Đang làm tay | Kích hoạt | Hệ thống làm | Người xác nhận khi | Chống trùng / lỗi | Nhãn |
|---|---|---|---|---|---|---|---|
| T1 | Tiền cấp | Đọc tin nhắn ACB, ghi Excel | Nhập sao kê | Gợi ý dòng tiền vào là tiền cấp (số tiền, thời gian, mã, từ khóa) | Luôn luôn (bấm "đúng là tiền cấp") | `UNIQUE inTxId`; bằng chứng yếu phải tick xác nhận | [MỘT PHẦN] |
| T2 | Tổng tiền cấp, chưa dùng | Cộng tay Excel | Mọi thay đổi dữ liệu | Tính lại A, C theo `metrics` | Không cần | Không hiện số khi thiếu dữ liệu, kèm lý do | [CHƯA] |
| T3 | Phân loại dòng sao kê | Xem từng dòng | Nhập sao kê | Gợi ý nhãn theo đối tác hoặc nội dung đã gặp trước đó | Khi độ tin cậy thấp, hoặc lần đầu gặp | Không tự ghi sổ; chỉ điền sẵn nhãn | [CHƯA] |
| T4 | Ghép sao kê với khoản chi | So bằng mắt | Nhập sao kê, hoặc ghi khoản chi | Gợi ý cặp (cùng tiền, cùng chiều, lệch ít ngày, cùng mã) | Luôn luôn | `UNIQUE movementId`; gỡ khớp có lịch sử | [CÓ] |
| T5 | Tạo khoản chi từ sao kê | Gõ lại | Bấm trên dòng đã phân loại | Tạo hồ sơ, điền sẵn tiền, ngày, nội dung, đối tác | Một chạm | `createdFromBankTxId UNIQUE` | [CÓ] |
| T6 | Nhập trùng | Nhớ | Khi gõ form | Cảnh báo khoản tương tự | Chọn bỏ qua hoặc mở khoản cũ | — | [CÓ] |
| T7 | Thiếu chứng từ | Nhắc miệng | Hằng ngày | Danh sách khoản thiếu chứng từ quá N ngày, có trong "Việc của tôi" | — | — | [MỘT PHẦN] |
| T8 | Đọc chứng từ | Gõ tay | Tải ảnh lên | AI đọc tiền, ngày, mã | Luôn hiện để sửa; ô không chắc tô vàng | Không tự lưu khi chưa bấm | [MỘT PHẦN] (mới đọc chuyển khoản) |
| T9 | Chứng từ trùng | — | Tải lên | Cảnh báo "ảnh này đã dùng cho hồ sơ X" | Chọn vẫn dùng (có lý do) hoặc bỏ | sha256 theo tổ chức | [CHƯA] |
| T10 | Lương phải trả | Tạo tay từng phiếu | Kỳ lương được phát hành | Nút tạo khoản lương phải trả cho toàn kỳ | **(đã sửa)** Không duyệt lần hai: chủ đã duyệt khi phát hành kỳ (tài liệu 34, mục 1.3) | `payrollSlipId UNIQUE` | [MỘT PHẦN] [XÁC NHẬN] |
| T11 | Chưa trả lương | Đếm tay | Hằng ngày sau ngày trả lương | Danh sách người chưa trả | — | — | [CHƯA] |
| T12 | Tạm ứng treo | Nhớ | Hằng ngày | Nhắc khoản quá N ngày; báo cho chủ | — | — | [CHƯA] |
| T13 | Công nợ đến hạn | Excel | Hằng ngày | Danh sách nợ đến hạn hoặc quá hạn | — | — | [MỘT PHẦN] (đã có `overdue` trong `summary`) |
| T14 | Sót giao dịch | — | Nhập sao kê | Phát hiện chuỗi số dư bị đứt | — | — | [CÓ] (`gapsP`) |
| T15 | Chốt tháng | Tổng hợp tay | Ngày đầu tháng mới | Checklist chốt tháng, tự đánh dấu mục đã đạt | Kế toán bấm chốt, chủ xem | Khóa kỳ đã chốt | [CHƯA] [XÁC NHẬN] |
| T16 | Báo cáo cho sếp | Gửi Excel | Liên tục | Dashboard thời gian thực, thêm bản tóm tắt tuần qua thông báo | — | — | [MỘT PHẦN] |
| T17 | Sao kê tự động | Tải file | Khi SePay được bật | Lấy giao dịch mỗi 45 giây | Như T1, T3, T4 | Đã có bảo vệ của SePay (báo cáo 25) | [CÓ] code, **chưa bật** |

---

## 7. UX/UI cho kế toán mới

### 7.1 Trang đầu "Việc của tôi" (M1)
- **Đầu trang:** "Chào Hà · Thứ Tư 05/11". Ba ô số: tiền cấp chưa dùng, việc cần làm hôm nay, khoản chưa đối soát.
- **Hôm nay cần làm**, xếp theo thứ tự làm:
  1. Nhập sao kê hôm nay (nếu chưa nhập).
  2. N dòng chưa phân loại.
  3. N gợi ý ghép.
  4. N khoản thiếu chứng từ.
  5. N tạm ứng quá hạn.
  6. N công nợ đến hạn.

  Mỗi dòng có một nút "Làm ngay" dẫn thẳng tới đúng chỗ.
- **Checklist cuối ngày** (tick xong là ẩn) và **checklist cuối tháng** (xem 3.7).
- **"Tôi muốn…"**, 6 nút lớn: Ghi chi · Ghi thu · Tiền sếp chuyển · Tạm ứng · Mua hàng · Nhập sao kê.

### 7.2 Mười câu hỏi của người mới được trả lời ở đâu

| Câu hỏi | Nơi trả lời trong phần mềm |
|---|---|
| Hôm nay làm gì? | Danh sách "Hôm nay cần làm" ở M1 |
| Tiền công ty quản lý thế nào? | Thẻ "Tiền đi từ đâu đến đâu" ở M2: một sơ đồ 3 ô (người cấp → tài khoản kế toán → chi), kèm số liệu thật |
| Sếp chuyển tiền thì làm gì? | Nút "Tiền sếp chuyển": nhập sao kê → chọn dòng → "Đúng là tiền cấp" |
| Mua hàng nhập ở đâu? | Nút "Mua hàng": trả ngay hay ghi nợ, có câu hỏi dẫn từng bước |
| Chi tiền thao tác ra sao? | Nút "Ghi chi": 4 bước, mỗi bước một câu hỏi |
| Nhân viên xin tạm ứng? | Nút "Tạm ứng": người nhận, số tiền; sau đó có nhắc quyết toán |
| Chứng từ giấy? | Nút chụp ảnh ngay trong form; AI đọc rồi người sửa nếu cần |
| Cuối ngày kiểm tra gì? | Checklist cuối ngày ở M1 |
| Cuối tháng chốt gì? | Checklist chốt tháng ở M1 và M8 |
| Sai thì sửa thế nào? | Trên mỗi hồ sơ có nút "Ghi sai? Sửa thế nào", dẫn tới hướng dẫn: sửa trước khi đối soát, hoặc làm điều chỉnh sau đó |

### 7.3 Form, lời nhắc và thông báo lỗi
- **Form:** mỗi bước một câu hỏi. Ô nào có thể thì điền sẵn (ngày, tài khoản, đối tác lần trước). Số tiền tự thêm dấu chấm khi gõ ([CÓ] trên web). Bước cuối có nút "Xem lại".
- **Hướng dẫn tại chỗ:** chữ nhỏ dưới ô ("Tạm ứng là tiền đưa trước, sẽ quyết toán sau; không phải chi phí"). Lần đầu mở màn sẽ hiện "Lần đầu dùng màn này?" (3 bước, bỏ qua được).
- **Thông báo lỗi:** nói việc cần làm, không dùng mã kỹ thuật. Ví dụ: "Chưa chọn người nhận. Chọn người nhận hoặc thêm mới." Các thông báo hiện có trong API đã là tiếng Việt [CÓ]; cần rà lại cho thống nhất.
- **Trạng thái dễ hiểu:** Nháp · Đã ghi nhận · Đã đối soát · Cần sửa · Đã quyết toán. Tên trạng thái trên màn hình tách khỏi tên kỹ thuật bên trong (APPROVED…).

### 7.4 Onboarding và bàn giao
- **Tài khoản mới vai trò Kế toán:** ngày đầu có chế độ "Học việc". Màn hướng dẫn 10 phút gồm 6 việc chính, làm trên **dữ liệu mẫu riêng**, không đụng sổ thật [CHƯA]. Trang `/accounting/guide` đã có [MỘT PHẦN], có thể dùng lại.
- **Bàn giao:** nút "Bàn giao công việc" tạo trang tóm tắt tại ngày bàn giao [CHƯA]. Trang gồm: số dư theo sổ và số dư ngân hàng, tiền cấp chưa dùng, tạm ứng treo, công nợ, chứng từ thiếu, việc còn dở. Người cũ và người mới cùng xem trên hệ thống. Chủ nhìn thấy trang này.

---

## 8. Dashboard quản trị cho chủ (M8)

Mọi số lấy từ `metrics` (báo cáo 32, mục 6). Mỗi số đều ghi rõ **nguồn** và **trạng thái xác minh**. Nếu chưa đủ dữ liệu thì hiện lý do, không hiện số.

| Ô | Công thức (tóm tắt) | Nguồn | Trạng thái hiển thị |
|---|---|---|---|
| Tiền đã cấp (kỳ) | Σ tiền cấp đã xác nhận, tính một lần ở chân vào | `AccountingFundingTransfer` | Đã xác minh / x khoản chờ xác minh |
| Tiền đã chi (kỳ) | Theo nhóm: chi phí, mua hàng, công nợ, lương, tạm ứng | Hồ sơ + khoản tiền có tài khoản | "N khoản chưa gắn tài khoản" nếu có |
| Tiền công ty đang quản lý **(đã sửa)** | Tiền công ty đầu kỳ + đã cấp + tiền công ty thu về − tiền công ty chi ra − hoàn trả người cấp. **Không** lấy từ số dư ngân hàng | tài liệu 34, S4 | Bị chặn kèm lý do khi thiếu |
| Số dư ngân hàng | Số dư dòng sao kê mới nhất. **Gồm cả tiền riêng của kế toán** | `balanceAfter` | "Theo sao kê ngày …" hoặc "Tự động lúc …" |
| Tiền riêng trên tài khoản **(mới)** | Tiền riêng đầu kỳ + vào riêng − ra riêng | tài liệu 34, S6 | Chỉ hiện tổng, không hiện chi tiết giao dịch riêng |
| Chênh lệch **(đã sửa)** | Số dư ngân hàng − (tiền công ty đang quản lý + tiền riêng), cùng thời điểm; phải bằng 0 | tài liệu 34, S7 | Chỉ hiện khi so được |
| Chi phí theo danh mục | Nhóm theo `category` | Hồ sơ EXPENSE | — |
| Công nợ | Phải trả (đến hạn, quá hạn), phải thu | PAYABLE / RECEIVABLE | — |
| Tạm ứng treo | Đã đưa − hoàn − quyết toán, theo người, theo tuổi khoản | ADVANCE + quyết toán | — |
| Chứng từ thiếu | Hồ sơ chi không có tài liệu và không có lý do | Documents | — |
| Chưa đối soát | Dòng sao kê chưa phân loại hoặc chưa ghi; khoản chưa thấy trên sao kê | `worklist` | — |
| Bất thường | Khoản lớn (ngưỡng tùy chọn, chỉ cảnh báo), chuỗi số dư đứt, chứng từ trùng | Nhiều nguồn | — |
| Nhật ký | Ai làm gì, lúc nào | `AccountingHistory`, `AuditLog` | — |

Chủ **không có nút duyệt khoản chi thường**. Chủ chỉ có: xem, hỏi lại kế toán (bình luận trên hồ sơ [CHƯA]), duyệt lương và điều chỉnh lương [CÓ], đặt số dư đầu kỳ và vai trò tài khoản [CÓ].

---

## 9. Kế hoạch nhập Excel và số hóa giấy tờ

1. **Kiểm kê:** kế toán liệt kê mọi file Excel, sổ giấy và loại chứng từ đang dùng. Mẫu kiểm kê: tên file, nội dung, từ tháng nào, ai cập nhật. [XÁC NHẬN] (chưa có file mẫu)
2. **Phân nhóm** theo nghiệp vụ: sổ thu chi · công nợ nhà cung cấp · tạm ứng · lương · danh mục nhà cung cấp và người nhận · danh mục chi phí.
3. **Dữ liệu cần nhập ban đầu**, chọn **ngày chuyển đổi** D (đề xuất ngày đầu một tháng):
   - Số dư ACB của tài khoản kế toán tại D, lấy theo sao kê.
   - Công nợ còn mở tại D.
   - Tạm ứng còn treo tại D.
   - Danh mục nhà cung cấp và danh mục chi phí.

   Giao dịch **trước** D không bắt buộc nhập. Chỉ nhập nếu chủ muốn xem lịch sử, và khi đó gắn nhãn "dữ liệu lịch sử".
4. **Mẫu Excel chuẩn**, mỗi mẫu một sheet, cột bằng tiếng Việt, có sheet ví dụ:

   | Mẫu | Cột chính |
   |---|---|
   | Danh mục người nhận / NCC | Tên · Mã số thuế · SĐT · Ghi chú |
   | Danh mục chi phí | Tên danh mục · Nhóm (vận hành / mua hàng / lương / khác) |
   | Sổ thu chi | Ngày · Thu/Chi · Số tiền · Người nhận/nộp · Danh mục · Nội dung · Hình thức (CK/TM) · Mã giao dịch ACB (nếu có) |
   | Công nợ mở | NCC · Số tiền còn nợ · Ngày phát sinh · Hạn trả · Ghi chú |
   | Tạm ứng treo | Người nhận · Số tiền còn treo · Ngày ứng · Mục đích |
   | Số dư đầu kỳ | Tài khoản (4 số cuối) · Ngày · Số dư theo sao kê · Trong đó tiền công ty |

5. **Nhập theo lô:** tải file lên, hệ thống **xem trước** và **kiểm tra** (thiếu cột, sai ngày, số âm, trùng trong file, trùng với dữ liệu đã có). Dòng lỗi tô đỏ và ghi lý do. Không có gì được ghi khi chưa bấm xác nhận [CHƯA]. Mô hình xem trước sao kê hiện có (`previewImport`) là mẫu để dùng lại [CÓ].
6. **Trùng hoặc thiếu:** dòng trùng mặc định bị bỏ (người có thể chọn giữ). Dòng thiếu dữ liệu được đưa vào "Cần bổ sung", không ghi.
7. **Xác nhận trước khi ghi chính thức:** người phụ trách bấm "Xác nhận lô". Hệ thống ghi tên người và lúc xác nhận. Cả lô **hoàn tác được** (đảo các bút toán của lô), không xóa.
8. **Số dư đầu kỳ tại D:** chủ nhập theo sao kê, là thao tác SUPER_ADMIN đã có [CÓ]. **Hệ thống không tự suy đoán số dư.**
9. **Đối chiếu Excel và phần mềm:** báo cáo so tổng thu, tổng chi, công nợ, tạm ứng tại D và cuối tháng đầu tiên giữa file Excel và hệ thống. Lệch thì hiện dòng lệch.
10. **Chuyển dần:**
    - Tháng 1: chạy song song (Excel và phần mềm).
    - Tháng 2: phần mềm là chính, Excel chỉ để tham chiếu.
    - Tháng 3: dừng Excel, sau khi tháng 2 đối chiếu khớp.

**Giấy tờ:**
- Chứng từ mới: chụp ngay khi ghi.
- Chứng từ cũ của các khoản còn mở (công nợ, tạm ứng): chụp và gắn vào khoản tương ứng.
- Chứng từ đã đóng trước D: lưu giấy theo tháng, không bắt buộc chụp. [XÁC NHẬN]

---

## 10. Gap Analysis so với source code

Các cột:
- **Trạng thái:** CÓ, MỘT PHẦN hoặc CHƯA.
- **Bằng chứng:** file, hàm hoặc bảng trong code.
- **Hướng xử lý:** dùng lại, mở rộng, thiết kế lại, ngừng dùng, hoặc chờ chủ xác nhận.

| Chức năng | Trạng thái | Bằng chứng | Hướng xử lý |
|---|---|---|---|
| Hồ sơ thu chi, form 4 bước, nhóm mục đích | CÓ | `EntryWizard.tsx`, `workflow.ts create/transition` | Dùng lại |
| Ghi trực tiếp không duyệt (POST) | CÓ | `workflow.ts` + migration `20261108090000` | Dùng lại; ẩn "gửi duyệt" (L7) |
| Kiểm tra nhập trùng | CÓ | `/entries/duplicate-check`, `parties.duplicateCheck` | Dùng lại |
| Danh mục đối tác, cảnh báo trùng tên | CÓ | `AccountingParty`, `parties.ts` | Dùng lại |
| Danh mục chi phí | MỘT PHẦN | `/categories` (lấy từ dữ liệu đã nhập) | Mở rộng thành danh mục có quản lý |
| Công nợ, trả từng phần | CÓ | PAYABLE/RECEIVABLE, `pay`, `totals` | Dùng lại; thêm màn theo NCC |
| Dòng hàng mua | CHƯA | — | Chờ xác nhận |
| Tạm ứng, quyết toán | CÓ | ADVANCE, `settle`, `overview` paid/returned/expensed | Dùng lại; thêm nhắc |
| Lương: tính, phát hành, điều chỉnh | CÓ | `PayrollService`, `routes/payroll.ts` | Giữ nguyên quyền duyệt |
| Lương sang khoản phải trả | MỘT PHẦN | `/payroll-sources`, `payrollSlipId UNIQUE` | Thêm nút tạo cho cả kỳ |
| Chứng từ ảnh/PDF | CÓ | `AccountingDocument`, `/entries/:id/documents` | Dùng lại |
| AI đọc chứng từ | MỘT PHẦN | `receiptScan.ts` (Gemini, chỉ đọc chuyển khoản và tin nhắn số dư) | Mở rộng sang hóa đơn, có bước xác nhận |
| Chứng từ dùng cho hai hồ sơ | CHƯA | chỉ có `UNIQUE(entryId, sha256)` | Thêm cảnh báo |
| Danh mục tài khoản | CÓ | `AccountingAccount`, `accounts.ts` | Dùng lại; chủ khai báo hai tài khoản |
| Nhập sao kê theo tài khoản | CÓ | `bankStatements.ts`, `StatementImportPanel.tsx` | Dùng lại |
| Nhập sao kê kiểu cũ (tên tự do) | CÓ, nên bỏ | `bank.ts importStatement` | Ngừng dùng (G1) |
| Phân loại, ghép, gợi ý, gỡ khớp | CÓ | `classify`, `candidatesFor`, `matchMovement`, `unmatchMovement` | Dùng lại; gộp màn |
| Tạo hồ sơ từ dòng sao kê | CÓ | `bankPosting.ts` | Dùng lại |
| Ghép tiền cấp | CÓ | `funding.ts` | Dùng lại |
| Số dư theo sổ từng tài khoản | CÓ (thường bị chặn) | `cofounder.ts bookBalances` | Dùng lại sau P0-2 của báo cáo 32 |
| Sổ quỹ ACB chung | CÓ, gây hiểu nhầm | `cashbook.ts`, `Cashbook.tsx` | Ngừng dùng, chỉ để tra cứu (L1) |
| Chỉ tiêu thống nhất A–F | CHƯA | — | Làm `metrics.ts` |
| Hộp việc, việc của tôi | MỘT PHẦN | `/accounting/tasks`, `TaskInbox`, `worklist` | Gộp thành M1 |
| Checklist ngày và tháng, chốt tháng | CHƯA | — | Làm; khóa kỳ chờ xác nhận |
| Nhập Excel dữ liệu cũ (thu chi, nợ, tạm ứng) | CHƯA | — | Làm (mục 9) |
| Xuất Excel sổ quỹ, đối soát | CÓ | `cashbookExport.ts`, `BankReconciliation exportExcel` | Dùng lại |
| Nhật ký thao tác | CÓ | `AccountingHistory`, `AccountingBankHistory`, `AuditLog` | Dùng lại; thêm màn xem cho chủ |
| Thông báo cho SUPER_ADMIN | CÓ | `notify.ts` | Dùng lại |
| Hướng dẫn | MỘT PHẦN | `/accounting/guide` | Thay bằng hướng dẫn tại chỗ và chế độ học việc |
| Mobile Kế toán nhanh | MỘT PHẦN, sai nhãn | `FinanceScreen.tsx` | Làm sau web, đọc `metrics` |
| SePay | CÓ code, chưa bật | `services/bank/*`, báo cáo 25–26 | Không bật trong giai đoạn này |
| Phân quyền: kế toán làm, chủ giám sát, IT không có quyền | CÓ | `ACCOUNTING_ROLES`, `requirePayrollAdmin` | Giữ nguyên |

---

## 11. Lộ trình triển khai (web trước, mobile sau)

### P0: Đúng số và không gây hiểu nhầm (nền móng)
1. **P0-1. Module `metrics.ts`** (A–F) và dùng nó cho Báo cáo chủ và Dòng tiền. Không đổi DB.
2. **P0-2. Khoản chi BANK nhập tay phải có tài khoản**, mặc định là tài khoản kế toán. Không đổi DB.
3. **P0-3. Sổ quỹ ACB cũ chỉ để tra cứu.** M2 "Tiền cấp & số dư" thay thế. Không đổi DB, không xóa dữ liệu.
4. **P0-4. Chủ khai báo hai tài khoản và số dư đầu kỳ tại ngày D.** Đây là thao tác của chủ, không phải code.
5. **P0-5. Sửa nhãn mobile Kế toán nhanh.** Chỉ đổi chữ.

### P1: Thay thế Excel
6. **M1 "Việc của tôi"** cùng checklist ngày.
7. **Nhập Excel theo lô** (mục 9) cho danh mục, công nợ mở, tạm ứng treo, sổ thu chi.
8. **Lương:** nút tạo khoản lương phải trả cho cả kỳ, danh sách chưa trả.
9. **Tạm ứng và công nợ:** nhắc quá hạn; màn theo người và theo NCC.
10. **Nhãn sao kê "Khoản riêng" và "Hoàn trả người cấp"** (migration nhỏ) [XÁC NHẬN].
11. **Cảnh báo chứng từ trùng giữa các hồ sơ.**
12. **Gộp các màn đối soát** thành M7. Ẩn "gửi duyệt" cho khoản thường [XÁC NHẬN].

### P2: Tự động hóa và trải nghiệm
13. **Gợi ý phân loại dòng sao kê** theo lịch sử (T3).
14. **AI đọc hóa đơn mua hàng,** có bước xác nhận.
15. **Chốt tháng và khóa kỳ** [XÁC NHẬN]; trang bàn giao; chế độ học việc.
16. **Dashboard chủ đầy đủ** và tóm tắt tuần qua thông báo.
17. **Mobile:** Kế toán nhanh đọc `metrics`; chụp chứng từ từ điện thoại.
18. **Bật SePay cho tài khoản kế toán** khi chủ cho phép (code đã có).
19. **Dòng hàng mua** [XÁC NHẬN].

Mỗi hạng mục khi bắt đầu sẽ có phiếu riêng gồm: nguyên nhân, file, cách sửa, ảnh hưởng DB, ảnh hưởng dữ liệu cũ, rủi ro, test, điều kiện nghiệm thu, rollback (khung theo báo cáo 32, mục 9).

---

## 12. Test case và tiêu chí nghiệm thu

| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 1 | Sếp chuyển 50.000.000; nhập sao kê; bấm "Đúng là tiền cấp" | Đã cấp +50tr; doanh thu không đổi; chưa dùng +50tr |
| 2 | Bấm xác nhận cùng dòng đó lần nữa (hai tab) | Lần hai báo "đã ghép", không cộng thêm |
| 3 | Ghi chi 3.000.000 mua vật tư, có ảnh | Đã chi (mua hàng) +3tr; chưa dùng −3tr; trạng thái "Đã ghi nhận" |
| 4 | Ghi lại đúng khoản đó (cùng NCC, tiền, ngày) | Cảnh báo trùng, kèm link khoản cũ |
| 5 | Dòng sao kê −3.000.000 về | Gợi ý ghép với khoản ở test 3; bấm xác nhận thì "Đã đối soát" và khoản có tài khoản |
| 6 **(đã sửa)** | Tạm ứng 4tr; quyết toán 3tr chi phí, hoàn 1tr | Dòng tiền thật: ra 4tr (lúc đưa), vào 1tr (lúc hoàn). **Không** có dòng ra 3tr khi quyết toán. Treo 0; chi phí cuối cùng +3tr; tiền công ty đang quản lý giảm tổng cộng 3tr (−4tr rồi +1tr) |
| 7 | Tạm ứng để quá N ngày | Hiện ở "Việc của tôi" và báo cho chủ |
| 8 | Mua nợ 10tr hạn 15/11; trả 4tr | Còn nợ 6tr; ngày 16/11 thành "quá hạn" |
| 9 | Kỳ lương phát hành; bấm "Tạo khoản lương phải trả" hai lần | Mỗi phiếu đúng một khoản (lần hai không tạo thêm) |
| 10 | Tải cùng một ảnh hóa đơn cho hai hồ sơ | Cảnh báo "ảnh đã dùng cho hồ sơ X" |
| 11 | Còn một dòng sao kê chưa phân loại | "Tiền cấp chưa dùng" không hiện số, có lý do "1 dòng chưa phân loại" |
| 12 | Số dư theo sổ 12,5tr, sao kê 12,489tr (phí 11.000 chưa ghi) | Chênh lệch −11.000, kèm dòng phí cần phân loại |
| 13 | File Excel sổ thu chi có 2 dòng thiếu ngày, 1 dòng trùng | Xem trước: 2 dòng đỏ, 1 dòng "trùng"; không ghi gì khi chưa xác nhận |
| 14 | Hoàn tác một lô Excel đã xác nhận | Các bút toán của lô bị đảo; báo cáo trở về như trước; có nhật ký |
| 15 | IT đăng nhập | Không thấy menu Kế toán; gọi API kế toán bị 403 |
| 16 | Kế toán thử duyệt kỳ lương | Bị từ chối, chỉ SUPER_ADMIN được duyệt |
| 17 | Kế toán mới, ngày đầu | Mở trang đầu thấy "Hôm nay cần làm"; tự làm được test 1, 3, 5 mà không cần hỏi |

**Tiêu chí nghiệm thu chung:**
- Mọi số trên web và mobile **trùng nhau** cho cùng kỳ.
- Không có số nào hiện khi chưa đủ dữ liệu.
- Mọi thao tác tiền có người, có thời điểm, có lịch sử.
- Không thao tác nào xóa dữ liệu kế toán.
- Người mới làm được các việc chính chỉ với hướng dẫn trong phần mềm.

---

## 13. Quyết định cần chủ xác nhận trước khi làm

1. **Ngày chuyển đổi D**, và số dư tài khoản kế toán tại D (theo sao kê; trong đó phần nào là tiền công ty).
2. **Hai tài khoản:** 4 số cuối của tài khoản người cấp và tài khoản kế toán. Có nhập sao kê người cấp không, hay chấp nhận xác minh tiền cấp chỉ bằng chân nhận?
3. **Có chi tiền mặt không** (cần quỹ tiền mặt riêng)? Có hoàn tiền về người cấp không? Kế toán có giao dịch riêng trên tài khoản nhận tiền không?
4. **Ngưỡng ngày** nhắc tạm ứng treo và chứng từ thiếu (đề xuất: 7 ngày).
5. **Chốt tháng có khóa kỳ không?**
6. **Có cần dòng hàng mua** (số lượng, đơn giá) không, hay chỉ cần tổng tiền theo nhà cung cấp?
7. **Có cần phiếu đề nghị mua hàng không?** Mặc định là không.
8. **Ẩn luồng "gửi duyệt"** cho khoản thường, chỉ giữ cho lương?
9. **Danh sách file Excel và sổ giấy** đang dùng (để làm mẫu nhập đúng thực tế).
10. **Bản chất khoản cấp** (góp vốn, cho mượn hay giao quản lý), để ghi nhãn đúng trên báo cáo.
