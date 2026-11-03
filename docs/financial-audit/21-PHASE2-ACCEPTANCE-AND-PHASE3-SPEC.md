# 21 — Nghiệm thu Pha 2 và đặc tả sẵn sàng Pha 3

> **⚠ ĐÃ THAY THẾ (2026-11-02):** Product Owner xác nhận kế toán được giao tiền và quyền tài khoản, thu/chi KHÔNG cần duyệt từng giao dịch. Các phần về phê duyệt nhiều cấp (D-01, D-02, D-03, luồng kiểm tra → duyệt → người chi) trong tài liệu này chỉ còn giá trị lịch sử cho thu/chi; vẫn áp dụng cho Payroll. Xem `22-CORRECTED-OPERATING-MODEL-RECONCILIATION-FIRST.md`.

Ngày: 2026-11-02. Phạm vi: không đổi công thức kế toán/lương; **mọi quy tắc D-01..D-04, D-16 ở Phần B/C là PHƯƠNG ÁN ĐỀ XUẤT, chưa phải phê duyệt**; chưa có dòng code Pha 3 nào được viết.

## PHẦN A — Nghiệm thu Pha 2

### A.1 Bảng rủi ro → kết quả

| # | Rủi ro | Kết quả rà soát | Bằng chứng (test / code) |
|---|---|---|---|
| 1 | Chặn nhầm hai đối tác khác nhau vì tên tương tự | **Có lỗi, đã sửa.** Khóa duy nhất cũ bỏ dấu nên “Năm Sáu” và “Nam Sau” chặn nhau. Nay khóa duy nhất **giữ dấu** (`normalizedName`: không phân biệt hoa/thường, khoảng trắng, dấu câu). Tên chỉ khác dấu → 409 `PARTY_SIMILAR` kèm danh sách, người dùng chọn “cùng đối tượng” hoặc “đối tượng khác” (`confirmDistinct`). Cùng mã số thuế → chặn (cùng một đối tượng). | `parties.ts` (`exactKey`, `guard`); test HTTP “names that differ only by accents…”, “same tax code…”; `EntryWizard` hộp xác nhận |
| 2 | Truy cập danh mục đối tác của tổ chức khác | Đạt. Mọi truy vấn có `organizationId` từ JWT; PUT đối tượng tổ chức khác → 404; `partyId` của tổ chức khác khi lập hồ sơ → 400; bảng bật RLS. | test HTTP “another organisation…”, “foreign or deactivated partners…”, “RLS” |
| 3 | Mất bản nháp khi quay lại / tải lại | Đạt. Quay lại bước không xóa dữ liệu (state ở cha); tự lưu cục bộ sau 400 ms; tải lại → hỏi khôi phục. Đã kiểm trên trình duyệt thật. Hồ sơ đang sửa (đã có trên server) không lưu cục bộ. | `entry-wizard.test.ts`; kiểm UI thật |
| 4 | Dữ liệu nhạy cảm trong localStorage | **Có khoảng hở, đã vá.** Trước: nháp tồn tại vô hạn, còn sau đăng xuất trên máy dùng chung (khóa đã tách theo user nên người khác không đọc được qua UI). Nay: hết hạn sau 24 giờ (xóa thật khi đọc), xóa toàn bộ nháp khi đăng xuất/đổi tài khoản (`purgeLocalDrafts`). Còn lại: dữ liệu vẫn là bản rõ trong trình duyệt tới khi hết hạn — chấp nhận được vì không có mật khẩu/số tài khoản; không lưu tệp chứng từ. | test “privacy: drafts expire…”, “logout purge” |
| 5 | Làm hỏng consumer cũ vì bắt buộc version | Đạt. Tìm toàn repo: **chỉ `web-admin` gọi `/api/v1/accounting`** (mobile và service khác không gọi). Web đã gửi version. Client ngoài tương lai nhận 400 `VERSION_REQUIRED` có hướng dẫn, không ghi gì. | grep consumers; test HTTP “Version…REQUIRE” |
| 6 | Ghi trùng khi gửi nhiều lần | **Có điểm yếu, đã vá.** Nút đã khóa khi `busy`, nhưng gửi lại cùng `id` (timeout/retry) từng trả lỗi 409 dù bản đầu đã ghi. Nay: cùng id + cùng người + cùng nội dung → chấp nhận như đã thành công, **không ghi bản thứ hai, không thêm lịch sử**; khác nội dung hoặc người khác → 409. | test HTTP “Double submit…” (2 yêu cầu song song) |
| 7 | Báo thành công trước khi backend xác nhận | Đạt. `setNotice` chỉ sau `await request`; xóa nháp cục bộ sau phản hồi; test tĩnh kiểm thứ tự. | `entry-wizard.test.ts` |
| 8 | Lưu nháp làm đổi số dư | Đạt. Tạo/sửa không tạo `AccountingMovement`/`Settlement`; tổng hợp không tính nháp. | test HTTP “Saving a draft changes no balance” |

### A.2 Còn tồn tại (chấp nhận hoặc chờ quyết định)
1. **Trùng mã số thuế đồng thời**: kiểm tra mã số thuế nằm trong transaction nhưng không có unique index (Prisma không biểu diễn được partial unique; `db push` sẽ lệch). Hai người tạo cùng MST đúng cùng lúc có thể tạo 2 đối tượng. Hậu quả nhỏ (chỉ trùng danh mục); đề xuất thêm partial unique index SQL-only khi có staging (xem C.7).
2. Chưa có chức năng gộp đối tượng trùng (chờ D-16).
3. Xung đột phiên bản mới kiểm bằng test API thật, **chưa kiểm bằng thao tác UI** (đã kiểm hiển thị lỗi ở mức mã).
4. Chưa đo thời gian thao tác với người dùng thật; chỉ đo số lần gõ.
5. Môi trường: kết nối đầu tiên tới Postgres Docker trên Windows ~2 giây (dùng `127.0.0.1`, không dùng `localhost`) — nếu không, Prisma báo P2028.
6. Migration `20261102120000_accounting_parties` (đã sửa thêm cột `searchName` trước khi chạy ở đâu thật) **chỉ mới chạy trên Postgres cục bộ**; lịch sử migration của repo không replay từ đầu được (không có baseline; dự án dùng `db push`) — đây là tồn tại từ trước, không do Pha 2.

### A.3 Kiểm tra migration trên sandbox (đã làm)
- Dựng DB từ schema hiện tại **bỏ phần Pha 2** (`db push`), chạy nguyên văn `migration.sql`, rồi `prisma migrate diff --from-url <DB> --to-schema-datamodel schema.prisma` → **“This is an empty migration.”** (migration khớp schema, không trôi lệch).
- Migration chỉ thêm (bảng mới, cột nullable, 3 index, FK, RLS): hồ sơ cũ không bị sửa; rollback = `DROP TABLE "AccountingParty"` + `ALTER TABLE "AccountingEntry" DROP COLUMN "partyId"` (chỉ an toàn khi chưa có hồ sơ gắn đối tượng, nếu đã có thì phải giữ cột).

### A.4 Kết quả test (tất cả trên DB cục bộ dùng-một-lần; không đụng production hay `tracking_db`)
- API HTTP thật trên PostgreSQL: parties+version 21/21; tasks 9/9; payroll-adjustments 11/11.
- PGlite: accounting, accounting-workflow, accounting-bank — đều PASS (workflow thêm migration mới).
- Web: 15 test (entry wizard: validate, body, lưu nháp, TTL, purge, a11y tĩnh, luồng); `tsc` sạch; `next build` đạt.
- Chạy lại sau các sửa cuối: payroll-p0-realdb 17/17, test:financial-p0 (26/26 + 15/15), db-safety 23/23, toàn bộ bộ web (`npm test`), `tsc` api và web sạch, `next build` đạt. Vẫn phải chạy lại trên DB staging-clone trước khi gộp (mục C.7).

---

## PHẦN B — Chốt đặc tả quyết định (cần Product Owner xác nhận)

Nguyên tắc chung: **mặc định giữ hành vi hiện tại** (một Kế toán lập, Kế toán/SUPER_ADMIN khác duyệt, không ai tự duyệt). Mọi quy tắc mới bật theo **cấu hình tổ chức**, không bật ngầm, và có đường thoát khi tổ chức ít người.

| Mã | Đề xuất | Thiết kế để không kẹt tổ chức nhỏ | PO phải chọn |
|---|---|---|---|
| D-01 Tách người duyệt / người chi | Người thực hiện chi ≠ người duyệt | Chế độ `paymentSeparation`: `OFF` (mặc định) \| `AUTO` (chỉ ép khi tổ chức có ≥2 người đủ quyền chi; nếu chỉ 1 thì cho phép nhưng gắn cờ ngoại lệ `SAME_PERSON`, ghi lý do, báo SUPER_ADMIN) \| `STRICT` (luôn ép, tổ chức tự chịu trách nhiệm không để kẹt) | Chọn mặc định của `AUTO` hay `OFF`; có cho tổ chức tự chọn `STRICT` không |
| D-02 SUPER_ADMIN duyệt; Kế toán kiểm tra | `approvalMode`: `CURRENT` (mặc định, hành vi hiện tại: Kế toán khác hoặc SA duyệt) \| `ADMIN_ONLY` (chỉ SUPER_ADMIN duyệt) | Nếu người lập chính là SUPER_ADMIN duy nhất, hồ sơ sẽ kẹt (luật cấm tự duyệt tồn tại sẵn `requireOtherActor`). Lối ra đề xuất: `soloException` (tắt mặc định): SUPER_ADMIN duy nhất được duyệt hồ sơ của mình khi nhập lý do, xác nhận hai lần, gắn cờ `SELF_APPROVED_EXCEPTION`, hiện biểu ngữ và nằm trong báo cáo kiểm soát | Có chấp nhận `soloException` không (hay buộc mời người thứ hai); có đặt trần số tiền cho ngoại lệ không |
| D-03 Kế toán tự xác nhận kiểm tra hồ sơ mình lập | Kiểm tra là bước riêng (`checkMode`: `OFF` mặc định \| `ON`) | Kiểm tra không phải quyền duyệt; kế toán tự kiểm được hồ sơ mình lập (ghi cờ `SELF_CHECKED` + audit) nên tổ chức 1 kế toán không kẹt. Duyệt vẫn bắt buộc người khác | Có cho tự kiểm mọi loại hay chỉ dưới ngưỡng tiền; ngưỡng bao nhiêu |
| D-04 Nhân viên tạo đề nghị tạm ứng / hoàn chi | Cổng `/api/v1/me/finance/requests` quyền hẹp | Đề nghị của nhân viên đi vào hàng đợi “Chờ kiểm tra” của Kế toán; nếu tổ chức không có Kế toán, SUPER_ADMIN nhận thẳng (xem C.2) | Hạn mức mỗi lần / mỗi tháng; nhân viên nào được dùng (theo vai trò hay danh sách được cấp); có cho đính kèm ảnh hóa đơn từ điện thoại ở bản đầu không |
| D-16 Danh mục đối tác | Dùng chung theo tổ chức; Kế toán quản lý trong phạm vi cấp; vô hiệu hóa là thao tác quản trị có audit; không xóa lịch sử | Hiện đã làm: tạo/sửa/vô hiệu có audit; hồ sơ cũ giữ tên in lúc lập (snapshot) | (a) gộp đối tượng trùng — ai được làm và có hoàn tác không; (b) loại nghiệp vụ nào **bắt buộc** có đối tượng (hiện: mọi loại trừ Thu/Chi); (c) ai được vô hiệu/bật lại (hiện Kế toán + SA); (d) có đặt quy tắc “đối tượng phải có MST” cho Phải trả không |

Cách ghi nhận phê duyệt của PO: một dòng cho mỗi mã (Chấp thuận / Chỉnh sửa / Từ chối) + chữ ký ngày, lưu vào mục 12–13 của tài liệu 20. **Không bật tính năng nào trước khi có dòng này.**

---

## PHẦN C — Thiết kế luồng Pha 3

Luồng: Nhân viên tạo → Kế toán kiểm tra → SUPER_ADMIN duyệt → người được phân công chi → Kế toán xác nhận & ghi nhận → đối soát ngân hàng → hoàn tất.

### C.0 Bốn trạng thái độc lập (không gộp, không suy ra nhau)
| Trạng thái | Nguồn dữ liệu hiện có / đề xuất | Giá trị |
|---|---|---|
| Hồ sơ | `AccountingEntry.status` | DRAFT → SUBMITTED → APPROVED / REJECTED / CANCELLED (giữ nguyên, **không thêm giá trị** để không phá consumer). Kiểm tra là **thuộc tính** gắn phiên bản: `checkedBy, checkedAt, checkedVersion` |
| Thanh toán | Tổng `AccountingMovement` (PAYMENT/REVERSAL/ADVANCE_RETURN) vs `amount`; thêm phân công + báo chi | Chưa chi / Đã báo chi (chờ ghi nhận) / Chi một phần / Đã chi đủ |
| Ghi sổ | Bản ghi `AccountingMovement` do Kế toán tạo (có `reference`, `requestHash`) | Chưa ghi / Đã ghi |
| Đối soát | `reconciledVersion` + `AccountingBank*` (`/bank/:id/match`) | Chưa / Đã khớp sao kê / Lệch |

“Hoàn tất” = APPROVED ∧ còn lại = 0 ∧ đã ghi sổ ∧ đã đối soát. **Duyệt không tạo tiền; báo chi của người thực hiện không phải ghi sổ; hệ thống không chuyển khoản.**

### C.1 Dữ liệu thêm (đề xuất, additive, mặc định tắt)
```
AccountingSettings(organizationId PK, paymentSeparation, approvalMode, checkMode, soloException,
                   selfCheckLimit BIGINT NULL, requestLimitPerTime BIGINT NULL, requestLimitPerMonth BIGINT NULL,
                   version INT, updatedBy, updatedAt)           -- đổi cấu hình = AuditLog + yêu cầu SUPER_ADMIN
AccountingEntry + origin ('ACCOUNTING'|'EMPLOYEE') DEFAULT 'ACCOUNTING', beneficiaryId NULL,
                  checkedBy NULL, checkedAt NULL, checkedVersion NULL, checkFlag NULL ('SELF_CHECKED'),
                  approvalFlag NULL ('SELF_APPROVED_EXCEPTION'), payerId NULL, payerAssignedBy NULL, payerAssignedAt NULL
AccountingPaymentReport(id, entryId, organizationId, reportedBy, amount, date, method, reference,
                  proofDocumentId NULL, status 'REPORTED'|'CONFIRMED'|'REJECTED', confirmedBy NULL, movementId NULL)
```
Tên cuối cùng và kiểu do migration chốt; tất cả cột mới nullable/mặc định để hồ sơ cũ chạy y nguyên. Cờ ngoại lệ lưu trên hồ sơ **và** AuditLog.

### C.2 Chi tiết từng bước

**Bước 1 — Nhân viên tạo yêu cầu**
- Vai trò: nhân viên được cấp quyền (D-04). Không có quyền kế toán khác.
- Đầu vào: loại (Tạm ứng | Hoàn chi), nội dung, số tiền, ngày, lý do, ảnh hóa đơn (hoàn chi; ≤2 MB như hiện có), đối tượng (hoàn chi cho chính mình = `beneficiaryId` = người lập).
- Điều kiện: trong hạn mức; hoàn chi bắt buộc chứng từ hoặc lý do chưa có (đúng quy tắc SUBMIT hiện có); cùng bộ kiểm tra trùng như Pha 2.
- API (mới): `POST /api/v1/me/finance/requests`, `PUT …/:id` (chỉ nháp/bị trả lại của chính mình, có `version`), `POST …/:id/submit`, `GET …` (chỉ của mình), `POST …/:id/cancel`. Tái dùng `workflow.create/transition` với `origin='EMPLOYEE'`; tuyệt đối không mở `/accounting` cho nhân viên.
- Trạng thái: DRAFT → SUBMITTED. Tiền: không thay đổi.
- Audit: `ACCOUNTING_REQUEST_CREATE/SUBMIT` kèm vai trò, IP.
- Thông báo: Kế toán nhận “Có đề nghị mới cần kiểm tra”; nếu không có Kế toán → SUPER_ADMIN.
- Từ chối/trả lại: xem bước 2–3; nhân viên sửa và gửi lại (cùng hồ sơ).
- Lỗi/đồng thời: `id` do client sinh (idempotent đã có); sửa khi đang bị xem → `STALE_VERSION`; vượt hạn mức → 422 nêu hạn mức còn lại.
- Hướng dẫn: biểu mẫu 4 bước kiểu Pha 2, rút gọn; ví dụ “Hoàn chi = bạn đã tự trả tiền mua hàng cho công ty”; sau gửi hiện “Kế toán sẽ kiểm tra trước”.

**Bước 2 — Kế toán kiểm tra**
- Vai trò: ACCOUNTANT (không có quyền duyệt mặc định). Tự kiểm hồ sơ mình lập nếu D-03 duyệt (cờ `SELF_CHECKED`).
- Đầu vào: danh sách kiểm (chứng từ khớp số tiền, đối tượng đúng danh mục, không trùng, nhóm thu/chi hợp lý), ghi chú.
- Điều kiện: status = SUBMITTED; `checkMode=ON`; version khớp. Hồ sơ lương không đổi cách kiểm.
- API (mới): `POST /accounting/entries/:id/check` `{ version, result:'PASS'|'RETURN', note }`.
- Trạng thái: PASS → ghi `checkedBy/At/Version` (hồ sơ vẫn SUBMITTED); RETURN → REJECTED-kiểu “trả lại” (dùng `REJECTED` hiện có, ghi chú bắt buộc).
- Audit: `ACCOUNTING_CHECK_PASS/RETURN`, cờ tự kiểm.
- Thông báo: PASS → SUPER_ADMIN “Chờ duyệt”; RETURN → người lập kèm lý do.
- Đồng thời: hai kế toán kiểm cùng lúc → khóa hàng + version → một thắng, một nhận `STALE_VERSION`. Sửa hồ sơ sau khi kiểm → `version` tăng → **kết quả kiểm cũ mất hiệu lực** (`checkedVersion ≠ version`).
- Hướng dẫn: màn “Kiểm tra” hiển thị đúng checklist, giải thích “Kiểm tra ≠ duyệt”.

**Bước 3 — SUPER_ADMIN phê duyệt**
- Vai trò: SUPER_ADMIN (khi `approvalMode=ADMIN_ONLY`) hoặc người đủ quyền theo `CURRENT`.
- Điều kiện: SUBMITTED; nếu `checkMode=ON` thì `checkedVersion = version`; người duyệt ≠ người lập (luật `requireOtherActor` giữ nguyên), trừ `soloException` (C.4).
- API: **đã có** `POST /accounting/entries/:id/transition {action:'APPROVE'|'REJECT', version, note}`; chỉ thêm kiểm tra cấu hình.
- Trạng thái: APPROVED hoặc REJECTED (từ chối bắt buộc ghi chú — đã có). Tiền: **không** tạo movement (đã có test).
- Audit: có sẵn history `APPROVE/REJECT`; thêm `approvalFlag` khi ngoại lệ.
- Thông báo: người lập + Kế toán; nếu APPROVED, người chi được phân công.
- Đồng thời: đã có (test “two approvers deciding together” → đúng một người thắng).
- Hướng dẫn: nút ghi rõ “Duyệt = cho phép chi, chưa chi”; trang hiển thị số tiền, người lập, kết quả kiểm.

**Bước 4 — Phân công người thực hiện thanh toán**
- Vai trò: SUPER_ADMIN hoặc Kế toán (theo cấu hình) chọn người chi.
- Điều kiện: APPROVED; người chi hợp lệ (có quyền chi trong tổ chức); nếu `paymentSeparation` ≠ OFF thì người chi ≠ người duyệt, trừ ngoại lệ `SAME_PERSON` khi chỉ có 1 người đủ quyền (ghi lý do).
- API (mới): `POST /accounting/entries/:id/assign-payer {version, payerId, reason?}`.
- Trạng thái: không đổi trạng thái hồ sơ; ghi `payerId`. Có thể phân công lại (audit đủ trước/sau).
- Thông báo: người chi “Bạn được giao chi khoản …”.
- Đồng thời: version + khóa hàng; phân công lại khi đã có báo chi → bị chặn.
- Tổ chức nhỏ: nếu không phân công, mặc định người chi = Kế toán đang xử lý (không kẹt) và chỉ gắn cờ khi `STRICT`.

**Bước 5 — Người được phân công báo “đã chi”**
- Việc thật (chuyển khoản/tiền mặt) làm **ngoài hệ thống**.
- Đầu vào: số tiền, ngày chi, hình thức, mã tham chiếu (số giao dịch), ảnh/biên lai.
- Điều kiện: APPROVED; số tiền ≤ còn lại (`assertWithin` có sẵn); tham chiếu không trùng (unique org+method+reference đã có).
- API (mới): `POST /accounting/entries/:id/payment-reports {id, version, amount, date, method, reference, proof}`.
- Trạng thái: báo chi = `REPORTED` (**chưa phải ghi sổ**, số dư không đổi).
- Audit: `ACCOUNTING_PAYMENT_REPORT`. Thông báo: Kế toán “Chờ xác nhận đã chi”.
- Lỗi: gửi lại cùng id → trả lại kết quả cũ (idempotent); sai số tiền → 422 nêu số còn lại; thao tác đồng thời → `STALE_VERSION`.
- Hướng dẫn: “Bạn chỉ báo là đã chi. Kế toán sẽ xác nhận rồi mới ghi vào sổ.”

**Bước 6 — Kế toán xác nhận và ghi nhận**
- Vai trò: ACCOUNTANT.
- Điều kiện: báo chi `REPORTED`; đối chiếu số tiền/tham chiếu/biên lai; tick hai ô xác nhận (đã có ở `executeAction`).
- API: xác nhận → gọi `workflow.pay` **hiện có** (`POST /entries/:id/payments`) tạo `AccountingMovement` PAYMENT idempotent theo id+hash, rồi đánh dấu báo chi `CONFIRMED` + `movementId` **trong cùng transaction**. Từ chối: `POST …/payment-reports/:rid/reject {note}` → `REJECTED`, người chi sửa/báo lại.
- Trạng thái: thanh toán Chi một phần/Đã chi đủ; ghi sổ = Đã ghi.
- Audit: lịch sử PAYMENT sẵn có + `ACCOUNTING_PAYMENT_CONFIRM/REJECT`.
- Thông báo: người chi và người lập “Đã ghi nhận”.
- Đồng thời/lỗi: hai kế toán xác nhận cùng báo chi → khóa hàng, một thắng; lỗi giữa chừng → rollback cả movement lẫn đổi trạng thái báo chi (một transaction). Người xác nhận ≠ người chi khi `STRICT`.
- Điều chỉnh sau này: quy trình điều chỉnh/đảo (`AccountingAdjustment`, REVERSAL) **giữ nguyên**.

**Bước 7 — Đối soát ngân hàng (thủ công)**
- Dữ liệu: sao kê người dùng nhập (`/accounting/bank/import`), khớp bằng `/bank/:id/match` (đã có, idempotent, không tạo tiền thừa).
- Điều kiện: movement đã tồn tại; một dòng sao kê khớp một movement; lệch số tiền → để “Lệch”, không tự sửa.
- Trạng thái: Đối soát = Đã khớp; `reconciledVersion` cập nhật qua `reconcile` hiện có.
- Không có kết nối ngân hàng trực tuyến; hệ thống không gọi API ngân hàng.

**Bước 8 — Hoàn tất**
- Điều kiện tự động hiển thị: APPROVED ∧ còn lại 0 ∧ đã ghi sổ ∧ đối soát khớp. Không có nút “hoàn tất” thủ công; đây là kết quả tính từ bốn trạng thái. Hồ sơ hoàn tất vẫn chỉ thay đổi qua quy trình điều chỉnh có duyệt.

### C.3 Từ chối / trả lại — bản đồ
| Từ | Hành động | Về | Bắt buộc |
|---|---|---|---|
| Kiểm tra | Trả lại | Người lập (REJECTED) | Ghi chú |
| Duyệt | Từ chối | Người lập (REJECTED) | Ghi chú (đã có) |
| Báo chi | Kế toán từ chối | Người chi (báo lại) | Ghi chú |
| Bất kỳ lúc nào trước khi có tiền | Hủy | CANCELLED | Chỉ người lập hoặc SA, ghi chú |
Sửa hồ sơ sau trả lại → về DRAFT, **kiểm tra cũ mất hiệu lực**, đi lại từ bước 2.

### C.4 Tổ chức ít nhân sự — không kẹt
| Tình huống | Hành vi đề xuất |
|---|---|
| Chỉ 1 Kế toán + 1 SUPER_ADMIN | Kế toán tự kiểm (cờ), SA duyệt, người chi = Kế toán, SA không tự lập rồi tự duyệt |
| Chỉ 1 SUPER_ADMIN, không Kế toán | Cần `soloException` (PO chọn) hoặc mời người thứ hai; không có ngoại lệ ngầm |
| 1 Kế toán lập, SA vắng | Hồ sơ ở hàng đợi SA, thông báo + nhắc; **không** hạ quyền duyệt xuống Kế toán nếu `ADMIN_ONLY` — PO cần chọn ủy quyền tạm thời (có hạn, có audit) hay không |
| Tách chi bật nhưng chỉ còn 1 người đủ quyền | `AUTO`: cho phép + cờ + báo SA; `STRICT`: chặn và hiện hướng dẫn mời thêm người |

### C.5 Thông báo
Dùng hạ tầng thông báo hiện có (`notification.ts`, `SocketService`) theo mẫu của `/tasks` hiện tại: mỗi bước chỉ báo cho người ở bước kế; không gửi nội dung nhạy cảm (số tiền chi tiết) qua kênh ngoài; nút mở đúng hồ sơ.

### C.6 Màn hình cần triển khai
1. Web — **Đề nghị của tôi** (nhân viên): danh sách + biểu mẫu 4 bước rút gọn, trạng thái và “bước tiếp theo” luôn hiển thị.
2. Web — **Hàng đợi kiểm tra** (Kế toán): checklist, trả lại/qua.
3. Web — **Hàng đợi duyệt** (SUPER_ADMIN): tóm tắt + kết quả kiểm + duyệt/từ chối; biểu ngữ ngoại lệ.
4. Web — **Phân công người chi** + **Việc cần chi** (người chi): báo đã chi kèm biên lai.
5. Web — **Xác nhận chi & ghi nhận** (Kế toán): đối chiếu báo chi → ghi sổ (tái dùng hộp xác nhận hiện có).
6. Web — **Cài đặt kiểm soát** (SUPER_ADMIN): ba chế độ + hạn mức, mỗi thay đổi cần xác nhận và có audit.
7. Web — **Danh mục đối tượng** (quản lý): tìm, sửa, vô hiệu, (gộp nếu PO duyệt).
8. Mobile (nếu PO duyệt D-04 trên điện thoại): tạo đề nghị + chụp hóa đơn.
9. Cả hai: `FourStatusBar` + “Bước tiếp theo” + Hướng dẫn mở một lần (khung `components/guide` đã có).

### C.7 Điều kiện kỹ thuật trước khi triển khai
1. PO ghi nhận quyết định D-01..D-04, D-16 (Phần B).
2. **Staging** (Supabase hoặc Postgres tương đương) có sao lưu; chưa có → mọi migration chỉ mới kiểm cục bộ.
3. Migration Pha 2 + Pha 3 chạy trên staging trước, rồi `migrate diff` rỗng.
4. Chạy lại toàn bộ bộ test (payroll P0, RBAC, accounting, HTTP thật) trên DB staging-clone.
5. Tạo **tài khoản kiểm thử** cho 4 vai trò (nhân viên, kế toán, kế toán 2, SUPER_ADMIN) trên staging.
6. Cờ tính năng theo tổ chức, tắt mặc định; kế hoạch rollback (tắt cờ trước, giữ cột).
7. Quyết định cách xử lý unique MST (partial unique SQL-only) và tự động hóa kiểm tra lệch schema.
8. Đánh giá tải: bảng `AccountingParty` và truy vấn tìm có `LIKE '%…%'` — chấp nhận tới vài chục nghìn đối tượng/tổ chức; vượt thì thêm trigram index.

### C.8 Kế hoạch kiểm chứng khi có staging
1. Sao lưu → áp migration → `migrate diff` rỗng → kiểm RLS.
2. Chạy bộ test HTTP với 2 tổ chức; kiểm cô lập tenant bằng token của tổ chức B gọi id của A (IDOR) ở mọi endpoint mới.
3. Kịch bản người mới (xem dưới) với tài khoản thật không phải dev; đo thời gian bằng đồng hồ, ghi số lỗi.
4. Soak 24 giờ: không có P2028, không có hàng `AccountingEntry` thiếu lịch sử.
5. Chỉ sau đó mới đề xuất bật cờ cho một tổ chức thử.

### C.9 Kịch bản người mới (acceptance)
Kế toán mới, chưa được đào tạo: (a) lập một khoản chi từ hóa đơn giấy; (b) tìm lại đối tác đã nhập; (c) sửa một lỗi gõ sau khi lưu nháp; (d) hiểu vì sao chưa thể duyệt hồ sơ của mình; (e) biết ai là người kế tiếp. Đạt khi: hoàn thành không hỏi người khác, ≤ 1 lỗi bị trả lại vì thiếu chứng từ, và mô tả đúng được “duyệt ≠ đã chi”.

---

## Việc có thể làm an toàn ngay (không cần quyết định)
1. Màn **Danh mục đối tượng** (xem/sửa/vô hiệu) — API đã có và đã kiểm.
2. Nút “Tải lại” khi gặp `STALE_VERSION` (giữ dữ liệu người dùng đang gõ để so sánh) — chỉ UI.
3. Bài kiểm người mới (C.9) trên dữ liệu thử, đo thời gian thật.
4. Partial unique index MST (SQL-only) + test, khi có staging.
5. Báo cáo kiểm soát chỉ đọc: danh sách hồ sơ theo người lập/người duyệt (để PO thấy tần suất “tự xử lý” trước khi quyết định D-01/D-02).
6. Chạy lại toàn bộ bộ test tổng thể và dọn môi trường thử.

## Chưa được làm cho tới khi PO duyệt
`AccountingSettings`, thuộc tính kiểm tra, `payerId`, `AccountingPaymentReport`, cổng nhân viên, đổi điều kiện duyệt/tự duyệt, ngoại lệ solo, gộp đối tượng.
