# Sửa 5 lỗi kế toán web trước khi phát hành `feat/salary-advance` (báo cáo)

**Nhánh:** `fix/accounting-release-bugs`, cắt từ `feat/salary-advance` tại `90b8db9e`.
- `90b8db9e` = `1101950b` + 1 commit chỉ sửa app điện thoại. Web, API và `packages` giống hệt `1101950b` (`git diff --stat 1101950b 90b8db9e -- apps/web-admin apps/api-server packages` rỗng), nên mọi kết quả "trước khi sửa" dưới đây đúng cho `1101950b`.
- Worktree: `C:\Users\CUONG\Desktop\tracking\.claude\worktrees\vigorous-keller-f158de`.
- Commit: xem mục 8. Chưa push, chưa deploy, **không có migration**.

## Tóm tắt

| # | Lỗi (đã tái hiện trên trình duyệt trước khi sửa) | Sửa thế nào |
|---|---|---|
| 1 | Ghi khoản chi/thu mà không chọn người nhận → máy chủ từ chối: “Thông tin chưa đầy đủ hoặc quá dài.” (web gửi `party: ""`). Gõ tên vào ô tìm mà không bấm chọn → cùng lỗi, vì chữ gõ chỉ nằm trong ô tìm. “Lưu nháp” cũng hỏng như vậy. | Thu/chi không chọn ai: web gửi `noParty: true` (app điện thoại vẫn làm vậy). Gõ tên mà chưa chọn: form báo chữ đỏ “Đã gõ “…” nhưng chưa chọn…” và không gửi gì, để không lưu nhầm thành “không có đối tượng”. |
| 2 | “Lưu nháp” khoản chi không có chứng từ, sau đó bấm “Ghi nhận” ở hồ sơ → bị từ chối: “Bổ sung chứng từ hoặc ghi lý do chưa có trước khi ghi nhận.” | “Lưu nháp” của form một màn hình dùng đúng quy tắc của nút “Ghi”: không có tệp và chưa ghi lý do thì hồ sơ ghi “Chưa có chứng từ khi ghi; bổ sung sau.” Hai nút dùng chung một hàm. |
| 3 | `/accounting/bank`: chọn “Khoản riêng của chủ tài khoản” luôn bị từ chối, vì màn này không gửi `confirmPersonal`. | Chọn Khoản riêng (một dòng, hoặc tích nhiều dòng rồi “Áp dụng”) giờ mở bảng xác nhận: giải thích, ô tích “Khoản này không liên quan công ty và sẽ không tính vào thu chi công ty.” (giống màn Cần xử lý), ô lý do. Nút “Xác nhận khoản riêng” chỉ bấm được sau khi tích, rồi gửi `confirmPersonal: true` kèm lý do nếu có. Máy chủ đòi lý do thì báo ngay trong bảng. |
| 4 | Việc “Công nợ đến hạn hoặc quá hạn” đếm cả khoản đến hạn trong 7 ngày tới. Nhưng nút “Xem nợ” mở bộ lọc “Quá hạn”, nên ẩn mất các khoản chưa quá hạn (thử: việc báo 2 khoản, danh sách trống). | Thêm bộ lọc “Đến hạn hoặc quá hạn” (API `filter=DUE_SOON`). Bộ lọc này dùng **chung một điều kiện SQL** với việc đó. Nút “Xem nợ” mở bộ lọc này ở mục Công nợ. Bộ lọc “Quá hạn” giữ nguyên. |
| 5 | Hướng dẫn nhanh (`/accounting/guide`) còn tả form 5 bước cũ và nút “Đưa tạm ứng” không có ở màn nào. Sau khi ghi ứng tiền, thông báo bảo xem ở “mục Tạm ứng”, trong khi menu tên là “Ứng tiền”. | Viết lại mục 2 cho form một màn hình. Viết lại mục 3 thành “Ứng tiền” (Ứng lương, Ứng tiền công việc), dùng đúng tên nút. Mục tìm lại hồ sơ đổi “Tạm ứng” thành “Ứng tiền”. Thông báo đổi thành “mục Ứng tiền › Ứng tiền công việc”. |

**Phát hiện thêm: test cũ hỏng không phải do lỗi 1.** Test `accounting-ux` (“cash expense with no reference and no file is ready”) hỏng là do đồng hồ máy:
- Test cố định ngày 05/11/2026, trong khi máy đang ở ngày 02/11/2026. Quy tắc “tiền đã đi thì ngày không được sau hôm nay” bắt lỗi.
- Bằng chứng 1: lỗi trả về `{ field: 'date', text: 'Tiền đã đi/về thì ngày không được sau hôm nay.' }`.
- Bằng chứng 2: dời `Date.now` sang 06/11/2026 thì test đạt 19/19.
- Bằng chứng 3: khoản trong test có người nhận “Nhà xe”, nên không dính lỗi 1.
- Đã sửa test để dùng ngày hôm nay.

## 1. Đã làm gì trên giao diện thật

Ảnh chụp trong thư mục này, từ web thử nghiệm thật (http://localhost:3021, API cục bộ, tài khoản Kế toán). `truoc-*` chụp trên code chưa sửa, `sau-*` chụp sau khi sửa.

| Lỗi | Trước khi sửa | Sau khi sửa |
|---|---|---|
| 1 | `truoc-1-chi-khong-nguoi-nhan.jpg`: “✗ Lưu hồ sơ: chưa xong” và “Thông tin chưa đầy đủ hoặc quá dài.” | `sau-1-chi-khong-nguoi-nhan-da-ghi.jpg`: “✓ Đã lưu và ghi nhận…, đã ghi lần chi 150.000 đ (tiền mặt…)”. Đối tượng “(Không có đối tượng)”. Chứng từ còn thiếu “Chưa có chứng từ khi ghi; bổ sung sau.” |
| 1 (gõ chưa chọn) | `truoc-1b-ten-go-chua-chon.jpg`: gõ “Nhà xe Minh Phúc”, chưa bấm chọn → cùng lỗi máy chủ | `sau-1b-ten-go-chua-chon-bao-ro.jpg`: chữ đỏ dưới ô người nhận, “Còn 1 mục cần điền”, không gửi gì (log API không có `POST /entries`). Bấm “+ Thêm mới” rồi “Ghi” thì lưu được |
| 2 | `truoc-2-luu-nhap-roi-ghi-nhan.jpg`: “Bổ sung chứng từ hoặc ghi lý do chưa có trước khi ghi nhận…” | `sau-2-luu-nhap-roi-ghi-nhan-duoc.jpg`: hồ sơ “Đã ghi nhận”, bước tiếp “Ghi đã chi”. `sau-2b-luu-nhap-co-tep-bao-ro.png`: chọn tệp rồi “Lưu nháp”, thông báo nói rõ “Tệp đã chọn chưa được gửi: đính kèm ở tab Chứng từ của hồ sơ.” |
| 3 | `truoc-3-khoan-rieng-bi-tu-choi.jpg`: “Xác nhận khoản này không liên quan công ty…”, không có chỗ nào để xác nhận | `sau-3a-khoan-rieng-hoi-xac-nhan.jpg`: bảng xác nhận, nút còn mờ. `sau-3b-khoan-rieng-can-ly-do.jpg`: có khoản công ty cùng số tiền, máy chủ đòi lý do. `sau-3c-khoan-rieng-da-luu.jpg`: “Đã phân loại 1 giao dịch là “Khoản riêng của chủ tài khoản”…” |
| 4 | `truoc-4a-viec-cong-no-2-khoan.jpg` (việc báo 2 khoản) và `truoc-4b-xem-no-ra-danh-sach-rong.jpg` (“Quá hạn (0)”, danh sách trống) | `sau-4-xem-no-dung-danh-sach.jpg`: bộ lọc “Đến hạn hoặc quá hạn”, đủ 2 khoản (hạn 05/11 và 09/11) |
| 5 | `truoc-5a-huong-dan-cu.jpg` (Bước 1–5, “Đưa tạm ứng”) và `truoc-5b-thong-bao-muc-tam-ung.jpg` (“mục Tạm ứng”) | `sau-5a-huong-dan-mot-man-hinh.jpg`, `sau-5b-huong-dan-ung-tien.jpg`, `sau-5c-thong-bao-muc-ung-tien.jpg` (“mục Ứng tiền › Ứng tiền công việc”) |

## 2. Người dùng thao tác thế nào

- **Khoản chi không có người nhận cụ thể** (ví dụ phí ngân hàng):
  - Để trống ô người nhận, nhập số tiền và nội dung, chọn “Đã chi” hoặc “Chưa”.
  - Bấm “Ghi khoản chi …”. Hồ sơ ghi “(Không có đối tượng)”.
- **Có người nhận:**
  - Gõ tên, rồi bấm vào tên trong danh sách hoặc “+ Thêm mới”.
  - Quên bấm chọn thì form nhắc bằng chữ đỏ và không lưu gì.
- **Chưa chắc thông tin:**
  - Bấm “Lưu nháp”, sau đó mở hồ sơ và bấm “Ghi nhận”: ghi nhận được ngay.
  - Thiếu chứng từ thì bổ sung sau ở tab Chứng từ.
- **Khoản riêng ở Đối soát:**
  1. Ở dòng giao dịch, chọn “Khoản riêng của chủ tài khoản” (hoặc tích nhiều dòng, chọn loại đó rồi bấm “Áp dụng”).
  2. Tích “Khoản này không liên quan công ty…”.
  3. Nếu hệ thống hỏi thì ghi lý do.
  4. Bấm “Xác nhận khoản riêng”.
- **Công nợ đến hạn:** ở Hôm nay, bấm “Xem nợ” ở dòng “Công nợ đến hạn hoặc quá hạn”. Danh sách hiện đúng các khoản dòng đó đếm.

## 3. Giảm được bao nhiêu bước

- **Lỗi 1:** trước đây không lưu được khoản chi/thu không có người nhận. Nay không thêm bước nào.
  - Khi đã gõ tên mà quên chọn: thêm 1 lần bấm chọn, đổi lại không lưu nhầm người.
- **Lỗi 2:** trước đây sau “Lưu nháp”, muốn ghi nhận phải mở tab Chứng từ thêm tệp, hoặc sửa nháp để ghi lý do (thêm 2–4 thao tác). Nay bấm “Ghi nhận” là xong.
- **Lỗi 3:** trước đây không làm được ở màn này, phải sang “Cần xử lý”. Nay làm ngay tại dòng: chọn, tích, xác nhận.
  - Tích và xác nhận là 2 lần bấm có chủ đích. Quy tắc của máy chủ yêu cầu như vậy để không đẩy nhầm tiền công ty ra khỏi sổ.
- **Lỗi 4:** trước đây bấm “Xem nợ” ra danh sách trống, phải tự đổi bộ lọc hoặc tìm. Nay 1 lần bấm.

## 4. API và database xử lý ra sao

- Không có migration. Không đổi bảng, quyền hay vai trò.
- **Lỗi 1, 2, 3, 5 chỉ sửa web.** Máy chủ giữ nguyên các quy tắc:
  - tạo hồ sơ cần tên người hoặc `noParty` (`services/accounting/parties.ts`, `resolveParty`);
  - “Ghi nhận” khoản chi cần chứng từ hoặc lý do (`services/accounting/workflow.ts`, `transition`);
  - Khoản riêng cần `confirmPersonal` (`services/accounting/bankStatements.ts`, `classify`).
  - Ghi tiền vẫn chỉ đi qua `workflow.create / transition / pay` và `bankStatements.classify`.
- **Lỗi 4:** `routes/accounting.ts` thêm hằng `DEBT_DUE_SOON`, một điều kiện SQL duy nhất dùng cho:
  - việc “Công nợ đến hạn” (`GET /accounting/tasks`);
  - bộ lọc mới `DUE_SOON` của `GET /accounting/entries`.

  Đây là phần chỉ đọc. Vẫn lọc theo `organizationId` (qua `overview(org)`). Vai trò ngoài Kế toán và SUPER_ADMIN vẫn bị 403.
- **Thứ tự triển khai: API phải lên trước web.** Web mới gọi `filter=DUE_SOON`; nếu API còn bản cũ, nút “Xem nợ” sẽ báo “Bộ lọc không hợp lệ.” Thứ tự này khớp với mục Triển khai trong CLAUDE.md (Render trước, Vercel sau).

## 5. Web và mobile đã liên thông chưa

- App điện thoại không đổi.
- App vốn đã gửi `noParty: true` (`apps/mobile/src/api/accountingEntry.ts:206`) và tự ghi lý do thiếu chứng từ. Nay web làm giống app.
- Bộ lọc `DUE_SOON` chỉ web dùng.

## 6. Test nào đạt

**Test mới:**
- `apps/web-admin/tests/release-fixes.test.ts`: 8 kiểm tra, đã thêm vào chuỗi `npm test`.
  - Code cũ: **0/8** (mọi kiểm tra đều tái hiện lỗi).
  - Sau sửa: **8/8**.
- `apps/api-server/tests/accounting-release-fixes-http.test.ts`: 5 kiểm tra, HTTP thật, đăng nhập thật, Postgres thật.
  - Code API cũ: **3/5**. 2 kiểm tra của lỗi 4 hỏng vì “Bộ lọc không hợp lệ.” 3 kiểm tra quy tắc máy chủ của lỗi 1–3 đạt, cho thấy web phải gửi đúng như đã sửa.
  - Sau sửa: **5/5** trên cả hai database: `p0test_ux` (dựng bằng `db push`) và `p0test_relfix` (dựng bằng `migrate deploy`, có các CHECK như production).
  - Các trường hợp được kiểm: đúng người; nhân viên 403; tổ chức khác 404 (Khoản riêng) và không thấy công nợ của nhau; bộ lọc lạ 400.

**Bộ test cũ, sau sửa:** (các con số ở mục “Kết quả chạy cuối”).

**Test cũ đã sửa theo thay đổi có chủ đích (cùng commit):**
- `accounting-ux`: “Đưa tạm ứng” đổi thành “Ứng tiền công việc”; ngày cố định đổi thành hôm nay.
- `entry-wizard`: mẫu dò lời gọi `toRequestBody` trong `saveDraft`. Vẫn kiểm việc gửi version khi sửa.
- `statement-import`: đếm 3 bảng (thêm bảng Khoản riêng) cùng hiện nguyên văn lỗi máy chủ.

**Trình duyệt:** cả 5 lỗi thử trước và sau khi sửa trên http://localhost:3021 (ảnh ở mục 1). Thêm 4 lần thử:
- bulk “Áp dụng” với Khoản riêng chỉ mở bảng xác nhận, không gửi gì;
- “+ Thêm mới” → “Đổi” → để trống → “Ghi” lưu thành “(Không có đối tượng)”, không còn báo nhầm;
- “Lưu nháp” khoản không có người nhận → “Ghi nhận” thành công;
- database xác nhận các hồ sơ thử đều `APPROVED`, ghi nhận trực tiếp, có lý do thiếu chứng từ; dòng sao kê ghi `PERSONAL` kèm lý do và 1 dòng lịch sử.

## Lỗi cũ (có trên commit gốc), tách khỏi lỗi mới

| Test | Code gốc | Sau sửa | Ghi chú |
|---|---|---|---|
| web `accounting-ux` | hỏng 1 (đồng hồ máy) | đạt 19/19 | đã sửa test, xem phần Tóm tắt |
| web `calm-payroll` | hỏng | hỏng, giữ nguyên | kiểm lớp màu tối ở `app/payroll/[id]/page.tsx`, không liên quan kế toán; đã biết từ `b0311583` |
| API `accounting-m2`, DB dựng từ migration | 13/14 | 13/14 | fixture chèn hồ sơ lương không có `payrollSlipId`, CHECK của database từ chối; đã biết |
| API `salary-advance`, DB dựng từ migration | 15/16 (lần chạy đầu) | 16/16 | test xếp lịch sử theo `createdAt`; hai dòng ghi trong cùng giao dịch có cùng thời điểm nên thứ tự ngẫu nhiên. Test chập chờn, không do lần sửa này |

**Lỗi mới: không có.** `statement-import` hỏng một lần sau khi thêm bảng Khoản riêng, vì test đếm đúng 2 bảng hiện lỗi máy chủ. Đã cập nhật con số và lời giải thích.

## 7. Phần nào chưa chạy, chưa kiểm

- **Gửi tệp khi “Lưu nháp” (có từ trước, ở cả form một màn hình lẫn form nhiều bước):** “Lưu nháp” vẫn chưa gửi tệp đã chọn. Nay thông báo nói rõ điều đó, và hồ sơ ghi thiếu chứng từ đúng với thực tế. Nên làm tiếp: gửi tệp cùng bản nháp.
- Chưa chạy bộ PGlite (`apps/api-server/tests/*.test.cjs`). Máy chủ không đổi đường ghi tiền; đường ghi tiền đã được kiểm bằng HTTP trên database dựng từ migration.
- Chưa chạy eslint.
- App điện thoại không đổi, không chạy test mobile.
- Trên trình duyệt chỉ thử bằng tài khoản Kế toán. SUPER_ADMIN chỉ có trong test HTTP (tạo tài khoản ngân hàng).
- Chưa thử trên production. Không push, không deploy.
- **Giao diện cần biết:**
  - Hàng bộ lọc ở Công nợ thêm 1 nút, nên ở màn rộng 1280 px xuống 2 dòng.
  - Có từ trước: cột “Phân loại” ở Đối soát hẹp (~56 px) nên chữ trong ô chọn bị cắt.
- **Để nguyên, ghi lại:**
  - `WANTS` trong `myWorkLogic.ts` vẫn có “Đưa tạm ứng”. Đây là mã chết, không màn hình nào dùng; để nguyên theo quy tắc “thấy code chết thì ghi ra, không xóa”.
  - Tên “Việc hôm nay” trong hướng dẫn khác tên menu “Hôm nay”; chưa đổi.

## 8. Commit nào

Cả hai commit nằm trên nhánh `fix/accounting-release-bugs`, nối tiếp `90b8db9e` (đầu nhánh `feat/salary-advance` lúc làm). Gộp vào `feat/salary-advance` sẽ là fast-forward nếu nhánh đó chưa có commit mới.
- `0cb16be5`: fix(accounting), 5 lỗi trước phát hành, gồm sửa và test (16 tệp).
- Commit ngay sau `0cb16be5`: docs(accounting), báo cáo này và 19 ảnh chụp.

## 9. Đã tự nghiệm thu được chưa

**Đạt** cho cả 5 lỗi trên môi trường thử nghiệm cục bộ: test tái hiện hỏng trước khi sửa và đạt sau khi sửa; thử trên trình duyệt có ảnh trước và sau; HTTP test đạt trên database dựng từ migration.

Rủi ro còn lại:
- Phải deploy API trước web (lỗi 4).
- Bản nháp đã lưu trên code cũ vẫn thiếu lý do. Chưa có trên production vì nhánh chưa phát hành; database thử nghiệm còn 1 bản nháp như vậy.

## Cách tự thử

1. Trong worktree có nhánh này, sửa tạm `apps/api-server/scripts/e2e-local.seed.example.json`: trỏ tới một database thử có tên chứa `p0test` và chọn cổng riêng. Lần này dùng `p0test_relfix` trong container `tracking_ux_e2e`, cổng 127.0.0.1:55439; API 4021, web 3021. Database dựng bằng `node scripts/safe-prisma.js migrate deploy`, rồi `node scripts/dev-e2e-local.cjs seed`. Trả tệp cấu hình về như cũ khi xong.
2. Chạy `node apps/api-server/scripts/dev-e2e-local.cjs` và `node apps/web-admin/scripts/dev-e2e-local.cjs`, mở http://localhost:3021 (dùng localhost, không dùng 127.0.0.1).
3. Đăng nhập tài khoản `accountant` (Kế toán). Mật khẩu ở trường `"password"` của tệp seed nói trên.

Lệnh test:

```bash
cd apps/web-admin && npx tsx tests/release-fixes.test.ts
```

```bash
cd apps/api-server && P0_REALDB_URL=postgresql://postgres:<mật khẩu thử>@127.0.0.1:<cổng>/p0test_<tên> RATE_LIMIT_LOGIN=100000 npx tsx tests/accounting-release-fixes-http.test.ts
```

## Kết quả chạy cuối

Chạy trên code cuối cùng của nhánh, trước khi commit.

| Kiểm tra | Trước khi sửa | Sau khi sửa |
|---|---|---|
| Web, mọi tệp test (`node scripts/run-all-tests.js`) | 70 tệp: 68 đạt; hỏng `accounting-ux` (đồng hồ) và `calm-payroll` (cũ) | 71 tệp: **70 đạt**; chỉ còn `calm-payroll` (cũ) |
| Web, `npm test` (dừng ở test hỏng đầu tiên) | dừng ở `accounting-ux` | chạy qua `entry-wizard` 16, `accounting-ux` 19, `release-fixes` 8/8, `statement-import` 13…, dừng ở `calm-payroll` (cũ). 4 test sau nó chạy riêng đều đạt: `calm-payroll-adjust`, `calm-dashboard`, `calm-employee`, `calm-sys` |
| Web `npx tsc --noEmit -p .` | — | 0 lỗi |
| Web `npm run build` | — | đạt, 27 trang. Cấu hình dự án bỏ qua kiểm kiểu khi build; phần này đã kiểm bằng `tsc` ở dòng trên. Bản build có đủ các chữ mới |
| API `npx tsc --noEmit -p .` | — | 0 lỗi |
| API HTTP `accounting-release-fixes-http` | 3/5 (code API cũ) | **5/5** trên `p0test_ux` và `p0test_relfix` |
| API HTTP liên quan, trên `p0test_ux` | tasks 9/9, gate2 8/8, parties 21/21, wave1 23/23, m2 14/14, mobile-accounting 5/5, salary-advance 16/16 | giống hệt |
| Như trên, trên `p0test_relfix` (dựng từ migration) | như trên, trừ m2 13/14 (cũ) và salary-advance 15/16 (chập chờn) | như trên, m2 13/14 (cũ), salary-advance 16/16 |

Database thử `p0test_relfix` (container `tracking_ux_e2e`) vẫn để lại để kiểm lại. Xóa được bằng `DROP DATABASE p0test_relfix`; database này chỉ chứa dữ liệu thử.
