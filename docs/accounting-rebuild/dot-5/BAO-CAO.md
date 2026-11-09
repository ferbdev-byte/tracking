# Làm lại Kế toán, đợt 5: quy tắc sao kê, nhắc việc, Ghi nhanh trên app

Ngày 06/11/2026. Nhánh `feat/accounting-rebuild` (worktree `C:\Users\CUONG\w1acct`).

Đợt này làm nốt 3 phần còn lại của đợt 4 trong [THIET-KE.md](../THIET-KE.md):
1. quy tắc cho dòng sao kê lặp lại;
2. nhắc việc kế toán;
3. Ghi nhanh trên app điện thoại.

Mỗi phần một commit. Phát hành: xem mục 8.

> **Cập nhật tối 06/11:** quyền mới của chủ (sao kê, số dư, báo cáo chỉ SUPER_ADMIN) đã lên production lúc 18:32, do phiên “Làm lại giao diện web theo taste-skill” làm.
> - Quy tắc sao kê (mục 1a) giờ chỉ SUPER_ADMIN dùng.
> - “Nhắc sao kê” (mục 1b) đã bỏ, nên kế toán chỉ còn nhắc công nợ và chứng từ.
> - Sau đó, vòng 2 lên lúc 19:57: kế toán **xem được dòng sao kê của công ty, chỉ đọc**. Dòng riêng và số dư không gửi về cho kế toán. Nhập, phân loại, ghép sao kê và quy tắc vẫn chỉ SUPER_ADMIN. Xem `docs/accounting-ux/quyen-chi-super-admin/BAO-CAO.md`, mục “Vòng 2”.
>
> Kết quả kiểm chứng độc lập và hai bản sửa nhỏ: [KIEM-CHUNG-QUYEN-MOI.md](KIEM-CHUNG-QUYEN-MOI.md).

## 1. Đã làm gì trên giao diện thật

### 1a. Quy tắc cho dòng sao kê lặp lại (web, Ngân hàng › Cần xử lý)

- Khi chọn loại cho một giao dịch chưa phân loại, có thêm ô **“Lưu thành quy tắc”**. Tích vào thì hiện cụm chữ gợi ý, lấy 3 chữ đầu của nội dung, bỏ số và ngày. Ví dụ “PHI SMS BANKING THANG 10/2026” cho ra `phi sms banking`. Sửa được.
- Bấm **Phân loại** thì:
  - quy tắc được lưu;
  - giao dịch đó được phân loại;
  - các giao dịch đang chờ của cùng tài khoản, cùng chiều tiền, có cụm chữ đó cũng được phân loại.
- **Lần nhập sao kê sau**, dòng mới khớp quy tắc được tự phân loại. Thông báo nhập sao kê ghi thêm “Tự phân loại N dòng theo quy tắc”.
- Mỗi giao dịch do quy tắc phân loại ghi rõ **“Tự phân loại theo quy tắc “…””** và có nút **Hoàn tác**. Một lần bấm đưa giao dịch về “Chưa phân loại”.
  - Ở nhóm “Đã phân loại, chưa ghi sổ”, nút “Phân loại lại” đổi thành “Hoàn tác”.
  - Danh sách tiền cấp và chuyển nội bộ cũng có nút này.
  - Bảng đầy đủ ở “Nhập sao kê & đối soát” ghi chú “Tự phân loại theo quy tắc”.
- Cuối trang có thẻ **“Quy tắc tự phân loại”**. Mỗi quy tắc ghi cụm chữ, loại, tài khoản, chiều tiền, số giao dịch đã phân loại và người lập. Nút **Tắt** dừng quy tắc với dòng mới; giao dịch đã phân loại giữ nguyên.

| Tích “Lưu thành quy tắc” | Đã lưu, 2 giao dịch được phân loại |
|---|---|
| ![](01-luu-thanh-quy-tac.jpg) | ![](02-da-luu-quy-tac.jpg) |

| Dòng mới tự phân loại khi nhập sao kê | Hoàn tác một lần bấm | Danh sách quy tắc |
|---|---|---|
| ![](03-tu-phan-loai-khi-nhap.jpg) | ![](04-hoan-tac.jpg) | ![](05-danh-sach-quy-tac.jpg) |

### 1b. Nhắc việc kế toán (thông báo trong app và trên web)

Trong giờ làm, mỗi giờ (08:05–17:05, giờ Việt Nam), hệ thống gửi cho **kế toán** tối đa một nhắc cho mỗi loại việc mỗi ngày:

| Nhắc | Nội dung (chỉ có số lượng) | Bấm vào mở |
|---|---|---|
| Nhắc công nợ | “Có N khoản công nợ đến hạn trong 7 ngày tới hoặc đã quá hạn. Mở Kế toán để xem.” | App: tab Kế toán. Web: Hôm nay |
| Nhắc sao kê | “Có N dòng sao kê đang chờ phân loại hoặc ghi sổ.” | App: tab Kế toán. Web: Ngân hàng › Cần xử lý |
| Nhắc chứng từ | “Có N khoản chi chưa có chứng từ quá 7 ngày. Chụp hoặc tải chứng từ lên hồ sơ.” | App: Chụp chứng từ. Web: Hôm nay |

Không có việc thì không nhắc. Nội dung không có số tiền, tên người hay chi tiết giao dịch.

![](06-nhac-viec-chuong-web.jpg)

### 1c. Ghi nhanh trên app (tab Kế toán của kế toán)

Thẻ **Ghi nhanh** nằm đầu tab Kế toán. Nút “Ghi khoản” vẫn ở dưới, cho các biểu mẫu đầy đủ.
- Gõ một câu như trên web, ví dụ `chi 350k mua dầu tiền mặt`, `nợ Minh Phát 5tr4 vật tư hạn 30/11` hay `ứng 2tr cho An đi công trình`.
- Thẻ hiện những gì hệ thống hiểu. Thiếu ý thì hỏi đúng một câu, kèm nút bấm một lần.
- Nút **Ghi 350.000 đ** lưu, ghi nhận và ghi tiền bằng đúng các bước của màn “Ghi khoản”.
- Mất mạng giữa chừng thì thẻ hiện **Ghi tiếp**. Bấm là làm tiếp từ bước còn thiếu, không ghi hai lần.
- “Ứng lương” mở màn Ứng lương riêng, như trên web.

Ảnh chụp trên emulator Android (Pixel 7), app bản thử nối API thử trên máy:

| Thẻ Ghi nhanh ở đầu tab Kế toán | Xem lại trước khi ghi | Đã ghi (bấm Ghi hai lần vẫn chỉ một hồ sơ) |
|---|---|---|
| ![](07-app-ghi-nhanh.jpg) | ![](08-app-xem-lai.jpg) | ![](09-app-da-ghi.jpg) |

| Người quen: tự điền như lần trước | Mất mạng: “Ghi tiếp” | Có mạng lại, bấm Ghi tiếp: xong |
|---|---|---|
| ![](10-app-tu-dien-nhu-lan-truoc.jpg) | ![](11-app-mat-mang-ghi-tiep.jpg) | ![](12-app-ghi-tiep-xong.jpg) |

Ảnh 11 chụp trước khi sửa câu báo lỗi, nên còn lặp chữ “Chưa ghi xong”. Bản sửa `8368da75` nằm trong OTA đã gửi.

## 2. Người dùng thao tác thế nào

- **Quy tắc:** ở Ngân hàng › Cần xử lý, chọn loại, tích “Lưu thành quy tắc”, rồi bấm Phân loại. Từ đó chỉ cần nhập sao kê. Thấy sai thì bấm Hoàn tác trên dòng, hoặc Tắt quy tắc.
- **Nhắc việc:** không phải làm gì. Bấm thông báo để mở đúng chỗ.
- **Ghi nhanh trên app:** mở tab Kế toán, gõ câu, bấm Ghi. Thiếu ý thì bấm thêm một nút trả lời.

## 3. Giảm được bao nhiêu bước

- **Dòng sao kê lặp lại** (phí SMS, tiền cấp hằng tháng…). Trước: mỗi dòng, mỗi tháng phải chọn loại rồi bấm Phân loại (2 thao tác). Sau: 0 thao tác cho dòng mới, chỉ cần nhập sao kê.
- **Nhắc việc.** Trước: phải tự mở Kế toán để xem còn gì. Sau: điện thoại tự báo, tối đa 3 nhắc mỗi ngày.
- **Ghi một khoản chi trên app.** Trước: Ghi khoản → chọn loại → gõ số tiền → gõ nội dung → chọn người → chọn cách trả → Ghi (khoảng 7 thao tác, 3 ô gõ). Sau: gõ một câu → Ghi (2 thao tác, 1 ô gõ). Với người quen đã từng trả, hệ thống tự điền cách trả và nhóm như lần trước.

## 4. API và database xử lý ra sao

### Quy tắc (có migration `20261116090000_accounting_bank_rules`)

**Migration** chỉ thêm, chạy lại không lỗi (`IF NOT EXISTS`):
- Bảng mới `AccountingBankRule`: tổ chức, tài khoản, chiều tiền, cụm chữ (không dấu, chữ thường), loại, người lập, ngày tắt. Bật RLS.
- **Unique index** trên (tổ chức, tài khoản, chiều tiền, cụm chữ) khi quy tắc đang bật, nên một quy tắc không bao giờ được lưu hai lần.
- CHECK:
  - loại phải hợp với chiều tiền;
  - **không bao giờ là PERSONAL** (khoản riêng);
  - cụm chữ từ 4 đến 120 ký tự.
- Cột mới `AccountingBankTransaction.classifiedByRuleId` (được để trống) có khóa ngoại cùng tổ chức. CHECK: dòng có mã quy tắc thì không thể là “chưa phân loại” hay “khoản riêng”. Mọi dòng cũ đều trống nên không vi phạm.

**Đường API** (đều trong router Kế toán: chỉ ACCOUNTANT và SUPER_ADMIN, bọc `safe()`, lọc `organizationId`):
- `GET /accounting/bank/rules`: danh sách quy tắc đang bật, kèm số dòng mỗi quy tắc đã phân loại.
- `POST /accounting/bank/rules`:
  - lưu quy tắc với id tạo ở trình duyệt, dưới khóa `pg_advisory_xact_lock` theo tổ chức. Bấm lại thì trả đúng quy tắc cũ;
  - rồi phân loại các dòng đang chờ mà quy tắc khớp, mỗi dòng dưới khóa hàng và điều kiện “vẫn chưa phân loại, chưa ghép”.
- `POST /accounting/bank/rules/:id/disable`: tắt quy tắc, không đổi dòng nào.
- **Nhập sao kê** (`POST /bank/import`): sau khi lưu các dòng mới, các quy tắc của tài khoản phân loại những dòng khớp, trong cùng transaction. Kết quả có thêm `autoClassified`.
- **Hoàn tác** dùng lại `POST /bank/classify` với `UNCLASSIFIED`. Hàm này giờ xóa mã quy tắc trong **cùng câu UPDATE** đổi loại.

**Quy tắc chỉ phân loại.** Nó không tạo hồ sơ, không ghi tiền, không ghép. Nó không bao giờ đụng:
- dòng đã ghép;
- dòng đã có loại;
- dòng giữ kín (HELD);
- dòng thử nghiệm hoặc chưa xác minh.

Hai quy tắc khớp cùng một dòng nhưng khác loại thì dòng đó để người xử lý.

Mỗi lần phân loại để lại:
- `AccountingBankHistory` CLASSIFY, kèm mã và cụm chữ của quy tắc;
- `AuditLog` (`ACCOUNTING_BANK_RULE_CREATE`, `…_APPLY`, `…_DISABLE`).

Với tài khoản cá nhân của kế toán, chỉ kế toán lập được quy tắc (SUPER_ADMIN bị chặn 403), giống luật phân loại tay.

### Nhắc việc (không có migration)

- Hàm `runAccountingReminders` chạy theo lịch `node-cron` mỗi giờ, 08:05–17:05 giờ Việt Nam.
- Số đếm dùng đúng điều kiện của các nhóm việc ở `/accounting/tasks`. Test so khớp từng số: công nợ đến hạn, phân loại và ghi sổ dòng sao kê, bổ sung chứng từ.
- Lưu vào bảng `Notification` có sẵn rồi mới đẩy push bằng `deliverPushNotification`.
- **Một lần mỗi ngày, mỗi người, mỗi loại do database chốt.** Mã thông báo là `stableId(tổ chức, người, loại, ngày Việt Nam)` với `ON CONFLICT DO NOTHING`. Chạy lại, hai máy chủ, hay năm lần chạy cùng lúc đều không tạo hay đẩy thêm.
- Máy chủ Render miễn phí có thể ngủ lúc 08:05. Khi nó thức trong ngày, lần chạy kế tiếp vẫn nhắc đủ một lần.
- Không ghi gì về tiền.

### Ghi nhanh trên app (không đổi API)

App dùng các đường đã có:
- `GET /accounting/quick/context`: người nhận/trả, cách trả và nhóm lần trước. Đường này đã lên production ở đợt 4;
- `GET /salary-advances/employees`;
- `GET /accounts`;
- `GET /entries/duplicate-check`;
- `POST /entries` → `POST /entries/:id/transition` (`POST`) → `POST /entries/:id/payments`, với id hồ sơ và id lần ghi tiền tạo một lần trên điện thoại.

## 5. Web và mobile đã liên thông chưa

- **Quy tắc:** chỉ có trên web, vì app không có màn ngân hàng.
- **Nhắc việc:** liên thông.
  - Cùng một thông báo hiện ở chuông web và trong mục Thông báo của app, và được đẩy lên điện thoại.
  - Bấm trên app: “Nhắc chứng từ” mở “Chụp chứng từ”; hai nhắc còn lại mở tab Kế toán.
  - Bấm trên web: “Nhắc sao kê” mở Ngân hàng › Cần xử lý; hai nhắc còn lại mở Hôm nay.
- **Ghi nhanh:** cùng bộ đọc câu với web.
  - File của app là bản sao của `quickLine.ts` trên web. Test kiểm hai file giống hệt nhau, và chạy chính test của web trên bản của app.
  - Khoản ghi từ app hiện ngay trên web, có ghi chú “Ghi nhanh: …” như khi ghi trên web.

## 6. Test nào đạt

### API

Test HTTP chạy trên Postgres thật `p0test_rules`. Database này dựng hoàn toàn bằng `prisma migrate deploy` (40 migration, gồm migration mới), trong container `tracking_ux_e2e`.

- **Mới, `bank-rules-http` 14/14.** Các trường hợp:
  - chưa đăng nhập 401; IT và EMPLOYEE 403 ở cả ba đường;
  - từ chối: quy tắc PERSONAL, không có loại, loại không hợp chiều tiền, cụm chữ quá ngắn, cụm chữ không có trong dòng;
  - lưu quy tắc thì phân loại đúng 2 dòng khớp; không đụng dòng đã ghép, tài khoản khác hay dòng không khớp; không tạo hồ sơ nào;
  - bấm lần hai trả quy tắc cũ, không phân loại lại;
  - **5 lần gửi đồng thời** (id khác nhau hoặc cùng id): đúng một quy tắc, mỗi dòng đúng một dòng lịch sử; cùng cụm chữ nhưng khác loại bị từ chối 409;
  - màn hình biết quy tắc nào đã phân loại dòng nào (danh sách và worklist);
  - **tổ chức khác**: không thấy quy tắc; lập quy tắc trên tài khoản của mình, tắt quy tắc hay hoàn tác dòng của mình đều 404;
  - nhập sao kê tự phân loại dòng mới (lịch sử IMPORT → CLASSIFY); nhập lại cùng tệp không đổi gì;
  - Hoàn tác một lần bấm, xóa mã quy tắc trong cùng câu lệnh; bấm lại không đổi gì; người xác nhận lại loại thì loại thành của người;
  - lưu lại quy tắc đã có từ một dòng chỉ phân loại đúng dòng đó;
  - tắt quy tắc thì dòng mới không còn được phân loại, dòng cũ giữ nguyên, lưu lại được cùng cụm chữ;
  - hai quy tắc khác loại cùng khớp một dòng thì dòng để người xử lý;
  - tài khoản cá nhân của kế toán: SUPER_ADMIN bị 403, kế toán lập được;
  - **chính database** từ chối quy tắc PERSONAL, loại sai chiều, và dòng mang mã quy tắc mà là “chưa phân loại” hay “khoản riêng”.
- **Mới, `accounting-reminders-http` 7/7:**
  - số đếm bằng đúng các nhóm của `/accounting/tasks`;
  - chỉ kế toán đang hoạt động nhận; SUPER_ADMIN, IT, EMPLOYEE và kế toán đã khóa không nhận;
  - nội dung chỉ có số lượng;
  - **tổ chức khác** chỉ nhận việc của mình; mở hay đánh dấu đã đọc thông báo của người khác bị 404;
  - chạy lại trong ngày không nhắc thêm;
  - **5 lần chạy đồng thời** vẫn một nhắc mỗi người mỗi loại;
  - không ghi gì về tiền.
- **Test cũ vẫn đạt** trên cùng database:

  | Test | Kết quả |
  |---|---|
  | `accounting-bank-m1-http` | 18/18 |
  | `bank-sure-match-http` | 7/7 |
  | `accounting-wave1-http` | 23/23 |
  | `bank-provider-http` | 36/36 |
  | `accounting-gate2-http` | 8/8 |
  | `accounting-metrics-http` | 10/10 |
  | `accounting-privacy-compat-http` | 4/4 |
  | `accounting-release-fixes-http` | 6/6 |
  | `accountant-role-http` | 11/11 |
  | `accounting-files-http` | 10/10 |
  | `accounting-tasks-http` | 9/9 |
  | `entry-import-http` | 13/13 |
  | `mobile-accounting-http` | 5/5 |
  | `quick-context-http` | 3/3 |
  | `salary-advance-http` | 16/16 |
  | `db-transaction-timeout` | đạt |
- **Lỗi cũ, không do đợt này:** `accounting-m2-http` 13/14. Ca “Payroll is untouched” chèn thẳng một hồ sơ lương mà vi phạm CHECK `AccountingEntry_check2` của database dựng từ migration. Mã gốc `896d5660` lỗi y hệt trên cùng database.
- **Typecheck API** `tsc --noEmit`: đạt.
- **Migration:**
  - `migrate deploy` vào database trống: đạt;
  - chạy lại tệp SQL lần hai: không lỗi;
  - áp vào `e2e_rebuild` (database dựng bằng `db push`, có dữ liệu): đạt;
  - production: Render áp trong bước build của lần deploy 17:24–17:28 ngày 06/11 (xem mục 8).

### Web

- `tsc --noEmit`: đạt.
- Mọi tệp test, sau khi gộp `origin/main`: **76/77 đạt**.
  - Mới: `bank-rules` 5/5, `accounting-reminders` 2/2. Cả hai đã thêm vào chuỗi `npm test`.
  - Tệp lỗi duy nhất là `calm-payroll`, lỗi cũ: `origin/main` (`df37f818`) lỗi y hệt, cùng câu “app/payroll/[id]/page.tsx không còn class tối”.
- `npm run build`: đạt, cả trước và sau khi gộp `origin/main`.
- **Trình duyệt** trên môi trường thử (`http://localhost:3013`, API 4012, database `e2e_rebuild`, tài khoản `accountant`; mật khẩu xem `apps/api-server/scripts/e2e-local.seed.example.json`):
  1. Hai dòng phí SMS (tháng 9 và 10). Chọn “Chi phí kinh doanh”, tích “Lưu thành quy tắc”, bấm Phân loại. Kết quả: “Đã lưu quy tắc “phi sms banking”: đã phân loại 2 giao dịch”. Ảnh 01, 02.
  2. Nhập sao kê mới có “PHI SMS BANKING THANG 11/2026” và “Tien an trua cong trinh”. API trả `autoClassified: 1`; dòng SMS hiện “Tự phân loại theo quy tắc” kèm nút Hoàn tác. Ảnh 03.
  3. Bấm Hoàn tác thì dòng về “Chưa phân loại”. Ảnh 04.
     Trong database, lịch sử của dòng là IMPORT → CLASSIFY (kèm mã quy tắc) → CLASSIFY (`replacesRuleId`). Không có hồ sơ thu/chi nào được tạo.
  4. Thẻ “Quy tắc tự phân loại”. Ảnh 05.
  5. Máy chủ thử tự chạy nhắc việc lúc 17:05 và tạo 2 nhắc cho kế toán (công nợ 1, sao kê 5). Chạy tay thêm một lần sau đó: không tạo thêm. Chuông web hiện cả hai nhắc. Bấm “Nhắc sao kê” thì mở `/accounting/worklist`. Ảnh 06.

### Mobile

Chạy trong worktree phát hành, đã `npm ci` đủ thư viện.
- `npx tsc --noEmit`: đạt.
- `tests/*.cjs`: **31/32 đạt**. Lỗi duy nhất là `mobile-assign-inbox`, lỗi cũ: mã gốc `896d5660` lỗi y hệt ở dòng 99, câu so ngày “Xong 09:40 04/11”.
- Mới, `quick-line-mobile` 12/12:
  - bộ đọc câu của app giống hệt file web;
  - **chính test bộ đọc câu của web chạy trên bản của app: 10/10**;
  - luật hỏi một câu (tài khoản, công nợ, ứng, tiền mặt hay chuyển khoản), không đoán tiền, “trả nợ” không thành khoản mới, ngày tương lai, tự điền như lần trước;
  - thứ tự ghi create → ghi nhận → ghi tiền;
  - **bấm lần hai không ghi gì**;
  - **mất mạng ở bước ghi tiền thì “Ghi tiếp” chỉ làm bước đó**;
  - công nợ không có lần ghi tiền;
  - thẻ hiển thị được.
- Mới, `accounting-reminder-routes`: bấm nhắc trên app mở đúng màn, và không mở cho tài khoản khác trên cùng máy.
- `accounting-mobile` 18/18: màn Kế toán vẫn hiển thị đủ với thẻ mới.

**Emulator Android `fp_test`.**

Dùng bản APK chỉ cho emulator, build EAS `ceb2f156`:
- versionCode 1, nên không cài đè được bản của nhân viên;
- tắt OTA; nối API thử `10.0.2.2:4012`, database `e2e_rebuild`;
- cấu hình tạm để build không được commit.

Đăng nhập `accountant`, rồi:
1. Thẻ Ghi nhanh hiện ở đầu tab Kế toán, có 4 câu mẫu. Ảnh 07.
2. Bấm câu mẫu “chi 350k mua dầu tiền mặt”. Thẻ hiện: Khoản chi 350.000 đ · Mua dầu · Không có người cụ thể · Tiền mặt, đã chi · nhóm “Vận hành / lương / tạm ứng”. Ảnh 08.
3. **Bấm Ghi hai lần liên tiếp** (hai lệnh chạm trong một lệnh adb). App báo “Đã lưu và ghi nhận “Mua dầu”, đã ghi lần chi 350.000 đ (tiền mặt).” Ảnh 09.
   Trong database: **đúng 1 hồ sơ** EXPENSE 350.000 đ, đã ghi nhận, ghi chú “Ghi nhanh: …”, lý do thiếu chứng từ; **đúng 1 lần ghi tiền** tiền mặt `PC-20261106-AB1F90`; lịch sử CREATE → POST_DIRECT → PAYMENT.
4. Gõ không dấu “chi 500k Thanh Cong”. Thẻ nhận ra Nhà xe Thành Công và ghi “Tự điền: tiền mặt như lần trước với Nhà xe Thành Công, nhóm “Vận hành / lương / tạm ứng” như lần trước”. Ảnh 10.
5. Gõ “no Minh Phat 5tr4 vat tu han 30/11”, rồi **bật chế độ máy bay** và bấm Ghi. Thẻ hiện “Chưa ghi xong …” với hai nút Bỏ và Ghi tiếp. Ảnh 11.
   Tắt chế độ máy bay, bấm Ghi tiếp: “Đã lưu và ghi nhận “Vat tu”: công ty còn phải trả 5.400.000 đ, hạn 30/11/2026”. Ảnh 12.
   Trong database: **đúng 1 hồ sơ** PAYABLE, gắn đúng Công ty Vật tư Minh Phát, hạn 30/11, **không có lần ghi tiền**.

Trên emulator thấy hai lỗi nhỏ, đã sửa trong `8368da75` trước khi gửi OTA:
- Khi bàn phím đang mở, lần bấm “Ghi” đầu chỉ đóng bàn phím. Màn Kế toán giờ có `keyboardShouldPersistTaps="handled"` như các màn có ô nhập khác. Nút “Gửi” trên bàn phím thì vốn ghi ngay.
- Câu báo lỗi lặp chữ “Chưa ghi xong”.

Bản sửa đã kiểm bằng test (`quick-line-mobile` khẳng định cả hai) và typecheck, **chưa chụp lại trên emulator**, vì APK thử tắt OTA nên phải build lại mới có.

## 7. Phần nào chưa chạy hoặc chưa xác minh

**Giả định (chủ chưa quyết, đã chọn hướng an toàn):**
- **Người nhận nhắc việc: chỉ kế toán** (vai trò ACCOUNTANT, tài khoản đang hoạt động) của tổ chức. SUPER_ADMIN và nhân viên không nhận. Muốn thêm người thì sửa một chỗ trong `reminders.ts`.
- **Mỗi loại việc một nhắc mỗi ngày, ghi số lượng**, thay vì một nhắc cho mỗi khoản. Mỗi khoản vì thế được nhắc nhiều nhất một lần mỗi ngày, và điện thoại không bị dồn hàng chục thông báo. Đặc tả cũ có ví dụ “Nợ Minh Phát đến hạn 30/11”; luật mới không cho đưa tên và số tiền lên push, nên thông báo chỉ ghi số khoản.
- **“Công nợ đến hạn”** dùng đúng luật của việc “Công nợ đến hạn” sẵn có: hạn trong 7 ngày tới hoặc đã quá hạn.
- **Quy tắc không bao giờ là “Khoản riêng”.** Chọn loại riêng thì ô “Lưu thành quy tắc” không hiện, server và database đều từ chối.
- **Quy tắc chỉ áp cho dòng nhập từ sao kê** (nút nhập sao kê), không áp cho dòng do nhà cung cấp (SePay) gửi về, vì hiện chưa có kết nối thật nào. Khi bật kết nối thật, cần nối thêm.
- “Ứng tiền chưa quyết toán” (có trong THIET-KE.md) không nằm trong danh sách nhắc của đợt này. Đợt này theo yêu cầu: công nợ, sao kê, chứng từ.

**Chưa chạy hoặc chưa xác minh:**
- **Push thật lên điện thoại thật chưa thử.** Tài khoản thử không có mã push. Đã kiểm: thông báo được lưu, chuông web hiện, đường bấm trên app (test), và hàm push được gọi đúng một lần cho mỗi thông báo (test với push giả).
- **Production chưa nhắc lần nào.** API mới lên lúc 17:28, sau giờ nhắc cuối (17:05). Lần nhắc production đầu tiên là **08:05 ngày 07/11**, nếu khi đó có việc.
- Render miễn phí ngủ khi không có ai dùng. Nếu cả ngày máy chủ không thức trong 08:05–17:05 thì ngày đó không có nhắc.
- Màn nhập sao kê trên web (chọn tệp) không thử trên trình duyệt, vì công cụ không chọn tệp được. Đã thử bằng API nhập (`autoClassified: 1`) và test mã nguồn cho dòng thông báo.
- Ghi nhanh trên app **không giữ câu chưa gửi xong khi tắt app** (màn “Ghi khoản” thì có). Nếu tắt app giữa chừng, hồ sơ có thể đã lưu ở trạng thái nháp: xem ở web, “Bản nháp chưa gửi”.
- Cảnh báo “Có thể đã nhập rồi” trên app: đã có code (dùng đường kiểm trùng của web), chưa thấy trên emulator vì lần thử không có khoản trùng.

## 8. Commit và phát hành

**Commit trên `feat/accounting-rebuild`** (mỗi phần một commit):

| Commit | Nội dung |
|---|---|
| `7d2ba3c4` | Quy tắc cho dòng sao kê lặp lại (API, migration, web, test) |
| `2b005a13` | Nhắc việc kế toán (API, cron, đường mở trên app và web, test) |
| `4e2f89fe` | Ghi nhanh trên app (bộ đọc câu dùng chung, thẻ ở tab Kế toán, test) |
| `4ce9c5cf` | Gộp `origin/main` `df37f818`: bản làm mới bố cục web của phiên khác, không trùng file nào |
| `8368da75` | Sửa nhỏ thẻ Ghi nhanh sau khi thử trên emulator (bấm Ghi khi bàn phím mở, câu báo lỗi) |
| (commit báo cáo) | Báo cáo này và ảnh |

**Phát hành** theo thứ tự API trước, web sau, OTA cuối. Trước mỗi lần push đều chạy `git ls-remote`.
1. **API:**
   - commit `d67e34c3` chỉ chứa 10 file `apps/api-server`, dựng trên `origin/main`; `apps/api-server` y hệt nhánh đã test. Push lúc 17:24.
   - Render › Manual Deploy › “Deploy latest commit”. Bước build chạy `prisma migrate deploy`: “Applying migration `20261116090000_accounting_bank_rules` … All migrations have been successfully applied”.
   - Render Events: **“Deploy live for d67e34c” lúc 17:28** ngày 06/11.
   - Log production có dòng mới `[CRON] Accounting reminders hourly 08:05–17:05 (Asia/Ho_Chi_Minh)…`.
2. **Web:**
   - commit gộp `2c16719e`, cha là `d67e34c3` và nhánh; cây y hệt nhánh đã test (`4ce9c5cf`). Push lên `main`; Vercel tự build.
   - Đã kiểm JS đang chạy trên `https://fieldpulse-baolong.vercel.app`:
     - trang `/accounting/worklist` nạp chunk `2olgmubxp1jll.js`, có “Lưu thành quy tắc” và “Quy tắc tự phân loại”;
     - trang `/accounting` nạp chunk `0ojinxs1mnp8g.js`, có `ACCOUNTING_REMINDER` (đường mở của chuông).
3. **Sửa nhỏ cho app:** `8368da75`, chỉ 3 file mobile, push lên `main` (xem mục 6).
4. **OTA** (không đổi code native, runtime 1.0.6), gửi sau khi API đã live:
   - Nhóm cập nhật **`f175abaf-4b54-4b87-b1a3-ace56b57463d`**, mã Android `01a1b077-8153-7db5-88e3-b9743e05e8e4`, nhánh `production`, commit `8368da75`, lúc 17:46.
   - Gói được đóng trước rồi mới gửi đúng gói đó. Đã kiểm gói:
     - trỏ `https://tracking-ih70.onrender.com`;
     - có thẻ Ghi nhanh và đường mở nhắc việc;
     - không có địa chỉ thử `10.0.2.2`.
   - **Đã thử bản APK production thật (vc 11, 1.0.6) trên emulator**, không đăng nhập:
     - lần mở đầu, `expo-updates` tìm thấy và tải xong bản `01a1b077…`;
     - lần mở thứ hai báo “No update available”, tức là app đang chạy bản mới.
   - Điện thoại nhân viên nhận bản mới sau khi mở app hai lần. Thẻ Ghi nhanh chỉ hiện ở tab Kế toán (kế toán và chủ).

**Không hỏi sao lưu**, theo lời chủ ngày 06/11 (“không cần hỏi t sao lưu nữa, cứ up thẳng đi”). Migration chỉ thêm bảng và cột. Bản sao lưu production mới nhất vẫn là **05/11 22:58**, là mốc quay lại về dữ liệu.

**Quay lại nếu cần:**
- web: `npx vercel@latest promote <deployment trước> --yes`;
- API: Render › deploy lại `df37f81` (hoặc `164cbd5`). Code cũ chạy được với bảng và cột mới vì migration chỉ thêm. Muốn bỏ hẳn quy tắc trên dữ liệu thì tắt từng quy tắc; giao dịch giữ loại đã có, mỗi dòng vẫn Hoàn tác được;
- OTA: gửi lại nhóm trước, `f8ccadc6` (bản phát hành 06/11 sáng):

```bash
npx eas-cli update:republish --group f8ccadc6-f887-4d0a-be77-582e1d4034ba --branch production
```

**Dọn dẹp:**
- worktree tạm `C:\Users\CUONG\w1acct-release` (dùng để `npm ci` đủ thư viện, typecheck và đóng gói OTA) đã gỡ;
- emulator đã cài lại bản production vc 11, không đăng nhập;
- tệp cấu hình thử `e2e-local.seed.example.json` đã trả lại nguyên bản trước mỗi commit;
- database thử `p0test_rules` để lại trong container `tracking_ux_e2e` cho ai cần chạy lại test.

## 9. Đã tự nghiệm thu được chưa

**Đạt** với những gì ghi ở mục 6 và 8:
- tiền và quyền đã kiểm bằng test HTTP trên Postgres dựng từ migration: đúng người, sai vai trò 403, khác tổ chức 404, bấm hai lần, gửi đồng thời;
- web đã thử trên trình duyệt;
- app đã thử trên emulator, gồm bấm hai lần và mất mạng giữa chừng;
- cả ba phần đã lên production: API (Render, kèm migration), web (Vercel) và OTA.

**Chưa đạt** các phần ở mục 7: push thật lên điện thoại thật, lần nhắc production đầu tiên (08:05 ngày 07/11), và màn chọn tệp sao kê trên web.

**Cần chủ biết ngay:** sau khi phát hành (17:35), phiên “Làm lại giao diện web theo taste-skill” báo chủ vừa đổi quyền khu Kế toán. Theo quyết định mới:
- chỉ SUPER_ADMIN tải sao kê, xem từng dòng và ghép;
- kế toán không thấy sao kê.

Phần quy tắc sao kê (mục 1a) và nhắc “sao kê” gửi cho kế toán (mục 1b) đang theo quyền cũ, nên phải đổi theo. Phiên đó sẽ sửa trên nhánh `feat/accounting-view-scope`. Tôi đã báo họ những chỗ cần đảo: `reminders.ts`, `bankRules.ts`, `privacy.ts` và các test liên quan. Nếu phiên đó chưa phát hành trước 08:05 ngày 07/11, kế toán vẫn có thể nhận một nhắc “Có N dòng sao kê đang chờ…”. Nhắc này chỉ có số lượng, không lộ chi tiết.

**Cách tự thử:**
- **Production:**
  - web `https://fieldpulse-baolong.vercel.app` › Kế toán › Ngân hàng › Cần xử lý: chọn loại cho một giao dịch, tích “Lưu thành quy tắc”;
  - trên điện thoại kế toán, mở app hai lần để nhận OTA, rồi vào tab Kế toán và gõ “chi 50k gửi xe tiền mặt”.
  - Lưu ý: ghi trên production là ghi tiền thật vào sổ.
- **Môi trường thử trên máy này:**
  - web `http://localhost:3013` và API `4012` (cấu hình `web-admin-rebuild` và `api-rebuild` trong `.claude/launch.json`), database `e2e_rebuild`;
  - tài khoản `accountant`; mật khẩu xem `apps/api-server/scripts/e2e-local.seed.example.json`;
  - muốn chạy API thử phải sửa tạm tệp này sang cổng 4012 và database `e2e_rebuild`, rồi trả lại nguyên bản.
