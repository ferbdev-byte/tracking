# 27 — M2: phân loại, ghi sổ từ giao dịch ngân hàng, đối soát và dashboard co-founder

Ngày: 2026-11-03. Triển khai theo từng phần nhỏ trên PostgreSQL thử nghiệm, có test backend, test giao diện và kiểm chứng giao diện thật. Chưa commit, chưa deploy, chưa kết nối ACB Live. Cập nhật mục M2/M3/M4 của tài liệu 22 theo mô hình PO đã chốt: **kế toán tự ghi nhận thu/chi thông thường, không cần SUPER_ADMIN duyệt từng khoản; Payroll giữ nguyên người duyệt riêng.**

## 1. Cái gì đã làm
**Migration `20261107090000_accounting_m2_posting` (additive, idempotent):** nhãn mới `PURCHASE` (mua hàng) và `ADVANCE` (tạm ứng) cho giao dịch tiền ra + ghi chú phân loại; `AccountingMovement.accountId` (khoản chi biết đã đi qua tài khoản nào); `AccountingEntry.createdFromBankTxId` **UNIQUE** (một giao dịch tạo tối đa một hồ sơ) và `postedDirectly`; ràng buộc CSDL: lương không bao giờ ghi nhận trực tiếp.

| Việc | Cách hoạt động |
|---|---|
| Phân loại | `POST /accounting/bank/classify`: Chưa phân loại, Tiền co-founder cấp, Doanh thu, Chi phí, Mua hàng, Tạm ứng, Chuyển nội bộ (đúng chiều tiền). Chỉ nhãn, không tạo bút toán; có lịch sử trước/sau + ghi chú; giao dịch giữ kín/thử nghiệm không phân loại được (404) |
| Ghi nhận trực tiếp | Hành động `POST` trên hồ sơ nháp (trừ lương): DRAFT→APPROVED bởi chính người lập, lịch sử `POST_DIRECT`, không cần người khác. Lương: 403 `PAYROLL_NEEDS_APPROVER` + CHECK CSDL. Giao diện: nút **Ghi nhận** thay cho "gửi duyệt" cho hồ sơ thường |
| Tạo hồ sơ từ giao dịch | `POST /accounting/bank/:id/create-entry` (một transaction, khóa dòng `FOR UPDATE`): doanh thu→INCOME, chi phí/mua hàng→EXPENSE, tạm ứng→ADVANCE (bắt buộc có người nhận ứng) + một khoản chuyển khoản gắn tài khoản + liên kết hai chiều + lịch sử + audit. Chỉ giao dịch **thật, đã xác minh, chia sẻ, thuộc tài khoản tính vào sổ công ty**. Tiền cấp và chuyển nội bộ bị từ chối (không phải thu/chi) |
| Không tạo trùng | Khóa dòng; `movementId UNIQUE`; `createdFromBankTxId UNIQUE`; mã yêu cầu = mã hồ sơ (gửi lại → cùng hồ sơ, `replay`); 6 người bấm cùng lúc → đúng 1 hồ sơ, 5 người nhận `ALREADY_RECONCILED`. Cùng mã tham chiếu ở hai tài khoản đều ghi được (mã khoản chi được phân biệt theo tài khoản) |
| Đối soát với hồ sơ có sẵn | `GET /accounting/bank/:id/candidates`: cùng số tiền, cùng chiều, ±10 ngày, chưa đối soát, chưa đảo, cùng tài khoản (hoặc chưa gắn), **kèm lý do gợi ý**. Khớp vẫn do người xác nhận + ghi căn cứ; khớp **không** tạo tiền mới, ghi thêm tài khoản cho khoản chi, từ chối nếu khác tài khoản |
| Danh sách việc | `GET /accounting/bank/worklist`: chưa phân loại, đã phân loại chưa ghi sổ, tiền cấp, chuyển nội bộ, và hồ sơ ghi là chuyển khoản mà >3 ngày chưa thấy trên ngân hàng |
| Số dư theo sổ | Chỉ khi có số dư đầu kỳ **và** dữ liệu đầy đủ: số dư đầu + khoản thu/chi qua tài khoản (kể cả đảo) + tiền cấp/chuyển nội bộ. Nếu thiếu: liệt kê **từng lý do** (chưa có số dư đầu, khoản chưa gắn tài khoản, giao dịch chưa ghi sổ, có giao dịch giữ kín, không nêu số lượng) và **không** đưa số. Luôn ghi "không phải số dư thực tế tại ngân hàng" |
| Dashboard co-founder | `GET /bank-integration/cofounder/summary` và màn `/accounting/cofounder` (xem mục 2) |

## 2. Dashboard co-founder (`/accounting/cofounder`)
1. **Tổng tiền đã cấp** (tiền vào đã phân loại "Tiền co-founder cấp" ở tài khoản tính vào sổ công ty). 2. **Tổng tiền kế toán đã chi** (chi phí + mua hàng + tạm ứng; tạm ứng chưa là chi phí). 3. **Chi theo đối tượng** và **theo mục đích** (đối tượng/mục đích của hồ sơ khi đã ghi sổ; chưa ghi sổ thì "Chưa gán đối tượng"). 4. **Khoản chưa phân loại**. 5. **Tiền còn chưa quyết toán** = đã cấp − (chi phí + mua hàng + phần tạm ứng đã quyết toán thành chi phí), kèm thành phần: tạm ứng chưa quyết toán, tiền ra chưa phân loại. 6. **Sai lệch cần xử lý**: đã phân loại quá 3 ngày chưa ghi sổ, tiền ra chưa phân loại quá 3 ngày, hồ sơ chuyển khoản chưa thấy trên ngân hàng, trùng mã khác nội dung, giao dịch chưa xác minh, số dư không liền mạch, tiền cấp chờ xác minh. 7. **Trạng thái đồng bộ** từng kết nối + lần cập nhật thành công của kết nối **cũ nhất**.
- Bảy bước của một giao dịch được **tách riêng**: đã xác minh, nhập từ sao kê, chưa phân loại, đã phân loại chưa ghi sổ, tiền cấp/chuyển nội bộ, đã đối soát, đã ghi sổ.
- Tự làm mới mỗi 30 giây khi tab đang mở. Phạm vi: từ trước đến nay / tháng này / 30 ngày.
- **Quyền riêng tư:** chỉ giao dịch thật, đã xác minh, `SHARED`. Giao dịch giữ kín và dữ liệu thử nghiệm không có trong bất kỳ số nào (đã kiểm: 31.415.926 đ giữ kín và 99.000.000 đ ở tài khoản cá nhân không hiện ở đâu). Tiền vào tài khoản cá nhân không thành "tiền đã cấp".

## 3. Kiểm chứng
- **Backend, PostgreSQL thật, HTTP thật:** `tests/accounting-m2-http.test.ts` 14/14 (ba lần liên tiếp). Các bộ cũ vẫn đạt: M1 18/18, tài khoản 15/15, đối tượng 21/21, việc cần làm 9/9, ngân hàng 36/36, polling 15/15, bảo mật 8/8, preflight 6/6, và bốn bộ PGlite cũ.
- **Giao diện:** `tests/m2-worklist-cofounder.test.ts` 13/13 (+ cập nhật `guide-foundation`, `bank-connections`, `sync-summary`, `cashflow-live`).
- **Giao diện thật trên trình duyệt** (DB thử cô lập, tài khoản kế toán và co-founder): phân loại một giao dịch; tạo hồ sơ tạm ứng (bị chặn khi thiếu người nhận ứng, rồi thành công); tạo hồ sơ mua hàng với nhà cung cấp; DB xác nhận đúng 1 hồ sơ + 1 khoản + liên kết, người ghi nhận chính là người lập; dashboard co-founder đúng các con số phép tính tay; màn hồ sơ nháp có **Ghi nhận** và không còn "gửi duyệt". Việc thử phát hiện: lỗi dựng lại ô nhập (đã sửa + test giữ), lời hướng dẫn cũ về "không tự duyệt" (đã sửa), giao diện chưa báo trước cho tài khoản chưa tính vào sổ (đã thêm).
- **Lỗ rò quyền riêng tư** của hàng đợi việc "Sao kê chưa khớp" đã sửa (mục 3 của tài liệu 26).

## 4. Chưa làm và giới hạn trung thực
- Dashboard dùng dữ liệu thử; trạng thái đồng bộ trên màn thử là dữ liệu minh họa (poller tắt trong lần kiểm giao diện). Đồng bộ thật đã kiểm riêng ở tài liệu 25 với SePay Sandbox.
- Chưa có chứng từ đính kèm khi tạo từ giao dịch (đính sau trong hồ sơ, hồ sơ chi thiếu chứng từ được gắn cờ).
- Một giao dịch ↔ một khoản chi. Thanh toán từng phần (nhiều giao dịch cho một hồ sơ) chưa mở rộng.
- Số dư theo sổ cần số dư đầu kỳ do PO nhập; dữ liệu cũ chưa gắn tài khoản làm số dư chưa tính được (hệ thống nói rõ).
- Xuất báo cáo (Excel) cho dashboard co-founder chưa làm.
- Hồ sơ đã ghi nhận trực tiếp muốn sửa số tiền vẫn đi qua quy trình điều chỉnh có duyệt hiện có (câu 5 mục 9 tài liệu 22 chưa được PO chốt).


> **Cập nhật 2026-11-03:** kết luận "ghi nhận trực tiếp đã chứng minh trên DB thật" trong tài liệu này chỉ đúng với DB dựng bằng `db push`. Trên schema dựng từ migration, ràng buộc `AccountingEntry_check` (`approvedBy<>createdBy`) **chặn** ghi nhận trực tiếp. Xem `30-M2-SELF-APPROVE-CHECK-BLOCKER.md`. Chưa sửa.
