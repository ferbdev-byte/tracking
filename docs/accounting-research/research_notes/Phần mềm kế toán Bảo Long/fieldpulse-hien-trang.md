# Hiện trạng phần kế toán của FieldPulse (Bảo Long Scrap): kiểm kê chức năng theo phân hệ

> **Cách đọc nguồn.** Mọi đường dẫn `file:dòng` dưới đây là file trên `origin/main` = commit `ca6632b2` (06/11/2026 21:44, trùng nhánh `feat/accounting-rebuild`). Nhánh `main` cục bộ trong `Desktop\tracking` đã cũ (`14f34f79`, 05/11), nên tôi không dùng nó. Thư mục `memory/` là các ghi chú quyết định của chủ dự án; trạng thái production lấy từ các ghi chú đó, tôi không kiểm lại trên production. Tôi chỉ đọc. Không mở `.env`, không chạy app hay database.
> Viết tắt: `api/` = `apps/api-server/`, `web/` = `apps/web-admin/src/`, `mob/` = `apps/mobile/src/`, `mig/<tên>` = `api/prisma/migrations/<tên>/migration.sql`, `acct/` = `web/components/accounting/`.

## 1. Hệ thống có những loại hồ sơ, bản ghi nào, và mỗi loại đi qua những trạng thái nào?

### Takeaway
FieldPulse là một **sổ ghi nhận thu chi nội bộ** có kiểm soát chặt. Lõi là bảng hồ sơ `AccountingEntry`, gồm 8 loại: thu, chi, ứng tiền công việc, phải thu, phải trả, thanh toán lương, chuyển đi và nhận nội bộ. Quanh lõi có các bảng:
- dòng tiền thực tế: trả từng phần, hoàn ứng, bút toán đảo;
- quyết toán tạm ứng;
- chứng từ;
- điều chỉnh có người duyệt;
- sao kê ngân hàng (phân loại, ghép);
- tiền cấp;
- ứng lương;
- bảng lương.

Kế toán **ghi nhận trực tiếp** các khoản thường, không cần ai duyệt. Chỉ lương và việc sửa sai sau khi đã ghi tiền mới cần người thứ hai duyệt.

### Cited Findings

**Hồ sơ nghiệp vụ (`AccountingEntry`)**
- Có 8 loại: `INCOME, EXPENSE, ADVANCE, RECEIVABLE, PAYABLE, PAYROLL, TRANSFER_OUT, TRANSFER_IN`. Nhãn trên giao diện lần lượt là "Thu tiền", "Chi tiền", "Ứng tiền công việc", "Phải thu khách hàng", "Phải trả nhà cung cấp", "Thanh toán lương", "Chuyển sang tài khoản khác", "Nhận từ tài khoản khác". Nguồn: `api/src/services/accounting/rules.ts:9-19`; `acct/types.ts:156-165`; CHECK trong `mig/20261109090000_accounting_internal_transfer`.
- Trường dữ liệu:
  - tiêu đề;
  - đối tượng: tên in trên hồ sơ, cộng `partyId` tùy chọn trỏ vào danh bạ đối tác;
  - nhóm (`category`, chữ tự do);
  - địa điểm (`workplace`);
  - số tiền VND nguyên (BIGINT, từ 1 đến 999.999.999.999);
  - ngày; hạn (bắt buộc với công nợ);
  - ghi chú; lý do thiếu chứng từ;
  - `version`.

  Nguồn: `mig/20261030090000_internal_accounting`; `api/src/services/accounting/rules.ts` (hàm `amount`, `date`).
- Trạng thái hồ sơ: `DRAFT, SUBMITTED, APPROVED, REJECTED, CANCELLED`, có CHECK ở database. Giao diện hiện "Bản nháp", "Chờ duyệt", "Đã duyệt", "Bị trả lại", "Đã hủy". Nguồn: `mig/20261030090000_internal_accounting`; `acct/types.ts:176-182`.
- Các bước chuyển trạng thái (`workflow.transition`). Nguồn: `api/src/services/accounting/workflow.ts:195-300`.

  | Thao tác | Chuyển trạng thái | Điều kiện |
  |---|---|---|
  | `SUBMIT` | DRAFT/REJECTED → SUBMITTED | |
  | `POST` (ghi nhận trực tiếp) | → APPROVED | đặt `postedDirectly=TRUE`, người lập cũng là người duyệt; cấm với PAYROLL |
  | `APPROVE` / `REJECT` | SUBMITTED → APPROVED / REJECTED | người quyết phải khác người lập; REJECT bắt buộc có lý do |
  | `CANCEL` | DRAFT/REJECTED → CANCELLED | bắt buộc có lý do |
  | `RESTORE` | CANCELLED → DRAFT | |
  | `REFRESH_PAYROLL` | → DRAFT | đọc lại số từ phiếu lương nguồn khi chưa ghi tiền |
- Chi, phải trả và chuyển đi phải có chứng từ hoặc ghi lý do thiếu, rồi mới gửi duyệt hay ghi nhận được. Nguồn: `api/src/services/accounting/workflow.ts:206-241`.
- Database tự chặn tự duyệt. CHECK chỉ cho `approvedBy = createdBy` khi `postedDirectly` và loại không phải PAYROLL. Thêm một CHECK cấm `postedDirectly` với PAYROLL. Nguồn: `mig/20261108090000_accounting_direct_post_check`; `mig/20261107090000_accounting_m2_posting`.
- Hồ sơ đã APPROVED không sửa được. Hàm `edit` chỉ nhận DRAFT/REJECTED và trả hồ sơ về DRAFT. Nguồn: `api/src/services/accounting/workflow.ts:172-193`; `rules.ts` (hàm `canEdit`).
- Mỗi dòng danh sách hiện một chữ tình trạng: "Đã lưu hồ sơ", "Đã ghi nhận", "Đã ghi tiền", "Đã ghi tiền · thiếu chứng từ", "Đã ghi tiền · chưa quyết toán", "Quá hạn", "Điều chỉnh chờ duyệt", "Đã hủy". Trang chi tiết có thanh bốn trạng thái, tới "Đã đối soát". Nguồn: `acct/ledgerState.ts`; `acct/FourStatusBar.tsx`.

**Dòng tiền thực tế (`AccountingMovement`)**
- Thuộc tính:
  - `kind`: `PAYMENT` (thu/chi), `ADVANCE_RETURN` (hoàn ứng), `REVERSAL` (đảo);
  - chiều: IN/OUT;
  - phương thức: `CASH`/`BANK`;
  - mã chứng từ/mã giao dịch: bắt buộc, unique theo (tổ chức, phương thức, mã);
  - số dư ngân hàng sau giao dịch: tùy chọn;
  - `accountId` của nơi giữ tiền.

  Nguồn: `mig/20261030090000_internal_accounting`; `mig/20261102100000_accounting_cashbook`; `mig/20261107090000_accounting_m2_posting`.
- Chỉ ghi tiền khi hồ sơ đã APPROVED. Được trả nhiều lần, nhưng không vượt số còn lại. Không ghi ngày trong tương lai. Chuyển khoản phải gắn một tài khoản kế toán công ty đang hoạt động; nếu chưa khai báo tài khoản nào thì lỗi `NO_COMPANY_ACCOUNT`. Nguồn: `api/src/services/accounting/workflow.ts:330-393`; `rules.ts` (hàm `actualDate`, `assertWithin`).
- Số đã trả và số còn lại do server tính từ các dòng tiền, không lấy số client gửi lên. Nguồn: `api/src/services/accounting/workflow.ts:78-90`; `docs/accounting/SPEC.md` (mục "Trạng thái và bất biến").
- Khi người dùng không gõ số phiếu, giao diện tự sinh `PT-yyyymmdd-xxxxxx` (thu) hoặc `PC-…` (chi). Đây là số phiếu nội bộ, không phải mã ngân hàng. Nguồn: `acct/quickEntry.ts:64-66`.

**Tạm ứng công việc (`ADVANCE`) và quyết toán (`AccountingSettlement`)**
- Quy trình: đưa tiền ứng, rồi quyết toán bằng chi phí (`EXPENSE`) hoặc hoàn tiền (`CASH_RETURN`). Hoàn tiền tạo đúng một dòng `ADVANCE_RETURN` chiều vào. Quyết toán bằng chi phí không tạo thêm dòng chi. Trạng thái quyết toán: `RECORDED`/`VOIDED`. Nguồn: `mig/20261030090000_internal_accounting`; `api/src/services/accounting/workflow.ts:395-456`; `docs/accounting/SPEC.md` (mục "Tạm ứng").
- Số ứng còn treo = đã chi − đã hoàn − đã quyết toán. Nguồn: `api/src/routes/accounting.ts` (hàm `withTotals`, khoảng dòng 110-130).
- Tạm ứng công việc **không** tự trừ vào lương. Chỉ "ứng lương" (xem dưới) mới trừ lương. Nguồn: `docs/accounting/SPEC.md` (mục "Tạm ứng"); `api/src/services/accounting/salaryAdvance.ts` (chú thích đầu file).

**Công nợ phải thu/phải trả (`RECEIVABLE`/`PAYABLE`)**
- Bắt buộc ghi ngày đến hạn. Thu/trả từng phần. Hệ thống tự tính số còn lại và quá hạn theo lịch Việt Nam. "Đến hạn" nghĩa là hạn trong 7 ngày tới hoặc đã quá. Nguồn: `api/src/services/accounting/workflow.ts:118-119`; `api/src/routes/accounting.ts` (hằng `DEBT_DUE_SOON`, route `/summary` dòng 195-215).
- "Đối chiếu" công nợ: người dùng xác nhận số còn lại tại phiên bản hiện tại. Có tiền mới phát sinh thì phải đối chiếu lại. Nguồn: `api/src/services/accounting/workflow.ts:458-470`.
- Đối tượng lấy từ danh bạ `AccountingParty` (tên duy nhất trong tổ chức, mã số thuế, điện thoại, ghi chú). Đổi tên đối tác không viết lại hồ sơ cũ. Nguồn: `mig/20261102120000_accounting_parties`; `api/src/services/accounting/parties.ts:1-8,45`.

**Điều chỉnh và đảo (`AccountingAdjustment`)**
- Đối tượng điều chỉnh là một dòng tiền (`MOVEMENT`) hoặc một quyết toán (`SETTLEMENT`). Trạng thái `SUBMITTED/APPROVED/REJECTED`. Người quyết phải khác người yêu cầu (CHECK ở database). Mỗi đối tượng chỉ có một yêu cầu đang chờ (unique index). Nguồn: `mig/20261030090000_internal_accounting`.
- Khi duyệt: với dòng tiền, hệ thống tạo dòng `REVERSAL` ngược chiều (mã `DC-…`); với quyết toán, chuyển sang `VOIDED`. Dòng gốc không bị sửa hay xóa. Nguồn: `api/src/services/accounting/workflow.ts:472-560`.

**Chứng từ**
- `AccountingDocument` nhận JPG, PNG, PDF; từ Giai đoạn 4 nhận thêm XLSX và DOCX. Tệp lưu trong database (BYTEA), không có URL công khai, unique theo (hồ sơ, sha256).
- `AccountingFile` là "hộp chứng từ chờ gắn":
  - mỗi tệp lưu một lần trong tổ chức (sha256);
  - tối đa 5 MB;
  - ghi nguồn WEB hay MOBILE;
  - một tệp gắn được vào nhiều hồ sơ.

  Nguồn: `mig/20261030090000_internal_accounting`; `mig/20261115090000_accounting_file_inbox`; `api/src/services/accounting/files.ts:22-26`.
- Cố ý không có chức năng bỏ gắn hay xóa chứng từ. Nguồn: `docs/accounting-ux/giai-doan-4/BAO-CAO-GIAI-DOAN-4.md` (mục 7).
- Có đọc ảnh bằng AI (Google Gemini) cho biên lai chuyển khoản hoặc tin nhắn biến động số dư. AI trích số tiền, ngày, mã, nội dung, số dư sau giao dịch; ô nào không chắc thì để trống. Chức năng chỉ chạy khi server có `GEMINI_API_KEY`. Nguồn: `api/src/services/accounting/receiptScan.ts:1-40,73-83`; `api/src/routes/accounting.ts:771-799`.

**Nơi giữ tiền (`AccountingAccount`) và Sổ quỹ ACB**
- Thuộc tính:
  - `type`: `BANK`/`CASH`;
  - ngân hàng, **chỉ 4 số cuối**, mã trên sao kê;
  - `holderType`: `UNSPECIFIED/COMPANY/PERSONAL`;
  - `bookTreatment`: `UNDECIDED/COMPANY/FUNDING_SOURCE/OUTSIDE_BOOKS`;
  - số dư đầu kỳ, đi cặp với ngày bắt đầu;
  - `companyOpeningBalance`: phần tiền công ty trong số dư đầu kỳ của một tài khoản cá nhân.

  Nguồn: `mig/20261103090000_accounting_accounts`; `mig/20261112090000_accounting_company_opening`; `api/src/services/accounting/accounts.ts:1-10`.
- "Sổ quỹ ACB" (`AccountingCashbook`) là bản cũ: mỗi tổ chức theo dõi **một** tài khoản, có số dư đầu kỳ và sổ chạy số dư từ các dòng tiền `BANK`. Nguồn: `mig/20261102100000_accounting_cashbook`; `api/src/services/accounting/cashbook.ts:93-112`.

**Sao kê ngân hàng (`AccountingBankTransaction`)**
- Nhập tệp Excel/CSV theo từng tài khoản:
  - tối đa 500 dòng mỗi lần;
  - một dòng lỗi thì không lưu dòng nào;
  - chống trùng theo (tổ chức, tài khoản, mã tham chiếu);
  - mỗi lần nhập ghi vào `AccountingBankImport`.

  Nguồn: `api/src/services/accounting/bankStatements.ts:22,102-103`; `mig/20261104090000_accounting_bank_m1`.
- Nhãn phân loại: `UNCLASSIFIED, FUNDING, REVENUE, EXPENSE, PURCHASE, ADVANCE, INTERNAL_TRANSFER, PERSONAL, ADVANCE_RETURN`. Nguồn: `mig/20261112090000_accounting_company_opening`.
- Nguồn gốc và xác minh của mỗi dòng:
  - `source`: MANUAL/PROVIDER;
  - `verification`: MANUAL/SANDBOX/UNVERIFIED/VERIFIED/TEST_EXCLUDED;
  - `scope`: REAL/TEST;
  - `visibility`: SHARED/HELD.

  Nguồn: `mig/20261105090000_bank_provider_integration`.
- Ghép dòng sao kê với hồ sơ:
  - ghép 1-1 với một dòng tiền BANK của hồ sơ đã ghi nhận;
  - gỡ được ghép sai;
  - "Ghép chắc chắn" làm hàng loạt bằng một lần bấm, chỉ với cặp duy nhất: cùng chiều, cùng số tiền, cùng tài khoản; ngày lệch ≤1 ngày, hoặc ≤3 ngày nếu trùng mã; duy nhất trong ±10 ngày.

  Nguồn: `api/src/services/accounting/bank.ts:22-60`; `api/src/services/accounting/bankSureMatch.ts:1-10`.
- Tạo hồ sơ thu/chi từ một dòng sao kê: một dòng chỉ ra một hồ sơ (unique `createdFromBankTxId`). Nhãn FUNDING và INTERNAL_TRANSFER không tạo hồ sơ thu/chi. Nguồn: `api/src/services/accounting/bankPosting.ts:1-12`; `mig/20261107090000_accounting_m2_posting`.
- Quy tắc tự phân loại (`AccountingBankRule`): khớp theo tài khoản, chiều và từ khóa không dấu. Quy tắc **chỉ gán nhãn**, không tạo hồ sơ, không ghép, và không bao giờ gán PERSONAL. Nguồn: `mig/20261116090000_accounting_bank_rules`.

**Tiền cấp (`AccountingFundingTransfer`)**
- Một khoản tiền cấp gồm hai chân: chân ra ở tài khoản người cấp, chân vào ở tài khoản kế toán. Người dùng nối hai chân dựa trên bằng chứng; trùng số tiền thôi thì không đủ. Trạng thái: `PENDING_VERIFICATION` (mới có một chân), `CONFIRMED`, `REJECTED`. Tiền cấp không phải thu, không phải chi, không tạo bút toán. Nguồn: `api/src/services/bank/funding.ts:1-5,103-176`; `mig/20261105090000_bank_provider_integration`.
- Tên người cấp tiền lấy từ hồ sơ tài khoản `FUNDING_SOURCE`. Chưa khai báo thì giao diện ghi "Người cấp tiền". Nguồn: `memory/funder-display-name.md`; `acct/funderName.ts`.

**Chuyển nội bộ**
- `TRANSFER_OUT`/`TRANSFER_IN` là hai loại hồ sơ riêng và bị loại khỏi tổng thu/chi tháng. Nguồn: `api/src/services/accounting/rules.ts:16-20`; `api/src/routes/accounting.ts:203`.

**Ứng lương (`SalaryAdvance`)**
- Quy trình:
  1. Chọn nhiều nhân viên, nhập số tiền cho từng người.
  2. Xác nhận một lần cho cả lô (`batchId`).
  3. Kế toán chuyển khoản bên ngoài hệ thống.
  4. Bấm "đã chuyển khoản".

  Trạng thái: `WAITING_TRANSFER` → `TRANSFERRED`. Nguồn: `mig/20261113090000_salary_advance`; `api/src/services/accounting/salaryAdvance.ts:1-12`.
- Mỗi khoản ứng là một hồ sơ chi nhóm "Ứng lương". Khoản đã chuyển được trừ vào phiếu lương **nháp** thành dòng giảm trừ "Ứng lương". Mỗi khoản ứng chỉ bị trừ bởi một phiếu. Phiếu đã phát hành không bị đụng tới. Nguồn: `api/src/services/accounting/salaryAdvanceHook.ts:64-104`; `api/src/services/accounting/salaryAdvance.ts:186-190`.
- Nhân viên nhận hai thông báo: "đã ghi nhận" và "đã ghi nhận chuyển khoản". Hệ thống không bao giờ báo "đã nhận tiền". Nguồn: `api/src/services/accounting/salaryAdvanceHook.ts:22-24`.

**Lương (Công & Lương)**
- Các bảng:
  - `PayrollPeriod`: trạng thái `DRAFT/PUBLISHED/REVOKED`, thêm `salaryStatus` riêng;
  - `PayrollSlip`: công chuẩn, công thực tế, giờ tăng ca, ngày/giờ nghỉ; tổng thu nhập, khoản khác, giảm trừ, thực lãnh;
  - `PayrollItem`: nhóm `INCOME/OTHER/DEDUCTION`, cho chỉnh tay kèm ghi chú;
  - `EmployeeSalaryProfile`: lương cơ bản, thưởng công việc, lương trách nhiệm.

  Nguồn: `api/prisma/schema.prisma` (các model `Payroll*`, `EmployeeSalaryProfile`).
- Cách tính:
  - Tiền lương = (cơ bản + thưởng công việc + trách nhiệm) × min(công thực tế, công chuẩn) / công chuẩn.
  - Thực lãnh = tiền lương + khoản khác − giảm trừ.

  Nguồn: `api/src/services/PayrollService.ts:239-262,2637`.
- Các thao tác:
  - nhập bảng công từ Excel (khớp theo mã nhân viên; chỉ ghi công chuẩn, công thực tế, tăng ca);
  - nhập hồ sơ lương từ Excel;
  - đính kèm phiếu lương PDF hoặc ảnh;
  - phát hành;
  - thu hồi (bắt buộc có lý do);
  - mở lại.

  Nguồn: `api/src/services/PayrollService.ts:888,1014,1086,1271-1286`; `api/src/routes/payroll.ts:108-150`.
- Sửa phiếu đã phát hành phải lập chứng từ riêng `PayrollAdjustment`: trạng thái `PENDING/APPROVED/REJECTED/CANCELLED`, có các dòng trước/sau. Nguồn: `mig/20261102090000_payroll_adjustments`.
- Trả lương bên Kế toán:
  - Hồ sơ `PAYROLL` lấy đúng số thực lãnh của phiếu đã phát hành.
  - Một phiếu chỉ có một hồ sơ (unique `payrollSlipId`).
  - Luôn cần người duyệt khác người lập.
  - Lúc ghi tiền, hệ thống kiểm lại phiếu nguồn; số đã đổi thì chặn.

  Nguồn: `api/src/services/accounting/workflow.ts:103-112,215-227,243-249,374-380`; `docs/accounting/SPEC.md` (mục "Lương").

**Nhập dữ liệu và Ghi nhanh**
- Nhập thu, chi, phải thu, phải trả từ Excel/CSV (`AccountingImport`, `AccountingImportRow`):
  - xem trước và ánh xạ cột;
  - dòng có nội dung đã nhập thì không bao giờ nhập lần nữa (hash nội dung dòng);
  - dòng nghi trùng (cùng chiều, số tiền, người, lệch ±3 ngày) phải tick "Vẫn nhập";
  - nguồn: EXCEL, CSV, GOOGLE_SHEETS_EXPORT.

  Nguồn: `api/src/services/accounting/entryImport.ts:1-18`; `mig/20261114090000_accounting_import`.
- "Ghi nhanh": gõ một câu tiếng Việt, ví dụ "chi 350k mua dầu… tiền mặt", hệ thống thành bản nháp. Bộ đọc câu:
  - không đoán số tiền;
  - không tạo khoản mới khi gặp "trả nợ"/"thu nợ";
  - không dùng AI;
  - dùng chung bản cho web và app.

  Nguồn: `docs/accounting-rebuild/THIET-KE.md` (mục 3.2); `acct/quickLine.ts`; `mob/accounting/quickLine.ts`.

### Inferences
- Về bản chất, đây là **sổ thu chi (kế toán đơn)** gồm hồ sơ nghiệp vụ và dòng tiền thực tế, kèm sổ phụ công nợ, tạm ứng, lương. Không phải sổ kế toán kép theo tài khoản. Bù lại, phần kiểm soát (không ghi hai lần, không sửa đè, có lịch sử) mạnh hơn mức thường thấy ở sổ thu chi.
- Trạng thái SUBMITTED/REJECTED vẫn còn trong code. Nhưng theo mô hình chủ chốt ngày 02/11, khoản thường đi đường `POST` (ghi nhận trực tiếp). Luồng duyệt thực tế chỉ còn cho lương, điều chỉnh sổ và điều chỉnh lương.

### Gaps
- Không đối chiếu được dữ liệu thật trên production. Ghi chú `memory/accounting-p0-status.md` (05/11) nói danh mục tài khoản production còn **rỗng** và chưa có người dùng ACCOUNTANT. Tôi không biết sau đó đã khai báo chưa.
- Chưa đọc hết `acct/AccountingWorkspace.tsx` (file rất lớn). Mô tả màn hình dựa vào menu, tên thành phần và báo cáo các giai đoạn.

## 2. FieldPulse có các phân hệ chuẩn của phần mềm kế toán không?

Các phân hệ xét ở đây: hệ thống tài khoản, bút toán Nợ/Có, sổ cái, kho/cân, mua bán, hóa đơn, thuế, tài sản cố định, báo cáo tài chính, khóa sổ, ngân sách, đa công ty, xuất Excel/MISA.

### Takeaway
**Không** có hệ thống tài khoản kế toán theo chế độ Việt Nam, bút toán Nợ/Có, sổ cái, báo cáo tài chính, thuế, hóa đơn, kho/cân, tài sản cố định, khóa sổ hay ngân sách. Các mục này được chính tài liệu dự án ghi là chưa có, hoặc tìm trong mã nguồn không thấy.

**Có** các phần thu chi, công nợ đơn giản, tạm ứng, chứng từ số, sao kê và đối soát ngân hàng, lương nội bộ, nhập Excel và xuất Excel cho một số bảng.

### Cited Findings
- Đặc tả nói thẳng: *"Chưa có hạch toán tài khoản, kê khai thuế, kết nối ngân hàng hoặc tự khấu trừ ứng vào lương."* Nguồn: `docs/accounting/SPEC.md:71`. Câu này viết từ đợt đầu. Sau đó đã thêm khấu trừ ứng lương (`652c5dfe`) và phần mềm kết nối SePay (chưa bật thật); hai mục hạch toán và thuế vẫn đúng.
- Đặc tả cấm hiện số dư, thuế, lợi nhuận và báo cáo pháp định khi chưa có dữ liệu hay công thức được xác nhận. Nguồn: `docs/accounting/SPEC.md:53`. Giao diện cũng ghi *"Số theo sổ… không phải lợi nhuận hay số thuế"*. Nguồn: `acct/MyWork.tsx:314`.
- Khóa kỳ: giao diện ghi *"Chưa có nút khóa sổ: việc khóa kỳ đang chờ chủ quyết."* Nguồn: `acct/MyWork.tsx:331`. Bản kiểm toán hệ thống cũng ghi khóa kỳ kế toán, sổ cái, báo cáo pháp định là **"Chưa tìm thấy"**, và trạng thái kỳ lương không thay được khóa kỳ kế toán. Nguồn: `docs/financial-audit/01-SYSTEM-AUDIT.md:71`; `docs/financial-audit/02-CURRENT-BUSINESS-FLOWS.md:147-157`.
- "Tài khoản" trong FieldPulse là **nơi giữ tiền thật** (một tài khoản ngân hàng hoặc một quỹ tiền mặt), không phải tài khoản kế toán kiểu 111, 112, 131, 331. "Nhóm mục đích" chỉ là nhãn gắn trên giao dịch. Nguồn: `api/src/services/accounting/accounts.ts:1-10`; `docs/financial-audit/22-CORRECTED-OPERATING-MODEL-RECONCILIATION-FIRST.md` (mục 1.2).
- Có 5 nhóm mục đích: "Thu từ khách hàng", "Kinh doanh / mua hàng", "Vận hành / lương / tạm ứng", "Cấp tiền cho kế toán", "Nhà nước: VAT / bảo hiểm / đấu giá". Đây là nhãn chọn nhanh, không có logic thuế đi kèm. Nguồn: `acct/types.ts:169-175`.
- Danh mục chi phí là chữ tự do. Hệ thống chỉ gợi ý 30 nhóm dùng nhiều nhất; không có cây danh mục quản trị. Nguồn: `api/src/services/accounting/parties.ts:186-188`.
- Kết quả tìm theo từ khóa trong `api/src`, `web`, `mob` và `schema.prisma` (có phân biệt hoa thường):
  - không có model hay endpoint cho kho, tồn kho, phiếu cân, hàng hóa (số lượng, đơn giá);
  - không có đơn mua, đơn bán, hóa đơn bán ra hay mua vào, hóa đơn điện tử;
  - không có VAT, GTGT, BHXH, BHYT, TNCN;
  - không có tài sản cố định hay khấu hao; không có ngân sách;
  - không có chữ "MISA".

  Từ "hóa đơn" chỉ xuất hiện trong chữ hướng dẫn và ô gợi ý nhập, ví dụ "Mua thép chưa trả tiền, hóa đơn 0012". Nguồn: `acct/EntryWizard.tsx:63,264,269`; `mob/screens/QuickEntryScreen.tsx:221`.
- Lương không tính BHXH, BHYT, BHTN hay thuế TNCN. Giảm trừ là dòng `DEDUCTION` do người nhập hoặc chỉnh tay; riêng dòng "Ứng lương" do hệ thống tự thêm. Nguồn: `api/src/services/PayrollService.ts:239-262,442-470`; `api/src/services/accounting/salaryAdvanceHook.ts:90-104`.
- Mua và bán: không có chứng từ mua/bán. Chỉ có nhóm "Kinh doanh / mua hàng" và nhãn sao kê `PURCHASE` (tiền ra). Nguồn: `acct/types.ts:169-175`; `mig/20261107090000_accounting_m2_posting`.
- Đối tác có ô mã số thuế, chỉ để lưu thông tin (kiểm định dạng), không dùng cho hóa đơn. Nguồn: `api/src/services/accounting/parties.ts:45-52`.
- Chỉ có một loại tiền là VND nguyên, không có ngoại tệ. Nguồn: `api/src/services/accounting/rules.ts` (hàm `amount`).
- Tiền mặt:
  - Có ghi thu/chi tiền mặt, và tổng vào/ra theo phương thức (CASH/BANK) mỗi tháng. Nguồn: `api/src/routes/accounting.ts:195-215`.
  - Không có số dư quỹ tiền mặt. Bộ số tiền chỉ tính tài khoản `BANK` có `bookTreatment` là COMPANY hoặc FUNDING_SOURCE. Nguồn: `api/src/services/bank/metrics.ts:108-113`.
  - Chủ chưa trả lời câu "quỹ tiền mặt có theo dõi không". Nguồn: `docs/financial-audit/22-…md` (mục 9, câu 4).
- Đa công ty:
  - Mọi bảng kế toán có `organizationId`, khóa ngoại kép (id, organizationId) và bật RLS. Nguồn: các migration ở mục 1.
  - Mỗi người dùng chỉ thuộc một tổ chức lấy từ phiên đăng nhập; không có nút chuyển công ty. Production có một tổ chức thật, còn lại là tổ chức thử. Nguồn: `docs/accounting/SPEC.md` (mục "Quyền"); `memory/accounting-p0-status.md`.
- Xuất Excel hiện có:
  - giao dịch sao kê ngân hàng, tối đa 10.000 dòng mỗi lần. Nguồn: `acct/BankReconciliation.tsx:41`; `api/src/routes/accounting.ts:875`;
  - "Đối chiếu sổ quỹ". Nguồn: `acct/cashbookExport.ts:100-103`; `acct/Cashbook.tsx:232`;
  - tệp mẫu nhập và tệp dòng lỗi. Nguồn: `acct/DataImport.tsx:228,245`;
  - bảng công. Nguồn: `web/components/payroll/DailyReconciliation.tsx:128`;
  - mẫu hồ sơ lương. Nguồn: `web/components/payroll/SalaryProfileImportModal.tsx:311`.

  Tôi không tìm thấy chức năng xuất Sổ thu chi hay Công nợ ra Excel, cũng không có định dạng nhập vào MISA.
- Nhập dữ liệu: thu chi và công nợ (Excel/CSV), sao kê (Excel/CSV), bảng công, hồ sơ lương. Google Sheets phải tải về dạng .xlsx rồi nhập; chưa nối Google trực tiếp. Nguồn: `acct/DataImport.tsx:223`; `docs/accounting-ux/giai-doan-4/BAO-CAO-GIAI-DOAN-4.md` (mục 7).

### Inferences
Bảng tra nhanh. Mức "có/một phần/chưa có" là suy ra từ các phát hiện ở trên.

| Chức năng chuẩn | Mức trong FieldPulse | Ghi chú ngắn |
|---|---|---|
| Thu chi (phiếu thu, phiếu chi) | **Đã có** | Có số phiếu PT/PC tự sinh. Không có mẫu in phiếu theo quy định. |
| Sổ quỹ tiền mặt có số dư | **Có một phần** | Có ghi tiền mặt, không có số dư quỹ tiền mặt. |
| Sổ tiền gửi ngân hàng, đối chiếu sao kê | **Đã có** (chỉ SUPER_ADMIN) | Nhập sao kê, phân loại, ghép, quy tắc, đối soát số dư. Chưa nối ngân hàng thật trên production. |
| Công nợ phải thu, phải trả | **Có một phần** | Có hạn, trả từng phần, quá hạn. Không theo hóa đơn, không có báo cáo tuổi nợ đầy đủ, không có biên bản đối chiếu với đối tác. |
| Tạm ứng và hoàn ứng | **Đã có** | Quyết toán bằng chi phí hoặc hoàn tiền. |
| Lương | **Có một phần** | Tính theo ngày công, phát hành phiếu, trừ ứng. Không tính bảo hiểm, không tính thuế TNCN. |
| Hệ thống tài khoản, bút toán Nợ/Có, sổ cái, sổ nhật ký chung | **Chưa có** | |
| Báo cáo tài chính (B01, B02, B03, thuyết minh) | **Chưa có** | |
| Thuế GTGT, TNDN, TNCN; tờ khai | **Chưa có** | |
| Hóa đơn điện tử (phát hành hoặc thu nhận) | **Chưa có** | Chỉ có ảnh hoặc PDF chứng từ và đọc biên lai chuyển khoản bằng AI. |
| Mua hàng, bán hàng (đơn, mặt hàng) | **Chưa có** | Chỉ có nhãn "mua hàng". |
| Kho, phiếu cân phế liệu | **Chưa có** | |
| Tài sản cố định, khấu hao | **Chưa có** | |
| Khóa sổ, khóa kỳ | **Chưa có** | Chờ chủ quyết. |
| Ngân sách | **Chưa có** | |
| Đa công ty | **Có một phần** | Tách dữ liệu theo tổ chức; không chuyển qua lại giữa các công ty. |
| Xuất Excel | **Có một phần** | Có sao kê, đối chiếu sổ quỹ, bảng công. Không có Sổ thu chi, không có định dạng MISA. |
| Chứng từ số | **Đã có** | Lưu trong database, có hộp chờ gắn, chụp bằng điện thoại. |

Theo các tài liệu, dự án cố ý không làm phần kế toán pháp định. Vì vậy việc khai thuế và lập báo cáo tài chính hẳn đang làm ở chỗ khác (phần mềm khác hoặc kế toán thuế bên ngoài). Tài liệu không nói rõ chỗ đó là gì.

### Gaps
- Tôi không biết Bảo Long hiện khai thuế, lập báo cáo tài chính và xuất hóa đơn bằng công cụ nào. Không tài liệu nào trên main nhắc tới.
- Tìm theo từ khóa không thấy kho hay cân, nhưng tôi không đọc toàn bộ phần chấm công/GPS. Nếu có số liệu cân ở dạng khác, ví dụ ghi chú công việc, tôi chưa thấy.

## 3. Vai trò và kiểm soát: ai làm gì, duyệt thế nào, nhật ký, chống trùng, tách tổ chức

### Takeaway
- Chỉ **ACCOUNTANT** và **SUPER_ADMIN** vào được khu kế toán. IT, ADMIN, MANAGER và nhân viên nhận lỗi 403.
- Kế toán ghi và xử lý thu chi, ứng tiền, công nợ, chứng từ, và chuẩn bị lương.
- Chỉ SUPER_ADMIN làm sao kê (nhập, phân loại, ghép), xem số dư, xem báo cáo tiền, thiết lập tài khoản, phát hành lương và duyệt điều chỉnh lương.
- Chống ghi trùng và tách tổ chức được chặn ở cả code lẫn database.

### Cited Findings

**Vai trò**
- `ACCOUNTING_ROLES = ["ACCOUNTANT","SUPER_ADMIN"]`. Mọi route `/accounting` đi qua `requireAccounting`, nên vai trò khác nhận 403. Nguồn: `api/src/services/accounting/rules.ts:2`; `api/src/routes/accounting.ts:38-50`.
- `requireAccountingOwner` (chỉ SUPER_ADMIN, mã `OWNER_ONLY`) chặn:
  - mọi `/bank*`, trừ `GET /bank` (xem danh sách);
  - mọi `/cashbook*`;
  - thêm và sửa tài khoản;
  - toàn bộ `/bank-integration/*` (kết nối, tiền cấp, báo cáo tiền).

  Nguồn: `api/src/routes/accounting.ts:72-78,437-452`; `api/src/routes/bankIntegration.ts:13-28`.
- Sao kê với kế toán (quyết định của chủ 06/11, vòng 2):
  - kế toán **chỉ đọc** dòng sao kê của công ty;
  - dòng PERSONAL, và dòng chưa phân loại trên tài khoản cá nhân, bị loại khỏi danh sách, số đếm, tổng và tệp xuất; không có số dư sau giao dịch;
  - chủ chọn "Giữ ẩn hoàn toàn" cả phần tổng tiền cá nhân.

  Nguồn: commit `61a69ee9`; `api/src/services/accounting/privacy.ts:1-48`; `memory/accounting-permissions-super-admin.md`.
- Bảng quyền đầy đủ (kế toán và SUPER_ADMIN) nằm ở `docs/accounting-ux/quyen-chi-super-admin/BAO-CAO.md`, mục "Quyền sau thay đổi". Phần sao kê được sửa lại ở mục "Vòng 2".
- Lương:
  - **ACCOUNTANT và SUPER_ADMIN** được: xem kỳ và phiếu; nhập bảng công; nhập và sửa hồ sơ lương; lập phiếu; chỉnh tay khoản mục; đính kèm phiếu; lập và hủy yêu cầu điều chỉnh.
  - **Chỉ SUPER_ADMIN** được: tạo, sửa, xóa kỳ; phát hành phiếu lương (duyệt cuối, commit `4a708a16`); phát kỳ công; thu hồi; mở lại; xóa phiếu; duyệt hoặc từ chối điều chỉnh.

  Nguồn: `api/src/routes/payroll.ts:53-85,108-150`.
- Nhân viên chỉ xem phiếu lương và bảng công **của mình**, và chỉ khi đã phát hành. Nhân viên xem được khoản ứng lương của mình. Nhân viên chưa tự đề nghị tạm ứng được; quyết định D-04 còn mở. Nguồn: `api/src/services/PayrollService.ts:1147-1152`; `api/src/services/accounting/salaryAdvance.ts:74`; `docs/financial-audit/22-…md` (mục 9, câu 7).
- SUPER_ADMIN cấp và thu hồi vai trò ACCOUNTANT ngay trên web (`ASSIGNABLE_ROLES` có `ACCOUNTANT`). Nguồn: `api/src/controllers/admin/accounts.controller.ts:14`; commit `a3fa8baa`.
- Kế toán dùng danh sách vai trò cố định, không dùng quyền chi tiết theo từng hành động (RBAC). Nguồn: `docs/financial-audit/01-SYSTEM-AUDIT.md` (dòng "Quyền").

**Phê duyệt**
- Thu chi thường: kế toán ghi nhận trực tiếp, SUPER_ADMIN không duyệt từng khoản. Không có hạn mức mặc định. Ngưỡng cảnh báo khoản lớn là tùy chọn và chưa làm. Nguồn: `memory/finance-operating-model.md`; `docs/financial-audit/22-…md` (mục 1.1, điểm 2); `docs/accounting-ux/giai-doan-1/BAO-CAO-GIAI-DOAN-1.md` (mục 7).
- Hồ sơ thanh toán lương: người duyệt phải khác người lập. Chặn ở code (`requireOtherActor`) và ở database (CHECK). Nguồn: `api/src/services/accounting/rules.ts` (hàm `requireOtherActor`); `mig/20261108090000_accounting_direct_post_check`.
- Điều chỉnh sổ (đảo dòng tiền, hủy quyết toán): người duyệt là bất kỳ ACCOUNTANT hay SUPER_ADMIN nào khác người yêu cầu. Nguồn: `api/src/services/accounting/workflow.ts:500-516`.
- Điều chỉnh lương: chỉ SUPER_ADMIN duyệt, và không phải người lập. Nguồn: `api/src/routes/payroll.ts:139-144`; `mob/api/finance.ts:57`.

**Nhật ký**
- Mỗi hồ sơ có `AccountingHistory`: ai làm, lúc nào, hành động, nội dung. Bản ghi được lưu trong cùng transaction với thay đổi. Ngoài ra có `AccountingBankHistory` cho dòng sao kê, `AccountingCashbookHistory`, và `PayrollStatusHistory` cho kỳ lương. Nguồn: `mig/20261030090000_internal_accounting`; `mig/20261031090000_accounting_bank`; `mig/20261102100000_accounting_cashbook`; `api/prisma/schema.prisma`.
- `AuditLog` ghi các thao tác: tài khoản, đối tác, quy tắc sao kê, nhập sao kê, nhập Excel, tệp chứng từ, ứng lương, kết nối ngân hàng, tiền cấp. Nguồn: `accounts.ts:49`; `parties.ts:59`; `bankRules.ts:79,147,158`; `bankStatements.ts:190,247`; `entryImport.ts:322`; `files.ts:84,108`; `salaryAdvance.ts:131,173,200`; `bank/connections.ts:21`; `bank/funding.ts:35`.

**Chống ghi trùng**
- Ở mức thao tác:
  - id do client tạo một lần, cộng `requestHash`; gửi lại cùng nội dung thì trả thành công, khác nội dung thì bị chặn;
  - khóa hàng `FOR UPDATE` trước khi kiểm tra trùng;
  - so `version`, lệch thì lỗi `STALE_VERSION`.

  Nguồn: `api/src/services/accounting/workflow.ts:33-76,305-320,345-367`.
- Unique index ở database:
  - mã giao dịch theo (tổ chức, phương thức, mã);
  - `payrollSlipId` (một phiếu một hồ sơ);
  - `createdFromBankTxId` và `movementId` (một dòng sao kê một hồ sơ, một dòng tiền);
  - hash nội dung dòng Excel đã nhập;
  - sha256 của tệp chứng từ;
  - (tổ chức, lô, nhân viên) cho ứng lương.

  Nguồn: các migration ở mục 1.
- Ghép hàng loạt dùng `pg_advisory_xact_lock` và tính lại các cặp ngay trong transaction. Nhắc việc có id cố định theo (người, loại, ngày), nên không gửi hai lần. Nguồn: `api/src/services/accounting/bankSureMatch.ts:7-10`; `api/src/services/accounting/reminders.ts:1-14`.

**Tách tổ chức và an toàn**
- Mọi truy vấn có `organizationId` do server lấy từ phiên. Bảng mới bật RLS. Test "khác tổ chức trả 404" đạt. Nguồn: `docs/accounting/SPEC.md` (mục "Quyền"); `docs/accounting-rebuild/dot-5/BAO-CAO.md` (mục 9).
- Giới hạn 120 thao tác kế toán mỗi phút mỗi người. Phản hồi gắn `Cache-Control: no-store`. Lỗi bất ngờ được ghi log nhưng không ghi giá trị. Nguồn: `api/src/routes/accounting.ts:51-67,79-105`.

### Inferences
- Kiểm soát nội bộ (ai làm gì, không ghi trùng, không sửa đè, có lịch sử) là phần mạnh nhất của FieldPulse, ngang hoặc hơn nhiều phần mềm thương mại nhỏ.
- Mô hình chỉ có hai người dùng tài chính (một kế toán, một SUPER_ADMIN). Vì thế "người duyệt khác người lập" ở điều chỉnh sổ, trên thực tế, thường có nghĩa là SUPER_ADMIN duyệt việc kế toán yêu cầu.

### Gaps
- Chưa có xác nhận mới rằng production đã có người dùng ACCOUNTANT. Ghi chú ngày 05/11 nói chưa có. Tính năng cấp vai trò đã lên main sau ngày đó.

## 4. Hiện có những báo cáo và bảng số liệu nào (web và mobile)?

### Takeaway
Báo cáo của FieldPulse là báo cáo **quản trị dòng tiền**: việc cần làm, tiền đã cấp và đã chi, tiền công ty còn giữ, đối soát với sao kê, tạm ứng treo, công nợ. Hầu hết chỉ SUPER_ADMIN xem. Không có báo cáo tài chính, lãi lỗ hay báo cáo thuế.

### Cited Findings

**Web: menu kế toán**
- Năm khu và bánh răng Thiết lập. Nguồn: `acct/AccountingShell.tsx:63-81`.

  | Khu | Ai thấy | Nội dung |
  |---|---|---|
  | Hôm nay | cả hai vai trò | trang làm việc đầu tiên |
  | Sổ thu chi | cả hai vai trò | Thu & Chi, Ứng tiền, Công nợ, Chứng từ & dữ liệu |
  | Ngân hàng | cả hai vai trò; kế toán chỉ đọc | sao kê, đối soát |
  | Lương | cả hai vai trò | |
  | Báo cáo | chỉ SUPER_ADMIN | Tổng quan, Tiền công ty |
  | Thiết lập | SUPER_ADMIN (kế toán chỉ vào được Hướng dẫn) | tài khoản, hướng dẫn, sổ quỹ |

**Web: trang "Hôm nay" (`MyWork`)**
- Ô Ghi nhanh.
- Các nhóm việc kèm nút bấm:
  - cho cả hai vai trò: "Chờ duyệt", "Điều chỉnh sổ chờ duyệt", "Điều chỉnh lương chờ duyệt", "Bị trả lại, cần sửa", "Chờ ghi nhận thu/chi", "Công nợ đến hạn hoặc quá hạn", "Tạm ứng cần giải trình", "Bổ sung chứng từ";
  - chỉ SUPER_ADMIN có thêm: "Nhập sao kê ACB", "Xác nhận tiền nhận từ người cấp tiền", "Phân loại dòng sao kê", "Ghi sổ dòng đã phân loại", "Khoản đã ghi chưa thấy trên sao kê".

  Nguồn: `api/src/routes/accounting.ts` (route `/tasks`, khoảng dòng 262-430).
- Ô "Số theo sổ".
- "Kiểm tra cuối ngày" và "Kiểm tra cuối tháng" do hệ thống tự đánh dấu; phần cuối tháng hiện từ ngày 25. Nguồn: `acct/MyWork.tsx:300-335`.

**Web: tổng hợp tháng (`/accounting/summary`)**
- Tiền vào và ra trong tháng theo tiền mặt và chuyển khoản, đã bỏ chuyển nội bộ.
- Số hồ sơ chờ duyệt, điều chỉnh chờ, khoản chờ ghi tiền.
- Số tạm ứng còn treo; số công nợ quá hạn.
- Tổng phải thu và phải trả còn lại, cộng từ mọi kỳ.

Nguồn: `api/src/routes/accounting.ts:195-215`.

**Web: Báo cáo › Tổng quan (`CofounderDashboard`, chỉ SUPER_ADMIN)**
- Tiền đã cấp; tiền kế toán đã chi; chi theo đối tượng; chi theo mục đích.
- Khoản chưa phân loại; sai lệch cần xử lý; trạng thái đồng bộ ngân hàng.
- "Số dư theo sổ và số dư ngân hàng báo (hai số khác nhau)"; tiền công ty còn lại.
- Tạm ứng chưa quyết toán và chi phí cuối cùng.

Nguồn: `acct/CofounderDashboard.tsx` (tiêu đề các mục).

**Web: Báo cáo › Tiền công ty (`CashflowLive`, `MoneyOverview`)**
- Tiền vào và ra theo từng tài khoản trong tháng.
- Lịch sử tiền cấp; đề xuất ghép tiền cấp để xác nhận.
- Đối soát số dư; lịch sử đối soát theo từng ngày.
- Khoản đã ghi nhưng chưa thấy trên sao kê; tiền đã chi theo nhóm.

Nguồn: `acct/CashflowLive.tsx`; `acct/MoneyOverview.tsx`.

**Bộ số dùng chung (S1–S11)**
- Mọi màn web, app và thông báo đọc cùng một nguồn số liệu. Mã S chỉ dùng trong code; giao diện hiện chữ tiếng Việt.

  | Mã | Ý nghĩa |
  |---|---|
  | S1 | tiền cấp đã xác nhận |
  | S2 | tiền công ty đã chi, theo nhóm |
  | S3 | tiền thu về |
  | S4 | tiền công ty đang giữ = đầu kỳ + S1 + S3 − S2 |
  | S5 | số dư ngân hàng báo trên dòng sao kê cuối |
  | S6 | tiền cá nhân trên tài khoản |
  | S7 | chênh lệch = S5 − (S4 + S6); phải bằng 0 |
  | S8 | chi phí cuối cùng (tạm ứng chỉ tính khi đã quyết toán) |
  | S9 | tạm ứng còn treo |
  | S10 | khoản đã ghi chưa lên sao kê |
  | S11 | số dự kiến sau S10 |

- Số nào không tính được thì trả trống, kèm lý do; hệ thống không đoán. Nguồn: `api/src/services/bank/metrics.ts:5-18`.

**Web: các màn khác**
- Sổ quỹ ACB (cũ, chỉ SUPER_ADMIN): sổ chạy số dư của một tài khoản, xuất Excel đối chiếu. Nguồn: `acct/Cashbook.tsx:232`.
- Ngân hàng: danh sách sao kê có lọc, phân loại hàng loạt, ghép, quy tắc, xuất Excel. Nguồn: `acct/BankReconciliation.tsx`.
- Lịch sử từng hồ sơ có phân trang. Nguồn: `acct/HistoryTrail.tsx`.
- Trang `/reports` chung của hệ thống là báo cáo công và hoạt động, **không phải** báo cáo tài chính. Nguồn: `docs/financial-audit/01-SYSTEM-AUDIT.md` (dòng "Báo cáo").

**Mobile**
- Tab "Kế toán" (`FinanceScreen`), chỉ cho ACCOUNTANT và SUPER_ADMIN:
  - ô Ghi nhanh;
  - 5 nút: "Ghi khoản chi", "Ghi khoản thu", "Ứng lương", "Ứng tiền công việc", "Chụp chứng từ";
  - tổng tháng, các nhóm việc, danh sách thiếu chứng từ;
  - ô số dư sổ quỹ chỉ hiện cho SUPER_ADMIN;
  - SUPER_ADMIN duyệt hoặc từ chối điều chỉnh lương ngay trên app.

  Nguồn: `mob/screens/FinanceScreen.tsx:117-121`; `mob/api/finance.ts:13-72`.
- Các màn phụ: ghi khoản (`QuickEntryScreen`), ứng lương (`AdvancePayScreen`), chụp chứng từ (`DocumentsScreen`), chi tiết hồ sơ chỉ xem và gắn chứng từ (`EntryDetailScreen`). Sửa và điều chỉnh vẫn làm trên web. Nguồn: chú thích đầu các file trong `mob/screens/`.
- Nhân viên có mục Lương với ba phần: Phiếu lương (xem PDF hoặc ảnh, phóng to), Bảng công, Ứng lương. Nguồn: `mob/screens/SalaryListScreen.tsx`; `mob/screens/SalaryDetailScreen.tsx`; `docs/accounting-ux/giai-doan-1/BAO-CAO-GIAI-DOAN-1.md` (mục 5).
- Nhắc việc hằng ngày từ 08:05 đến 17:05, chỉ gửi cho người dùng ACCOUNTANT: công nợ đến hạn, thiếu chứng từ. Thông báo trong app và push chỉ ghi **số lượng**, không có số tiền hay tên. Nguồn: `api/src/services/accounting/reminders.ts:1-14`.

### Inferences
- Thiếu so với phần mềm kế toán thông thường:
  - báo cáo kết quả kinh doanh và bảng cân đối;
  - lưu chuyển tiền tệ theo mẫu;
  - báo cáo tuổi nợ theo khoảng ngày;
  - so sánh ngân sách với thực tế;
  - báo cáo theo danh mục chi phí cho kế toán (chỉ SUPER_ADMIN có "chi theo mục đích" và "chi theo đối tượng").
- Kế toán chỉ thấy "Số theo sổ" và danh sách việc, không có trang báo cáo riêng.

### Gaps
- Tôi chưa xem ảnh chụp màn hình báo cáo trong `docs/accounting-ux/**/anh/` nên không mô tả được bố cục. Không biết Báo cáo có in hay xuất PDF không; tìm từ khóa không thấy chức năng in.

## 5. Phần chủ cố ý để ngoài phạm vi, khoảng trống đã biết và việc dự kiến

### Takeaway
- Hệ thống **không chuyển tiền ngân hàng**. Nó chỉ ghi lại việc người dùng đã làm bên ngoài.
- Phần mềm kết nối ngân hàng (SePay) đã viết nhưng chưa bật trên production. Chủ hoãn việc liên kết SePay và việc khai báo tài khoản ACB.
- Còn mở: khóa sổ, bản chất kế toán của tiền cấp, quỹ tiền mặt, ngưỡng cảnh báo, việc nhân viên tự đề nghị tạm ứng.
- Ưu tiên kế tiếp là số hóa chứng từ lên Google Drive và SSD.

### Cited Findings

**Phạm vi cố ý**
- Đặc tả ghi: *"Chuyển tiền thực hiện ngoài hệ thống. Nút ghi nhận không gọi ngân hàng."* Nguồn: `docs/accounting/SPEC.md:26`. Ứng lương cũng ghi "the system never moves bank money". Nguồn: `api/src/services/accounting/salaryAdvance.ts:10-11`.
- Hệ thống không đoán ai đứng tên tài khoản hay ai có quyền chuyển tiền. Ô "người đứng tên" chỉ là ghi chú, không dùng để phân quyền. Không có hạn mức mặc định. Nguồn: `docs/financial-audit/22-…md` (mục 1.1, các điểm 1-3).
- Tài khoản cá nhân không mặc nhiên tính là thu chi của công ty. Cách tính vào sổ (`bookTreatment`) mặc định là "chưa quyết định", và chỉ SUPER_ADMIN đổi được. Nguồn: `docs/financial-audit/22-…md` (mục 1.0); `mig/20261103090000_accounting_accounts`.

**Ngân hàng**
- Phần mềm SePay đã có: kéo giao dịch định kỳ qua API v2, webhook tắt mặc định. Mới thử trên sandbox thật. Production còn thiếu hai biến cấu hình bật kết nối thật. Ngày 04/11 chủ hoãn liên kết. Không có API ACB trực tiếp. Casso cố ý không làm. Nguồn: `mig/20261106090000_bank_polling`; `docs/financial-audit/25-SEPAY-API-V2-POLLING.md`; `docs/financial-audit/26-LIVE-READINESS-STAGING-AND-LINKING-RUNBOOK.md`; `memory/sepay-acb-plan.md`; `memory/finance-operating-model.md`.
- Ngày 05/11 chủ hoãn khai báo tài khoản ACB trên production, và danh mục tài khoản production còn rỗng. Khi chưa có tài khoản công ty, mọi khoản ghi chuyển khoản bị chặn (`NO_COMPANY_ACCOUNT`); chỉ ghi được tiền mặt. Nguồn: `memory/accounting-p0-status.md`; `api/src/services/accounting/workflow.ts:340-343`.
- Định dạng sao kê ACB thật chưa được xác minh. Hệ thống nhận cột theo tên tiêu đề chung. Nguồn: `docs/financial-audit/22-…md` (mục 8, M1).
- Quy tắc tự phân loại chỉ áp cho sao kê nhập tay, chưa áp cho dòng SePay. Nguồn: `docs/accounting-rebuild/dot-5/BAO-CAO.md` (mục 7).

**Câu hỏi chủ chưa trả lời**
Nguồn: `docs/financial-audit/22-…md` (mục 9).
- Bản chất kế toán của tiền cấp: góp vốn, cho vay, tạm ứng cho công ty, hay loại khác.
- Có đưa sao kê tài khoản của người cấp tiền vào hệ thống không.
- Công ty còn những tài khoản cá nhân nào khác.
- Có theo dõi quỹ tiền mặt không.
- Ngưỡng cảnh báo khoản lớn.
- D-04: nhân viên có tự đề nghị tạm ứng không.
- Tài khoản ACB doanh nghiệp (VAT, bảo hiểm, đấu giá) chỉ gắn nhãn hay phải kiểm soát riêng.

Thêm một việc chờ chủ quyết: khóa kỳ. Nguồn: `acct/MyWork.tsx:331`.

**Khoảng trống đã ghi trong báo cáo**
- Chưa làm:
  - Google Sheets, Docs, Drive (cần OAuth bằng tài khoản công ty);
  - sao lưu offline lên SSD;
  - nhân viên tự gửi biên nhận tạm ứng (khoản ứng chỉ ghi tên nhân viên dạng chữ, chưa gắn tài khoản người dùng);
  - hàng đợi ngoại tuyến cho ứng lương và gửi ảnh.

  Nguồn: `docs/accounting-ux/giai-doan-4/BAO-CAO-GIAI-DOAN-4.md` (mục 7).
- Nhập Excel chưa hỗ trợ ứng tiền, ứng lương và bảng lương. Nguồn: `docs/accounting-ux/giai-doan-2/BAO-CAO-GIAI-DOAN-2.md` (mục 7).
- Đợt giao diện sau dự kiến làm: trả một phần ngay trong form, ghi trả lương hàng loạt. Hiện mỗi phiếu lương ghi trả một lần riêng. Nguồn: `memory/accounting-ux-redesign.md`.
- Chưa thử trên điện thoại thật: push thật, và quyền mới trên app. Render bản miễn phí ngủ khi không có ai dùng, nên nhắc việc và việc kéo giao dịch ngân hàng có thể không chạy. Nguồn: `docs/accounting-rebuild/dot-5/BAO-CAO.md` (mục 7); `docs/accounting-ux/quyen-chi-super-admin/BAO-CAO.md` (mục "Chưa làm và rủi ro còn lại").
- Code chết: luồng "chuẩn bị lương mới" (`controllers/payrollRun.ts`, `PayrollPreparation`) chưa gắn route. Nguồn: `docs/financial-audit/01-SYSTEM-AUDIT.md` (dòng "Chuẩn bị lương mới"); `memory/accounting-ux-redesign.md`.
- Test cũ đang lỗi:
  - các bộ PGlite `accounting*`;
  - `calm-payroll` (web);
  - ca "Payroll is untouched" trong `accounting-m2-http`;
  - `bank-rules-http` lỗi ngẫu nhiên.

  Nguồn: `docs/accounting-ux/quyen-chi-super-admin/BAO-CAO.md` (mục "Lỗi cũ").

**Bước tiếp theo đã nêu**
- Số hóa chứng từ: Google Drive 20TB là kho chính trên mạng, SSD 1TB của công ty là bản sao offline. Chưa được làm hệ thống quản lý tài liệu khi chưa có lệnh riêng của chủ. Nguồn: `memory/accounting-p0-status.md`.
- Hướng dẫn từng bước cho chủ khi bắt đầu liên kết SePay. Nguồn: `memory/sepay-acb-plan.md`.

**Bản đang chạy (theo ghi chú bộ nhớ, tôi không tự kiểm)**
- API `61a69ee9` trên Render (khoảng 19:57 ngày 06/11).
- Web `dca447e3` trên Vercel.
- OTA `4d9dccb0`, chạy trên app bản 1.0.6.

Nguồn: `memory/accounting-permissions-super-admin.md`.

### Inferences
- Với cấu hình production ngày 05/11 (chưa khai báo tài khoản), phần lớn chức năng ngân hàng và báo cáo tiền chưa có dữ liệu để chạy. Kế toán ghi được tiền mặt và chứng từ; chưa ghi được chuyển khoản. Đây là trạng thái cấu hình, không phải thiếu code.
- Vì dự án chủ ý tránh thuế và báo cáo pháp định, câu hỏi thực tế cho báo cáo so sánh là: FieldPulse nên **nối** với phần mềm kế toán chuẩn (xuất dữ liệu sang) hay **thay** một phần của nó. Chưa tài liệu nào quyết điều này.

### Gaps
- Không có tài liệu trên main mô tả quy trình kế toán thuế hiện tại của công ty, hoặc yêu cầu tuân thủ (chế độ kế toán áp dụng, kỳ khai thuế).
- Không xác minh trên production sau ngày 05/11: tài khoản ACB đã khai báo chưa, có người dùng ACCOUNTANT chưa, `GEMINI_API_KEY` có được đặt không (tức đọc ảnh chứng từ có bật trên production không).
