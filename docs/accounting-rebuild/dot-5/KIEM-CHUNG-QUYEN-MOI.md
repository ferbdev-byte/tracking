# Kiểm chứng quyền mới khu Kế toán (sao kê chỉ SUPER_ADMIN) với các tính năng đợt 5

Ngày 06/11/2026. Người kiểm: phiên “Làm lại Kế toán, đợt 5”. Kiểm độc lập việc phiên “Làm lại giao diện web theo taste-skill” đã làm và phát hành.

> **Cập nhật khoảng 20:00 ngày 06/11: tài liệu này mô tả trạng thái TRƯỚC vòng 2.**
>
> Vòng 2 đã lên production, theo trả lời “Cho xem chỉ đọc” của chủ:
> - API `61a69ee9` (Render “Deploy live” lúc 19:57) và web `dca447e3` (Vercel); `main` là `08276698`;
> - kế toán **xem được dòng sao kê của công ty, chỉ đọc**: `GET /accounting/bank`;
> - dòng riêng, dòng chưa phân loại trên tài khoản cá nhân và số dư sau giao dịch **không được gửi về cho kế toán**, kể cả trong các con số tổng;
> - mọi thao tác khác trên sao kê (nhập, phân loại, ghép, gỡ ghép, quy tắc, worklist) vẫn chỉ SUPER_ADMIN.
>
> Hai bản sửa ở mục 2 (`145cee85`, `569c1335`) đã lên production cùng lượt. Đã kiểm: JS đang chạy trên `fieldpulse-baolong.vercel.app` có câu “SUPER_ADMIN dùng số này để đối chiếu với sổ quỹ”.
>
> Các câu ở mục 1, 4 và 5 về việc kế toán không thấy sao kê và về “chưa lên `main`” giờ đã cũ. Trạng thái hiện hành xem `docs/accounting-ux/quyen-chi-super-admin/BAO-CAO.md`, mục “Vòng 2”.
>
> Tổng tiền khoản riêng: chủ chọn “Giữ ẩn hoàn toàn” (tối 06/11). Kế toán không thấy cả tổng vào/ra của khoản riêng, không có dòng “Khoản riêng: vào/ra”. Bản đang chạy đã làm đúng như vậy.

## 1. Trạng thái hiện tại (đã kiểm git và production, không suy đoán)

- **Production đang chạy quyền mới:**
  - API `475ae59` (Render “Deploy live” lúc 18:32);
  - web `f30cdf8b` (JS đang chạy trên `fieldpulse-baolong.vercel.app` có “Chỉ SUPER_ADMIN”);
  - OTA nhóm `4d9dccb0`.

  `main` hiện là `01861043`, thêm báo cáo của phiên kia ở `docs/accounting-ux/quyen-chi-super-admin/`.
- **Backend chặn thật, không chỉ ẩn giao diện:**
  - `router.use(["/bank", "/cashbook"], requireAccountingOwner)` chặn mọi đường sao kê: xem, xuất, nhập, xem trước, phân loại, worklist, ghép chắc chắn, quy tắc, tạo hồ sơ từ dòng, gợi ý, ghép, gỡ ghép. Chặn cả sổ quỹ ACB cũ. Kế toán nhận 403 `OWNER_ONLY`.
  - Toàn bộ `/bank-integration/*` (kết nối, tiền cấp, số liệu) chỉ SUPER_ADMIN.
  - Thêm và sửa tài khoản chỉ SUPER_ADMIN. Kế toán vẫn xem danh sách tài khoản để chọn trong form, nhưng không có số dư.
  - `/accounting/tasks`: nhóm việc sao kê chỉ trả cho SUPER_ADMIN.
  - Lớp khóa thứ hai: `privacy.ts` đảo lại. Chỉ SUPER_ADMIN đọc chi tiết dòng trên tài khoản cá nhân.
- **Quy tắc sao kê (đợt 5):**
  - Lập, tắt và xem đều nằm dưới `/bank` nên chỉ SUPER_ADMIN.
  - Quy tắc chỉ được áp khi nhập sao kê; việc nhập cũng chỉ SUPER_ADMIN làm được.
  - Không có migration hay lệnh nào sửa hoặc xóa dữ liệu cũ. Giao dịch đã được quy tắc phân loại giữ nguyên loại, mã quy tắc và lịch sử. SUPER_ADMIN thấy chúng ở Ngân hàng › Cần xử lý, vẫn Hoàn tác từng dòng và Tắt quy tắc được.
- **Nhắc việc:**
  - Bỏ hẳn loại “Nhắc sao kê”. Kế toán chỉ còn “Nhắc công nợ” và “Nhắc chứng từ”.
  - Nội dung vẫn chỉ có số lượng. Mã thông báo một lần mỗi ngày giữ nguyên.
  - Production chưa từng gửi “Nhắc sao kê”. Lịch chạy là 08:05–17:05. API đợt 5 lên lúc 17:28 và API quyền mới lên lúc 18:32, đều sau lượt 17:05 và trước lượt 08:05 ngày 07/11.
  - Chuông web mở Hôm nay cho mọi nhắc việc.
  - App không còn nhận nhắc sao kê. Đường mở cũ của loại đó vẫn chỉ về tab Kế toán, không về màn sao kê.

## 2. Chỗ sót tìm thấy và đã sửa (trên nhánh `feat/accounting-rebuild`, chưa lên `main`)

| Commit | Sửa gì |
|---|---|
| `145cee85` | Trong ngăn hồ sơ, mở “Ghi tiền” hoặc hoàn ứng vẫn gọi `/cashbook/balance` cho kế toán. API trả 403, đã bắt lỗi nên không vỡ trang. Ô “Số dư ACB sau giao dịch” lại ghi “Sổ quỹ chưa mở hoặc chưa tải được số dư”. Nay chỉ SUPER_ADMIN gọi; kế toán thấy câu trung tính. Thêm 1 ca test (`accounting-owner-scope` 10/10). |
| `569c1335` | Test `bank-rules-http` ca “Import”: hai dòng lịch sử IMPORT và CLASSIFY ghi trong cùng một transaction nên cùng `createdAt`, thứ tự rơi vào id ngẫu nhiên (lỗi khoảng 1/5 lần). Nay kiểm đúng một dòng mỗi loại và nội dung dòng CLASSIFY. Test web `bank-rules` bỏ `\r` khi so (checkout CRLF trên Windows làm nó lỗi). |

Phiên kia đã nhận hai mã commit này và sẽ đưa vào lần phát hành web kế tiếp.

## 3. Test đã chạy

Mã: `main` `01861043` cộng hai commit ở mục 2.

**API.** Test HTTP trên Postgres thật `p0test_rules`, dựng bằng `migrate deploy`. Từ đợt 5 không có migration mới.
- Typecheck API: đạt.
- **`bank-rules-http` 14/14, chạy 5 lần liền, cả 5 đạt** (trước khi sửa: khoảng 1 lần lỗi trong 5).
  - Kế toán nhận 403 `OWNER_ONLY` khi lập, tắt hoặc xem quy tắc.
  - SUPER_ADMIN lập và tắt được; với tài khoản cá nhân cũng chỉ SUPER_ADMIN lập được.
  - Tổ chức khác nhận 404. Bấm hai lần hay gửi 5 lần đồng thời đều ra đúng một quy tắc.
- **`accounting-reminders-http` 7/7, chạy 2 lần:**
  - kế toán chỉ nhận “công nợ” và “chứng từ”; SUPER_ADMIN, IT, nhân viên và kế toán đã khóa không nhận;
  - tổ chức khác nhận 404;
  - chạy lại hay chạy đồng thời đều không tạo nhắc trùng;
  - nội dung chỉ có số lượng.
- **Các test sao kê, quyền và kế toán khác đều đạt:**

  | Test | Kết quả | Test | Kết quả |
  |---|---|---|---|
  | `accounting-bank-m1-http` | 19/19 | `bank-sure-match-http` | 7/7 |
  | `accounting-privacy-compat-http` | 4/4 | `accounting-tasks-http` | 9/9 |
  | `accounting-accounts-http` | 16/16 | `accounting-wave1-http` | 23/23 |
  | `accounting-gate2-http` | 8/8 | `accounting-metrics-http` | 10/10 |
  | `accounting-p0-bank-account-http` | 13/13 | `bank-polling-http` | 15/15 |
  | `bank-provider-http` | 36/36 | `bank-security` | 8 đạt |
  | `accountant-role-http` | 11/11 | `financial-rbac-p0` | 16 đạt |
  | `accounting-parties-http` | 21/21 | `accounting-files-http` | 10/10 |
  | `entry-import-http` | 13/13 | `quick-context-http` | 3/3 |
  | `mobile-accounting-http` | 5/5 | `salary-advance-http` | 16/16 |
  | `payroll-adjustments-http` | 11/11 | | |

  Riêng `accounting-release-fixes-http` 6/6 là test Ghi nhanh, thu chi và chứng từ: các luồng này của kế toán vẫn chạy.
- **`accounting-m2-http`:**
  - Chạy lại riêng trên `p0test_rules` và trên database mới `p0test_verify` (dựng bằng `migrate deploy`): **13/14 cả hai lần**.
  - Ca lỗi duy nhất là lỗi cũ “Payroll is untouched” (CHECK `AccountingEntry_check2`), đã có từ `896d5660`.
  - Trong lần chạy chung với nhiều bộ test khác, file này từng ra 2/14: dòng vừa nhập (API trả 201) không tìm thấy khi tra lại. Không tái hiện được.
  - Đã loại trừ khả năng test nối nhầm database khác: thư mục API không có `.env`, và `dotenv` không ghi đè biến môi trường.

**Web** (nhánh `145cee85`):
- `tsc --noEmit`: đạt.
- Các test đọc mã ngăn hồ sơ đều đạt: `accounting-owner-scope` 10/10 (có ca mới), `accounting-ux` 19, `release-fixes` 9/9, `entry-wizard` 16, `quick-line-draft` 11, `my-work` 6, `bank-rules` 5/5, `accounting-reminders` 2/2.
- Toàn bộ các file test: **77/78 đạt**. File lỗi duy nhất là `calm-payroll`, lỗi cũ: `origin/main` cũng lỗi y hệt.
- `npm run build`: đạt.

**App** (`main` `01861043`, worktree tạm có đủ thư viện):
- `npx tsc --noEmit`: đạt.
- `tests/*.cjs`: **31/32 đạt**. Lỗi duy nhất là lỗi cũ `mobile-assign-inbox` (dòng 99, so ngày cố định), cũng lỗi trên `896d5660`.

## 4. Lỗi còn lại và rủi ro

- **Lỗi cũ, không do đợt này:**
  - `accounting-m2-http` ca phiếu lương;
  - `calm-payroll` (web);
  - `mobile-assign-inbox` (app);
  - ba test PGlite `accounting*.test.cjs` lỗi khi dựng dữ liệu (phiên kia đã ghi).
- **Lần `m2` 2/14 không tái hiện được** (mục 3). Không có dấu hiệu liên quan đến quyền mới; nếu gặp lại thì cần điều tra tiếp.
- **Quyết định của chủ đã thống nhất (tối 06/11).** Hai yêu cầu từng mâu thuẫn:
  - yêu cầu giao cho phiên này ghi “kế toán không được thấy nội dung sao kê”;
  - ở phiên kia, chủ trả lời “Cho xem chỉ đọc”.

  Chủ đã xác nhận ở **cả hai phiên**, nguyên văn: **“Cho xem chỉ đọc”**. Phiên “Làm lại giao diện web theo taste-skill” đang làm phần này:
  - kế toán chỉ được đọc danh sách sao kê (`GET /accounting/bank`);
  - chỉ thấy dòng của công ty. Dòng riêng và dòng chưa phân loại trên tài khoản cá nhân bị loại khỏi danh sách, số đếm và tổng;
  - không thấy số dư sau giao dịch;
  - nhập, phân loại, ghép, gỡ ghép, quy tắc sao kê và worklist vẫn chỉ SUPER_ADMIN.

  Đến lúc viết dòng này, **production vẫn là kế toán không thấy sao kê**.
- Lịch sử của một hồ sơ đã ghép ngân hàng vẫn ghi mã tham chiếu của dòng sao kê và căn cứ ghép, như trước. Đây là hồ sơ của công ty, phù hợp ý “được xem các giao dịch cần thiết để đối soát nghiệp vụ công ty”. Không có dòng nào trên tài khoản cá nhân hiện ra theo đường này.
- Không kiểm dữ liệu production: không có quyền vào database, và không thao tác trên dữ liệu tài chính thật. Nếu trước 18:32 kế toán đã lập quy tắc nào, quy tắc vẫn còn, giao dịch giữ nguyên. SUPER_ADMIN xem và tắt được ở Ngân hàng › Cần xử lý.

## 5. Trạng thái phát hành

- Quyền mới **đã ở production** (mục 1). Phiên này không deploy gì.
- Hai commit `145cee85` (web) và `569c1335` (test) **sẵn sàng**, đang ở `origin/feat/accounting-rebuild`, chưa lên `main`.
  - Không có migration và không đổi API.
  - Phiên kia đã xem diff và sẽ phát hành chúng cùng lượt với phần “xem chỉ đọc”.
  - **Không deploy thẳng một commit của nhánh `feat/accounting-rebuild`.** Ví dụ: Render “Deploy a specific commit”, hay Vercel promote một bản build từ nhánh này. Cây của nhánh còn quyền cũ (kế toán không xem sao kê) nên sẽ ngược với lượt phát hành đó. Hai commit sửa chỉ lên production qua `main`.
- **Thứ tự khi phát hành** (cần chủ cho phép):
  1. `git ls-remote origin refs/heads/main` để chắc `main` chưa đổi.
  2. Gộp hai commit vào `main` và push. Lần này chỉ đổi web và test, nên **không cần Render deploy**.
  3. Vercel tự build. Kiểm JS đang chạy trên `fieldpulse-baolong.vercel.app` có câu “SUPER_ADMIN dùng số này để đối chiếu với sổ quỹ”.
  4. Không cần OTA, vì app không đổi.
- **Quay lại nếu cần:** `npx vercel@latest promote <bản production trước> --yes`.
